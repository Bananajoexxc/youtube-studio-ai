/**
 * Shared types for the MotivationalSpeech composition (Speechcraft golden module).
 * No imports → bundles cleanly in the isolated speech entry, same discipline as
 * quizTypes.ts. All time fields are MILLISECONDS (Whisper word timings).
 */

/** One word with its spoken window, in ms (from Whisper word-level alignment). */
export type SpeechWord = { text: string; start: number; end: number };

/** A planned segment (a cut from a source speech), in ms, with a speaker label. */
export type SpeechSegment = {
  index: number;
  total: number;
  start: number;
  end: number;
  label: string;
};

/** The MotivationalSpeech composition inputProps. `type` (not interface) so it is
 * assignable to Record<string, unknown> for Remotion inputProps. */
export type MotivationalSpeechProps = {
  /** staticFile path or public URL to the assembled montage (the cut speech). */
  videoSrc: string;
  /** Word-level captions over the whole montage timeline. */
  words: SpeechWord[];
  /** Planned segments — drive the "channel bug" (n/total) + speaker label. */
  segments: SpeechSegment[];
  /** Headline speaker (e.g. "Steve Jobs"). */
  speaker: string;
  /** Episode topic line (e.g. "never giving up on your dreams"). */
  topic: string;
  /** Channel bug label (e.g. "MOTIVATION LESSON"). */
  channel?: string;
  fps: number;
  width: number;
  height: number;
  durationInFrames: number;
  /** Visual grade — vintage broadcast (default) or clean. */
  grade?: "vintage" | "clean";
};
