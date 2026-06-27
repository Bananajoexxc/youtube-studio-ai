/**
 * One-time generator for src/data/countries.ts — the deterministic flag-quiz
 * dataset. Pulls authoritative ISO/name/population from REST Countries, filters
 * to the standard 195 (193 UN members + Vatican + Palestine), dedupes by ISO,
 * and assigns a STATIC CURATED difficulty (curated EASY/IMPOSSIBLE anchor sets;
 * the middle split MEDIUM/HARD by population). Output is a committed static file
 * — the heuristic only runs here, at authoring time. Hand-edit the result freely.
 *
 * Run: npx tsx scripts/build-countries.ts
 */
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

// Curated recognizability anchors (cca2). EASY = globally iconic flags;
// IMPOSSIBLE = obscure / easily-confused. Everything else is population-banded.
const EASY = new Set([
  "US","GB","CA","FR","DE","IT","JP","CN","BR","IN","RU","ES","MX","AR","AU","NZ",
  "ZA","KR","NL","SE","NO","DK","FI","CH","IE","PT","GR","BE","AT","PL","TR","EG",
  "SA","IL","TH","VN","SG","JM","CU","CL","CO","PE","UA","NG","PK","ID","PH","MY","KE",
]);
const IMPOSSIBLE = new Set([
  "BN","BT","MV","TJ","TM","KG","MR","DJ","ER","SS","LS","SZ","BI","CF","TD","GW",
  "ST","KM","VU","NR","KI","TV","FM","MH","PW","WS","TO","SB","GD","VC","LC","KN",
  "AG","DM","BB","BZ","SR","GY","TL","GQ","GA","CG","AO","MZ","MW","NE",
]);

// Standard "195": UN members + these two observer states (both in the reference).
const EXTRA_OBSERVERS = new Set(["VA", "PS"]);

// A few friendlier display names than REST Countries' common name.
const NAME_OVERRIDES: Record<string, string> = {
  GB: "United Kingdom",
  US: "United States",
  RU: "Russia",
  KR: "South Korea",
  KP: "North Korea",
  CZ: "Czech Republic",
  CD: "DR Congo",
  CG: "Congo",
  VA: "Vatican",
  PS: "Palestine",
  SY: "Syria",
  LA: "Laos",
  BN: "Brunei",
  TL: "East Timor",
  CI: "Ivory Coast",
  SZ: "Eswatini",
  MK: "North Macedonia",
  TZ: "Tanzania",
  BO: "Bolivia",
  VE: "Venezuela",
  MD: "Moldova",
};

type Difficulty = "EASY" | "MEDIUM" | "HARD" | "IMPOSSIBLE";
interface RawCountry { cca2: string; name: { common: string }; population: number; unMember: boolean }

async function main() {
  // mledoze/countries — authoritative static dataset (ODbL; country facts).
  const res = await fetch(
    "https://raw.githubusercontent.com/mledoze/countries/master/countries.json",
  );
  if (!res.ok) throw new Error(`mledoze countries HTTP ${res.status}`);
  const all = (await res.json()) as RawCountry[];
  if (!Array.isArray(all)) throw new Error("countries.json: expected an array");

  // Population (mledoze omits it) — join by normalized name from samayo/country-json.
  const popRes = await fetch(
    "https://raw.githubusercontent.com/samayo/country-json/master/src/country-by-population.json",
  );
  const popList = popRes.ok
    ? ((await popRes.json()) as { country: string; population: number }[])
    : [];
  const norm = (s: string) =>
    s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]/g, "");
  const POP_ALIASES: Record<string, string> = {
    unitedstatesofamerica: "unitedstates",
    czechia: "czechrepublic",
    drcongo: "democraticrepublicofthecongo",
    congo: "republicofthecongo",
    eswatini: "swaziland",
    ivorycoast: "cotedivoire",
    easttimor: "timorleste",
    palestine: "palestinianterritory",
    vatican: "vaticancity",
  };
  const popByName = new Map<string, number>();
  for (const p of popList) if (p?.country) popByName.set(norm(p.country), p.population ?? 0);
  const popOf = (name: string): number => {
    const n = norm(name);
    return popByName.get(n) ?? popByName.get(POP_ALIASES[n] ?? "") ?? 0;
  };
  const popForRow = (c: RawCountry) => popOf(NAME_OVERRIDES[c.cca2] ?? c.name.common);

  const picked = all.filter(
    (c) => c.cca2 && (c.unMember || EXTRA_OBSERVERS.has(c.cca2)),
  );
  // Dedupe by ISO (structurally prevents the reference's Armenia/Austria dupes).
  const byIso = new Map<string, RawCountry>();
  for (const c of picked) if (!byIso.has(c.cca2)) byIso.set(c.cca2, c);
  const rows = [...byIso.values()];

  // Population-band the middle (neither EASY nor IMPOSSIBLE).
  const middle = rows
    .filter((c) => !EASY.has(c.cca2) && !IMPOSSIBLE.has(c.cca2))
    .sort((a, b) => popForRow(b) - popForRow(a));
  const half = Math.ceil(middle.length / 2);
  const MEDIUM = new Set(middle.slice(0, half).map((c) => c.cca2));

  function tier(iso: string): Difficulty {
    if (EASY.has(iso)) return "EASY";
    if (IMPOSSIBLE.has(iso)) return "IMPOSSIBLE";
    return MEDIUM.has(iso) ? "MEDIUM" : "HARD";
  }

  const order: Difficulty[] = ["EASY", "MEDIUM", "HARD", "IMPOSSIBLE"];
  const data = rows
    .map((c) => ({
      iso: c.cca2,
      name: NAME_OVERRIDES[c.cca2] ?? c.name.common,
      population: popForRow(c),
      difficulty: tier(c.cca2),
      flagAsset: `flags/${c.cca2.toLowerCase()}.png`,
    }))
    .sort(
      (a, b) =>
        order.indexOf(a.difficulty) - order.indexOf(b.difficulty) ||
        b.population - a.population,
    );

  const counts = order.map(
    (t) => `${t}: ${data.filter((d) => d.difficulty === t).length}`,
  );
  console.log(`Total: ${data.length} | ${counts.join(" | ")}`);

  const header = `/**
 * Flag-quiz dataset — GENERATED by scripts/build-countries.ts, then curated.
 * Standard 195 (193 UN members + Vatican + Palestine), deduped by ISO.
 * difficulty is a STATIC curated tier; edit freely. Do not re-run blindly —
 * it will overwrite hand-tuning.
 */
export type Difficulty = "EASY" | "MEDIUM" | "HARD" | "IMPOSSIBLE";
export interface Country {
  iso: string;
  name: string;
  population: number;
  difficulty: Difficulty;
  /** Path under src/assets/quiz/ (baked into the Trigger image). */
  flagAsset: string;
}

export const COUNTRIES: Country[] = ${JSON.stringify(data, null, 2)};
`;

  const out = path.join(process.cwd(), "src/data/countries.ts");
  await mkdir(path.dirname(out), { recursive: true });
  await writeFile(out, header, "utf8");
  console.log(`Wrote ${out}`);
}

main().catch((e) => {
  console.error("BUILD-COUNTRIES FAILED:", e);
  process.exit(1);
});
