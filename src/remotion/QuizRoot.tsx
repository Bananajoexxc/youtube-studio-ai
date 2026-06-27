import React from "react";
import { Composition } from "remotion";
import { Quiz } from "./Quiz";
import type { QuizProps } from "./quizTypes";

/**
 * Isolated Remotion root for the Quiz module — registers ONLY the Quiz
 * composition. Bundled via src/remotion/quizEntry.ts so quiz renders are fully
 * self-contained and never break because of a sibling composition's deps (e.g.
 * DocuMotion's @remotion/noise + @remotion/google-fonts). staticFile still
 * resolves fonts/flags from the shared public/ dir.
 */
export const QuizRoot: React.FC = () => (
  <Composition
    id="Quiz"
    component={Quiz}
    durationInFrames={300}
    fps={30}
    width={1920}
    height={1080}
    defaultProps={
      { scenes: [], durationInFrames: 300, fps: 30, width: 1920, height: 1080, title: "FLAG QUIZ", quizKind: "flag", theme: "bright" } as QuizProps
    }
    calculateMetadata={({ props }) => {
      const p = props as QuizProps;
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
