/**
 * Source GOOD, recognizable PUBLIC-DOMAIN recordings for the PD-classical-in-film
 * quiz → public/quiz/music/<slug>.mp3. These pieces ARE the real soundtrack of
 * the chosen films. Prefers the CC0 Musopen collection (studio-grade) and rejects
 * covers / MIDI / synth / chiptune so the clip is a proper orchestral recording.
 * Strict filename-`match` avoids the wrong piece. Run: npx tsx scripts/source-pd-music.ts
 */
import { FILMS, type Film } from "@/data/films";
import { mkdir, writeFile, access } from "node:fs/promises";
import path from "node:path";

const OUT = path.join(process.cwd(), "public/quiz/music");
const BAD = /(midi|synth|chiptune|8.?bit|cover|karaoke|ringtone|remix|loop|macleod|piano roll|nintendo|game)/i;

async function search(q: string): Promise<string[]> {
  const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&rows=20&sort[]=downloads+desc&output=json`;
  const r = await fetch(url);
  if (!r.ok) return [];
  const j = (await r.json()) as { response?: { docs?: { identifier?: string }[] } };
  return (j.response?.docs ?? []).map((d) => d.identifier).filter((x): x is string => Boolean(x));
}

/** Musopen-collection results first (studio CC0), then a general search; deduped, BAD filtered. */
async function identifiers(film: Film): Promise<string[]> {
  const musopen = await search(`collection:(musopen) AND (${film.query}) AND mediatype:audio`);
  const general = await search(`(${film.query}) AND mediatype:audio`);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of [...musopen, ...general]) {
    if (seen.has(id) || BAD.test(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

async function pickMp3(identifier: string, match: string): Promise<string | undefined> {
  const r = await fetch(`https://archive.org/metadata/${identifier}`);
  if (!r.ok) return undefined;
  const j = (await r.json()) as { files?: { name: string }[] };
  const mp3s = (j.files ?? []).filter((f) => /\.mp3$/i.test(f.name) && !BAD.test(f.name));
  return mp3s.find((f) => f.name.toLowerCase().includes(match))?.name;
}

async function one(film: Film): Promise<string> {
  const match = film.match.toLowerCase();
  const ids = await identifiers(film);
  for (const id of ids.slice(0, 14)) {
    const name = await pickMp3(id, match);
    if (!name) continue;
    const dl = `https://archive.org/download/${id}/${name.split("/").map(encodeURIComponent).join("/")}`;
    const res = await fetch(dl);
    if (!res.ok) continue;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 200 * 1024 || buf.length > 45 * 1024 * 1024) continue;
    await writeFile(path.join(OUT, `${film.slug}.mp3`), buf);
    return `${film.slug} <- ${id}/${name} (${Math.round(buf.length / 1024)}KB)`;
  }
  throw new Error(`no good recording for "${film.query}"`);
}

async function main() {
  await mkdir(OUT, { recursive: true });
  console.log(`[pd-music] sourcing ${FILMS.length} good PD recordings (Musopen-preferred)...`);
  let ok = 0;
  for (const film of FILMS) {
    try { console.log(`  OK  ${await one(film)}`); ok++; }
    catch (e) { console.log(`  FAIL ${film.slug}: ${e instanceof Error ? e.message : e}`); }
  }
  console.log(`[pd-music] done: ${ok}/${FILMS.length}`);
  if (ok === 0) process.exit(1);
}

main().catch((e) => { console.error("SOURCE-PD-MUSIC FAILED:", e); process.exit(1); });
