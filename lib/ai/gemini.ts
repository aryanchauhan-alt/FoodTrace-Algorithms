import "server-only";

/* Minimal server-only client for the Gemini REST API. The key never reaches the browser.
   Without GEMINI_API_KEY every caller gets `aiConfigured() === false` and falls back to a non-AI path. */

export type Part =
  | { text: string; thought?: boolean; thoughtSignature?: string }
  | { inlineData: { mimeType: string; data: string } }
  | { functionCall: { name: string; args?: Record<string, unknown> }; thoughtSignature?: string }
  | { functionResponse: { name: string; response: Record<string, unknown> } };
export type Content = { role: "user" | "model"; parts: Part[] };
export type FunctionDeclaration = { name: string; description: string; parameters?: Record<string, unknown> };

export const aiConfigured = () => Boolean(process.env.GEMINI_API_KEY);

/* Google retires model names and the big models get "high demand" (503) spikes, so try a short list in order.
   The last model that answered goes first next time (sticky per server process). */
const FALLBACKS = ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.8-flash", "gemini-3.5-flash", "gemini-flash-latest"];
let lastGood: string | null = null;
const models = () => [...new Set([lastGood, process.env.GEMINI_MODEL, ...FALLBACKS].filter(Boolean) as string[])];
const RETRYABLE = new Set([404, 429, 500, 503]);
let downUntil = 0; // circuit breaker: after every model failed, skip the AI for a minute

export class AiError extends Error {}

export async function generate(opts: {
  contents: Content[];
  system?: string;
  tools?: FunctionDeclaration[];
  json?: Record<string, unknown>; // response schema → forces JSON output
  temperature?: number;
}): Promise<Content> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AiError("AI is not configured (GEMINI_API_KEY is empty).");
  const body: Record<string, unknown> = {
    contents: opts.contents,
    generationConfig: {
      temperature: opts.temperature ?? 0.2,
      ...(opts.json ? { responseMimeType: "application/json", responseSchema: opts.json } : {}),
    },
  };
  if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };
  if (opts.tools?.length) body.tools = [{ functionDeclarations: opts.tools }];

  if (Date.now() < downUntil) throw new AiError("The AI service is busy right now — try again in a minute.");
  const started = Date.now();
  let res: Response | null = null;
  for (const m of models()) {
    const left = 25_000 - (Date.now() - started);
    if (left < 3_000) break;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(Math.min(12_000, left)),
      });
    } catch {
      console.warn(`[gemini] ${m} → timed out`);
      res = null;
      continue;
    }
    if (res.ok) { lastGood = m; break; }
    console.warn(`[gemini] ${m} → HTTP ${res.status}`);
    if (!RETRYABLE.has(res.status)) break;
  }
  if (!res?.ok && res?.status !== 400 && res?.status !== 403) downUntil = Date.now() + 60_000;
  if (!res?.ok) {
    const detail = await res?.text().catch(() => "") ?? "";
    const msg = /API key not valid|API_KEY_INVALID/.test(detail) ? "The Gemini API key was rejected."
      : res?.status === 429 ? "The AI service is rate-limited right now — try again in a minute."
      : !res || res.status === 503 ? "The AI service is busy right now — try again in a minute."
      : `The AI service returned ${res?.status}.`;
    throw new AiError(msg);
  }
  const data = (await res.json()) as { candidates?: { content?: Content; finishReason?: string }[] };
  const content = data.candidates?.[0]?.content;
  if (!content?.parts?.length) throw new AiError("The AI returned an empty answer.");
  return { role: "model", parts: content.parts };
}

export const textOf = (c: Content) =>
  c.parts.map((p) => ("text" in p && !p.thought ? p.text : "")).join("").trim();

export async function generateJson<T>(opts: Parameters<typeof generate>[0] & { json: Record<string, unknown> }): Promise<T> {
  const out = textOf(await generate(opts));
  try { return JSON.parse(out) as T; } catch { throw new AiError("The AI answer was not valid JSON."); }
}
