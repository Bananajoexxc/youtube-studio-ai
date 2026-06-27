# Flag-Quiz Module — Implementation Plan

Status: **proposed, awaiting approval**. Companion to `docs/flag-quiz-spec.md` (the
production spec). Scope of this plan = ship a working **long-form flag-quiz** as a
new golden module, **music + SFX only (no TTS)**, **fully cloud** (Trigger.dev render
→ R2), reusing the existing Remotion/render/Convex spine. Built to generalize into a
broader quiz pipeline.

---

## 1. Goal & scope

- **Output:** one ~23–29 min, 1080p 16:9 H.264 of ~195 flag questions across 4
  difficulty tiers, music bed + SFX, no voice. Uploaded PRIVATE-first to R2/YouTube.
- **Deterministic:** every answer comes from a CC0 dataset (flag→country). No LLM in
  the answer path → zero hallucination, auto-dedupe.
- **Generalizable:** the comp is data-driven; "capitals", "logos", "guess-the-year"
  etc. become new datasets feeding the *same* `Quiz` composition later.
- **Out of scope (Phase 2):** TTS narration, deep block-engine/family integration,
  per-question AI imagery, thumbnail/metadata automation, autopilot scheduling.

---

## 2. Architecture fit (recap)

New **visual format family**, same shape as `documotion` / `speech-tv`:
standalone engine lib → data-driven Remotion composition (registered in
`src/remotion/Root.tsx`) → cloud render fn in `remotionRender.ts` → thin Trigger
task → R2 + Convex. No new infra; mirrors patterns already in the repo.

---

## 3. Files

### New

| File | Responsibility |
|------|----------------|
| `src/data/countries.ts` | The CC0 dataset: `{ iso, name, flagAsset, difficulty, population }[]`, ~195 sovereign states, deduped by ISO, statically tiered EASY→IMPOSSIBLE. Pure data, no deps. |
| `src/assets/quiz/flags/*.svg` | Bundled CC0 flag images (baked via `trigger.config` `additionalFiles: src/assets/**`). |
| `src/assets/quiz/sfx/{whoosh,pop,ding}.mp3` | CC0 SFX, bundled. |
| `src/lib/quizcraft.ts` | Standalone, visual-only engine. `buildQuiz(config) → QuizProps`: orders questions by tier, assigns per-question background colors (palette cycle), computes frame timings, returns the Remotion `inputProps` + a manifest (total frames, per-question frame map for SFX/still verification). Mirrors `documotion.ts`. |
| `src/remotion/Quiz.tsx` | The composition + subcomponents (see §4). |
| `src/trigger/quizPipeline.ts` | Trigger task: `bootstrapSecrets` → `buildQuiz` → `renderQuiz` (cloud) → mux music+SFX (ffmpeg) → upload R2 → write `runs`/`runStages`/`assets`. Mirrors `runPipeline.ts` / `buildChannelPackage.ts`. |
| `scripts/quiz-proof.ts` (temp) | Dev: build props for ~10 flags, render proof stills, used during M1. Removed after the look is locked. |

### Edited

| File | Change |
|------|--------|
| `src/remotion/Root.tsx` | Register `<Composition id="Quiz" …>` with `calculateMetadata` computing `durationInFrames` from the question list (exactly like `DocuMotion`). |
| `src/lib/remotionRender.ts` | Add `renderQuiz(props,outPath)` (video, `renderMedia`) + `renderQuizStills(props,frames,outPaths)` (fast verifier, `renderStill` @ 960×540) — copies of the `renderDocuMotion` / `renderDocuStills` shape. |
| `src/engine/golden.ts` | Add a `GOLDEN_MODULES` entry (`key:"quiz"`, stage `"visual"`, honest `how`, gates) + a `NICHE_PRESETS.quiz` (`targetSeconds≈1740`, `scriptStyle:"quiz"`). |
| `trigger.config.ts` | No change needed — `src/assets/**` and `src/remotion/**` are already baked. (Confirm `.svg` flags load; if Remotion needs raster, pre-convert to PNG at build.) |

---

## 4. Remotion composition (`Quiz.tsx`)

- **Canvas:** 1920×1080, 30 fps. Single composition spanning the whole timeline
  (so any frame index is valid for still verification — same as DocuMotion).
- **Top-level props:**
  ```ts
  type QuizProps = {
    intro: { title: string; logoAsset: string };
    questions: {
      iso: string; name: string; flagAsset: string;
      level: 'EASY'|'MEDIUM'|'HARD'|'IMPOSSIBLE';
      number: number;            // 1..195
      bg: [string, string];      // gradient pair
      thinkSec: number; revealSec: number;
    }[];
    levelCards: { level: string; atFrame: number }[];
    palette: string[]; fps: 30;
  };
  ```
- **Components** (each pure, frame-driven via `useCurrentFrame`):
  - `SwirlingBackground({bg})` — radial sunburst, slow rotate (interpolate rotation).
  - `FlagCard({asset})` — 45% width, 15px white border, 30px radius, drop shadow;
    spring scale-in 0.8→1.0 over ~9 frames; scale-out on exit.
  - `CountdownBar({durationFrames})` — green #39FF14 fill depleting R→L over 4.0s
    (120 frames), white track.
  - `RevealText({text,color})` — springs into bottom placeholder at reveal frame.
  - `QuizUI({number,level})` — magenta counter circle (top-left) + vertical
    EASY/MEDIUM/HARD/IMPOSSIBLE rail (active=green) + corner watermark.
  - `LevelCard({level})` — full-frame tier intro card.
  - `IntroCard({title,logoAsset})` — brand open.
  - `JaggedWipe` — purple #4B0082 transition, implemented with
    `@remotion/transitions` (`TransitionSeries` + custom presentation) **or** a
    hand-rolled clip-path wipe overlay. (Decision in M1; transitions pkg not yet a
    dep — hand-rolled keeps the bundle minimal.)
- **Assembly:** `<Series>` of `IntroCard` → for each tier: `LevelCard` then its
  `Question` sequences. Each `Question` = `thinkSec + revealSec` frames.

### Duration math (defaults)
- Per question: `thinkSec 4.0 + pause 0.5 + reveal 2.0 + wipe 0.5 = 7.0s` = 210 frames.
- 195 × 7.0s = 1365s; + intro 10s + 4 level cards × 3s + outro 5s ≈ **1392s ≈ 23.2 min**.
- To match the reference's ~29 min, bump `thinkSec`→6.0 (8.5s/q). **Configurable** in
  `buildQuiz` config; default 7.0s. Total frames ≈ 41,760 (well within cloud limits).

---

## 5. Data & licensing

- **Flags:** `hampusborgos/country-flags` (public-domain SVG/PNG per ISO) — flags are
  generally not copyrightable; confirm the repo's CC0/PD license at vendor time.
  Bundle the ~195 sovereign set into `src/assets/quiz/flags`. (Pre-convert SVG→PNG if
  Remotion `<Img>` + headless Chromium rasterizes SVG inconsistently.)
- **Names / ISO / population:** REST Countries or Wikidata (CC0). Population seeds the
  difficulty heuristic.
- **Tiering (deterministic):** author a **static `difficulty` field** in
  `countries.ts` — seed from population/global-prominence, then hand-curate to match
  the reference's feel (e.g. NZ/Switzerland = EASY despite small population). No LLM
  in the answer or ordering path.
- **Dedupe:** by ISO code — structurally impossible to repeat a country (fixes the
  reference's Armenia/Austria double-listing).
- **SFX:** CC0 pack (e.g. Kenney / freesound CC0): `whoosh` (transition), `pop`
  (flag-in), `ding` (reveal). Bundle 3 files.
- **Music bed:** generate one upbeat ~120 BPM instrumental via `generateSuno`
  (`instrumental:true`, V5) once, cache to R2, loop under the video. CC0 bundled loop
  as a zero-cost fallback.

---

## 6. Audio approach

Render is silent video; audio is composited by ffmpeg in `quizPipeline` (same as the
narrated assemble step):
- **Music bed:** `ffmpeg -stream_loop` the Suno/CC0 track to full length, low gain.
- **SFX:** `quizcraft` emits exact timestamps (whoosh at each wipe, pop at each
  flag-in, ding at each reveal) from the frame map; ffmpeg `adelay`+`amix` lays them
  in. Deterministic, frame-accurate, no per-frame audio in the bundle.
- (Alternative considered: embed SFX as Remotion `<Audio>` data-URIs for perfect
  in-comp sync. Rejected for v1 — ffmpeg mux keeps the bundle "remotion-core only"
  and matches the existing assemble pattern.)

---

## 7. Render & cloud policy

- **Production:** `quizPipeline` Trigger task runs `renderQuiz` inside the cloud image
  (ffmpeg + Chromium + Remotion already baked; `maxDuration 7200`s covers a ~23 min
  render). Output → R2 `assets` row (`kind:"video"`), `runs`/`runStages` track
  progress + cost, `runLogs` stream the render %.
- **No local/VPS render** (per cloud-only rule). The only local code is pure data/prop
  building, which has no media output.
- **Dev still-verification:** `renderQuizStills` runs as a **Trigger dev task**
  (`npm run trigger:dev`) that renders ~4 stills → R2; I fetch the URLs and view them.
  Honors cloud-only. (If you allow a local dev still-render purely for design speed,
  M1 is ~10× faster to iterate — flagged as open question Q3.)

---

## 8. Build order (milestones)

- **M0 — Data (½ day):** vendor flags + names, write `countries.ts` (~195, tiered,
  deduped). Unit check: 195 unique ISO, 4 tiers populated, every flag asset resolves.
- **M1 — Visual proof (1 day):** `Quiz.tsx` + subcomponents + register in `Root.tsx`
  + `renderQuizStills`. Render 4 stills (flag-shown / countdown-mid / reveal /
  level-card) at the spec. **You eyeball → iterate the look.** Gate: matches spec.
- **M2 — Silent video (½ day):** `renderQuiz` full timeline; render a 10-flag silent
  draft in a Trigger dev run; verify timing/transitions end-to-end.
- **M3 — Audio (½ day):** SFX timestamp map + ffmpeg mux + Suno/CC0 bed loop. Verify
  ding lands on reveal, whoosh on wipe.
- **M4 — Pipeline + ship (1 day):** `quizPipeline` task: build→render→mux→R2→Convex.
  Full 195 render. Wire `GOLDEN_MODULES`/`NICHE_PRESETS` + golden-page tile. Optional:
  reuse `banana` thumbnail + `metacraft` metadata + `upload_draft` (PRIVATE-first).
- **M5 — Generalize (later):** parameterize question *kind* (flag/capital/logo/…) so
  new datasets reuse the comp; expose a "new quiz" path in the studio UI.

---

## 9. Verification checkpoints

- Dataset: 195 unique ISO, no dupes, all 4 tiers non-empty, every `flagAsset` exists.
- Stills (M1) visually match `flag-quiz-spec.md` (layout, palette, fonts, timer).
- Draft (M2): per-question = configured seconds; counter increments; tier rail flips.
- Audio (M3): SFX frame-accurate vs the manifest; bed loops without seam pop.
- Full render (M4): duration within target; no black frames; uploads PRIVATE.

---

## 10. Risks & open questions

- **R1 — SVG raster:** headless Chromium may rasterize some flag SVGs imperfectly.
  Mitigation: pre-convert to PNG at vendor time.
- **R2 — Render time:** a ~23 min H.264 is a long single render. Mitigation: it's
  within `maxDuration 7200`; if needed, chunk per-tier and ffmpeg-concat.
- **R3 — Transitions dep:** `@remotion/transitions` isn't installed; hand-rolled wipe
  avoids a new dep. Confirm in M1.
- **Q1:** Per-question pace — default **7.0s** (~23 min) or **8.5s** (~29 min, matches
  reference)?
- **Q2:** Difficulty tiering — static curated map (recommended) vs pure population
  heuristic?
- **Q3:** Dev stills — allow a **local** still-render for fast M1 iteration, or keep
  strictly cloud (Trigger dev task → R2)?
- **Q4:** Music — generate a **Suno** bed (on-brand, ~$ per gen) or bundle a **CC0**
  loop (free) for v1?
