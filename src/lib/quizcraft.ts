/**
 * Quizcraft — the standalone, capability-driven engine for the Quiz golden module.
 * Pure + deterministic: it takes a CAPABILITY spec (the question data + style +
 * timing) and lays out the Remotion timeline (scenes with absolute frame offsets)
 * plus an audio MANIFEST. Capabilities (flag / music / …) are separate modules that
 * produce a QuizSpec; the engine + composition are shared.
 */
import type {
  Difficulty,
  QuizKind,
  Theme,
  QuizProps,
  QuizScene,
  QuizQuestionScene,
  QuizLevelScene,
} from "@/remotion/quizTypes";

export const TIER_ORDER: Difficulty[] = ["EASY", "MEDIUM", "HARD", "IMPOSSIBLE"];

const BG_BRIGHT: [string, string][] = [
  ["#FFD60A", "#F4A100"],
  ["#48D1CC", "#1AA39B"],
  ["#7FB2F0", "#2E5FD0"],
  ["#FF8FB1", "#E84393"],
  ["#7BED9F", "#21B85B"],
  ["#A29BFE", "#6C5CE7"],
  ["#FFB347", "#F76707"],
  ["#5FE0CF", "#1F8FA8"],
];
const BG_DARK: [string, string][] = [
  ["#0b1020", "#05070f"],
  ["#101430", "#05070f"],
  ["#0a1428", "#04060d"],
];

/** One question's data, capability-agnostic. */
export interface QuizQuestionInput {
  promptImage?: string;
  promptText?: string;
  audioPath?: string;
  revealImage?: string;
  revealText: string;
  revealSubtitle?: string;
  level?: Difficulty;
  /** Seconds to skip into the audio clip (start at the iconic moment). */
  audioStartSec?: number;
  /** Optional per-question background override (else the engine cycles the palette). */
  bg?: [string, string];
}

export interface QuizTiming {
  numberSec: number; // "SONG NUMBER X" card (music). 0 = none
  thinkSec: number;
  pauseSec: number;
  revealSec: number;
  wipeSec: number;
  introSec: number;
  levelCardSec: number;
  outroSec: number;
}

/** A capability's full spec — produced by flag/music providers, consumed by the engine. */
export interface QuizSpec {
  quizKind: QuizKind;
  theme: Theme;
  title: string;
  promptLabel: string;
  introSubtitle: string;
  outroSubtitle: string;
  useLevels: boolean;
  timing: QuizTiming;
  questions: QuizQuestionInput[];
}

export interface QuizManifest {
  fps: number;
  durationInFrames: number;
  sfx: { whoosh: number[]; pop: number[]; ding: number[] };
  stillFrames: number[];
  questionCount: number;
}

export interface BuildOpts {
  fps?: number;
  width?: number;
  height?: number;
  /** Cap total questions (after the capability built its list). */
  limit?: number;
}

const FLAG_DEFAULT_TIMING: QuizTiming = {
  numberSec: 0,
  thinkSec: 6.0,
  pauseSec: 0.5,
  revealSec: 2.0,
  wipeSec: 0.45,
  introSec: 6,
  levelCardSec: 3,
  outroSec: 4,
};

const MUSIC_DEFAULT_TIMING: QuizTiming = {
  numberSec: 2.5,
  thinkSec: 9.0,
  pauseSec: 0,
  revealSec: 4.5,
  wipeSec: 0.0,
  introSec: 6,
  levelCardSec: 3,
  outroSec: 4,
};

const TRIVIA_DEFAULT_TIMING: QuizTiming = {
  numberSec: 0,
  thinkSec: 6.0,
  pauseSec: 0.5,
  revealSec: 4.0,
  wipeSec: 0.45,
  introSec: 6,
  levelCardSec: 3,
  outroSec: 4,
};

export function defaultTiming(kind: QuizKind): QuizTiming {
  if (kind === "music") return { ...MUSIC_DEFAULT_TIMING };
  if (kind === "trivia") return { ...TRIVIA_DEFAULT_TIMING };
  return { ...FLAG_DEFAULT_TIMING };
}

export function buildQuiz(
  spec: QuizSpec,
  opts: BuildOpts = {},
): { props: QuizProps; manifest: QuizManifest } {
  const fps = opts.fps ?? 30;
  const width = opts.width ?? 1920;
  const height = opts.height ?? 1080;
  const f = (s: number) => Math.round(s * fps);
  const t = spec.timing;

  const numberFrames = f(t.numberSec);
  const thinkFrames = f(t.thinkSec);
  const pauseFrames = f(t.pauseSec);
  const revealFrames = f(t.revealSec);
  const wipeFrames = f(t.wipeSec);
  const qFrames = numberFrames + thinkFrames + pauseFrames + revealFrames;
  const introFrames = f(t.introSec);
  const levelFrames = f(t.levelCardSec);
  const outroFrames = f(t.outroSec);

  const palette = spec.theme === "dark" ? BG_DARK : BG_BRIGHT;
  let questions = spec.questions;
  if (opts.limit) questions = questions.slice(0, opts.limit);

  const scenes: QuizScene[] = [];
  const sfx = { whoosh: [] as number[], pop: [] as number[], ding: [] as number[] };
  let cursor = 0;
  let qNum = 0;
  let bgIdx = 0;
  const nextBg = (): [string, string] => palette[bgIdx++ % palette.length];

  scenes.push({
    kind: "intro",
    from: cursor,
    durationInFrames: introFrames,
    title: spec.title,
    subtitle: spec.introSubtitle,
    bg: palette[0],
    theme: spec.theme,
  });
  cursor += introFrames;

  const emitQuestion = (qi: QuizQuestionInput, level?: Difficulty) => {
    qNum += 1;
    scenes.push({
      kind: "question",
      quizKind: spec.quizKind,
      from: cursor,
      durationInFrames: qFrames,
      number: qNum,
      level,
      bg: qi.bg ?? nextBg(),
      promptLabel: spec.promptLabel,
      promptImage: qi.promptImage,
      promptText: qi.promptText,
      audioPath: qi.audioPath,
      audioStartFrames: f(qi.audioStartSec ?? 0),
      revealImage: qi.revealImage,
      revealText: qi.revealText,
      revealSubtitle: qi.revealSubtitle,
      numberFrames,
      thinkFrames,
      pauseFrames,
      revealFrames,
      wipeFrames,
    } as QuizQuestionScene);
    sfx.whoosh.push(cursor);
    sfx.pop.push(cursor + numberFrames + f(0.12));
    sfx.ding.push(cursor + numberFrames + thinkFrames + pauseFrames);
    cursor += qFrames;
  };

  if (spec.useLevels) {
    const tiersPresent = TIER_ORDER.filter((tier) =>
      questions.some((q) => q.level === tier),
    );
    tiersPresent.forEach((tier, ti) => {
      scenes.push({
        kind: "level",
        from: cursor,
        durationInFrames: levelFrames,
        level: tier,
        index: ti + 1,
        total: tiersPresent.length,
        bg: nextBg(),
        wipeFrames,
      } as QuizLevelScene);
      sfx.whoosh.push(cursor);
      cursor += levelFrames;
      for (const q of questions.filter((x) => x.level === tier)) emitQuestion(q, tier);
    });
  } else {
    for (const q of questions) emitQuestion(q, q.level);
  }

  scenes.push({
    kind: "outro",
    from: cursor,
    durationInFrames: outroFrames,
    title: spec.title,
    subtitle: spec.outroSubtitle,
    bg: nextBg(),
    theme: spec.theme,
  });
  cursor += outroFrames;

  const durationInFrames = Math.max(1, cursor);
  const firstQ = scenes.find((s) => s.kind === "question") as QuizQuestionScene | undefined;
  const firstLevel = scenes.find((s) => s.kind === "level") as QuizLevelScene | undefined;
  const stillFrames = [
    Math.round(introFrames / 2),
    firstQ ? firstQ.from + numberFrames + Math.round(thinkFrames / 2) : 0,
    firstQ ? firstQ.from + numberFrames + thinkFrames + pauseFrames + Math.round(revealFrames / 2) : 0,
    firstLevel
      ? firstLevel.from + Math.round(levelFrames / 2)
      : firstQ
        ? firstQ.from + Math.round(numberFrames / 2)
        : 0,
  ];

  return {
    props: {
      scenes,
      durationInFrames,
      fps,
      width,
      height,
      title: spec.title,
      quizKind: spec.quizKind,
      theme: spec.theme,
    },
    manifest: { fps, durationInFrames, sfx, stillFrames, questionCount: qNum },
  };
}
