/**
 * Per-video crew briefs. Each helper turns the channel's Show Bible + the current
 * topic into one slice of the VideoBrief, via the matching crew agent.
 *
 * Each brief is now GATED: the role drafts its slice, a separate critic (the
 * `director` judge agent) scores it 0-10 against the role's bar, and on a sub-bar
 * score the role re-drafts ONCE with the issues fed back — the FilmAgent
 * Critique-Correct-Verify pattern. A low score never hard-fails (a brief still
 * beats no brief, and the block-level guard throws on a genuinely empty brief);
 * the gate raises quality without adding a new failure mode. Set `ctx.gate=false`
 * to skip judging (cost/speed).
 *
 * Same signature for every role (brief(bible, ctx) → slice) — the "same thing,
 * custom goal" contract: only the agent + the doctrine differ.
 */
import { z } from "zod";
import { agentJson } from "@/agents/mastra";
import type {
  ShowBible,
  StructureBrief,
  VisualBrief,
  CutSheet,
  AudioBrief,
  ValidationSpec,
} from "./types";

type Logger = (msg: string, extra?: Record<string, unknown>) => void;

export interface CrewContext {
  topic: string;
  family: string;
  niche?: string;
  channelName?: string;
  targetSeconds?: number;
  /** Compact Style-DNA digest — the frozen channel identity every brief conforms to. */
  dnaDigest?: string;
  /** Audio slice of the DNA (composer only). */
  dnaAudio?: string;
  /** Quality gate (draft→judge→retry) on each brief. Default ON; false skips it. */
  gate?: boolean;
  log?: Logger;
}

function header(bible: ShowBible, ctx: CrewContext): string {
  return [
    `Channel: ${ctx.channelName ?? "this channel"}${ctx.niche ? ` (${ctx.niche})` : ""}.`,
    `Positioning: ${bible.positioning}`,
    `Vibe: ${bible.vibe}`,
    `Iconic motif: ${bible.iconicMotif}`,
    bible.worksInSpace.length ? `WORKS in this space: ${bible.worksInSpace.join("; ")}` : "",
    bible.avoidInSpace.length ? `NEVER do (fails here): ${bible.avoidInSpace.join("; ")}` : "",
    ctx.dnaDigest ?? "",
    `Video topic: "${ctx.topic}".`,
    ctx.targetSeconds ? `Target length: ~${Math.round(ctx.targetSeconds / 60)} min.` : "",
  ].filter(Boolean).join("\n");
}

/* ------------------------------ Brief gate ----------------------------- */

const BRIEF_PASS = 7;

const judgeSchema = z.object({
  score: z.number(),
  issues: z.array(z.string()).default([]),
});

/**
 * Judge a drafted brief 0-10 against the role's bar, with concrete fixable issues.
 * Uses the separate `director` critic agent (generator ≠ critic). A judge failure
 * is non-blocking — a valid draft is accepted ungated rather than lost.
 */
async function judgeBrief(
  roleLabel: string,
  rubric: string,
  bible: ShowBible,
  ctx: CrewContext,
  draft: unknown,
  log: (m: string) => void,
): Promise<{ score: number; issues: string[] }> {
  try {
    const out = await agentJson({
      role: "director",
      schema: judgeSchema,
      log,
      maxTokens: 500,
      temperature: 0,
      prompt:
        `${header(bible, ctx)}\n\n` +
        `Grade the ${roleLabel.toUpperCase()} brief for THIS video against its bar:\n${rubric}\n\n` +
        `BRIEF (JSON):\n${JSON.stringify(draft)}\n\n` +
        `Score 0-10 (10 = ship it, 7 = acceptable, <7 = re-do for this channel + topic) and ` +
        `list concrete, fixable issues only. Return STRICT JSON {"score":number,"issues":string[]}.`,
    });
    return {
      score: Math.max(0, Math.min(10, Number(out.score) || 0)),
      issues: (out.issues ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 6),
    };
  } catch (e) {
    log(`crew/judge(${roleLabel}): ${e instanceof Error ? e.message : e} — accepting draft ungated`);
    return { score: BRIEF_PASS, issues: [] };
  }
}

/**
 * Generic draft→judge→retry. `draftFn(feedback?)` produces the slice (or undefined
 * on agent failure). If the first draft scores below the bar, re-draft ONCE with
 * the issues fed back and keep the better-scoring attempt. Returns undefined only
 * when the role can't produce any draft (then the block guard fails loud).
 */
async function gated<T>(
  roleLabel: string,
  rubric: string,
  bible: ShowBible,
  ctx: CrewContext,
  draftFn: (feedback?: string) => Promise<T | undefined>,
): Promise<T | undefined> {
  const log = ctx.log ?? (() => {});
  const first = await draftFn();
  if (!first || ctx.gate === false) return first;
  const j1 = await judgeBrief(roleLabel, rubric, bible, ctx, first, (m) => log(m));
  if (j1.score >= BRIEF_PASS || j1.issues.length === 0) return first;
  log(`crew/${roleLabel}: brief scored ${j1.score}/10 — one retry`, { issues: j1.issues });
  const second = await draftFn(`Previous draft scored ${j1.score}/10. Fix: ${j1.issues.join("; ")}.`);
  if (!second) return first;
  const j2 = await judgeBrief(roleLabel, rubric, bible, ctx, second, (m) => log(m));
  if (j2.score < BRIEF_PASS) log(`crew/${roleLabel}: retry scored ${j2.score}/10 — keeping best`);
  return j2.score >= j1.score ? second : first;
}

/* ------------------------------ Director ------------------------------- */

const DIRECTOR_RUBRIC =
  "Angle is a specific, non-obvious POV committed to (not a neutral overview, not a could-be-anyone " +
  "treatment). Hook stops the scroll <7s and is specific to topic+angle. Promise is concrete and lands " +
  "by ~15s. Throughline is a real open loop with a named payoff beat. Beats form an arc, durations sum " +
  "to ~the target length, and a re-hook (pattern interrupt) lands every ~60-90s. Packaging title+thumbnail " +
  "promise the same thing the hook pays off. Generic, loopless, or could-be-any-video direction fails.";

const structureSchema = z.object({
  angle: z.string().default(""),
  format: z.string().default(""),
  hook: z.string(),
  promise: z.string().default(""),
  throughline: z.string().default(""),
  payoffBeat: z.string().default(""),
  beats: z.array(z.object({
    name: z.string(),
    intentSec: z.number(),
    note: z.string(),
    rehook: z.boolean().optional(),
  })).default([]),
  packaging: z.object({
    titlePromise: z.string().default(""),
    thumbnailMoment: z.string().default(""),
  }).optional(),
});

export async function briefDirector(bible: ShowBible, ctx: CrewContext): Promise<StructureBrief | undefined> {
  return gated("director", DIRECTOR_RUBRIC, bible, ctx, async (feedback) => {
    const log = ctx.log ?? (() => {});
    try {
      const raw = await agentJson({
        role: "crew_director",
        schema: structureSchema,
        log: (m) => log(m),
        maxTokens: 1600,
        temperature: 0.8,
        prompt:
          `${header(bible, ctx)}\n\n` +
          (bible.directorDoctrine ? `Your doctrine: ${bible.directorDoctrine}\n\n` : "") +
          (feedback ? `REVISION NOTES (address these): ${feedback}\n\n` : "") +
          `You are this channel's CREATIVE DIRECTOR for this ONE video. Decide its whole shape before a ` +
          `word is written, IN THIS ORDER:\n` +
          `1) angle — the ONE specific, non-obvious take this video commits to (a real point of view, not a ` +
          `neutral overview). It must be distinct from a generic treatment of the topic and from what ` +
          `everyone else does — this is the channel's originality and what keeps it monetizable.\n` +
          `2) format — the structural format that best serves that angle + this channel (e.g. ranked list, ` +
          `case study, single-question deep-dive, story, myth-vs-reality). Commit to one.\n` +
          `3) hook — the cold-open line: stops the scroll in under 7 seconds, SPECIFIC to this topic + angle ` +
          `(never a line that could open any video).\n` +
          `4) promise — the explicit payoff the viewer is promised, landed by ~15 seconds.\n` +
          `5) throughline — the open loop / driving question that runs the ENTIRE video and only fully ` +
          `resolves at the end; name the beat that resolves it (payoffBeat).\n` +
          `6) beats — an ordered beat map (name, intended on-screen seconds, narrative/emotional intent) ` +
          `summing to ~the target length. Mark a beat "rehook":true roughly every 60-90 seconds — a ` +
          `deliberate pattern interrupt / pointed question / tonal shift that recovers the mid-video dip.\n` +
          `7) packaging — the title PROMISE and the single THUMBNAIL MOMENT this video sells, so title, ` +
          `thumbnail and hook all promise the same thing.\n` +
          `Ground every choice in the channel's positioning, vibe, iconic motif and what WORKS / NEVER ` +
          `works here. Return STRICT JSON {"angle":string,"format":string,"hook":string,"promise":string,` +
          `"throughline":string,"payoffBeat":string,"beats":[{"name":string,"intentSec":number,` +
          `"note":string,"rehook":boolean}],"packaging":{"titlePromise":string,"thumbnailMoment":string}}.`,
      });
      const beats = (raw.beats ?? []).filter((b) => b && b.name).map((b) => ({
        name: b.name.trim(),
        intentSec: Math.max(1, Math.round(b.intentSec || 0)),
        note: (b.note ?? "").trim(),
        ...(b.rehook ? { rehook: true } : {}),
      }));
      if (!raw.hook && beats.length === 0) return undefined;
      const pkgRaw = raw.packaging;
      const pkg = pkgRaw
        ? { titlePromise: (pkgRaw.titlePromise ?? "").trim(), thumbnailMoment: (pkgRaw.thumbnailMoment ?? "").trim() }
        : undefined;
      return {
        hook: (raw.hook ?? "").trim(),
        beats,
        angle: (raw.angle ?? "").trim() || undefined,
        format: (raw.format ?? "").trim() || undefined,
        promise: (raw.promise ?? "").trim() || undefined,
        throughline: (raw.throughline ?? "").trim() || undefined,
        payoffBeat: (raw.payoffBeat ?? "").trim() || undefined,
        packaging: pkg && (pkg.titlePromise || pkg.thumbnailMoment) ? pkg : undefined,
      };
    } catch (e) {
      log(`crew/director: ${e instanceof Error ? e.message : e}`);
      return undefined;
    }
  });
}

/* --------------------------- Cinematographer --------------------------- */

const DP_RUBRIC =
  "Queries fit the channel's engine: STOCK channels get 8-14 literal 2-5-word search terms of concrete " +
  "visual nouns (never scene descriptions/metaphors), varied across shot types; GENERATED channels get " +
  "concrete scene elements. promptStyle locks the channel's GRADE + look as a reusable signature that " +
  "MATCHES the channel's identity (bold/vibrant OR restrained — never a forced default). palette is 2-4 " +
  "valid on-identity hex. motion matches the channel's PACE (and loops seamlessly for loop channels). " +
  "avoid is a LEAN, concrete, on-brand anti-look list. A generic or off-identity look, vague queries, or a " +
  "bloated/empty avoid list fail.";

const visualSchema = z.object({
  footageQueries: z.array(z.string()).default([]),
  promptStyle: z.string().default(""),
  palette: z.array(z.string()).default([]),
  motion: z.string().default(""),
  avoid: z.array(z.string()).default([]),
});

/**
 * Universal AI-render artifacts every channel's avoid-list inherits. Channel-
 * agnostic on purpose: a deliberately bold/saturated grade is a valid identity,
 * so saturation is NOT forced here — only the always-wrong render tells are.
 */
const ANTI_SLOP = ["watermark", "on-screen text or logos", "warped hands or faces"];

/** Families that pull STOCK footage (queries = literal search terms) vs ones
 *  that GENERATE their visuals (queries = scene elements to render). */
const STOCK_FAMILIES = new Set(["narrated_stock", "shorts"]);
const LOOP_FAMILIES = new Set(["music_loop", "sleep"]);

export async function briefCinematographer(bible: ShowBible, ctx: CrewContext): Promise<VisualBrief | undefined> {
  const stock = STOCK_FAMILIES.has(ctx.family);
  const loop = LOOP_FAMILIES.has(ctx.family);
  return gated("cinematographer", DP_RUBRIC, bible, ctx, async (feedback) => {
    const log = ctx.log ?? (() => {});
    try {
      const raw = await agentJson({
        role: "cinematographer",
        schema: visualSchema,
        log: (m) => log(m),
        maxTokens: 1000,
        temperature: 0.8,
        prompt:
          `${header(bible, ctx)}\n\n` +
          (bible.dpDoctrine ? `Your doctrine: ${bible.dpDoctrine}\n\n` : "") +
          (feedback ? `REVISION NOTES (address these): ${feedback}\n\n` : "") +
          `Direct the LOOK of this video as the channel's DP. The look is the channel's recognizable ` +
          `signature — keep it consistent shot to shot and TRUE TO THIS CHANNEL'S identity (a bold, saturated ` +
          `channel should look bold; a restrained one restrained — never force a default grade). Return STRICT ` +
          `JSON {"footageQueries":string[],"promptStyle":string,"palette":string[],"motion":string,"avoid":string[]}:\n` +
          (stock
            ? `- footageQueries: 8-14 STOCK search terms, each 2-5 words of CONCRETE visual nouns a stock site ` +
              `matches (e.g. "city skyline night", "coins on desk", "rain on window"), NEVER a scene description ` +
              `or metaphor — matching is literal-keyword, long queries return nothing. VARY the shot types ` +
              `(wide establishing / close detail / motion / texture).\n`
            : `- footageQueries: 8-14 CONCRETE scene ELEMENTS to GENERATE for this channel's world (this ` +
              `channel generates its visuals, not stock), each a short 2-5 word noun phrase.\n`) +
          `- promptStyle: ONE reusable clause for the channel's keyframe/scene look that LOCKS the grade ` +
          `(color mood, lighting, film texture, composition) so every shot shares one identity, specific to ` +
          `THIS channel's grade${loop ? " — and describe the ONE complete scene the whole video lives in" : ""}.\n` +
          `- palette: 2-4 hex anchoring the channel's color identity.\n` +
          (loop
            ? `- motion: AMBIENT micro-motion that SEAMLESSLY LOOPS (returns to its start) — gentle drift, no ` +
              `narrative progression; the scene loops forever with no visible cut.\n`
            : `- motion: the camera/motion language MATCHED TO THIS CHANNEL'S PACE (calm = slow, locked-off, ` +
              `gentle drift; energetic = fast, dynamic, kinetic), at least one deliberate move per shot, varied ` +
              `shot lengths.\n`) +
          `- avoid: a LEAN 3-6 item list of CONCRETE off-look things to keep out of frame for this channel ` +
          `(watermarks, on-screen text and warped hands/faces are already excluded — don't repeat them).\n` +
          `Stay consistent with the iconic motif.`,
      });
      const queries = (raw.footageQueries ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 16);
      if (queries.length === 0 && !raw.promptStyle) return undefined;
      return {
        footageQueries: queries,
        promptStyle: (raw.promptStyle ?? "").trim(),
        palette: (raw.palette ?? []).filter((c) => /^#[0-9a-fA-F]{6}$/.test(c)).slice(0, 5),
        motion: (raw.motion ?? "").trim(),
        avoid: [...new Set([...(raw.avoid ?? []).map((s) => s.trim()).filter(Boolean), ...ANTI_SLOP])].slice(0, 10),
      };
    } catch (e) {
      log(`crew/dp: ${e instanceof Error ? e.message : e}`);
      return undefined;
    }
  });
}

/* ------------------------------- Editor -------------------------------- */

const EDITOR_RUBRIC =
  "Per-section cutsPerMin is pace×audience calibrated (contemplative 2.5-4, essay 4-8, energetic 8-15; " +
  "+50-100% in the first 3 min for long-form, never sustained above ~25 — the overstim ceiling; shorts run " +
  "faster and uniform, ~15-30), a burst/calm " +
  "rhythm not one flat number. transitions default to HARD cuts, reserving crossfade/fade for chapter/" +
  "emotional boundaries and whip/zoom for energetic beats only (no preset-pack gimmicks). captionStyle = " +
  "karaoke word-highlight, 5-8 words/line, upper-center (never bottom 20%). overlayRule places quote/data " +
  "cards upper-center, off faces + the caption band, held to reading time, dual-coding spoken numbers. A " +
  "flat maxed-out cadence, gimmick transitions, or vague rules fail.";

const cutSchema = z.object({
  sections: z.array(z.object({ name: z.string(), cutsPerMin: z.number() })).default([]),
  transitions: z.string().default(""),
  captionStyle: z.string().default(""),
  overlayRule: z.string().default(""),
});

export async function briefEditor(bible: ShowBible, ctx: CrewContext): Promise<CutSheet | undefined> {
  const short = ctx.family === "shorts" || (ctx.targetSeconds ?? 9999) <= 90;
  return gated("editor", EDITOR_RUBRIC, bible, ctx, async (feedback) => {
    const log = ctx.log ?? (() => {});
    try {
      const raw = await agentJson({
        role: "editor",
        schema: cutSchema,
        log: (m) => log(m),
        maxTokens: 900,
        temperature: 0.7,
        prompt:
          `${header(bible, ctx)}\n\n` +
          (bible.editorDoctrine ? `Your doctrine: ${bible.editorDoctrine}\n\n` : "") +
          (feedback ? `REVISION NOTES (address these): ${feedback}\n\n` : "") +
          `Cut this video as the channel's EDITOR. Return STRICT JSON ` +
          `{"sections":[{"name":string,"cutsPerMin":number}],"transitions":string,"captionStyle":string,"overlayRule":string}:\n` +
          (short
            ? `- sections + cutsPerMin: this is a SHORT (~${ctx.targetSeconds ?? 60}s) — cut FAST and fairly ` +
              `uniform: ~15-30 cuts/min (a cut every 2-4 seconds), hook in the first 1-2 seconds, just 2-3 ` +
              `sections. There is no "first 3 minutes" phase; the whole video IS the hook window.\n`
            : `- sections + cutsPerMin: the cut cadence per section, calibrated to REAL practice for this ` +
              `channel's pace (contemplative/documentary 2.5-4, standard essay 4-8, energetic 8-15). Give ` +
              `roughly one section per 2-3 minutes so the cadence map is granular. Push the FIRST ~3 minutes ` +
              `+50-100% (tighter resets while you earn the view) and DROP 30-50% on emotional/reflective ` +
              `beats. NEVER sustain above ~25 cuts/min — relentless fast-cutting is the discredited "overstim" ` +
              `style that hurts retention. Give a real burst/calm rhythm, not one flat number.\n`) +
          `- transitions: HARD CUTS by default; reserve crossfade/dissolve for chapter or emotional ` +
          `boundaries, and whip-pan/zoom for genuinely energetic beats only. No preset-pack gimmicks.\n` +
          `- captionStyle: the caption emphasis — karaoke word-highlight (color shift), 5-8 words per line, ` +
          `heavy legible sans, upper-center band (NEVER the bottom 20% on mobile).\n` +
          `- overlayRule: where + when quote/data cards appear — upper or center third, off any face and the ` +
          `caption band, held long enough to read; put a card on the spoken NUMBERS and key claims (dual-coding).\n` +
          `Match the channel's vibe and the iconic motif.`,
      });
      const sections = (raw.sections ?? []).filter((s) => s && s.name).map((s) => ({
        name: s.name.trim(), cutsPerMin: Math.max(0, s.cutsPerMin || 0),
      }));
      if (sections.length === 0 && !raw.transitions && !raw.captionStyle) return undefined;
      return {
        sections,
        transitions: (raw.transitions ?? "").trim(),
        captionStyle: (raw.captionStyle ?? "").trim(),
        overlayRule: (raw.overlayRule ?? "").trim(),
      };
    } catch (e) {
      log(`crew/editor: ${e instanceof Error ? e.message : e}`);
      return undefined;
    }
  });
}

/* ------------------------------ Composer ------------------------------- */

const COMPOSER_RUBRIC =
  "musicPrompt names genre, instrumentation, a BPM band, an explicit MOOD ARC (where it builds/drops " +
  "across the video) + dynamics, and ends with negatives ('instrumental, no vocals, no drums' for a bed " +
  "under narration). It fits the channel's vibe and stays a BED, never competing with the voice. " +
  "'Nice background music', a vocals/drums bed, or a flat moodless prompt fails.";

const composerSchema = z.object({
  musicPrompt: z.string().default(""),
  voiceFx: z.string().optional(),
});

/**
 * Duck depth + bed loudness are DETERMINISTIC mix config by the channel's energy
 * bucket (research: loudness/duck is physics + policy, not an LLM guess — asked to
 * pick, the model returned a flat default every time). dB-under-voice / bed LUFS.
 */
const MOOD_MIX: Record<"calm" | "moderate" | "dynamic", { duckDb: number; bedLufs: number }> = {
  calm: { duckDb: -22, bedLufs: -23 },
  moderate: { duckDb: -16, bedLufs: -21 },
  dynamic: { duckDb: -10, bedLufs: -19 },
};

/** Classify the channel's audio energy from its vibe + niche (robust to unknown niches). */
function audioEnergy(bible: ShowBible, niche?: string): "calm" | "moderate" | "dynamic" {
  const t = `${bible.vibe} ${niche ?? ""}`.toLowerCase();
  if (/(fast|loud|hype|energetic|kinetic|intense|punchy|driving|high.energy|frenetic|explosive)/.test(t)) return "dynamic";
  if (/(calm|slow|gentle|serene|relax|meditat|sleep|soft|tranquil|cozy|lofi|ambient|reverent)/.test(t)) return "calm";
  return "moderate";
}

export async function briefComposer(
  bible: ShowBible,
  ctx: CrewContext,
): Promise<{ musicPrompt: string; audio: AudioBrief } | undefined> {
  const mix = MOOD_MIX[audioEnergy(bible, ctx.niche)];
  return gated("composer", COMPOSER_RUBRIC, bible, ctx, async (feedback) => {
    const log = ctx.log ?? (() => {});
    try {
      const raw = await agentJson({
        role: "composer",
        schema: composerSchema,
        log: (m) => log(m),
        maxTokens: 700,
        temperature: 0.8,
        prompt:
          `${header(bible, ctx)}\n\n` +
          (bible.composerDoctrine ? `Your doctrine: ${bible.composerDoctrine}\n\n` : "") +
          (ctx.dnaAudio ? `${ctx.dnaAudio}\n\n` : "") +
          (feedback ? `REVISION NOTES (address these): ${feedback}\n\n` : "") +
          `Score this video as the channel's COMPOSER. The music is a BED under the narration — it must ` +
          `never compete with the voice. Return STRICT JSON {"musicPrompt":string,"voiceFx":string?}:\n` +
          `- musicPrompt: one music-generation prompt naming the GENRE + instrumentation + a BPM band, an ` +
          `explicit MOOD ARC across the video (e.g. "sparse and intimate at the open, swell on the reveal, ` +
          `resolve at the end") and the dynamics. End with the NEGATIVES that keep it under the voice — for a ` +
          `narrated bed: "instrumental, no vocals, no drums/no heavy percussion" (drop these only if the ` +
          `channel is genuinely music-led).\n` +
          `- voiceFx: "radio" ONLY for a vintage/period channel (diegetic), else omit.\n` +
          `Stay true to the channel's locked sound and vibe.`,
      });
      const musicPrompt = (raw.musicPrompt ?? "").trim();
      if (!musicPrompt) return undefined;
      const fx = (raw.voiceFx ?? "").trim().toLowerCase();
      return {
        musicPrompt,
        audio: { duckDb: mix.duckDb, bedLufs: mix.bedLufs, voiceFx: fx === "radio" ? "radio" : undefined },
      };
    } catch (e) {
      log(`crew/composer: ${e instanceof Error ? e.message : e}`);
      return undefined;
    }
  });
}

/* ------------------------------- Critic -------------------------------- */

const CRITIC_RUBRIC =
  "≤12 assertions, only true dealbreakers (a 39-item spec is noise). Deterministic metrics are drawn " +
  "ONLY from the allowed list with calibrated thresholds (captionCoveragePct floor ~60 not 90; " +
  "durationSec bounded 0.6-1.5x target). Vision checks are visually assessable (no audio/music/pacing). " +
  "A bloated, mis-calibrated, or unmeasurable spec fails.";

const specSchema = z.object({
  assertions: z.array(z.object({
    id: z.string(),
    description: z.string(),
    check: z.enum(["deterministic", "vision"]),
    metric: z.string().optional(),
    op: z.enum(["<", "<=", ">", ">=", "=="]).optional(),
    threshold: z.number().optional(),
    severity: z.enum(["block", "warn"]),
  })).default([]),
});

/** Known deterministic metrics the executor can actually compute (§ validate.ts + qa_visual). */
const KNOWN_METRICS = [
  "durationSec", "captionCoveragePct", "overlapSec",
  "blackFrameSec", "frozenFrameSec", "silenceSec", "integratedLufs", "truePeakDb",
  "scriptDupMax", "loopSeamDiff", "footageRepeatMaxRun",
];

export async function briefCritic(bible: ShowBible, ctx: CrewContext): Promise<ValidationSpec | undefined> {
  return gated("critic", CRITIC_RUBRIC, bible, ctx, async (feedback) => {
    const log = ctx.log ?? (() => {});
    try {
      const raw = await agentJson({
        role: "critic",
        schema: specSchema,
        log: (m) => log(m),
        maxTokens: 1200,
        temperature: 0.5,
        prompt:
          `${header(bible, ctx)}\nFormat: ${ctx.family}.\n\n` +
          (bible.criticDoctrine ? `Your doctrine: ${bible.criticDoctrine}\n\n` : "") +
          (feedback ? `REVISION NOTES (address these): ${feedback}\n\n` : "") +
          `Author the VALIDATION SPEC this specific video must pass — AT MOST 12 assertions; pick only the ` +
          `dealbreakers (a 39-item spec is noise, not a gate). Each assertion: a stable id, a description, ` +
          `a check kind ("deterministic" for measurable checks, "vision" for judged ones), and a severity ` +
          `("block" = must pass, "warn" = nice-to-have).\n` +
          `For deterministic checks set metric/op/threshold. The executor can compute these metrics ONLY: ` +
          `${KNOWN_METRICS.join(", ")}. UNITS + CALIBRATION: captionCoveragePct = PERCENT of the video BODY that is ` +
          `spoken narration — deliberate inter-sentence pauses mean calm channels run 70-85, so use floors like >=60, ` +
          `NEVER >=90. durationSec/overlapSec are seconds — narration length varies, so bound durationSec generously ` +
          `(between 0.6x and 1.5x the target length, not a tight cap). ` +
          `blackFrameSec/frozenFrameSec/silenceSec are seconds of BROKEN media that should be ~zero — make these your ` +
          `hard BLOCK dealbreakers (e.g. blackFrameSec <= 1, frozenFrameSec <= 2, silenceSec <= 2). integratedLufs is ` +
          `measured loudness (LUFS, ~-14 target; warn outside -16..-12). truePeakDb is dBFS (warn if > -1, clipping). ` +
          `scriptDupMax (0..1) is how near-identical this script is to a RECENT upload on this channel — BLOCK >= 0.75 ` +
          `(templated / near-duplicate = YouTube inauthentic-content demonetization risk); genuine videos score <0.3. ` +
          `Use those exact metric names where they fit; otherwise use "vision". ` +
          `"vision" assertions are judged on sampled STILL FRAMES — only author vision checks that are visually ` +
          `assessable (never audio/music/voice/pacing).\n` +
          `Tailor to the format and the channel's dealbreakers (e.g. seamless loop for music loops; quotes ` +
          `present + caption coverage + no overlap for narrated essays; hook-in-2s for shorts). Return STRICT ` +
          `JSON {"assertions":[{"id","description","check","metric"?,"op"?,"threshold"?,"severity"}]}.`,
      });
      const assertions = (raw.assertions ?? []).filter((a) => a && a.id && a.description);
      if (assertions.length === 0) return undefined;
      return { assertions };
    } catch (e) {
      log(`crew/critic: ${e instanceof Error ? e.message : e}`);
      return undefined;
    }
  });
}

export { KNOWN_METRICS };
