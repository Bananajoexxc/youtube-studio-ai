# Flag-Quiz Golden Module — Production Spec

Source of truth for the first quiz format. Derived from the reference video
**Quiz Blitz — "Guess All 195 Flags of the World"** (`youtube.com/watch?v=b9x9RcDwgxg`,
29:06, 7M views) via transcript (structure/script) + Gemini visual analysis of the
first 160s (`scripts/analyze-flag-ref.ts`).

Target: **long-form 16:9**, ~195 questions, ~29 min. Grows into a general quiz
pipeline. **Fully cloud** (Vercel + Convex + Trigger.dev + R2) — no local/VPS render.

---

## Format / structure

- **Intro** (~0–14s): brand card ("QUIZ BLITZ" + 3D lightning bolt) → spoken hook:
  "Guess all 195 countries from their flag. They range from easy to impossible."
- **4 difficulty tiers**, each opened by a spoken + visual level card:
  | Tier | Spoken transition | Range (ref) |
  |------|-------------------|-------------|
  | EASY | "Easy level to warm up!" | UK → Nicaragua (~49) |
  | MEDIUM | "The medium level will test your skills" | North Korea → UAE |
  | HARD | "Let's see what you're made of with the hard level" | Nigeria → Bahrain |
  | IMPOSSIBLE | "Impossible level, are you ready to be a hero?" | Tunisia → Nauru |
- **Per-question loop**: flag in → think time → answer reveal → wipe to next.
- **Narration** (TTS): country-name reveal + rotating filler lines ("Next flag
  please", "On to the next one", "Which flag is this?") + periodic count callouts
  ("Country number 48", "Flag number 105").
- **Outro**: "Pick your next challenge — like and subscribe."

### Retention mechanics
Easy-wins-first ramp · progress-number callouts · rotating filler lines to break
monotony · withhold-then-reveal loop.

### Quality edge over the reference
Ref has **dataset bugs** — Armenia and Austria each appear **twice** (not really 195
unique). A dataset-driven build auto-dedupes → instant correctness win. Answer is
fully **deterministic** (flag→country from CC0 data) = zero hallucination.

---

## Visual spec (Gemini, frame-level)

- **Canvas**: 16:9, 1920×1080. High visual density.
- **Background**: animated swirling radial sunburst, slow clockwise rotation.
  **Color changes per question** (yellow→teal→light-blue→blue gradients...).
- **Flag card**: ~45% canvas width, centered. ~15px white border, ~30px radius,
  soft drop shadow (Y10 blur20 #000 @25%). Entrance: spring scale 0.8→1.0 over ~0.3s.
  Static during question. Exit: scale→0 + fade during wipe.
- **Question header**: "Guess The Flag" (static), heavy rounded sans (~Luckiest Guy),
  ~100pt, white + dark shadow, top-center ~150px from top.
- **Answer placeholder**: empty white rounded rectangle at bottom; answer pops in.
- **Countdown timer**: horizontal **progress bar** between flag and answer slot.
  Fill bright green #39FF14, white track. **4.0s exactly**, depletes linearly R→L.
  No audible tick.
- **Reveal**: country name springs into bottom placeholder (scale 0.5→1.0 ~0.2s),
  bright saturated color, held **2.0s**, confirmed by a "ding/chime" SFX. No confetti.
- **Per-question timeline (~7.0s total)**: 0.0s flag+UI pop in, timer full → 0–4.0s
  deplete → 4.0–4.5s pause → 4.5s answer pops + ding → 4.5–6.5s hold → 6.5s wipe out.
- **Captions**: none (no subtitle track over the VO).
- **Progress/score UI**:
  - Question counter: top-left, magenta circle #FF1493, white bold number.
  - Level indicator: left edge, vertical stack of 4 rounded labels
    EASY/MEDIUM/HARD/IMPOSSIBLE; active = green #32CD32 + white, inactive = grey.
- **Audio bed**: upbeat funky royalty-free electronic, ~120 BPM. SFX: whoosh
  (transition), pop (flag in), ding (reveal).
- **Branding**: intro card "QUIZ BLITZ" + 3D yellow bolt; small bolt watermark
  bottom-right; vertical "QUIZ BLITZ" YouTube-style mark on right edge.
- **Transitions**: fast (<1s) "jagged paint wipe", dark purple #4B0082, L→R. Same
  into level cards.
- **Palette**: #4B0082 purple · #FFD700 yellow · #40E0D0 teal · #32CD32 green ·
  #FF1493 pink.
- **Fonts**: headings ~Luckiest Guy; answers ~Fredoka One / heavy Nunito.

---

## Remotion component spec (data-driven)

```
QuizSequence({ quizData: { level, countries: Country[] }[] })
├─ IntroCard({ title, logoUrl })
├─ per tier: LevelCard({ levelName })
└─ per country: Question({ country:{name,flagUrl}, questionNumber, currentLevel, backgroundColor })
   ├─ SwirlingBackground({ color1, color2 })
   ├─ FlagCard({ imageUrl })
   ├─ ProgressBar({ durationInSeconds: 4 })
   ├─ RevealText({ text, startFrame, color })
   ├─ QuizUI({ questionNumber, activeLevel })   // counter + level rail + watermarks
   └─ JaggedWipe({ direction, color: '#4B0082' })  // custom <TransitionSeries> presentation
```

### Data model
```ts
type Country = { name: string; flagUrl: string; difficulty: 'easy'|'medium'|'hard'|'impossible' };
```
Flag images + names from a **CC0** source (e.g. `hampusborgos/country-flags`,
REST Countries, or Wikidata) — deterministic answers, no model ranking. Dedupe by
ISO code. Difficulty tiering from a recognizability heuristic (population / global
familiarity) or a curated static list.

---

## Build notes
- Mirror the existing `lofi` golden module pattern (engine block + Trigger block +
  Remotion comp + Convex state + R2 output).
- Render in the Trigger.dev cloud image (`maxDuration: 7200` already sized for
  15–35 min long-form). No narration step is strictly required, but the reference
  uses TTS filler + reveals — reuse `voicecraft`/TTS for parity.
- Static SFX/music: source royalty-free beds (Suno bed or a CC0 pack); SFX (whoosh/
  pop/ding) as bundled assets.
