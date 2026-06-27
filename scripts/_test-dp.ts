/**
 * TEMP DP stress-test — probes harder cases to find weaknesses to refine.
 * Cases chosen to break the happy path: energetic pace, a generated-visuals
 * family (music_loop), a thin/ungrounded bible, and a sleek-tech look.
 */
import { bootstrapSecrets } from "@/lib/bootstrap";
import { briefCinematographer } from "@/engine/creative/crew";
import type { ShowBible } from "@/engine/creative/types";
import type { CrewContext } from "@/engine/creative/crew";

interface Case { label: string; expect: string; bible: ShowBible; ctx: Omit<CrewContext, "log"> }
const now = Date.now();

const CASES: Case[] = [
  {
    label: "energetic / sports-hype",
    expect: "DYNAMIC fast motion, punchy queries",
    bible: {
      positioning: "High-energy breakdowns of the greatest moments in sports.",
      vibe: "Loud, fast, hype; edge-of-seat.",
      iconicMotif: "a freeze-frame on the decisive split-second",
      worksInSpace: ["fast punchy cuts", "high saturation energy", "slow-mo on the peak moment"],
      avoidInSpace: ["slow boring pacing", "muted colors"],
      activeCrew: ["director", "cinematographer", "editor", "critic"],
      dpDoctrine: "Punchy, kinetic, high-energy; fast whip-pans and snap zooms; saturated and bold.",
      refreshedAt: now,
    },
    ctx: { topic: "The 5 most clutch buzzer-beaters in NBA history", family: "narrated_stock", niche: "sports", channelName: "Clutch", targetSeconds: 480 },
  },
  {
    label: "lofi / music_loop (generated visuals, no stock)",
    expect: "ambient LOOPABLE keyframe style + gentle ambient motion; queries less relevant",
    bible: {
      positioning: "Endless lofi beats in a cozy animated world to study and relax to.",
      vibe: "Warm, nostalgic, calm, dreamy.",
      iconicMotif: "a girl studying by a rainy window with a cat",
      worksInSpace: ["seamless looping scene", "warm anime grade", "ambient micro-motion"],
      avoidInSpace: ["jarring cuts", "photoreal stock"],
      activeCrew: ["cinematographer", "composer", "critic"],
      dpDoctrine: "Cozy 2D anime, warm nostalgic grade, a single living scene that loops seamlessly.",
      refreshedAt: now,
    },
    ctx: { topic: "Rainy night study session", family: "music_loop", niche: "lofi", channelName: "Cozy Beats", targetSeconds: 3600 },
  },
  {
    label: "THIN / ungrounded bible (robustness)",
    expect: "still produces a sane, specific look — not generic mush",
    bible: {
      positioning: "A channel about psychology.",
      vibe: "informative",
      iconicMotif: "a brain",
      worksInSpace: [],
      avoidInSpace: [],
      activeCrew: ["director", "cinematographer", "critic"],
      refreshedAt: now,
    },
    ctx: { topic: "Why we procrastinate", family: "narrated_stock", niche: "psychology", channelName: "Mind Notes", targetSeconds: 480 },
  },
  {
    label: "tech / insider-explainer (sleek modern)",
    expect: "sleek modern look, glassy, gimbal motion",
    bible: {
      positioning: "How the technology you use every day actually works under the hood.",
      vibe: "Sharp, current, demystifying.",
      iconicMotif: "an exploded-view render of the device being explained",
      worksInSpace: ["macro detail shots", "cool accent lighting", "smooth gimbal moves"],
      avoidInSpace: ["dated stock", "cheesy 3d"],
      activeCrew: ["director", "cinematographer", "editor", "critic"],
      dpDoctrine: "Sleek modern, cool accent light, glassy surfaces; smooth gimbal and macro reveals.",
      refreshedAt: now,
    },
    ctx: { topic: "How your phone's Face ID actually works", family: "narrated_stock", niche: "technology", channelName: "Under The Hood", targetSeconds: 420 },
  },
];

const wc = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const DYN = /(fast|whip|snap|dynamic|kinetic|rapid|quick|energetic|punch|hyper)/i;
const CALM = /(slow|gentle|locked|static|drift|subtle|deliberate|smooth|seamless|loop)/i;

(async () => {
  await bootstrapSecrets((m) => console.error("[boot]", m));
  for (const c of CASES) {
    const logs: string[] = [];
    const out = await briefCinematographer(c.bible, { ...c.ctx, log: (m) => logs.push(m) });
    const retried = logs.some((l) => /retry|scored/i.test(l));
    console.log(`\n══════════ ${c.label} ══════════`);
    console.log(`family=${c.ctx.family} | expect: ${c.expect} | gate ${retried ? "RETRIED" : "first try"}`);
    if (!out) { console.log("   ✗ returned undefined"); console.log(logs.map((l) => "     · " + l).join("\n")); continue; }
    const q = out.footageQueries ?? [];
    const longQ = q.filter((s) => wc(s) > 5);
    const firstWords = new Set(q.map((s) => s.trim().split(/\s+/)[0]?.toLowerCase()));
    const m = out.motion ?? "";
    console.log(`   queries(${q.length}, ${firstWords.size} distinct openers): ${q.join(" · ")}`);
    if (longQ.length) console.log(`   ⚠ ${longQ.length} queries >5 words: ${longQ.join(" | ")}`);
    console.log(`   promptStyle: ${out.promptStyle}`);
    console.log(`   palette: ${(out.palette ?? []).join(" ")}`);
    console.log(`   motion: ${m}`);
    console.log(`   motion-tone: ${DYN.test(m) ? "DYNAMIC" : ""}${CALM.test(m) ? "CALM" : ""}${!DYN.test(m) && !CALM.test(m) ? "neutral?" : ""}`);
    console.log(`   avoid(${(out.avoid ?? []).length}): ${(out.avoid ?? []).join(", ")}`);
  }
  process.exit(0);
})().catch((e) => { console.error("crashed:", e); process.exit(2); });
