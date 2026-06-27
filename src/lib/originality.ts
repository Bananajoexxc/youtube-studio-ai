/**
 * Originality / near-duplicate gate — the monetization-safety check against
 * YouTube's 2025 "inauthentic content" policy (templated / near-identical videos
 * across a channel are demonetized). Each video's script is reduced to a compact
 * MinHash FINGERPRINT (64 ints) stored in a per-channel ledger; at QA the new
 * script's fingerprint is compared to the channel's recent uploads and the worst
 * similarity (`scriptDupMax`, 0..1) becomes a deterministic metric the Critic
 * blocks on. MinHash (not exact Jaccard) so the stored signature is tiny and the
 * compare is O(perms) — least glue, no heavy dependency.
 */
import { getObjectBytes, putObject } from "@/lib/storage";

const NUM_PERM = 64;
const SHINGLE_K = 4; // consecutive-word shingles
const SEEDS = Array.from({ length: NUM_PERM }, (_, i) => `mh${i}|`);

/** FNV-1a 32-bit (deterministic, fast, dependency-free). */
function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Normalised consecutive-word shingles — the document's "ngram set". */
export function shingles(text: string, k = SHINGLE_K): Set<string> {
  const words = text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  const out = new Set<string>();
  if (words.length < k) {
    if (words.length) out.add(words.join(" "));
    return out;
  }
  for (let i = 0; i + k <= words.length; i++) out.add(words.slice(i, i + k).join(" "));
  return out;
}

/** MinHash signature of a shingle set — NUM_PERM minima, comparable across runs. */
export function fingerprint(text: string): number[] {
  const sh = shingles(text);
  if (sh.size === 0) return SEEDS.map(() => 0xffffffff);
  return SEEDS.map((seed) => {
    let m = 0xffffffff;
    for (const s of sh) {
      const h = fnv1a(seed + s);
      if (h < m) m = h;
    }
    return m >>> 0;
  });
}

/** Estimated Jaccard similarity (0..1) from two MinHash signatures. */
export function estimateJaccard(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  let same = 0;
  for (let i = 0; i < n; i++) if (a[i] === b[i]) same++;
  return same / n;
}

/** Exact Jaccard on shingle sets — reference/ground-truth for tests. */
export function exactJaccard(a: string, b: string): number {
  const sa = shingles(a), sb = shingles(b);
  if (sa.size === 0 && sb.size === 0) return 1;
  let inter = 0;
  for (const s of sa) if (sb.has(s)) inter++;
  const uni = sa.size + sb.size - inter;
  return uni === 0 ? 0 : inter / uni;
}

/* ----------------------------- fingerprint ledger ----------------------------- */

export interface VideoFingerprint {
  videoId: string;
  title: string;
  at: number;
  sig: number[];
}

function ledgerKey(keyPrefix: string): string {
  return `${keyPrefix}originality/fingerprints.json`;
}

export async function loadFingerprints(keyPrefix: string): Promise<VideoFingerprint[]> {
  try {
    const bytes = await getObjectBytes(ledgerKey(keyPrefix));
    const arr = JSON.parse(Buffer.from(bytes).toString("utf8"));
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

/** Append a video's fingerprint to the channel ledger (keep the last 200). */
export async function appendFingerprint(keyPrefix: string, fp: VideoFingerprint): Promise<void> {
  const all = await loadFingerprints(keyPrefix);
  all.push(fp);
  await putObject(
    ledgerKey(keyPrefix),
    Buffer.from(JSON.stringify(all.slice(-200)), "utf8"),
    { contentType: "application/json" },
  );
}

/**
 * Worst similarity of `text` against the channel's prior fingerprints — the
 * deterministic near-dup signal. ≥ ~0.85 means "templated / near-identical to a
 * past upload" = a monetization risk the Critic should block.
 */
export function scriptDupMax(
  text: string,
  prior: VideoFingerprint[],
): { score: number; closest?: string } {
  const sig = fingerprint(text);
  let best = 0;
  let closest: string | undefined;
  for (const p of prior) {
    const s = estimateJaccard(sig, p.sig);
    if (s > best) {
      best = s;
      closest = p.title;
    }
  }
  return { score: Number(best.toFixed(3)), closest };
}
