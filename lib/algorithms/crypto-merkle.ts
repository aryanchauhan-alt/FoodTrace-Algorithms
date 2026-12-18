/**
 * Unit IV (Number-Theoretic Algorithms: Extended GCD, Modular Arithmetic,
 * Chinese Remainder Theorem, RSA Cryptosystem) + Beyond-Syllabus Merkle Tree Provenance.
 *
 * Pure TypeScript + native BigInt implementation (no external crypto libraries).
 * Works identically on server and browser for interactive verification & tamper demos.
 */

/* ------------------------- Pure SHA-256 (FIPS 180-4) ------------------------- */

const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

export function sha256Hex(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const bitLen = bytes.length * 8;
  const padLen = ((bytes.length + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(padLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(padLen - 4, bitLen >>> 0, false);

  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);

  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K256[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H, (x) => x.toString(16).padStart(8, "0")).join("");
}

/* ------------------------- BigInt Number Theory (Unit IV) ------------------------- */

const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const SMALL_PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37].map((x) => BigInt(x));
const MR_BASES = [2, 3, 5, 7, 11, 13, 17, 19, 23].map((x) => BigInt(x));

export function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  if (mod === ONE) return ZERO;
  let result = ONE;
  let b = ((base % mod) + mod) % mod;
  let e = exp;
  while (e > ZERO) {
    if (e & ONE) result = (result * b) % mod;
    e >>= ONE;
    b = (b * b) % mod;
  }
  return result;
}

/** Extended Euclidean Algorithm: returns { g, x, y } such that a*x + b*y = g = gcd(a, b). */
export function extendedGcd(a: bigint, b: bigint): { g: bigint; x: bigint; y: bigint } {
  let oldR = a, r = b;
  let oldS = ONE, s = ZERO;
  let oldT = ZERO, t = ONE;
  while (r !== ZERO) {
    const q = oldR / r;
    [oldR, r] = [r, oldR - q * r];
    [oldS, s] = [s, oldS - q * s];
    [oldT, t] = [t, oldT - q * t];
  }
  return { g: oldR, x: oldS, y: oldT };
}

export function modInverse(a: bigint, m: bigint): bigint {
  const { g, x } = extendedGcd(((a % m) + m) % m, m);
  if (g !== ONE) throw new Error("Modular inverse does not exist");
  return ((x % m) + m) % m;
}

/** Miller-Rabin probabilistic primality test. */
export function isProbablePrime(n: bigint): boolean {
  if (n < TWO) return false;
  for (const p of SMALL_PRIMES) {
    if (n === p) return true;
    if (n % p === ZERO) return false;
  }
  let d = n - ONE;
  let r = 0;
  while ((d & ONE) === ZERO) {
    d >>= ONE;
    r++;
  }
  for (const a of MR_BASES) {
    if (a >= n) continue;
    let x = modPow(a, d, n);
    if (x === ONE || x === n - ONE) continue;
    let composite = true;
    for (let i = 1; i < r; i++) {
      x = (x * x) % n;
      if (x === n - ONE) {
        composite = false;
        break;
      }
    }
    if (composite) return false;
  }
  return true;
}

/** Deterministic seeded PRNG (SplitMix64-style) so passport keys are reproducible from a seed. */
function nextPrimeFromSeed(seedHex: string, bits: number): bigint {
  const half = Math.max(32, bits);
  let x = BigInt("0x" + sha256Hex(seedHex).slice(0, Math.ceil(half / 4)));
  const mask = (ONE << BigInt(half - 1)) | ONE;
  x |= mask;
  const maxMask = (ONE << BigInt(half)) - ONE;
  x &= maxMask;
  while (!isProbablePrime(x)) x += TWO;
  return x;
}

export type RsaCrtKeys = {
  bitLength: number;
  p: string;
  q: string;
  n: string;
  phi: string;
  e: string;
  d: string;
  dp: string;
  dq: string;
  qInv: string;
};

export function generateRsaCrtKeys(seed = "foodtrace-authority-2026", primeBits = 128): RsaCrtKeys {
  const p = nextPrimeFromSeed(`${seed}:p:${primeBits}`, primeBits);
  let q = nextPrimeFromSeed(`${seed}:q:${primeBits}`, primeBits);
  while (q === p) q = nextPrimeFromSeed(`${seed}:q2:${primeBits}`, primeBits);

  const n = p * q;
  const phi = (p - ONE) * (q - ONE);
  const e = BigInt(65537);
  const d = modInverse(e, phi);
  const dp = d % (p - ONE);
  const dq = d % (q - ONE);
  const qInv = modInverse(q, p);

  return {
    bitLength: primeBits * 2,
    p: p.toString(16),
    q: q.toString(16),
    n: n.toString(16),
    phi: phi.toString(16),
    e: e.toString(10),
    d: d.toString(16),
    dp: dp.toString(16),
    dq: dq.toString(16),
    qInv: qInv.toString(16),
  };
}

/**
 * Chinese Remainder Theorem (CRT) RSA signing:
 * Computes s_p = m^dp mod p, s_q = m^dq mod q, then recombines via Garner's formula:
 * h = qInv * (s_p - s_q) mod p, s = s_q + h * q.
 * ~4x faster than direct m^d mod n because exponents and moduli are halved.
 */
export function signHashWithCrt(hashHex: string, keys: RsaCrtKeys): {
  signatureHex: string;
  crtMs: number;
  standardMs: number;
  crtMatchesStandard: boolean;
} {
  const n = BigInt("0x" + keys.n);
  const p = BigInt("0x" + keys.p);
  const q = BigInt("0x" + keys.q);
  const d = BigInt("0x" + keys.d);
  const dp = BigInt("0x" + keys.dp);
  const dq = BigInt("0x" + keys.dq);
  const qInv = BigInt("0x" + keys.qInv);
  const m = BigInt("0x" + hashHex) % n;

  // Benchmark CRT vs Standard over multiple iterations for stable sub-ms precision
  const ITERS = 20;
  const t0 = performance.now();
  let sCrt = ZERO;
  for (let i = 0; i < ITERS; i++) {
    const sp = modPow(m, dp, p);
    const sq = modPow(m, dq, q);
    const h = (qInv * ((sp - sq + p) % p)) % p;
    sCrt = sq + h * q;
  }
  const crtMs = Math.round(((performance.now() - t0) / ITERS) * 1000) / 1000;

  const t1 = performance.now();
  let sStd = ZERO;
  for (let i = 0; i < ITERS; i++) {
    sStd = modPow(m, d, n);
  }
  const standardMs = Math.round(((performance.now() - t1) / ITERS) * 1000) / 1000;

  return {
    signatureHex: sCrt.toString(16),
    crtMs,
    standardMs,
    crtMatchesStandard: sCrt === sStd,
  };
}

export function verifyRsaSignature(hashHex: string, signatureHex: string, keys: Pick<RsaCrtKeys, "e" | "n">): boolean {
  try {
    const n = BigInt("0x" + keys.n);
    const e = BigInt(keys.e);
    const sig = BigInt("0x" + signatureHex);
    const expected = BigInt("0x" + hashHex) % n;
    return modPow(sig, e, n) === expected;
  } catch {
    return false;
  }
}

/* ------------------------- Merkle Tree Provenance ------------------------- */

export type MerkleLeaf = { label: string; value: string; hash: string };
export type MerkleLevel = { level: number; nodes: { hash: string; left?: string; right?: string; label?: string }[] };
export type MerkleProofStep = { position: "left" | "right"; siblingHash: string; level: number };

export type MerklePassport = {
  root: string;
  leaves: MerkleLeaf[];
  levels: MerkleLevel[];
  signatureHex: string;
  verified: boolean;
  crtMs: number;
  standardMs: number;
  keys: RsaCrtKeys;
  sampleProof: { leafIndex: number; leafLabel: string; steps: MerkleProofStep[] };
};

export function buildMerklePassport(
  claims: { label: string; value: string }[],
  primeBits = 128,
  tamperLeafIndex?: number,
  tamperValue?: string,
): MerklePassport {
  const keys = generateRsaCrtKeys("foodtrace-authority-2026", primeBits);
  const originalLeaves: MerkleLeaf[] = claims.map((c) => ({
    label: c.label,
    value: c.value,
    hash: sha256Hex(`${c.label}:${c.value}`),
  }));

  const buildTree = (leaves: MerkleLeaf[]) => {
    const levels: MerkleLevel[] = [{ level: 0, nodes: leaves.map((l) => ({ hash: l.hash, label: l.label })) }];
    let cur = levels[0].nodes;
    let lvl = 1;
    while (cur.length > 1) {
      const next: MerkleLevel["nodes"] = [];
      for (let i = 0; i < cur.length; i += 2) {
        const left = cur[i];
        const right = cur[i + 1] ?? cur[i];
        next.push({ hash: sha256Hex(left.hash + right.hash), left: left.hash, right: right.hash });
      }
      levels.push({ level: lvl++, nodes: next });
      cur = next;
    }
    return { root: cur[0]?.hash ?? sha256Hex("empty"), levels };
  };

  // Sign the authentic tree
  const auth = buildTree(originalLeaves);
  const signed = signHashWithCrt(auth.root, keys);

  // If tampering is requested, recompute the Merkle tree with the altered leaf while keeping the original signature
  const displayLeaves = originalLeaves.map((l, idx) =>
    tamperLeafIndex === idx && tamperValue !== undefined
      ? { label: l.label, value: tamperValue, hash: sha256Hex(`${l.label}:${tamperValue}`) }
      : l,
  );
  const displayTree = tamperLeafIndex !== undefined ? buildTree(displayLeaves) : auth;
  const verified = verifyRsaSignature(displayTree.root, signed.signatureHex, keys);

  // Build O(log n) inclusion proof for leaf 0 (or tampered leaf)
  const targetIdx = tamperLeafIndex ?? 0;
  let idx = targetIdx;
  const steps: MerkleProofStep[] = [];
  for (let l = 0; l < displayTree.levels.length - 1; l++) {
    const row = displayTree.levels[l].nodes;
    const isRight = idx % 2 === 1;
    const siblingIdx = isRight ? idx - 1 : Math.min(idx + 1, row.length - 1);
    steps.push({ position: isRight ? "left" : "right", siblingHash: row[siblingIdx].hash, level: l });
    idx = Math.floor(idx / 2);
  }

  return {
    root: displayTree.root,
    leaves: displayLeaves,
    levels: displayTree.levels,
    signatureHex: signed.signatureHex,
    verified,
    crtMs: signed.crtMs,
    standardMs: signed.standardMs,
    keys,
    sampleProof: {
      leafIndex: targetIdx,
      leafLabel: displayLeaves[targetIdx]?.label ?? "",
      steps,
    },
  };
}

export function verifyMerkleInclusion(leafHash: string, steps: MerkleProofStep[], expectedRoot: string): boolean {
  let acc = leafHash;
  for (const s of steps) {
    acc = s.position === "left" ? sha256Hex(s.siblingHash + acc) : sha256Hex(acc + s.siblingHash);
  }
  return acc === expectedRoot;
}
