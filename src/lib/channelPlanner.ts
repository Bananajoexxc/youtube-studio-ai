/**
 * Channel Planner — the layer ABOVE the per-video pipeline. Given a channel's
 * cadence, content pillars, recent history and performance ledger, it produces a
 * forward PLAN: a dated calendar of upcoming slots, each typed (hero/hub/help) and
 * pillar-balanced, and sourced as a fresh topic, a performance-driven FOLLOW-UP of
 * a winner, or the next episode of an in-progress SERIES.
 *
 * Build split (research-backed): everything in HERE is DETERMINISTIC — slot dates,
 * the hero/hub/help + pillar balancer, and outlier/cluster detection. The two
 * JUDGEMENT calls stay with the LLM downstream: WHICH fresh topic fills a slot
 * (existing topicOptimizer.optimizeTopics, biased by the slot's pillar/type) and
 * WHETHER/HOW a flagged winner becomes a sequel (a follow-up candidate is surfaced
 * here; the series arc is authored by the model). Pure + side-effect free so it is
 * cheap to test; `now`/history/ledger are passed in (no Date.now, no I/O).
 */
import type { PerfEntry } from "@/lib/performance";

/* --------------------------------- types -------------------------------- */

export type Cadence = "daily" | "weekly" | "biweekly" | "monthly";
/** Google's 3H programming model: hero (tentpole) / hub (series) / help (evergreen). */
export type SlotType = "hero" | "hub" | "help";
export type SlotSource = "fresh" | "followup" | "series";

/** A recurring content theme with a target share of uploads. */
export interface Pillar {
  name: string;
  /** Relative weight; normalised internally (need not sum to 1). */
  weight: number;
}

export interface FollowupCandidate {
  fromVideoId: string;
  fromTitle: string;
  fromTopic: string;
  /** views ÷ the channel's rolling baseline. */
  outlierScore: number;
  /** audience retention 0..100. */
  retention: number;
  /** part of a ≥clusterMin cluster of similar winners → a replicable FORMAT, not luck. */
  confirmed: boolean;
  /** heuristic seed; the LLM refines into the actual sequel/series. */
  kind: "sequel" | "deep_dive" | "variation";
  seed: string;
}

export interface PlannedSlot {
  index: number;
  /** Publish date (epoch ms). */
  date: number;
  slotType: SlotType;
  pillar?: string;
  source: SlotSource;
  /** Concrete topic if known (followup/series); fresh slots are filled downstream. */
  topic?: string;
  /** A direction for the downstream generator (followup/series seed, or pillar bias). */
  seed?: string;
  rationale: string;
}

export interface ChannelPlan {
  generatedAt: number;
  slots: PlannedSlot[];
  /** Every winner the follow-up engine surfaced (not all are scheduled this plan). */
  followupsAvailable: FollowupCandidate[];
}

/* ------------------------------ slot dates ------------------------------ */

const CADENCE_MS: Record<Cadence, number> = {
  daily: 86_400_000,
  weekly: 604_800_000,
  biweekly: 1_209_600_000,
  monthly: 2_592_000_000,
};

/** Next `count` publish dates after `fromMs` (the last upload or now), one cadence apart. */
export function generateSlots(cadence: Cadence, fromMs: number, count: number): number[] {
  const step = CADENCE_MS[cadence] ?? CADENCE_MS.weekly;
  return Array.from({ length: Math.max(0, count) }, (_, i) => fromMs + step * (i + 1));
}

/* ---------------------------- pillar balancer --------------------------- */

const DEFAULT_3H: Record<SlotType, number> = { hero: 0.1, hub: 0.3, help: 0.6 };

/** Pick the key whose actual share is furthest BELOW its target (greedy fill-the-starved). */
function pickStarved<T extends string>(
  targets: Record<T, number>,
  counts: Record<T, number>,
): T {
  const total = (Object.values(counts) as number[]).reduce((a, b) => a + b, 0);
  const sumT = (Object.values(targets) as number[]).reduce((a, b) => a + b, 0) || 1;
  let best: T | null = null;
  let bestDeficit = -Infinity;
  for (const k of Object.keys(targets) as T[]) {
    const actual = total > 0 ? counts[k] / total : 0;
    const deficit = targets[k] / sumT - actual;
    if (deficit > bestDeficit) {
      bestDeficit = deficit;
      best = k;
    }
  }
  return best as T;
}

/* --------------------------- follow-up engine --------------------------- */

const STOP = new Set("the a an of to in on for and or is are how why what when who with your you this that".split(" "));
const tokens = (s: string) =>
  new Set(
    s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w)),
  );
const overlap = (a: Set<string>, b: Set<string>) => {
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return n;
};
const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export interface FollowupOpts {
  /** Minimum outlier multiplier to count as a winner. Default 2 (ViewStats green). */
  minMultiplier?: number;
  /** Ignore implausible external-boost spikes. Default 20. */
  maxMultiplier?: number;
  /** Retention floor (0..100) — a high-views/low-retention hit is a packaging fluke, not a format. */
  retentionFloor?: number;
  /** How many recent videos define the rolling baseline. Default 12. */
  baselineWindow?: number;
  /** Cluster size that confirms a replicable FORMAT (seriesize). Default 3. */
  clusterMin?: number;
  /** Floor on the baseline so a tiny new channel doesn't manufacture 50x scores. Default 50. */
  baselineFloor?: number;
}

/**
 * Detect performance-driven follow-up candidates from the channel's own ledger.
 * Outlier score = views ÷ rolling baseline (median of the recent window). A single
 * winner earns a one-off follow-up; a CLUSTER of ≥clusterMin similar winners is a
 * confirmed format worth seriesizing. Pure: the LLM later decides the actual arc.
 */
export function detectFollowups(ledger: PerfEntry[], opts: FollowupOpts = {}): FollowupCandidate[] {
  const minMult = opts.minMultiplier ?? 2;
  const maxMult = opts.maxMultiplier ?? 20;
  const retFloor = opts.retentionFloor ?? 45;
  const win = opts.baselineWindow ?? 12;
  const clusterMin = opts.clusterMin ?? 3;
  const floor = opts.baselineFloor ?? 50;

  const measured = ledger.filter((e) => e.views > 0 && e.avgViewPct > 0);
  if (measured.length < 4) return []; // not enough signal — never sequel on noise

  const recent = [...measured].sort((a, b) => b.publishedAt - a.publishedAt).slice(0, win);
  // Baseline = the channel's NORMAL view count: median of the lower ~70% of the
  // recent window, so a handful of outliers can't inflate the very bar meant to
  // detect them (a naive median-of-all hides a cluster of winners behind itself).
  const normalViews = recent
    .map((e) => e.views)
    .sort((a, b) => a - b)
    .slice(0, Math.max(1, Math.ceil(recent.length * 0.7)));
  const baseline = Math.max(floor, median(normalViews));

  const winners = measured
    .map((e) => ({ e, score: e.views / baseline }))
    .filter(({ e, score }) => score >= minMult && score < maxMult && e.avgViewPct >= retFloor)
    .sort((a, b) => b.score - a.score);

  return winners.map(({ e, score }) => {
    const tk = tokens(`${e.topic} ${e.title}`);
    const clusterSize = winners.filter((w) => overlap(tokens(`${w.e.topic} ${w.e.title}`), tk) >= 2).length;
    const confirmed = clusterSize >= clusterMin;
    const kind: FollowupCandidate["kind"] = confirmed ? "sequel" : e.avgViewPct >= 60 ? "deep_dive" : "variation";
    const seed =
      kind === "sequel"
        ? `Seriesize the winning format behind "${e.title}" (${clusterSize} similar hits) — a new entry in that format, fresh subject.`
        : kind === "deep_dive"
          ? `A deeper-dive follow-up to the over-performer "${e.title}" (${score.toFixed(1)}x, ${e.avgViewPct.toFixed(0)}% retention) — go one level further on "${e.topic}".`
          : `A fresh variation on the over-performer "${e.title}" (${score.toFixed(1)}x) — same proven angle, new subject.`;
    return {
      fromVideoId: e.videoId,
      fromTitle: e.title,
      fromTopic: e.topic,
      outlierScore: Number(score.toFixed(2)),
      retention: e.avgViewPct,
      confirmed,
      kind,
      seed,
    };
  });
}

/* ----------------------------- orchestrator ----------------------------- */

export interface PlanInput {
  cadence: Cadence;
  /** Last upload time, or now — slots start one cadence after this. */
  fromMs: number;
  /** How many slots to plan (the "stay N ahead" backlog depth). */
  horizon: number;
  /** Content pillars; omit → no pillar tagging (3H only). */
  pillars?: Pillar[];
  /** Hero/hub/help target ratios; omit → 10/30/60. */
  threeH?: Partial<Record<SlotType, number>>;
  /** Recent done videos' (type, pillar) so the balancer continues the real mix. */
  recentHistory?: { slotType?: SlotType; pillar?: string }[];
  /** Performance ledger for the follow-up engine. */
  ledger?: PerfEntry[];
  /** Max follow-up slots to schedule this plan (the other winners stay available). Default 1. */
  followupQuota?: number;
  /** An in-progress series whose next episode should take the first slot. */
  seriesInProgress?: { name: string; nextEpisode: number; total: number; nextSeed?: string };
  followupOpts?: FollowupOpts;
}

export function planChannel(input: PlanInput): ChannelPlan {
  const dates = generateSlots(input.cadence, input.fromMs, input.horizon);
  const threeH = { ...DEFAULT_3H, ...(input.threeH ?? {}) };
  const pillars = (input.pillars ?? []).filter((p) => p.weight > 0);
  const pillarTargets: Record<string, number> = Object.fromEntries(pillars.map((p) => [p.name, p.weight]));

  // Seed balancer counts from recent history so the mix continues, not restarts.
  const typeCounts: Record<SlotType, number> = { hero: 0, hub: 0, help: 0 };
  const pillarCounts: Record<string, number> = Object.fromEntries(pillars.map((p) => [p.name, 0]));
  for (const h of input.recentHistory ?? []) {
    if (h.slotType) typeCounts[h.slotType]++;
    if (h.pillar && h.pillar in pillarCounts) pillarCounts[h.pillar]++;
  }

  const followups = detectFollowups(input.ledger ?? [], input.followupOpts);
  const quota = Math.max(0, input.followupQuota ?? 1);
  const scheduledFollowups = followups.slice(0, quota);

  const slots: PlannedSlot[] = dates.map((date, index) => {
    // 1) series episode takes the first slot if one is in progress.
    if (index === 0 && input.seriesInProgress && input.seriesInProgress.nextEpisode <= input.seriesInProgress.total) {
      const s = input.seriesInProgress;
      typeCounts.hub++; // series = hub content
      return {
        index, date, slotType: "hub", source: "series",
        topic: `${s.name} — Part ${s.nextEpisode} of ${s.total}`,
        seed: s.nextSeed ?? `Continue the "${s.name}" series, episode ${s.nextEpisode}; advance the arc, do not repeat prior episodes.`,
        rationale: `In-progress series "${s.name}" (${s.nextEpisode}/${s.total}).`,
      };
    }
    // 2) a scheduled performance follow-up takes the next (early) slots — capitalise
    //    on a winner fast. Each slot is typed exactly once (counted here, not twice).
    const fu = scheduledFollowups.shift();
    if (fu) {
      const t: SlotType = fu.confirmed ? "hub" : pickStarved(threeH as Record<SlotType, number>, typeCounts);
      typeCounts[t]++;
      return {
        index, date, slotType: t, source: "followup",
        seed: fu.seed,
        rationale: `Performance-driven follow-up of a ${fu.outlierScore}x winner (${fu.confirmed ? "confirmed format → seriesize" : fu.kind}).`,
      };
    }
    // 3) fresh topic — pillar-balanced; the topic text is filled downstream.
    const slotType = pickStarved(threeH as Record<SlotType, number>, typeCounts);
    typeCounts[slotType]++;
    let pillar: string | undefined;
    if (pillars.length) {
      pillar = pickStarved(pillarTargets, pillarCounts);
      pillarCounts[pillar]++;
    }
    return {
      index, date, slotType, source: "fresh", pillar,
      seed: `Fresh ${slotType}${pillar ? ` · pillar "${pillar}"` : ""} topic — generate on-identity, never repeating prior topics.`,
      rationale: `Fresh ${slotType} slot${pillar ? `, pillar "${pillar}"` : ""} (mix-balanced).`,
    };
  });

  return { generatedAt: input.fromMs, slots, followupsAvailable: followups };
}
