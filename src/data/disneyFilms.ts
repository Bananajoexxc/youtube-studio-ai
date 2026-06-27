/**
 * Disney film list for the music quiz — VISUALS + format only. The real Disney
 * songs are copyrighted (and Disney Content-ID blocks them on YouTube), so this
 * module does NOT source/embed them. Audio must be LICENSED clips the operator
 * owns, dropped at public/quiz/music/<slug>.mp3. `piece`/`composer`/`query`/
 * `match` are intentionally blank (no auto audio sourcing); `wiki` drives the
 * real-poster fetch.
 */
import type { Film } from "./films";

export const DISNEY_FILMS: Film[] = [
  { slug: "moana", title: "Moana", piece: "", composer: "", query: "", match: "", wiki: "Moana (2016 film)" },
  { slug: "encanto", title: "Encanto", piece: "", composer: "", query: "", match: "", wiki: "Encanto" },
  { slug: "frozen", title: "Frozen", piece: "", composer: "", query: "", match: "", wiki: "Frozen (2013 film)" },
  { slug: "the-lion-king", title: "The Lion King", piece: "", composer: "", query: "", match: "", wiki: "The Lion King" },
  { slug: "aladdin", title: "Aladdin", piece: "", composer: "", query: "", match: "", wiki: "Aladdin (1992 Disney film)" },
  { slug: "the-little-mermaid", title: "The Little Mermaid", piece: "", composer: "", query: "", match: "", wiki: "The Little Mermaid (1989 film)" },
  { slug: "beauty-and-the-beast", title: "Beauty and the Beast", piece: "", composer: "", query: "", match: "", wiki: "Beauty and the Beast (1991 film)" },
  { slug: "tangled", title: "Tangled", piece: "", composer: "", query: "", match: "", wiki: "Tangled" },
];
