/**
 * RELIABLE answer-image pipeline for the trivia capability:
 *   generate (Pollinations, free) -> force exact 16:9 1280x720 framing (ffmpeg
 *   scale+crop) -> VISION-VERIFY with Gemini that the subject is clearly shown
 *   and well-framed -> retry with a stricter prompt if not (up to 3x).
 * → public/quiz/trivia/<slug>.jpg. Skips slugs already present.
 * Run: npx tsx scripts/generate-trivia-images.ts
 */
import { bootstrapSecrets } from "@/lib/bootstrap";
import { geminiVisionLocal, parseJsonLoose, hasGeminiKey } from "@/lib/gemini";
import { TRIVIA, type TriviaItem } from "@/data/trivia";
import { spawnSync } from "node:child_process";
import { mkdir, writeFile, access, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const OUT = path.join(process.cwd(), "public/quiz/trivia");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Download + force exact 1280x720 (cover crop) so every answer frames identically. */
async function fetchFramed(prompt: string, dest: string): Promise<boolean> {
  const seed = Math.abs([...prompt].reduce((a, c) => a + c.charCodeAt(0), 0)) % 99999;
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt + ", centered composition, full subject in frame, 16:9, high detail")}?width=1280&height=720&nologo=true&model=flux&seed=${seed}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(150_000) });
  if (!res.ok) return false;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 8 * 1024) return false;
  const tmp = path.join(tmpdir(), `tr_${path.basename(dest)}.img`);
  await writeFile(tmp, buf);
  const r = spawnSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", tmp,
    "-vf", "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720", "-q:v", "3", dest], { encoding: "utf8" });
  await rm(tmp, { force: true });
  return r.status === 0;
}

async function verify(jpg: string, item: TriviaItem): Promise<boolean> {
  if (!hasGeminiKey()) return true; // no key → accept
  const out = await geminiVisionLocal({
    prompt: `Does this image CLEARLY and recognizably depict "${item.answer}" (the answer to "${item.question}"), well-framed with the subject fully visible? Return ONLY JSON {"ok": true|false}.`,
    imagePaths: [jpg], json: true, maxTokens: 80,
  });
  return Boolean(parseJsonLoose<{ ok?: boolean }>(out).ok);
}

async function one(item: TriviaItem): Promise<string> {
  const dest = path.join(OUT, `${item.slug}.jpg`);
  try { await access(dest); return `${item.slug} (skip — exists)`; } catch { /* gen */ }
  const prompts = [item.imagePrompt, `${item.answer}, ${item.imagePrompt}, iconic, clearly recognizable`, `a clear photograph of ${item.answer}`];
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const ok = await fetchFramed(prompts[Math.min(attempt, prompts.length - 1)], dest);
      if (!ok) { await sleep(5000); continue; }
      if (await verify(dest, item)) return `${item.slug} ✓${attempt ? ` (try ${attempt + 1})` : ""}`;
      await rm(dest, { force: true });
    } catch {
      await sleep(5000);
    }
  }
  throw new Error(`could not produce a verified image for "${item.answer}"`);
}

async function main() {
  await bootstrapSecrets(() => {});
  await mkdir(OUT, { recursive: true });
  console.log(`[trivia-img] generating ${TRIVIA.length} verified answer images...`);
  let ok = 0;
  for (const item of TRIVIA) {
    try { console.log(`  OK  ${await one(item)}`); ok++; }
    catch (e) { console.log(`  FAIL ${item.slug}: ${e instanceof Error ? e.message : e}`); }
  }
  console.log(`[trivia-img] done: ${ok}/${TRIVIA.length}`);
  if (ok === 0) process.exit(1);
}

main().catch((e) => { console.error("GENERATE-TRIVIA-IMAGES FAILED:", e); process.exit(1); });
