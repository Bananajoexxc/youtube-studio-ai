/**
 * Source the REAL theatrical movie poster for each film from Wikipedia and
 * VISION-VERIFY with Gemini before saving → public/quiz/posters/<slug>.jpg.
 * pageimages hides non-free posters, so we list the article's File: images,
 * score likely posters, fetch their URLs, and vision-verify candidates until one
 * passes (strict). On total fail it throws (keeps any AI fallback).
 * Run: npx tsx scripts/source-posters-wiki.ts
 */
import { bootstrapSecrets } from "@/lib/bootstrap";
import { geminiVisionLocal, parseJsonLoose } from "@/lib/gemini";
import { FILMS, type Film } from "@/data/films";
import { DISNEY_FILMS } from "@/data/disneyFilms";
import { spawnSync } from "node:child_process";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const OUT = path.join(process.cwd(), "public/quiz/posters");
const UA = "YouTubeStudioQuiz/1.0 (daniel.mabro@gmail.com)";
const BAD = /(logo|icon|commons|wikimedia|wiki\.png|symbol|map|flag|star|barnstar|edit|ambox|disambig|sound|\.svg|\.ogg|\.oga|\.webm)/i;

async function wiki(params: Record<string, string>): Promise<any> {
  const url = `https://en.wikipedia.org/w/api.php?${new URLSearchParams({ format: "json", redirects: "1", ...params })}`;
  const r = await fetch(url, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`wiki HTTP ${r.status}`);
  return r.json();
}

function score(name: string, film: Film): number {
  const n = name.toLowerCase();
  if (BAD.test(n)) return -100;
  if (!/\.(jpe?g|png|webp)$/i.test(n)) return -100;
  let s = 0;
  if (n.includes("poster")) s += 4;
  for (const w of film.title.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/)) {
    if (w.length >= 4 && n.includes(w)) s += 2;
  }
  if (film.year && n.includes(String(film.year))) s += 1;
  return s;
}

function ffjpg(src: string, dest: string): boolean {
  return spawnSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", src, "-q:v", "3", dest], { encoding: "utf8" }).status === 0;
}

async function fileUrl(fileTitle: string): Promise<string | undefined> {
  const j = await wiki({ action: "query", prop: "imageinfo", iiprop: "url", titles: fileTitle });
  for (const p of Object.values(j?.query?.pages ?? {}) as any[]) {
    if (p?.imageinfo?.[0]?.url) return p.imageinfo[0].url as string;
  }
  return undefined;
}

async function verify(jpg: string, film: Film): Promise<{ ok: boolean; what?: string }> {
  const out = await geminiVisionLocal({
    prompt: `This image is claimed to be the theatrical movie poster (or key art) for the film "${film.title}" (${film.year}). Return ONLY JSON {"isCorrectFilmPoster": true|false, "what": "<=8 words"}. Be STRICT — must clearly be poster art for THAT specific film.`,
    imagePaths: [jpg], json: true, maxTokens: 200,
  });
  const v = parseJsonLoose<{ isCorrectFilmPoster?: boolean; what?: string }>(out);
  return { ok: Boolean(v.isCorrectFilmPoster), what: v.what };
}

async function one(film: Film): Promise<string> {
  const title = film.wiki ?? film.title;
  const j = await wiki({ action: "query", prop: "images", imlimit: "60", titles: title });
  const imgs: string[] = [];
  for (const p of Object.values(j?.query?.pages ?? {}) as any[]) {
    for (const im of p?.images ?? []) imgs.push(im.title as string);
  }
  const ranked = imgs.map((t) => ({ t, s: score(t, film) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 6);
  if (!ranked.length) throw new Error(`no candidate poster files in "${title}"`);

  for (const { t } of ranked) {
    const url = await fileUrl(t);
    if (!url) continue;
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA } });
      if (!r.ok) continue;
      const rawf = path.join(tmpdir(), `wp_${film.slug}.img`);
      const jpg = path.join(tmpdir(), `wp_${film.slug}.jpg`);
      await writeFile(rawf, Buffer.from(await r.arrayBuffer()));
      const conv = ffjpg(rawf, jpg);
      await rm(rawf, { force: true });
      if (!conv) continue;
      const v = await verify(jpg, film);
      if (v.ok) {
        ffjpg(jpg, path.join(OUT, `${film.slug}.jpg`));
        await rm(jpg, { force: true });
        return `${film.slug} ✓ (${t.replace(/^File:/, "")} — ${v.what})`;
      }
      await rm(jpg, { force: true });
    } catch {
      /* next candidate */
    }
  }
  throw new Error(`no candidate vision-verified for "${title}"`);
}

async function main() {
  await bootstrapSecrets((m) => console.log(`[boot] ${m}`));
  await mkdir(OUT, { recursive: true });
  const films = process.argv[2] === "disney" ? DISNEY_FILMS : FILMS;
  console.log(`[wiki-posters] sourcing + vision-verifying ${films.length} real posters...`);
  let ok = 0;
  for (const film of films) {
    try { console.log(`  OK  ${await one(film)}`); ok++; }
    catch (e) { console.log(`  FAIL ${film.slug}: ${e instanceof Error ? e.message : e}  (keeps fallback)`); }
  }
  console.log(`[wiki-posters] verified real: ${ok}/${FILMS.length}`);
}

main().catch((e) => { console.error("WIKI-POSTERS FAILED:", e); process.exit(1); });
