import type { Metadata } from "next";
import { PageHeader } from "@/components/app-shell/page-header";
import { CopilotChat } from "@/features/copilot/copilot-chat";
import { aiConfigured } from "@/lib/ai/gemini";

export const metadata: Metadata = { title: "Copilot" };

export default function Page() {
  return (
    <>
      <PageHeader title="Ask FoodTrace" crumbs={[{ label: "Copilot" }]}
                  description="Natural-language questions in English or Hindi, typed or spoken. The AI can only call read-only database tools, and only sees what your role is allowed to see." />
      <CopilotChat aiReady={aiConfigured()} />
    </>
  );
}
