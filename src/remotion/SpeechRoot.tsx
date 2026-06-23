import React from "react";
import { Composition } from "remotion";
import { MotivationalSpeech } from "./MotivationalSpeech";
import type { MotivationalSpeechProps } from "./speechTypes";

/**
 * Isolated Remotion root for the Speechcraft module — registers ONLY the
 * MotivationalSpeech composition. Bundled via speechEntry.ts so speech renders
 * are self-contained and immune to sibling-composition deps, same as QuizRoot.
 */
export const SpeechRoot: React.FC = () => (
  <Composition
    id="MotivationalSpeech"
    component={MotivationalSpeech}
    durationInFrames={300}
    fps={30}
    width={1920}
    height={1080}
    defaultProps={
      {
        videoSrc: "",
        words: [],
        segments: [],
        speaker: "",
        topic: "",
        fps: 30,
        width: 1920,
        height: 1080,
        durationInFrames: 300,
      } as MotivationalSpeechProps
    }
    calculateMetadata={({ props }) => {
      const p = props as MotivationalSpeechProps;
      return {
        durationInFrames: Math.max(1, p.durationInFrames ?? 300),
        fps: p.fps ?? 30,
        width: p.width ?? 1920,
        height: p.height ?? 1080,
        props,
      };
    }}
  />
);
