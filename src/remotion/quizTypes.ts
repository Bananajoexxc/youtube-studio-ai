/**
 * Shared types for the Quiz module composition. Self-contained (no imports) so it
 * bundles cleanly in the Remotion bundle AND is importable by the engine lib.
 *
 * The module is capability-driven: one engine + composition render multiple quiz
 * KINDS (flag = image prompt → text answer; music = audio prompt → poster+title
 * reveal). The composition dispatches per `quizKind`.
 */
export type Difficulty = "EASY" | "MEDIUM" | "HARD" | "IMPOSSIBLE";
export type QuizKind = "flag" | "music" | "trivia";
export type Theme = "bright" | "dark";

export interface QuizQuestionScene {
  kind: "question";
  quizKind: QuizKind;
  from: number;
  durationInFrames: number;
  number: number;
  level?: Difficulty;
  bg: [string, string];
  /** Header shown during the think phase, e.g. "GUESS THE FLAG" / "NAME THE MOVIE". */
  promptLabel: string;
  /** Image prompt (flag): staticFile path. */
  promptImage?: string;
  /** Text prompt (trivia): the question shown during the think phase. */
  promptText?: string;
  /** Audio prompt (music): staticFile path; played via <Audio> during think. */
  audioPath?: string;
  /** Frames to skip into the audio clip (start at the iconic moment). */
  audioStartFrames: number;
  /** Reveal image (music poster): staticFile path. */
  revealImage?: string;
  /** Spoken/printed answer: country name OR film title. */
  revealText: string;
  /** Small credit under the reveal (music: "piece — composer"). */
  revealSubtitle?: string;
  /** Sub-phase frame counts within the question (relative). */
  numberFrames: number; // "SONG NUMBER X" card (music); 0 = none
  thinkFrames: number;
  pauseFrames: number;
  revealFrames: number;
  wipeFrames: number;
}

export interface QuizLevelScene {
  kind: "level";
  from: number;
  durationInFrames: number;
  level: Difficulty;
  index: number;
  total: number;
  bg: [string, string];
  wipeFrames: number;
}

export interface QuizCardScene {
  kind: "intro" | "outro";
  from: number;
  durationInFrames: number;
  title: string;
  subtitle: string;
  bg: [string, string];
  theme: Theme;
}

export type QuizScene = QuizCardScene | QuizLevelScene | QuizQuestionScene;

export type QuizProps = {
  scenes: QuizScene[];
  durationInFrames: number;
  fps: number;
  width: number;
  height: number;
  title: string;
  quizKind: QuizKind;
  theme: Theme;
};
