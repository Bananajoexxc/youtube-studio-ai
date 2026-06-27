/**
 * Reusable quiz-format reference analyzer. Has Gemini WATCH + LISTEN to a quiz
 * YouTube video and return a build-focused spec (visuals + audio + timing).
 * Uses the in-repo cloud Gemini layer (vault key).
 *   npx tsx scripts/analyze-ref.ts <youtubeUrl> [windowSec]
 */
import { bootstrapSecrets } from "@/lib/bootstrap";
import { geminiAnalyzeYouTube, hasGeminiKey } from "@/lib/gemini";

const PROMPT = `You are a senior motion-design + audio lead. WATCH and LISTEN to this quiz video and give me a precise production spec so I can rebuild the format in Remotion (data-driven, audio via <Audio>). Be concrete with NUMBERS (seconds, positions, sizes, approx hex).

Report:
1. FORMAT: aspect ratio (16:9 / 9:16), total length, channel/branding, what KIND of quiz (what's the prompt, what's the answer).
2. PER-QUESTION TIMELINE (second-by-second for ONE question): what plays/shows during the "think" phase, exact think duration, is there a COUNTDOWN (style + seconds), then the REVEAL — what exactly is revealed (image? text? both? video clip?), reveal duration, gap to next.
3. AUDIO: is there a music/audio clip per question? when does it START and STOP (e.g. plays during the 9s think, cuts at reveal)? is there narration/TTS? background bed? SFX (tick/reveal/whoosh)?
4. THINK-PHASE VISUAL: while audio plays / before reveal, what is on screen? (a placeholder card? waveform/equalizer? a blurred/silhouette image? a question number? a timer?)
5. REVEAL VISUAL: layout of the revealed image + title (positions, sizes, fonts, colors, animation).
6. STRUCTURE: intro, rounds/difficulty, number of questions, outro/CTA.
7. ON-SCREEN TEXT: question prompt wording, captions, counters, progress.
8. TRANSITIONS between questions.
9. COLOR PALETTE (~5 hex) + FONT guesses.
10. REMOTION BUILD SPEC: components + props to make it fully data-driven (image/audio/title per question), and how the <Audio> timing maps to the think phase.

Clean structured report, headers + bullets, numbers over adjectives.`;

async function main() {
  const url = process.argv[2];
  const windowSec = Number(process.argv[3] ?? 150);
  if (!url) throw new Error("usage: analyze-ref.ts <youtubeUrl> [windowSec]");
  await bootstrapSecrets((m) => console.log(`[boot] ${m}`));
  if (!hasGeminiKey()) throw new Error("no GEMINI_API_KEY after vault hydration");
  console.log(`[analyze] watching ${url} (first ${windowSec}s)...`);
  const out = await geminiAnalyzeYouTube(url, PROMPT, {
    json: false,
    windowSec,
    maxTokens: 8000,
    model: "gemini-2.5-pro",
  });
  console.log("\n========== ANALYSIS ==========\n");
  console.log(out);
  console.log("\n========== END ==========\n");
}

main().catch((e) => {
  console.error("ANALYZE FAILED:", e);
  process.exit(1);
});
