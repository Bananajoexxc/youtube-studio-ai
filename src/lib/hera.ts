/**
 * HERA — text-to-motion-graphics client (https://hera.video).
 *
 * Hera renders DESIGNED motion graphics from a text prompt (maps, cut-aways,
 * kinetic infographics, route lines, cross-sections) — the explainer/diagram
 * shots that complement DOCUMOTION's photographic + 3D geo work. Async REST:
 *
 *   createHeraVideo(prompt, outputs) → video_id
 *   pollHeraVideo(video_id)          → file_url(s) when status === "success"
 *   craftHeraMotion(...)             → create + poll + return the mp4 URL
 *
 * Auth: header `x-api-key`, from env HERA_API_KEY (mirror into the vault).
 *
 * PROMPTING (learned): Hera is a MOTION-GRAPHICS engine, not photoreal video —
 * prompt it like an art director briefing After Effects. Name the SHOT TYPE
 * (top-down map / rotating globe / architectural cross-section / kinetic
 * stat), the MOTION (push in, crane down, line draws on, marker pings), the
 * PALETTE (hex or named), the STYLE ("premium documentary infographic"), and
 * the on-screen LABELS verbatim. Be specific about subject + colour + motion.
 */
type Logger = (msg: string) => void;

const HERA_BASE = process.env.HERA_API_BASE || "https://api.hera.video/v1";

export type HeraFormat = "mp4" | "prores" | "webm" | "gif";
export type HeraAspect = "16:9" | "9:16" | "1:1" | "4:5";
export type HeraFps = "24" | "25" | "30" | "60";
export type HeraResolution = "360p" | "480p" | "720p" | "1080p" | "4k";

export interface HeraOutput {
  format: HeraFormat;
  aspect_ratio: HeraAspect;
  fps: HeraFps;
  resolution: HeraResolution;
}
export interface HeraAsset {
  type: "image" | "video" | "audio" | "font" | "csv";
  url: string;
}
export interface CreateHeraInput {
  prompt: string;
  durationSeconds?: number; // 1–120
  outputs?: HeraOutput[]; // default one 1080p 16:9 30fps mp4
  referenceImageUrls?: string[]; // up to 5
  referenceVideoUrl?: string;
  styleId?: string;
  parentVideoId?: string; // iterate on a prior video / start from a template
  assets?: HeraAsset[];
}
export interface HeraStatus {
  video_id: string;
  project_url?: string;
  status: "in-progress" | "success" | "failed";
  outputs: { status: "in-progress" | "success" | "failed"; file_url?: string | null; config: HeraOutput; error?: string }[];
}

function heraKey(): string {
  const k = process.env.HERA_API_KEY;
  if (!k) throw new Error("hera: HERA_API_KEY not set (add it to the vault + env)");
  return k;
}

async function heraFetch(path: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(`${HERA_BASE}${path}`, {
    ...init,
    headers: { "x-api-key": heraKey(), "content-type": "application/json", ...(init?.headers || {}) },
  });
  const text = await res.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { raw: text };
  }
  if (!res.ok) throw new Error(`hera ${path} → ${res.status}: ${text.slice(0, 300)}`);
  return body;
}

const DEFAULT_OUTPUT: HeraOutput = { format: "mp4", aspect_ratio: "16:9", fps: "30", resolution: "1080p" };

/** Queue a motion-graphics job. Returns the video_id (+ project_url). */
export async function createHeraVideo(input: CreateHeraInput, log?: Logger): Promise<{ video_id: string; project_url?: string }> {
  const body: Record<string, unknown> = { prompt: input.prompt, outputs: input.outputs?.length ? input.outputs : [DEFAULT_OUTPUT] };
  if (input.durationSeconds) body.duration_seconds = Math.max(1, Math.min(120, input.durationSeconds));
  if (input.referenceImageUrls?.length) body.reference_image_urls = input.referenceImageUrls.slice(0, 5);
  if (input.referenceVideoUrl) body.reference_video_url = input.referenceVideoUrl;
  if (input.styleId) body.style_id = input.styleId;
  if (input.parentVideoId) body.parent_video_id = input.parentVideoId;
  if (input.assets?.length) body.assets = input.assets;
  const r = (await heraFetch("/videos", { method: "POST", body: JSON.stringify(body) })) as { video_id: string; project_url?: string };
  log?.(`hera: queued ${r.video_id}`);
  return r;
}

/** One status read. */
export async function getHeraVideo(videoId: string): Promise<HeraStatus> {
  return (await heraFetch(`/videos/${videoId}`)) as HeraStatus;
}

/** Poll until the job is terminal; return the first succeeded output's file_url. */
export async function pollHeraVideo(
  videoId: string,
  opts: { timeoutMs?: number; intervalMs?: number; log?: Logger } = {},
): Promise<{ status: HeraStatus["status"]; fileUrl: string | null; all: HeraStatus }> {
  const timeoutMs = opts.timeoutMs ?? 12 * 60_000;
  const intervalMs = opts.intervalMs ?? 12_000;
  const started = Date.now();
  // NOTE: Date.now() is fine here (real client, not a deterministic workflow).
  for (;;) {
    const s = await getHeraVideo(videoId);
    if (s.status !== "in-progress") {
      const ok = s.outputs.find((o) => o.status === "success" && o.file_url);
      opts.log?.(`hera: ${videoId} → ${s.status}${ok ? "" : " (no file)"}`);
      return { status: s.status, fileUrl: ok?.file_url ?? null, all: s };
    }
    if (Date.now() - started > timeoutMs) throw new Error(`hera: ${videoId} still in-progress after ${Math.round(timeoutMs / 1000)}s`);
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

/** Create + poll. Returns the rendered file URL (throws on failure). */
export async function craftHeraMotion(input: CreateHeraInput, opts: { timeoutMs?: number; intervalMs?: number; log?: Logger } = {}): Promise<{ videoId: string; fileUrl: string; projectUrl?: string; all: HeraStatus }> {
  const { video_id, project_url } = await createHeraVideo(input, opts.log);
  const r = await pollHeraVideo(video_id, opts);
  if (r.status !== "success" || !r.fileUrl) {
    const err = r.all.outputs.map((o) => o.error).filter(Boolean).join("; ");
    throw new Error(`hera: job ${video_id} ${r.status}${err ? ` — ${err}` : ""}`);
  }
  return { videoId: video_id, fileUrl: r.fileUrl, projectUrl: project_url, all: r.all };
}
