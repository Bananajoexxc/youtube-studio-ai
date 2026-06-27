import React from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type {
  Difficulty,
  QuizProps,
  QuizCardScene,
  QuizLevelScene,
  QuizQuestionScene,
} from "./quizTypes";

/**
 * Quiz composition — renders the capability-driven Quiz golden module. Data-driven
 * from QuizProps (src/lib/quizcraft.ts). Dispatches per `quizKind`: flag (bright,
 * image→text) or music (dark, audio→poster). Self-contained (remotion core +
 * bundled fonts/flags/audio via staticFile) so it bundles for cloud rendering.
 */

const DISPLAY = "'Anton', 'Arial Narrow Bold', sans-serif"; // chunky header/titles
const BODY = "'Fredoka One', 'Arial Black', sans-serif"; // rounded answers + UI
const DIGIT = "'Bebas Neue', 'Arial Narrow', sans-serif"; // countdown number
const PURPLE = "#4B0082";
const GREEN = "#39FF14";
const PINK = "#FF1493";
const ANSWER_INK = "#3b1a6e";
const CYAN = "#60DFFF";
const RING_PURPLE = "#C875FF";
const LEVELS: Difficulty[] = ["EASY", "MEDIUM", "HARD", "IMPOSSIBLE"];
const LEVEL_COLORS: Record<Difficulty, string> = {
  EASY: "#32CD32",
  MEDIUM: "#F4A100",
  HARD: "#FF6B35",
  IMPOSSIBLE: "#E8413C",
};

const FontStyle: React.FC = () => {
  const css = `
    @font-face { font-family: 'Anton'; src: url('${staticFile("fonts/Anton.ttf")}') format('truetype'); font-display: block; }
    @font-face { font-family: 'Fredoka One'; src: url('${staticFile("fonts/FredokaOne.woff2")}') format('woff2'); font-display: block; }
    @font-face { font-family: 'Bebas Neue'; src: url('${staticFile("fonts/BebasNeue.ttf")}') format('truetype'); font-display: block; }
  `;
  return <style>{css}</style>;
};

/* ----------------------------- backgrounds ----------------------------- */

const SwirlingBackground: React.FC<{ colors: [string, string]; seed?: number }> = ({ colors, seed = 0 }) => {
  const frame = useCurrentFrame();
  const rot = (frame * 0.25 + seed * 37) % 360;
  const [c1, c2] = colors;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 42%, ${c1} 0%, ${c2} 100%)` }} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        <div
          style={{
            position: "absolute",
            width: "260%",
            height: "260%",
            background:
              "repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,255,255,0.10) 0deg 7deg, rgba(255,255,255,0) 7deg 14deg)",
            transform: `rotate(${rot}deg)`,
          }}
        />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const sfx = (n: string) => staticFile(`quiz/sfx/${n}.mp3`);

const STARS = Array.from({ length: 64 }, (_, i) => ({
  x: (i * 97.13) % 100,
  y: (i * 53.27) % 100,
  r: ((i * 7) % 3) + 1,
  o: 0.25 + ((i * 13) % 50) / 100,
}));

// Drifting glow particles (deterministic).
const FLOAT = Array.from({ length: 46 }, (_, i) => ({
  x: (i * 89.7) % 100,
  r: ((i * 3) % 3) + 1.6,
  sp: 0.35 + ((i * 7) % 10) / 14,
  ph: (i * 37) % 100,
  base: (i * 61.3) % 100,
}));

const Particles: React.FC<{ color: string; intensity?: number }> = ({ color, intensity = 1 }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {FLOAT.map((p, i) => {
        let y = (p.base - (frame * p.sp) / 3) % 100;
        if (y < 0) y += 100;
        const tw = 0.4 + 0.6 * Math.abs(Math.sin((frame + p.ph) / 18));
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: `${p.x}%`,
              top: `${y}%`,
              width: p.r * 2,
              height: p.r * 2,
              borderRadius: "50%",
              background: color,
              opacity: tw * 0.45 * intensity,
              boxShadow: `0 0 ${p.r * 4}px ${color}`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};

const BURST = Array.from({ length: 34 }, (_, i) => ({ ang: (i / 34) * Math.PI * 2, sp: 7 + ((i * 7) % 9), r: 2 + ((i * 3) % 4) }));

const RevealBurst: React.FC<{ color?: string }> = ({ color = CYAN }) => {
  const frame = useCurrentFrame();
  if (frame > 30) return null;
  const op = interpolate(frame, [0, 30], [1, 0]);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      {BURST.map((b, i) => {
        const dist = b.sp * frame * 4;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              width: b.r * 2,
              height: b.r * 2,
              borderRadius: "50%",
              background: color,
              opacity: op,
              transform: `translate(${Math.cos(b.ang) * dist}px, ${Math.sin(b.ang) * dist}px)`,
              boxShadow: `0 0 8px ${color}`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};

// Drifting nebula glow blobs (screen-blended) for a deep, sophisticated backdrop.
const NEBULA = [
  { x: 30, y: 36, c: "rgba(38,92,210,0.55)", s: 0.14, ph: 0, size: 78 },
  { x: 70, y: 62, c: "rgba(124,64,205,0.5)", s: -0.1, ph: 40, size: 88 },
  { x: 56, y: 24, c: "rgba(22,168,184,0.42)", s: 0.17, ph: 80, size: 64 },
  { x: 40, y: 76, c: "rgba(80,40,170,0.4)", s: -0.12, ph: 120, size: 80 },
];

const DarkBackground: React.FC<{ colors: [string, string]; particles?: boolean }> = ({ colors, particles = true }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 40%, ${colors[0]} 0%, ${colors[1]} 100%)` }}>
      {NEBULA.map((n, i) => {
        const dx = Math.sin((frame * n.s) / 8 + n.ph) * 6;
        const dy = Math.cos((frame * n.s) / 10 + n.ph) * 5;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: `${n.x + dx}%`,
              top: `${n.y + dy}%`,
              width: `${n.size}vw`,
              height: `${n.size}vw`,
              transform: "translate(-50%, -50%)",
              borderRadius: "50%",
              // radial-gradient already gives a soft falloff — no CSS blur (huge
              // per-frame blur was blowing past the render time limit).
              background: `radial-gradient(circle, ${n.c} 0%, rgba(0,0,0,0) 70%)`,
              mixBlendMode: "screen",
            }}
          />
        );
      })}
      {STARS.map((s, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: `${s.x}%`,
            top: `${s.y}%`,
            width: s.r,
            height: s.r,
            borderRadius: "50%",
            background: "#fff",
            opacity: s.o * (0.55 + 0.45 * Math.sin((frame + i * 7) / 22)),
          }}
        />
      ))}
      {particles && <Particles color={CYAN} intensity={0.7} />}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 42%, rgba(0,0,0,0.6) 100%)" }} />
    </AbsoluteFill>
  );
};

// Kinetic text — each word (or letter) springs up + fades in, staggered.
const KineticText: React.FC<{
  text: string;
  style?: React.CSSProperties;
  delay?: number;
  stagger?: number;
  by?: "word" | "letter";
}> = ({ text, style, delay = 0, stagger = 3, by = "word" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const units = by === "letter" ? text.split("") : text.split(" ");
  return (
    <span style={{ display: "inline-flex", flexWrap: "wrap", justifyContent: "center", alignItems: "baseline", ...style }}>
      {units.map((u, i) => {
        const s = spring({ frame: frame - delay - i * stagger, fps, config: { damping: 13, stiffness: 130, mass: 0.6 }, durationInFrames: 16 });
        return (
          <span key={i} style={{ display: "inline-block", transform: `translateY(${interpolate(s, [0, 1], [28, 0])}px)`, opacity: interpolate(s, [0, 1], [0, 1]), whiteSpace: "pre" }}>
            {u}
            {by === "word" && i < units.length - 1 ? " " : ""}
          </span>
        );
      })}
    </span>
  );
};

// Genuine particles orbiting the countdown ring (the reference's plasma/energy).
const RING_DOTS = Array.from({ length: 30 }, (_, i) => ({ a: (i / 30) * Math.PI * 2, sp: 0.4 + ((i * 5) % 6) / 10, ph: i * 11 }));
const RingParticles: React.FC<{ color: string; radius: number; intensity: number }> = ({ color, radius, intensity }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      {RING_DOTS.map((d, i) => {
        const ang = d.a + (frame * d.sp) / 40;
        const r = radius + 7 * Math.sin((frame + d.ph) / 9);
        const sz = (2 + (i % 3)) * (0.7 + 0.6 * intensity);
        const tw = 0.4 + 0.6 * Math.abs(Math.sin((frame + d.ph) / 7));
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              width: sz,
              height: sz,
              borderRadius: "50%",
              background: color,
              transform: `translate(${Math.cos(ang) * r}px, ${Math.sin(ang) * r}px)`,
              opacity: tw * (0.45 + 0.55 * intensity),
              boxShadow: `0 0 ${sz * 3}px ${color}`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};

// Per-scene transition: a quick punch-in scale + a soft-edged directional sweep.
// The cover panel is over-sized and feathered on its leading edge so it FULLY
// covers the frame at f0 and sweeps off with a soft gradient edge — no hard
// chevron / torn-notch artifact (which previously read as a background glitch).
const SCENE_WIPE = 9;
const SceneIn: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const frame = useCurrentFrame();
  const scale = interpolate(frame, [0, SCENE_WIPE], [1.04, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  // 0 → fully covering, 1 → fully off the right edge.
  const t = interpolate(frame, [0, SCENE_WIPE], [0, 1], { extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
  return (
    <AbsoluteFill style={{ transform: `scale(${scale})`, overflow: "hidden" }}>
      {children}
      {frame < SCENE_WIPE && (
        <div
          style={{
            position: "absolute",
            top: "-5%",
            left: "-45%",
            width: "180%",
            height: "110%",
            // soft feather on the LEADING (left) edge — the edge that reveals the scene
            background: "linear-gradient(100deg, rgba(75,0,130,0) 0%, #4B0082 13%, #6C5CE7 100%)",
            transform: `translateX(${t * 135}%)`,
          }}
        />
      )}
    </AbsoluteFill>
  );
};

const JaggedWipe: React.FC<{ wipeFrames: number; color?: string }> = ({ wipeFrames, color = PURPLE }) => {
  const frame = useCurrentFrame();
  if (wipeFrames <= 0 || frame > wipeFrames) return null;
  const p = interpolate(frame, [0, wipeFrames], [0, 125], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill
      style={{ transform: `translateX(${p}%)`, background: color, clipPath: "polygon(0 0, 92% 0, 100% 50%, 92% 100%, 0 100%)" }}
    />
  );
};

/* ------------------------------- flag --------------------------------- */

const FlagHeader: React.FC<{ label: string }> = ({ label }) => {
  const { width } = useVideoConfig();
  return (
    <div style={{ position: "absolute", top: 64, left: 0, right: 0, textAlign: "center" }}>
      <KineticText text={label} by="letter" stagger={1.5} style={{ fontFamily: DISPLAY, fontSize: Math.round(width * 0.05), color: "#fff", letterSpacing: 3, textShadow: "0 4px 0 rgba(0,0,0,0.22), 0 9px 22px rgba(0,0,0,0.35)" }} />
    </div>
  );
};

const FlagCard: React.FC<{ flagPath: string }> = ({ flagPath }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const s = spring({ frame, fps, config: { damping: 12, stiffness: 130, mass: 0.6 }, durationInFrames: 14 });
  const scale = interpolate(s, [0, 1], [0.8, 1]);
  return (
    <div style={{ transform: `scale(${scale})`, lineHeight: 0 }}>
      <Img
        src={staticFile(flagPath)}
        style={{ height: 430, width: "auto", maxWidth: Math.round(width * 0.52), objectFit: "contain", display: "block", border: "14px solid #fff", borderRadius: 24, boxShadow: "0 16px 44px rgba(0,0,0,0.30)" }}
      />
    </div>
  );
};

const CountdownBar: React.FC<{ thinkFrames: number }> = ({ thinkFrames }) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const pct = interpolate(frame, [0, thinkFrames], [100, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ width: Math.round(width * 0.42), height: 30, background: "#fff", borderRadius: 18, padding: 5, boxSizing: "border-box", boxShadow: "0 6px 16px rgba(0,0,0,0.25)" }}>
      <div style={{ width: `${pct}%`, height: "100%", background: GREEN, borderRadius: 14, boxShadow: "0 0 12px rgba(57,255,20,0.7)" }} />
    </div>
  );
};

const AnswerSlot: React.FC<{ name: string; revealAt: number }> = ({ name, revealAt }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const revealed = frame >= revealAt;
  const s = spring({ frame: Math.max(0, frame - revealAt), fps, config: { damping: 11, stiffness: 150, mass: 0.5 }, durationInFrames: 10 });
  const scale = revealed ? interpolate(s, [0, 1], [0.5, 1]) : 1;
  return (
    <div style={{ minWidth: Math.round(width * 0.42), maxWidth: "82%", height: 100, background: "#fff", borderRadius: 24, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 10px 26px rgba(0,0,0,0.28)", padding: "0 46px" }}>
      <span style={{ transform: `scale(${scale})`, fontFamily: BODY, fontSize: 62, color: revealed ? ANSWER_INK : "#cdcdcd", whiteSpace: "nowrap" }}>
        {revealed ? name : "?"}
      </span>
    </div>
  );
};

const FlagUI: React.FC<{ number: number; level?: Difficulty; title: string }> = ({ number, level, title }) => (
  <AbsoluteFill style={{ fontFamily: BODY }}>
    <div style={{ position: "absolute", top: 46, left: 46, width: 128, height: 128, borderRadius: "50%", background: PINK, border: "6px solid #fff", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 8px 22px rgba(0,0,0,0.28)" }}>
      <span style={{ color: "#fff", fontSize: 56 }}>{number}</span>
    </div>
    <div style={{ position: "absolute", left: 40, top: "50%", transform: "translateY(-50%)", display: "flex", flexDirection: "column", gap: 14 }}>
      {LEVELS.map((lv) => {
        const active = lv === level;
        return (
          <div key={lv} style={{ padding: "11px 20px", borderRadius: 15, background: active ? LEVEL_COLORS[lv] : "rgba(0,0,0,0.26)", color: active ? "#fff" : "rgba(255,255,255,0.62)", fontSize: 24, letterSpacing: 1, border: active ? "3px solid #fff" : "3px solid transparent", boxShadow: active ? "0 6px 16px rgba(0,0,0,0.3)" : "none" }}>
            {lv}
          </div>
        );
      })}
    </div>
    <div style={{ position: "absolute", right: 44, bottom: 40, color: "rgba(255,255,255,0.85)", fontFamily: DISPLAY, fontSize: 30, letterSpacing: 2, textShadow: "0 2px 8px rgba(0,0,0,0.4)" }}>
      {title}
    </div>
  </AbsoluteFill>
);

const FlagQuestion: React.FC<{ scene: QuizQuestionScene; title: string }> = ({ scene, title }) => {
  const revealAt = scene.thinkFrames + scene.pauseFrames;
  return (
    <AbsoluteFill>
      <SwirlingBackground colors={scene.bg} seed={scene.number} />
      <FlagHeader label={scene.promptLabel} />
      <AbsoluteFill style={{ paddingTop: 200, paddingBottom: 70, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-start", gap: 34 }}>
        {scene.promptImage && <FlagCard flagPath={scene.promptImage} />}
        <CountdownBar thinkFrames={scene.thinkFrames} />
        <AnswerSlot name={scene.revealText} revealAt={revealAt} />
      </AbsoluteFill>
      <FlagUI number={scene.number} level={scene.level} title={title} />
      <JaggedWipe wipeFrames={scene.wipeFrames} />
    </AbsoluteFill>
  );
};

/* ------------------------------- trivia ------------------------------- */

const TriviaAnswer: React.FC<{ image?: string; answer: string; revealAt: number }> = ({ image, answer, revealAt }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const s = spring({ frame: Math.max(0, frame - revealAt), fps, config: { damping: 12, stiffness: 120, mass: 0.7 }, durationInFrames: 16 });
  const scale = interpolate(s, [0, 1], [0.7, 1]);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20, transform: `scale(${scale})` }}>
      {image && (
        <div style={{ width: Math.round(width * 0.4), aspectRatio: "16 / 9", borderRadius: 18, overflow: "hidden", border: "8px solid #fff", boxShadow: "0 16px 44px rgba(0,0,0,0.35)", backgroundColor: "#000" }}>
          <Img src={staticFile(image)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </div>
      )}
      <div style={{ background: "#fff", borderRadius: 20, padding: "12px 42px", maxWidth: "74%", boxShadow: "0 10px 26px rgba(0,0,0,0.28)" }}>
        <span style={{ fontFamily: BODY, fontSize: Math.round(width * 0.028), color: ANSWER_INK, textAlign: "center", display: "block" }}>{answer}</span>
      </div>
    </div>
  );
};

const TriviaQuestion: React.FC<{ scene: QuizQuestionScene; title: string }> = ({ scene, title }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const revealAt = scene.thinkFrames + scene.pauseFrames;
  const revealed = frame >= revealAt;
  const kick = interpolate(frame, [0, 12], [0, 1], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill>
      <SwirlingBackground colors={scene.bg} seed={scene.number} />
      <Audio src={sfx("whoosh")} volume={0.4} />
      {[3, 2, 1].map((k) => (
        <Sequence key={k} from={Math.max(0, scene.thinkFrames - k * fps)} durationInFrames={Math.round(0.25 * fps)}>
          <Audio src={sfx("tick")} volume={0.16} />
        </Sequence>
      ))}
      <Sequence from={revealAt}>
        <Audio src={sfx("impact")} volume={0.45} />
      </Sequence>
      <Sequence from={revealAt + 4}>
        <Audio src={sfx("title")} volume={0.5} />
      </Sequence>
      <AbsoluteFill style={{ paddingTop: 60, paddingBottom: 52, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-start", gap: 24 }}>
        <span style={{ opacity: kick, transform: `translateY(${interpolate(kick, [0, 1], [-14, 0])}px)`, fontFamily: DISPLAY, fontSize: Math.round(width * 0.034), color: "#fff", letterSpacing: 3, textShadow: "0 3px 0 rgba(0,0,0,0.2), 0 8px 20px rgba(0,0,0,0.32)" }}>
          {scene.promptLabel}
        </span>
        <div style={{ maxWidth: "82%", background: "rgba(0,0,0,0.28)", borderRadius: 24, padding: "22px 46px", textAlign: "center" }}>
          <span style={{ fontFamily: BODY, fontSize: Math.round(width * 0.028), color: "#fff", lineHeight: 1.25, textShadow: "0 3px 12px rgba(0,0,0,0.45)" }}>
            {scene.promptText}
          </span>
        </div>
        {!revealed ? (
          <CountdownBar thinkFrames={scene.thinkFrames} />
        ) : (
          <TriviaAnswer image={scene.revealImage} answer={scene.revealText} revealAt={revealAt} />
        )}
      </AbsoluteFill>
      <FlagUI number={scene.number} level={scene.level} title={title} />
      <JaggedWipe wipeFrames={scene.wipeFrames} />
    </AbsoluteFill>
  );
};

/* ------------------------------- music -------------------------------- */

const MusicHeader: React.FC<{ label: string }> = ({ label }) => {
  const { width } = useVideoConfig();
  return (
    <div style={{ position: "absolute", top: 70, left: 0, right: 0, textAlign: "center" }}>
      <KineticText text={label} by="letter" stagger={1.5} style={{ fontFamily: DISPLAY, fontSize: Math.round(width * 0.04), color: "#cfe9ff", letterSpacing: 4, textShadow: `0 0 18px rgba(96,223,255,0.5)` }} />
    </div>
  );
};

const MusicNumberCard: React.FC<{ number: number }> = ({ number }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame, fps, durationInFrames: 12, config: { damping: 11, stiffness: 140 } });
  const scale = interpolate(s, [0, 1], [0.3, 1]);
  const rot = interpolate(s, [0, 1], [-10, 0]);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", flexDirection: "column" }}>
      <Audio src={sfx("whoosh")} volume={0.45} />
      <Sequence from={3}>
        <Audio src={sfx("impact")} volume={0.28} />
      </Sequence>
      <KineticText text="SONG NUMBER" by="letter" stagger={1.6} style={{ fontFamily: BODY, fontSize: 44, color: "#9fb3c8", letterSpacing: 12 }} />
      <div style={{ transform: `scale(${scale}) rotate(${rot}deg)`, fontFamily: DISPLAY, fontSize: 280, color: "#fff", textShadow: "0 0 50px rgba(96,223,255,0.7)" }}>
        {number}
      </div>
    </AbsoluteFill>
  );
};

const CountdownRing: React.FC<{ thinkFrames: number }> = ({ thinkFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const secsLeft = (thinkFrames - frame) / fps;
  const remaining = Math.max(0, Math.ceil((thinkFrames - frame) / fps));
  const progress = Math.min(1, Math.max(0, frame / thinkFrames));
  const R = 220;
  const C = 2 * Math.PI * R;
  // cyan → amber → red as time runs out
  const color = secsLeft <= 3 ? "#FF4D4D" : secsLeft <= 6 ? "#FFB020" : CYAN;
  // per-second "punch": scale pops on each integer-second boundary
  const intoSec = (frame % fps) / fps;
  const pop = interpolate(intoSec, [0, 0.12, 0.5], [1.12, 1.0, 1.0], { extrapolateRight: "clamp" });
  const glow = secsLeft <= 3 ? 42 : 26;
  // tension shake in the final ~2.5s
  const shakeAmp = secsLeft <= 2.5 ? interpolate(secsLeft, [0, 2.5], [9, 0], { extrapolateLeft: "clamp" }) : 0;
  const shakeX = Math.sin(frame * 1.7) * shakeAmp;
  const shakeY = Math.cos(frame * 2.1) * shakeAmp * 0.6;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `translate(${shakeX}px, ${shakeY}px)` }}>
      <svg width={520} height={520} style={{ filter: `drop-shadow(0 0 ${glow}px ${color})`, transform: `scale(${pop})` }}>
        <circle cx={260} cy={260} r={R} stroke="rgba(255,255,255,0.08)" strokeWidth={18} fill="none" />
        <circle
          cx={260}
          cy={260}
          r={R}
          stroke={color}
          strokeWidth={18}
          fill="none"
          strokeDasharray={C}
          strokeDashoffset={C * progress}
          strokeLinecap="round"
          transform="rotate(-90 260 260)"
        />
      </svg>
      <RingParticles color={color} radius={R} intensity={secsLeft <= 3 ? 1 : secsLeft <= 6 ? 0.6 : 0.35} />
      <div style={{ position: "absolute", fontFamily: DIGIT, fontSize: 210, color: "#fff", textShadow: `0 0 ${glow}px ${color}`, transform: `scale(${pop})` }}>
        {remaining}
      </div>
    </AbsoluteFill>
  );
};

const MusicThink: React.FC<{ scene: QuizQuestionScene }> = ({ scene }) => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill>
      <MusicHeader label={scene.promptLabel} />
      <CountdownRing thinkFrames={scene.thinkFrames} />
      {/* tension ticks in the final 3 seconds (subtle, under the music) */}
      {[3, 2, 1].map((k) => (
        <Sequence key={k} from={Math.max(0, scene.thinkFrames - k * fps)} durationInFrames={Math.round(0.25 * fps)}>
          <Audio src={sfx("tick")} volume={0.16} />
        </Sequence>
      ))}
      {/* riser into the reveal */}
      <Sequence from={Math.max(0, scene.thinkFrames - Math.round(1.6 * fps))} durationInFrames={Math.round(1.8 * fps)}>
        <Audio src={sfx("riser")} volume={0.25} />
      </Sequence>
    </AbsoluteFill>
  );
};

const MusicReveal: React.FC<{ scene: QuizQuestionScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width, durationInFrames } = useVideoConfig();
  // Ken-Burns zoom across the whole reveal + a fast fade-in.
  const zoom = interpolate(frame, [0, durationInFrames], [1.14, 1.02], { extrapolateRight: "clamp" });
  const imgOp = interpolate(frame, [0, 8], [0, 1], { extrapolateRight: "clamp" });
  const flash = interpolate(frame, [0, 9], [0.85, 0], { extrapolateRight: "clamp" });
  // Title springs up; credit + underline follow.
  const ts = spring({ frame: Math.max(0, frame - 4), fps, config: { damping: 13, stiffness: 120, mass: 0.7 }, durationInFrames: 20 });
  const titleY = interpolate(ts, [0, 1], [60, 0]);
  const titleScale = interpolate(ts, [0, 1], [0.8, 1]);
  const lineW = interpolate(ts, [0, 1], [0, Math.round(width * 0.18)]);
  const subOp = interpolate(frame, [16, 28], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  const posterSpring = spring({ frame, fps, config: { damping: 14, stiffness: 110, mass: 0.8 }, durationInFrames: 22 });
  const ps = interpolate(posterSpring, [0, 1], [0.86, 1]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <Audio src={sfx("impact")} volume={0.45} />
      <Sequence from={4}>
        <Audio src={sfx("title")} volume={0.5} />
      </Sequence>
      {scene.revealImage ? (
        <>
          {/* blurred cover backdrop (fills 16:9 behind the portrait poster) */}
          <AbsoluteFill style={{ opacity: imgOp }}>
            <Img src={staticFile(scene.revealImage)} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${zoom * 1.18})`, filter: "blur(30px) brightness(0.45)" }} />
          </AbsoluteFill>
          {/* sharp, fully-visible poster */}
          <AbsoluteFill style={{ opacity: imgOp, alignItems: "center", justifyContent: "center", paddingBottom: 150 }}>
            <Img src={staticFile(scene.revealImage)} style={{ height: "78%", width: "auto", maxWidth: "44%", objectFit: "contain", transform: `scale(${ps})`, borderRadius: 8, boxShadow: "0 24px 70px rgba(0,0,0,0.75)" }} />
          </AbsoluteFill>
        </>
      ) : (
        <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 40%, #15213f, #05070f)", transform: `scale(${zoom})` }} />
      )}
      <RevealBurst />
      <AbsoluteFill style={{ background: "linear-gradient(to top, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.55) 18%, rgba(0,0,0,0) 42%)" }} />
      <AbsoluteFill style={{ backgroundColor: "#fff", opacity: flash }} />
      <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 64 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", transform: `translateY(${titleY}px)` }}>
          <KineticText text={scene.revealText} by="word" delay={5} stagger={2.5} style={{ fontFamily: DISPLAY, fontSize: Math.round(width * 0.055), color: "#fff", letterSpacing: 2, textShadow: "0 4px 22px rgba(0,0,0,0.95)" }} />
          <div style={{ width: lineW, height: 4, background: CYAN, borderRadius: 2, marginTop: 14, boxShadow: `0 0 14px ${CYAN}` }} />
          {scene.revealSubtitle && (
            <span style={{ opacity: subOp, marginTop: 12, fontFamily: BODY, fontSize: Math.round(width * 0.019), color: "#cfe9ff", textAlign: "center", textShadow: "0 2px 10px rgba(0,0,0,0.95)" }}>
              {scene.revealSubtitle}
            </span>
          )}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const MusicQuestion: React.FC<{ scene: QuizQuestionScene }> = ({ scene }) => {
  const { fps } = useVideoConfig();
  const thinkLen = scene.thinkFrames + scene.pauseFrames;
  const revealFrom = scene.numberFrames + thinkLen;
  const musicLen = thinkLen + scene.revealFrames;
  const musicFadeStart = musicLen - Math.round(0.7 * fps);
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <DarkBackground colors={scene.bg} />
      {scene.numberFrames > 0 && (
        <Sequence durationInFrames={scene.numberFrames}>
          <MusicNumberCard number={scene.number} />
        </Sequence>
      )}
      {/* music plays through think AND the reveal — fades only just before the poster leaves */}
      {scene.audioPath && (
        <Sequence from={scene.numberFrames} durationInFrames={musicLen}>
          <Audio
            src={staticFile(scene.audioPath)}
            startFrom={scene.audioStartFrames}
            volume={(f) => interpolate(f, [musicFadeStart, musicLen], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
          />
        </Sequence>
      )}
      <Sequence from={scene.numberFrames} durationInFrames={thinkLen}>
        <MusicThink scene={scene} />
      </Sequence>
      <Sequence from={revealFrom} durationInFrames={scene.revealFrames}>
        <MusicReveal scene={scene} />
      </Sequence>
    </AbsoluteFill>
  );
};

/* ------------------------- cards + dispatch --------------------------- */

const LevelCardScene: React.FC<{ scene: QuizLevelScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const s = spring({ frame, fps, config: { damping: 12 }, durationInFrames: 14 });
  const scale = interpolate(s, [0, 1], [0.6, 1]);
  return (
    <AbsoluteFill>
      <SwirlingBackground colors={scene.bg} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", flexDirection: "column" }}>
        <div style={{ fontFamily: BODY, fontSize: Math.round(width * 0.028), color: "#fff", letterSpacing: 8, opacity: 0.9 }}>
          LEVEL {scene.index} / {scene.total}
        </div>
        <div style={{ transform: `scale(${scale})`, marginTop: 12, fontFamily: DISPLAY, fontSize: Math.round(width * 0.13), color: "#fff", letterSpacing: 4, textShadow: `0 8px 0 ${LEVEL_COLORS[scene.level]}, 0 16px 34px rgba(0,0,0,0.4)` }}>
          {scene.level}
        </div>
      </AbsoluteFill>
      <JaggedWipe wipeFrames={scene.wipeFrames} />
    </AbsoluteFill>
  );
};

const CardScene: React.FC<{ scene: QuizCardScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const isDark = scene.theme === "dark";
  const s = spring({ frame, fps, config: { damping: 13 }, durationInFrames: 16 });
  const scale = interpolate(s, [0, 1], [0.7, 1]);
  return (
    <AbsoluteFill>
      {isDark ? <DarkBackground colors={scene.bg} /> : <SwirlingBackground colors={scene.bg} />}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", flexDirection: "column", textAlign: "center", padding: "0 8%" }}>
        <KineticText text={scene.title} by="word" stagger={3} style={{ fontFamily: DISPLAY, fontSize: Math.round(width * 0.085), color: "#fff", letterSpacing: 4, textShadow: isDark ? "0 0 30px rgba(96,223,255,0.45)" : "0 6px 0 rgba(0,0,0,0.22), 0 12px 30px rgba(0,0,0,0.4)" }} />
        <div style={{ marginTop: 26, fontFamily: BODY, fontSize: Math.round(width * 0.026), color: isDark ? "#cfe9ff" : "#fff", opacity: 0.95, textShadow: "0 3px 10px rgba(0,0,0,0.4)" }}>
          {scene.subtitle}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const QuestionScene: React.FC<{ scene: QuizQuestionScene; title: string }> = ({ scene, title }) => {
  if (scene.quizKind === "music") return <MusicQuestion scene={scene} />;
  if (scene.quizKind === "trivia") return <TriviaQuestion scene={scene} title={title} />;
  return <FlagQuestion scene={scene} title={title} />;
};

export const Quiz: React.FC<QuizProps> = ({ scenes, title, quizKind }) => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#101014" }}>
      <FontStyle />
      {quizKind !== "music" && <Audio src={staticFile("quiz/beds/quiz-bed.mp3")} loop volume={0.1} />}
      {scenes.map((scene, i) => (
        <Sequence key={i} from={scene.from} durationInFrames={scene.durationInFrames}>
          <SceneIn>
            {scene.kind === "question" ? (
              <QuestionScene scene={scene} title={title} />
            ) : scene.kind === "level" ? (
              <LevelCardScene scene={scene} />
            ) : (
              <CardScene scene={scene} />
            )}
          </SceneIn>
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
