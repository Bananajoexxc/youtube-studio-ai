import React, { useMemo } from "react";
import {
  AbsoluteFill,
  OffthreadVideo,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { MotivationalSpeechProps, SpeechWord, SpeechSegment } from "./speechTypes";

/**
 * MotivationalSpeech — the Speechcraft golden module composition (the
 * "Motivation Lesson" look). Real speech footage wrapped in a vintage broadcast
 * frame: desaturated + blue-tinted + film-grained + vignetted, with word-synced
 * karaoke captions, a top-right segment "channel bug" (n/total + speaker), and an
 * overall progress bar. Data-driven from a Whisper-aligned plan (speechTypes.ts).
 * Self-contained (remotion core + bundled font + the montage via src) so it
 * bundles for cloud rendering, same discipline as Quiz.tsx.
 */

const DISPLAY = "'Anton', 'Arial Narrow Bold', sans-serif";
const HILITE = "#FFD23F"; // active-word yellow

const FontStyle: React.FC = () => (
  <style>{`@font-face { font-family: 'Anton'; src: url('${staticFile("fonts/Anton.ttf")}') format('truetype'); font-display: block; }`}</style>
);

/** Cheap film grain: a static SVG turbulence tile translated per-frame. */
const GRAIN_URI =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)' opacity='0.5'/></svg>`,
  );

/** Group words into short caption chunks: break on sentence punctuation, a long
 * gap, or a max word/char budget — the punchy 2-4-word motivation-edit cadence. */
function chunkWords(words: SpeechWord[]): { start: number; end: number; words: SpeechWord[] }[] {
  const chunks: { start: number; end: number; words: SpeechWord[] }[] = [];
  let cur: SpeechWord[] = [];
  let chars = 0;
  const flush = () => {
    if (cur.length) {
      chunks.push({ start: cur[0].start, end: cur[cur.length - 1].end, words: cur });
      cur = [];
      chars = 0;
    }
  };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    cur.push(w);
    chars += w.text.length + 1;
    const endsSentence = /[.!?]$/.test(w.text);
    const next = words[i + 1];
    const gap = next ? next.start - w.end : Infinity;
    if (endsSentence || chars >= 26 || cur.length >= 4 || gap > 450) flush();
  }
  flush();
  return chunks;
}

/** Top-right segment channel bug: channel label + n/total + speaker. */
const ChannelBug: React.FC<{ seg?: SpeechSegment; channel: string; segProgress: number }> = ({
  seg,
  channel,
  segProgress,
}) => (
  <div
    style={{
      position: "absolute",
      top: 40,
      right: 40,
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-end",
      gap: 8,
      fontFamily: DISPLAY,
    }}
  >
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        background: "rgba(8,10,18,0.55)",
        border: "1px solid rgba(255,255,255,0.25)",
        borderRadius: 10,
        padding: "8px 14px",
        backdropFilter: "blur(2px)",
      }}
    >
      <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#E8413C", boxShadow: "0 0 10px #E8413C" }} />
      <span style={{ color: "#fff", fontSize: 22, letterSpacing: 2 }}>{channel}</span>
      {seg && <span style={{ color: HILITE, fontSize: 22 }}>{seg.index}/{seg.total}</span>}
    </div>
    {seg && (
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ color: "rgba(255,255,255,0.85)", fontSize: 26, textShadow: "0 2px 6px rgba(0,0,0,0.7)" }}>
          {seg.label}
        </span>
      </div>
    )}
    {/* segment progress sliver */}
    <div style={{ width: 150, height: 5, borderRadius: 3, background: "rgba(255,255,255,0.18)", overflow: "hidden" }}>
      <div style={{ width: `${Math.round(segProgress * 100)}%`, height: "100%", background: HILITE }} />
    </div>
  </div>
);

const Captions: React.FC<{ chunks: ReturnType<typeof chunkWords>; ms: number; width: number }> = ({
  chunks,
  ms,
  width,
}) => {
  // active chunk = last chunk whose start has passed; hold until next starts.
  let active = -1;
  for (let i = 0; i < chunks.length; i++) {
    if (chunks[i].start <= ms + 60) active = i;
    else break;
  }
  if (active < 0) return null;
  const chunk = chunks[active];
  // fade/pop in over the first 140ms of the chunk
  const age = ms - chunk.start;
  const pop = interpolate(age, [0, 140], [0.86, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const op = interpolate(age, [0, 120], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: "16%",
        display: "flex",
        justifyContent: "center",
        padding: "0 6%",
        opacity: op,
        transform: `scale(${pop})`,
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: "0 18px",
          maxWidth: Math.round(width * 0.9),
          fontFamily: DISPLAY,
          fontSize: 92,
          lineHeight: 1.05,
          textTransform: "uppercase",
        }}
      >
        {chunk.words.map((w, i) => {
          const on = ms >= w.start - 40 && ms <= w.end + 120;
          return (
            <span
              key={i}
              style={{
                color: on ? HILITE : "#fff",
                WebkitTextStroke: "3px #000",
                textShadow: "0 6px 18px rgba(0,0,0,0.65)",
                transform: on ? "translateY(-4px)" : "none",
                transition: "none",
              }}
            >
              {w.text}
            </span>
          );
        })}
      </div>
    </div>
  );
};

export const MotivationalSpeech: React.FC<MotivationalSpeechProps> = (props) => {
  const { videoSrc, words, segments, speaker, topic, channel = "MOTIVATION LESSON", grade = "vintage" } = props;
  const resolvedSrc = /^https?:\/\//.test(videoSrc) ? videoSrc : staticFile(videoSrc);
  const frame = useCurrentFrame();
  const { fps, width, durationInFrames } = useVideoConfig();
  const ms = (frame / fps) * 1000;
  const chunks = useMemo(() => chunkWords(words), [words]);
  const seg = segments.find((s) => ms >= s.start && ms < s.end) ?? segments[segments.length - 1];
  const segProgress = seg ? Math.min(1, Math.max(0, (ms - seg.start) / Math.max(1, seg.end - seg.start))) : 0;
  const overall = frame / Math.max(1, durationInFrames);
  const vintage = grade === "vintage";

  // intro speaker/topic lower-third for the first 3s
  const introOp = interpolate(frame, [0, 12, fps * 3 - 12, fps * 3], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  // subtle grain drift
  const gx = (frame * 7) % 160;
  const gy = (frame * 11) % 160;

  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <FontStyle />
      <AbsoluteFill>
        <OffthreadVideo
          src={resolvedSrc}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            filter: vintage ? "saturate(0.5) contrast(1.12) brightness(0.95)" : "none",
          }}
        />
      </AbsoluteFill>

      {vintage && (
        <>
          {/* cool broadcast tint */}
          <AbsoluteFill style={{ background: "rgba(20,40,80,0.16)", mixBlendMode: "screen" }} />
          {/* scanlines */}
          <AbsoluteFill
            style={{
              backgroundImage: "repeating-linear-gradient(0deg, rgba(0,0,0,0.16) 0px, rgba(0,0,0,0.16) 1px, transparent 2px, transparent 3px)",
              mixBlendMode: "multiply",
              opacity: 0.5,
            }}
          />
          {/* moving film grain */}
          <AbsoluteFill
            style={{
              backgroundImage: `url("${GRAIN_URI}")`,
              backgroundPosition: `${gx}px ${gy}px`,
              opacity: 0.08,
              mixBlendMode: "overlay",
            }}
          />
          {/* vignette */}
          <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 46%, transparent 52%, rgba(0,0,0,0.66) 100%)" }} />
        </>
      )}

      <ChannelBug seg={seg} channel={channel} segProgress={segProgress} />

      {/* intro lower-third */}
      <div
        style={{
          position: "absolute",
          left: 56,
          bottom: "30%",
          opacity: introOp,
          fontFamily: DISPLAY,
          textShadow: "0 4px 16px rgba(0,0,0,0.8)",
        }}
      >
        <div style={{ color: "#fff", fontSize: 84, lineHeight: 1, textTransform: "uppercase", WebkitTextStroke: "2px #000" }}>
          {speaker}
        </div>
        <div style={{ color: HILITE, fontSize: 36, marginTop: 6, letterSpacing: 1 }}>{topic}</div>
      </div>

      <Captions chunks={chunks} ms={ms} width={width} />

      {/* overall progress bar */}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 8, background: "rgba(255,255,255,0.12)" }}>
        <div style={{ width: `${overall * 100}%`, height: "100%", background: HILITE, boxShadow: "0 0 12px rgba(255,210,63,0.7)" }} />
      </div>
    </AbsoluteFill>
  );
};
