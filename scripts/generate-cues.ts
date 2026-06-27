/**
 * Generate royalty-free cinematic CUES for the music-quiz test via Suno, saved to
 * public/quiz/music/<slug>.mp3 (baked into the Trigger image). These are ORIGINAL
 * mood cues (not the real copyrighted themes) — a format demo. The render's
 * <Audio> clips each to the 9s think window. Run: npx tsx scripts/generate-cues.ts
 */
import { bootstrapSecrets } from "@/lib/bootstrap";
import { hydrateEnv } from "@/lib/vault";
import { generateAceMusicHf } from "@/lib/aceMusicHf";
import { FILMS } from "@/data/films";
import { mkdir, writeFile, access } from "node:fs/promises";
import path from "node:path";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const N = 7; // first N films → ~2-min test
const STYLE: Record<string, string> = {
  "star-wars": "epic triumphant orchestral space-adventure fanfare, bold brass, heroic, original cinematic score, instrumental",
  "jurassic-park": "majestic awe-filled orchestral theme, soaring strings, wonder and discovery, grand, original, instrumental",
  "pirates-of-the-caribbean": "swashbuckling adventurous orchestral, driving strings and percussion, high-seas energy, original, instrumental",
  "harry-potter": "whimsical magical orchestral, celesta and strings, mysterious wonder, original fantasy score, instrumental",
  "the-lord-of-the-rings": "sweeping epic fantasy orchestral, choir and french horns, noble and adventurous, original, instrumental",
  "inception": "tense brooding modern cinematic, huge low brass hits, slow building dread, original film score, instrumental",
  "interstellar": "ethereal cosmic orchestral with pulsing organ, awe and isolation, ambient cinematic, original, instrumental",
};

const OUT = path.join(process.cwd(), "public/quiz/music");

async function one(slug: string): Promise<string> {
  const dest = path.join(OUT, `${slug}.mp3`);
  try {
    await access(dest);
    return `${slug} (skip — exists)`;
  } catch {
    /* generate */
  }
  const prompt = STYLE[slug] ?? "original cinematic orchestral film score, instrumental";
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const r = await generateAceMusicHf({ prompt, durationSec: 14, timeoutMs: 300_000 });
      const res = await fetch(r.url);
      if (!res.ok) throw new Error(`download HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      await writeFile(dest, buf);
      return `${slug} (${Math.round(buf.length / 1024)}KB${attempt > 1 ? `, try ${attempt}` : ""})`;
    } catch (e) {
      lastErr = e;
      if (attempt < 3) await sleep(40_000); // ZeroGPU cooldown
    }
  }
  throw lastErr;
}

async function main() {
  await bootstrapSecrets((m) => console.log(`[boot] ${m}`));
  await hydrateEnv("hf").catch(() => []);
  console.log(`[cues] HF token: ${process.env.HF_API_KEY ? "present" : "MISSING"}`);
  await mkdir(OUT, { recursive: true });
  const films = FILMS.slice(0, N);
  console.log(`[cues] generating ${films.length} cues (sequential, free HF Space)...`);
  let ok = 0;
  for (const fl of films) {
    try {
      console.log(`  OK  ${await one(fl.slug)}`);
      ok++;
    } catch (e) {
      console.log(`  FAIL ${fl.slug}: ${e instanceof Error ? e.message : e}`);
    }
    await sleep(12_000); // space requests to ease the ZeroGPU quota
  }
  console.log(`[cues] done: ${ok}/${films.length}`);
  if (ok === 0) process.exit(1);
}

main().catch((e) => {
  console.error("GENERATE-CUES FAILED:", e);
  process.exit(1);
});
