/**
 * Flag capability (standalone) — "guess the country from its flag". Produces a
 * QuizSpec from the CC0 country dataset for the shared Quiz engine. Image prompt
 * → text answer, difficulty-tiered.
 */
import { COUNTRIES, type Country } from "@/data/countries";
import {
  TIER_ORDER,
  defaultTiming,
  type QuizSpec,
  type QuizQuestionInput,
  type QuizTiming,
} from "@/lib/quizcraft";

export interface FlagCapOpts {
  countries?: Country[];
  /** Cap questions per difficulty tier (test runs use ~5). */
  perTierLimit?: number;
  /** Hard cap on total questions. */
  limit?: number;
  title?: string;
  timing?: Partial<QuizTiming>;
}

export function flagCapability(opts: FlagCapOpts = {}): QuizSpec {
  const pool = opts.countries ?? COUNTRIES;
  const questions: QuizQuestionInput[] = [];
  for (const tier of TIER_ORDER) {
    const list = pool.filter((c) => c.difficulty === tier);
    const capped = opts.perTierLimit ? list.slice(0, opts.perTierLimit) : list;
    for (const c of capped) {
      questions.push({
        promptImage: `quiz/flags/${c.iso.toLowerCase()}.png`,
        revealText: c.name,
        level: c.difficulty,
      });
    }
  }
  return {
    quizKind: "flag",
    theme: "bright",
    title: opts.title ?? "FLAG QUIZ",
    promptLabel: "GUESS THE FLAG",
    introSubtitle: "Guess the country from its flag",
    outroSubtitle: "Like & subscribe for the next challenge",
    useLevels: true,
    timing: { ...defaultTiming("flag"), ...opts.timing },
    questions: opts.limit ? questions.slice(0, opts.limit) : questions,
  };
}
