/**
 * Fill any MISSING reveal posters from Pollinations.ai (free, no key, no quota —
 * FLUX HF ZeroGPU quota is spent). Same evocative cinematic prompts. Skips slugs
 * that already have a poster (keeps the good FLUX ones). 16:9 → public/quiz/posters.
 * Run: npx tsx scripts/fill-posters.ts
 */
import { FILMS } from "@/data/films";
import { spawnSync } from "node:child_process";
import { mkdir, writeFile, access, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const OUT = path.join(process.cwd(), "public/quiz/posters");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const PROMPT: Record<string, string> = {
  "2001-a-space-odyssey": "vast cinematic film still, a lone white-spacesuited astronaut facing a towering black monolith on a barren grey moonscape, distant stars, cold sterile retro-futuristic sci-fi, dramatic lighting",
  "apocalypse-now": "cinematic film still, silhouettes of military helicopters over a burning tropical jungle river at sunset, thick orange smoke, epic war drama, dramatic backlight",
  "a-clockwork-orange": "cinematic film still, surreal brutalist dystopian cityscape at dusk, stark concrete, eerie neon, unsettling retro-future 1970s mood, bold graphic composition",
  "the-sting": "cinematic film still, 1930s con men in sharp pinstripe suits and fedoras under warm speakeasy lights, ragtime era, sepia, playful noir",
  "ordinary-people": "cinematic film still, a quiet melancholic suburban autumn street at golden hour, bare trees, a lone figure walking away, muted emotional drama",
  "the-shawshank-redemption": "cinematic film still, a man standing with arms raised in heavy rain at night before towering prison walls, dramatic floodlights, freedom and hope",
  "amadeus": "cinematic film still, an opulent 18th-century baroque concert hall, a flamboyant composer at a harpsichord by candlelight, gilded rococo, dramatic",
  "fantasia": "cinematic film still, swirling abstract magical musical colors and stars over a moonlit fantasy dreamscape, whimsical orchestral, vibrant",
};

async function one(slug: string): Promise<string> {
  const dest = path.join(OUT, `${slug}.jpg`);
  try { await access(dest); return `${slug} (skip — exists)`; } catch { /* fetch */ }
  const prompt = PROMPT[slug] ?? "cinematic film still, dramatic";
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1280&height=720&nologo=true&model=flux&seed=${slug.length * 13}`;
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(150_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 8 * 1024) throw new Error("too small");
      const tmp = path.join(tmpdir(), `poll_${slug}.img`);
      await writeFile(tmp, buf);
      const r = spawnSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", tmp, "-q:v", "3", dest], { encoding: "utf8" });
      await rm(tmp, { force: true });
      if (r.status !== 0) throw new Error(`convert: ${r.stderr?.slice(0, 120)}`);
      return `${slug}${attempt > 1 ? ` (try ${attempt})` : ""}`;
    } catch (e) {
      lastErr = e;
      if (attempt < 3) await sleep(8_000);
    }
  }
  throw lastErr;
}

async function main() {
  await mkdir(OUT, { recursive: true });
  console.log(`[fill-posters] filling missing posters via Pollinations...`);
  let ok = 0;
  for (const film of FILMS) {
    try { console.log(`  OK  ${await one(film.slug)}`); ok++; }
    catch (e) { console.log(`  FAIL ${film.slug}: ${e instanceof Error ? e.message : e}`); }
  }
  console.log(`[fill-posters] posters present: ${ok}/${FILMS.length}`);
}

main().catch((e) => { console.error("FILL-POSTERS FAILED:", e); process.exit(1); });
