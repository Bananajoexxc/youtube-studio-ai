/**
 * Music capability (standalone) — "guess the movie from its soundtrack". Produces
 * a QuizSpec from the film dataset: an audio clip plays during the think phase,
 * then the poster + title are revealed. Audio prompt → image+text answer.
 */
import { FILMS, type Film } from "@/data/films";
import {
  defaultTiming,
  type QuizSpec,
  type QuizQuestionInput,
  type QuizTiming,
} from "@/lib/quizcraft";

export interface MusicCapOpts {
  films?: Film[];
  limit?: number;
  title?: string;
  timing?: Partial<QuizTiming>;
  /** staticFile dirs (relative to public/). */
  audioDir?: string;
  posterDir?: string;
  /** Show a poster image on reveal (default true). False = title-only reveal. */
  posters?: boolean;
  /** Slugs that actually have a poster file; others fall back to title-only. */
  availablePosters?: string[];
}

export function musicCapability(opts: MusicCapOpts = {}): QuizSpec {
  const films = opts.films ?? FILMS;
  const sliced = opts.limit ? films.slice(0, opts.limit) : films;
  const audioDir = opts.audioDir ?? "quiz/music";
  const posterDir = opts.posterDir ?? "quiz/posters";
  const usePosters = opts.posters ?? true;
  const has = (slug: string) => !opts.availablePosters || opts.availablePosters.includes(slug);
  const questions: QuizQuestionInput[] = sliced.map((film) => ({
    audioPath: `${audioDir}/${film.slug}.mp3`,
    audioStartSec: film.clipStartSec,
    revealImage: usePosters && has(film.slug) ? `${posterDir}/${film.slug}.jpg` : undefined,
    revealText: film.title,
    revealSubtitle: film.piece ? `${film.piece} — ${film.composer}` : undefined,
  }));
  return {
    quizKind: "music",
    theme: "dark",
    title: opts.title ?? "GUESS THE MOVIE",
    promptLabel: "NAME THE MOVIE",
    introSubtitle: "9 seconds of the soundtrack — name the film",
    outroSubtitle: "How many did you get? Like & subscribe",
    useLevels: false,
    timing: { ...defaultTiming("music"), ...opts.timing },
    questions,
  };
}
