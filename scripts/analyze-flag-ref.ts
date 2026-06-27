/**
 * One-off: have Gemini WATCH the reference flag-quiz video and return a
 * build-focused VISUAL breakdown for the new quiz golden module. Uses the
 * project's own cloud Gemini layer (vault key, Google API — nothing local).
 * Run: npx tsx scripts/analyze-flag-ref.ts
 */
import { bootstrapSecrets } from "@/lib/bootstrap";
import { geminiAnalyzeYouTube, hasGeminiKey } from "@/lib/gemini";

const URL = "https://www.youtube.com/watch?v=b9x9RcDwgxg";

const PROMPT = `You are a senior motion-design lead. WATCH this segment of a "Guess the Country Flag" quiz video and give me a precise VISUAL production spec so I can rebuild the format in Remotion. The spoken script + structure I already have — focus ONLY on what the eye and ear receive. Be concrete with numbers, positions, colors (approx hex), and timings.

Report these sections with hard specifics:

1. CANVAS: aspect ratio (16:9 / 9:16), apparent resolution, overall visual density.
2. BACKGROUND: solid/gradient/pattern/animated? exact colors. Does it change per question or stay fixed?
3. FLAG PRESENTATION: flag size relative to frame, position (center? upper?), framing (border, rounded corners, drop shadow, waving animation, entrance animation?), how it enters/exits.
4. QUESTION TEXT: exact wording shown on screen, font style (serif/sans/weight), size, color, position. Any "letter blanks" / hint / category label?
5. COUNTDOWN TIMER: does one exist? style (ring/arc, bar, ticking number)? position, color, exact duration in seconds, animation, and is there an audible tick?
6. REVEAL: how the answer appears — animation, what's shown (country name + flag? capital? map?), color treatment (green flash / confetti / checkmark?), how long it stays, transition out.
7. PER-QUESTION TIMELINE: give second-by-second beats for ONE representative question (flag in -> think time -> countdown -> reveal -> out). Total seconds per question.
8. ON-SCREEN TEXT / CAPTIONS: any subtitles? style, casing, position, motion (word-by-word?).
9. PROGRESS / SCORE UI: counter ("12/195"?), progress bar, score, level label — describe each, position, style.
10. AUDIO BED: background music genre/tempo/mood; sound effects on flag-in, tick, reveal, transition.
11. BRANDING: logo/watermark (position, opacity), channel name treatment, intro card design.
12. TRANSITIONS: between questions (hard cut / swipe / zoom / fade?) and into the level cards.
13. COLOR PALETTE: list the ~5 dominant colors as approx hex.
14. FONTS: best-guess font families for headings vs body.
15. REMOTION BUILD SPEC: enumerate the React components I'd need (e.g. <FlagCard>, <CountdownRing>, <RevealBanner>, <ProgressCounter>, <LevelCard>, <IntroCard>) and the props each needs to be fully data-driven from a country dataset.

Write it as a clean, skimmable report with headers and bullet points. Numbers over adjectives.`;

async function main() {
  await bootstrapSecrets((m) => console.log(`[boot] ${m}`));
  if (!hasGeminiKey()) {
    throw new Error("no GEMINI_API_KEY after vault hydration — check vault `gemini` service");
  }
  console.log("[analyze] asking Gemini to watch the reference (first 160s)...");
  const out = await geminiAnalyzeYouTube(URL, PROMPT, {
    json: false,
    windowSec: 160,
    maxTokens: 8000,
    model: "gemini-2.5-pro",
  });
  console.log("\n========== GEMINI VISUAL ANALYSIS ==========\n");
  console.log(out);
  console.log("\n========== END ==========\n");
}

main().catch((e) => {
  console.error("ANALYSIS FAILED:", e);
  process.exit(1);
});
