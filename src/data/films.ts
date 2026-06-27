/**
 * Film dataset for the music ("guess the movie from its soundtrack") capability —
 * PD-CLASSICAL-IN-FILM edition: each film is identified by an iconic piece of
 * PUBLIC-DOMAIN classical music it made famous. Real + recognizable + legal +
 * monetizable (PD composition; pair with a CC0/PD *recording*). All composers are
 * long out of copyright (no Barber/Orff/etc).
 *
 * `query` seeds the archive.org recording search and `match` is a distinctive
 * filename substring the picked recording MUST contain (rejects wrong matches) —
 * see scripts/source-pd-music.ts. `clipStartSec` starts the 9s clip at the iconic
 * moment. Audio → public/quiz/music/<slug>.mp3 (baked into the Trigger image).
 */
export interface Film {
  slug: string;
  /** The FILM — the quiz answer. */
  title: string;
  /** The PD classical work (reference / on-screen credit). */
  piece: string;
  composer: string;
  /** archive.org search query for a PD recording. */
  query: string;
  /** Distinctive substring the chosen recording's filename must contain. */
  match: string;
  /** Seconds into the recording where the iconic moment starts (0 = beginning). */
  clipStartSec?: number;
  /** Wikipedia article title for the real poster fetch (defaults to `title`). */
  wiki?: string;
}

export const FILMS: Film[] = [
  { slug: "2001-a-space-odyssey", title: "2001: A Space Odyssey", piece: "Also sprach Zarathustra", composer: "Richard Strauss", query: "Also sprach Zarathustra Strauss", match: "zarathustra", clipStartSec: 27 },
  { slug: "apocalypse-now", title: "Apocalypse Now", piece: "Ride of the Valkyries", composer: "Richard Wagner", query: "Wagner Ride of the Valkyries", match: "valkyr", clipStartSec: 14 },
  { slug: "a-clockwork-orange", title: "A Clockwork Orange", piece: "William Tell Overture", composer: "Rossini", query: "Rossini William Tell Overture", match: "william", clipStartSec: 408, wiki: "A Clockwork Orange (film)" },
  { slug: "the-sting", title: "The Sting", piece: "The Entertainer", composer: "Scott Joplin", query: "Scott Joplin The Entertainer", match: "entertainer", clipStartSec: 10 },
  { slug: "ordinary-people", title: "Ordinary People", piece: "Canon in D", composer: "Pachelbel", query: "Pachelbel Canon in D major", match: "canon", clipStartSec: 10 },
  { slug: "the-shawshank-redemption", title: "The Shawshank Redemption", piece: "The Marriage of Figaro", composer: "Mozart", query: "Mozart Marriage of Figaro Nozze", match: "figaro", clipStartSec: 13 },
  { slug: "amadeus", title: "Amadeus", piece: "Symphony No. 25 in G minor", composer: "Mozart", query: "Mozart Symphony No 25 G minor K 183", match: "183", clipStartSec: 0, wiki: "Amadeus (film)" },
  { slug: "fantasia", title: "Fantasia", piece: "Toccata and Fugue in D minor", composer: "Bach", query: "Bach Toccata and Fugue D minor", match: "toccata", clipStartSec: 1, wiki: "Fantasia (1940 film)" },
];
