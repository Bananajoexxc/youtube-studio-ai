/**
 * Emit Quiz composition inputProps to a JSON file for the VPS render kit.
 * Computing props is pure data (no render). Run:
 *   npx tsx scripts/emit-props.ts <out.json> <flag|music|trivia>
 */
import { buildQuiz } from "@/lib/quizcraft";
import { musicCapability } from "@/lib/quiz/musicCapability";
import { triviaCapability } from "@/lib/quiz/triviaCapability";
import { flagCapability } from "@/lib/quiz/flagCapability";
import { FILMS } from "@/data/films";
import { writeFileSync } from "node:fs";

const out = process.argv[2] ?? "props.json";
const cap = process.argv[3] ?? "music";

const spec =
  cap === "trivia"
    ? triviaCapability({ perTierLimit: 3 }) // 12-question test
    : cap === "flag"
      ? flagCapability({ perTierLimit: 5 })
      : musicCapability({ limit: 8, posters: true, availablePosters: FILMS.slice(0, 8).map((f) => f.slug) });

const { props, manifest } = buildQuiz(spec);
writeFileSync(out, JSON.stringify(props));
console.log(`${cap}: ${manifest.questionCount} questions, ${props.scenes.length} scenes, ${props.durationInFrames} frames (${(props.durationInFrames / props.fps).toFixed(1)}s)`);
