/**
 * Find a more RECOGNIZABLE 9s window in each PD recording by locating the most
 * energetic (loudest sustained) section — for these big film-classical pieces the
 * iconic moment is the loud theme (Zarathustra blast, Valkyries brass, William
 * Tell gallop, Canon's full texture). Prints slug -> clipStartSec to paste into
 * src/data/films.ts. Uses local ffmpeg. Run: npx tsx scripts/find-offsets.ts
 */
import { FILMS } from "@/data/films";
import { spawnSync } from "node:child_process";
import path from "node:path";

const DIR = path.join(process.cwd(), "public/quiz/music");
const WIN = 9; // seconds

function offsetFor(slug: string): number {
  const inp = path.join(DIR, `${slug}.mp3`);
  // ametadata 'print' goes to stderr — avoids the Windows `file=C:\...` colon
  // breaking the filtergraph parse.
  const res = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-nostats", "-i", inp, "-af",
      "aresample=44100,astats=metadata=1:reset=44100,ametadata=print:key=lavfi.astats.Overall.RMS_level",
      "-f", "null", "-"],
    { encoding: "utf8", maxBuffer: 128 * 1024 * 1024 },
  );
  const txt = res.stderr || "";

  const rms: number[] = [];
  let curT = -1;
  for (const ln of txt.split(/\r?\n/)) {
    const tm = ln.match(/pts_time:([0-9.]+)/);
    if (tm) { curT = Math.floor(parseFloat(tm[1])); continue; }
    const rm = ln.match(/RMS_level=(-?[0-9.]+|-?inf|nan)/i);
    if (rm && curT >= 0) {
      const v = /inf|nan/i.test(rm[1]) ? -120 : parseFloat(rm[1]);
      rms[curT] = v;
    }
  }
  if (rms.length <= WIN) return 0;
  let best = 0, bestVal = -1e9;
  for (let i = 0; i + WIN <= rms.length; i++) {
    let s = 0, c = 0;
    for (let j = i; j < i + WIN; j++) if (rms[j] !== undefined) { s += rms[j]; c++; }
    const m = c ? s / c : -1e9;
    if (m > bestVal) { bestVal = m; best = i; }
  }
  // Start ~1s before the peak window so the build-in plays.
  return Math.max(0, best - 1);
}

function main() {
  console.log("[offsets] analyzing loudest 9s window per clip...\n");
  for (const film of FILMS) {
    const off = offsetFor(film.slug);
    console.log(`  ${film.slug.padEnd(28)} clipStartSec: ${off}   (${film.piece})`);
  }
}

main();
