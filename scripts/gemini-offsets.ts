/**
 * Find the most RECOGNIZABLE moment in each PD recording by having Gemini LISTEN
 * (energy-peak is wrong when the iconic part is the quiet opening). Downsamples
 * each clip (local ffmpeg) to a small mono mp3, asks Gemini for the iconic start
 * second, prints slug -> clipStartSec to paste into src/data/films.ts.
 * Run: npx tsx scripts/gemini-offsets.ts
 */
import { bootstrapSecrets } from "@/lib/bootstrap";
import { FILMS, type Film } from "@/data/films";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const DIR = path.join(process.cwd(), "public/quiz/music");

function downsample(slug: string): string | undefined {
  const inp = path.join(DIR, `${slug}.mp3`);
  const out = path.join(tmpdir(), `${slug}_lo.mp3`);
  const r = spawnSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", inp, "-ac", "1", "-ar", "22050", "-b:a", "32k", out], { encoding: "utf8" });
  return r.status === 0 ? out : undefined;
}

async function startSec(b64: string, film: Film): Promise<number> {
  const key = process.env.GEMINI_API_KEY as string;
  const body = {
    contents: [{ role: "user", parts: [
      { inlineData: { mimeType: "audio/mpeg", data: b64 } },
      { text: `This audio is "${film.piece}" by ${film.composer} — the music featured in the film "${film.title}". Listen to the WHOLE clip and return ONLY JSON {"startSec": <integer seconds>}: the timestamp to START a 10-second quiz clip so it is MAXIMALLY recognizable AND has LOTS clearly audible. Pick where the MAIN THEME is in full flow — rich texture, strong volume. AVOID quiet intros, sparse pickups, slow build-ups, or near-silence. There must be a lot to hear in the 10 seconds that follow.` },
    ] }],
    generationConfig: { responseMimeType: "application/json", temperature: 0, maxOutputTokens: 200, thinkingConfig: { thinkingBudget: 0 } },
  };
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(120_000),
  });
  const j = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const txt = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  const m = txt.match(/(\d+)/);
  return m ? parseInt(m[1], 10) : 0;
}

async function main() {
  await bootstrapSecrets((m) => console.log(`[boot] ${m}`));
  console.log("[offsets] Gemini listening for the iconic moment...\n");
  for (const film of FILMS) {
    const lo = downsample(film.slug);
    if (!lo) { console.log(`  ${film.slug.padEnd(28)} downsample FAILED → 0`); continue; }
    const b64 = readFileSync(lo).toString("base64");
    let sec = 0;
    try { sec = await startSec(b64, film); } catch (e) { console.log(`  ${film.slug}: ERR ${e instanceof Error ? e.message : e}`); }
    console.log(`  ${film.slug.padEnd(28)} clipStartSec: ${sec}   (${film.piece})`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
