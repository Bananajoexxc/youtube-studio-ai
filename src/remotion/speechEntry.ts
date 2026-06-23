import { registerRoot } from "remotion";
import { SpeechRoot } from "./SpeechRoot";

/**
 * Dedicated Remotion entry for the Speechcraft module (isolated from
 * src/remotion/index.ts so the speech bundle pulls in ONLY the MotivationalSpeech
 * composition + its deps). Baked into the cloud render image like quizEntry.ts.
 */
registerRoot(SpeechRoot);
