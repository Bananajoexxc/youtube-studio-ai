import { registerRoot } from "remotion";
import { QuizRoot } from "./QuizRoot";

/**
 * Dedicated Remotion entry for the Quiz module (isolated from src/remotion/index.ts
 * so the quiz bundle pulls in ONLY the Quiz composition + its deps). Baked into the
 * Trigger image by additionalFiles (src/remotion/**).
 */
registerRoot(QuizRoot);
