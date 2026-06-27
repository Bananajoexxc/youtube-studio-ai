/**
 * Vendor flag images into src/assets/quiz/flags (baked into the Trigger image).
 * PNG (not SVG) to avoid headless-Chromium SVG raster quirks. Source: flagcdn
 * (public-domain flag set), keyed by ISO 3166-1 alpha-2. Idempotent: skips files
 * already present. Run: npx tsx scripts/vendor-flags.ts
 */
import { mkdir, writeFile, access } from "node:fs/promises";
import path from "node:path";
import { COUNTRIES } from "@/data/countries";

const OUT = path.join(process.cwd(), "src/assets/quiz/flags");
const CONCURRENCY = 12;

async function exists(p: string): Promise<boolean> {
  try { await access(p); return true; } catch { return false; }
}

async function fetchFlag(iso: string): Promise<"ok" | "skip" | "fail"> {
  const dest = path.join(OUT, `${iso.toLowerCase()}.png`);
  if (await exists(dest)) return "skip";
  try {
    const r = await fetch(`https://flagcdn.com/w1280/${iso.toLowerCase()}.png`);
    if (!r.ok) return "fail";
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 200) return "fail";
    await writeFile(dest, buf);
    return "ok";
  } catch {
    return "fail";
  }
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const isos = COUNTRIES.map((c) => c.iso);
  let ok = 0, skip = 0;
  const failed: string[] = [];
  for (let i = 0; i < isos.length; i += CONCURRENCY) {
    const batch = isos.slice(i, i + CONCURRENCY);
    const res = await Promise.all(batch.map((iso) => fetchFlag(iso)));
    res.forEach((r, j) => {
      if (r === "ok") ok++;
      else if (r === "skip") skip++;
      else failed.push(batch[j]);
    });
  }
  console.log(`flags: ${ok} downloaded, ${skip} skipped, ${failed.length} failed`);
  if (failed.length) console.log("FAILED:", failed.join(", "));
}

main().catch((e) => {
  console.error("VENDOR-FLAGS FAILED:", e);
  process.exit(1);
});
