# Guess-the-Film-Music — Capability Spec

Second capability of the Quiz golden module. Reference: Gemini analysis of
`youtube.com/watch?v=sLoBacOrYWw`.

## Format
- 16:9 1920×1080. Dark theme. One audio clip per question.
- **Per-question (ref 23s; ours configurable, default 9s play):**
  - **Number card** (~3s): "SONG NUMBER X" on black.
  - **Think** (ref 15s → ours **9s**): the clip plays + a glowing countdown **ring**
    (cyan→purple as it ends) with a big digital number; black bg + faint starfield.
  - **Reveal** (~4-5s): full-frame movie **poster** + **title** (lower third).
    Audio hard-cuts / fast-fades (~0.5s) at the reveal.
  - Transitions: hard cuts (fast pacing).
- **Intro:** "here's how it works" / "name the movie" cards. No difficulty tiers.
- **Audio:** clip per question via Remotion `<Audio src volume>`; volume fades to 0
  in the last ~0.5s of the think phase. No bed, no TTS, minimal SFX.
- **Palette:** black `#000`, cyan `#60DFFF`, purple accent `#C875FF`, light grey text.
- **Fonts:** big condensed number (Bebas/Anton); clean sans labels.

## Licensing note (important)
Real film-theme audio = **Content-ID risk** (the research flagged "guess the song").
Production options: licensed library, **public-domain classical-in-film recordings**
(e.g. Musopen — 2001/Apocalypse Now/Clockwork Orange), or original cues. The engine
accepts any audio clip, so the source is a per-channel decision.

## Engine mapping
Same Quiz engine + a `music` capability (standalone). Question = `{ audioPath,
revealImage, revealText }`; `numberCard: true`, `useLevels: false`, `theme: 'dark'`.
