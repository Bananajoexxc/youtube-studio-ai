/**
 * Trivia capability (standalone) — "common knowledge" quiz. Text question prompt
 * → reveal the answer + an AI-generated answer image. Difficulty-tiered like the
 * flag capability. Produces a QuizSpec for the shared Quiz engine.
 */
import { TRIVIA } from "@/data/trivia";
import {
  TIER_ORDER,
  defaultTiming,
  type QuizSpec,
  type QuizQuestionInput,
  type QuizTiming,
} from "@/lib/quizcraft";

export interface TriviaCapOpts {
  /** Cap questions per difficulty tier (test runs). */
  perTierLimit?: number;
  limit?: number;
  title?: string;
  timing?: Partial<QuizTiming>;
  /** staticFile dir for answer images (default "quiz/trivia"). */
  imageDir?: string;
}

export function triviaCapability(opts: TriviaCapOpts = {}): QuizSpec {
  const imageDir = opts.imageDir ?? "quiz/trivia";
  const questions: QuizQuestionInput[] = [];
  for (const tier of TIER_ORDER) {
    const list = TRIVIA.filter((t) => t.difficulty === tier);
    const capped = opts.perTierLimit ? list.slice(0, opts.perTierLimit) : list;
    for (const t of capped) {
      questions.push({
        promptText: t.question,
        revealText: t.answer,
        revealImage: `${imageDir}/${t.slug}.jpg`,
        level: t.difficulty,
      });
    }
  }
  return {
    quizKind: "trivia",
    theme: "bright",
    title: opts.title ?? "QUIZ TIME",
    promptLabel: "GENERAL KNOWLEDGE",
    introSubtitle: "How many can you get right?",
    outroSubtitle: "Comment your score — like & subscribe!",
    useLevels: true,
    timing: { ...defaultTiming("trivia"), ...opts.timing },
    questions: opts.limit ? questions.slice(0, opts.limit) : questions,
  };
}
