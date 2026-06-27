/**
 * Generate cinematic 16:9 reveal images per film via the FREE FLUX.1-schnell HF
 * Space → public/quiz/posters/<slug>.jpg. Legal AI scenes that EVOKE each film's
 * vibe (real movie posters are copyrighted, like the studio music). Sequential +
 * skip-existing + retry for the free ZeroGPU quota. Run: npx tsx scripts/generate-posters.ts
 */
import { bootstrapSecrets } from "@/lib/bootstrap";
import { hydrateEnv } from "@/lib/vault";
import { generateFluxHf } from "@/lib/fluxHf";
import { FILMS } from "@/data/films";
import { spawnSync } from "node:child_process";
import { mkdir, writeFile, access, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const OUT = path.join(process.cwd(), "public/quiz/posters");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Evocative, ORIGINAL cinematic scenes — NOT the real posters / copyrighted characters.
const PROMPT: Record<string, string> = {
  "2001-a-space-odyssey": "vast cinematic film still, a lone white-spacesuited astronaut facing a towering black monolith on a barren grey moonscape, distant stars, cold sterile retro-futuristic sci-fi, wide angle, dramatic lighting, 16:9",
  "apocalypse-now": "cinematic film still, silhouettes of military helicopters over a burning tropical jungle river at sunset, thick orange smoke, epic war drama, dramatic backlight, 16:9",
  "a-clockwork-orange": "cinematic film still, surreal brutalist dystopian cityscape at dusk, stark concrete, eerie neon, unsettling retro-future 1970s mood, bold graphic composition, 16:9",
  "the-sting": "cinematic film still, 1930s con men in sharp pinstripe suits and fedoras under warm speakeasy lights, ragtime era, sepia, playful noir, 16:9",
  "ordinary-people": "cinematic film still, a quiet melancholic suburban autumn street at golden hour, bare trees, a lone figure walking away, muted emotional drama, 16:9",
  "the-shawshank-redemption": "cinematic film still, a man standing with arms raised in heavy rain at night before towering prison walls, dramatic floodlights, freedom and hope, 16:9",
  "amadeus": "cinematic film still, an opulent 18th-century baroque concert hall, a flamboyant composer at a harpsichord by candlelight, gilded rococo, dramatic, 16:9",
  "fantasia": "cinematic film still, swirling abstract magical musical colors and stars over a moonlit fantasy dreamscape, whimsical orchestral, vibrant, 16:9",
};

async function toJpg(srcUrl: string, dest: string): Promise<void> {
  const res = await fetch(srcUrl);
  if (!res.ok) throw new Error(`download HTTP ${res.status}`);
  const tmp = path.join(tmpdir(), `poster_${Date.now()}_${Math.floor(performance.now())}.img`);
  await writeFile(tmp, Buffer.from(await res.arrayBuffer()));
  const r = spawnSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", tmp, "-q:v", "3", dest], { encoding: "utf8" });
  await rm(tmp, { force: true });
  if (r.status !== 0) throw new Error(`ffmpeg convert failed: ${r.stderr?.slice(0, 160)}`);
}

async function one(slug: string): Promise<string> {
  const dest = path.join(OUT, `${slug}.jpg`);
  try { await access(dest); return `${slug} (skip — exists)`; } catch { /* gen */ }
  const prompt = PROMPT[slug] ?? "cinematic film still, dramatic 16:9";
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const { url } = await generateFluxHf({ prompt, width: 1280, height: 720, timeoutMs: 180_000 });
      await toJpg(url, dest);
      return `${slug}${attempt > 1 ? ` (try ${attempt})` : ""}`;
    } catch (e) {
      lastErr = e;
      if (attempt < 3) await sleep(30_000);
    }
  }
  throw lastErr;
}

async function main() {
  await bootstrapSecrets((m) => console.log(`[boot] ${m}`));
  await hydrateEnv("hf").catch(() => []);
  await mkdir(OUT, { recursive: true });
  console.log(`[posters] generating ${FILMS.length} via free FLUX Space...`);
  let ok = 0;
  for (const film of FILMS) {
    try { console.log(`  OK  ${await one(film.slug)}`); ok++; }
    catch (e) { console.log(`  FAIL ${film.slug}: ${e instanceof Error ? e.message : e}`); }
    await sleep(8_000);
  }
  console.log(`[posters] done: ${ok}/${FILMS.length}`);
  if (ok === 0) process.exit(1);
}

main().catch((e) => { console.error("GENERATE-POSTERS FAILED:", e); process.exit(1); });
