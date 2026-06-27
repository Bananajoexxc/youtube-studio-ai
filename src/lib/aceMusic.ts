/**
 * ACE-Step music generation via fal.ai — the FREE/open music model for the quiz
 * (and other) pipelines, replacing the paid Suno/Mureka providers. Pure HTTP +
 * FAL_KEY (vault service "fal"); runs identically locally and in the Trigger
 * cloud. Uses fal's QUEUE API (generation takes ~10-40s).
 *
 *   POST https://queue.fal.run/{model}  { tags, lyrics, duration } -> { request_id }
 *   GET  {status_url}  -> { status }
 *   GET  {response_url} -> { audio: { url } }
 */
const FAL_QUEUE_BASE = "https://queue.fal.run";

/** Pinned ACE-Step model (override via env). */
export const FAL_ACE_MODEL = process.env.FAL_ACE_MODEL ?? "fal-ai/ace-step";

export class AceMusicError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AceMusicError";
  }
}

function falKey(): string {
  const k = process.env.FAL_KEY;
  if (!k) throw new AceMusicError("FAL_KEY missing (vault service 'fal')");
  return k;
}

interface QueueSubmit {
  request_id?: string;
  status_url?: string;
  response_url?: string;
}

function extractAudioUrl(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const o = payload as Record<string, unknown>;
  const a = o.audio as Record<string, unknown> | undefined;
  if (a && typeof a.url === "string") return a.url;
  if (typeof o.audio_url === "string") return o.audio_url as string;
  if (typeof o.url === "string") return o.url as string;
  const af = o.audio_file as Record<string, unknown> | undefined;
  if (af && typeof af.url === "string") return af.url as string;
  return undefined;
}

export interface AceMusicResult {
  url: string;
  jobId: string;
  model: string;
}

/**
 * Generate one instrumental music clip with ACE-Step on fal and poll to
 * completion. `prompt` = style tags (genre/mood/instruments). Throws on failure
 * so callers can surface it loudly.
 */
export async function generateAceMusic(args: {
  prompt: string;
  durationSec?: number;
  /** Lyrics or instrumental marker (default instrumental). */
  lyrics?: string;
  model?: string;
  pollIntervalMs?: number;
  timeoutMs?: number;
}): Promise<AceMusicResult> {
  const model = args.model ?? FAL_ACE_MODEL;
  const body = {
    tags: args.prompt,
    lyrics: args.lyrics ?? "[inst]",
    duration: args.durationSec ?? 30,
  };

  const submitRes = await fetch(`${FAL_QUEUE_BASE}/${model}`, {
    method: "POST",
    headers: { Authorization: `Key ${falKey()}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const submit = (await submitRes.json().catch(() => ({}))) as QueueSubmit;
  if (!submitRes.ok || !submit.request_id) {
    throw new AceMusicError(
      `ace submit failed: HTTP ${submitRes.status} ${JSON.stringify(submit).slice(0, 240)}`,
    );
  }
  const id = submit.request_id;
  const statusUrl = submit.status_url ?? `${FAL_QUEUE_BASE}/${model}/requests/${id}/status`;
  const responseUrl = submit.response_url ?? `${FAL_QUEUE_BASE}/${model}/requests/${id}`;

  const deadline = Date.now() + (args.timeoutMs ?? 300_000);
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, args.pollIntervalMs ?? 4000));
    const sRes = await fetch(statusUrl, { headers: { Authorization: `Key ${falKey()}` } });
    const s = (await sRes.json().catch(() => ({}))) as { status?: string };
    if (s.status === "COMPLETED") {
      const rRes = await fetch(responseUrl, { headers: { Authorization: `Key ${falKey()}` } });
      const payload = await rRes.json().catch(() => ({}));
      if (!rRes.ok) {
        throw new AceMusicError(`ace result fetch failed: HTTP ${rRes.status} ${JSON.stringify(payload).slice(0, 240)}`);
      }
      const url = extractAudioUrl(payload);
      if (!url) throw new AceMusicError(`ace completed but no audio url: ${JSON.stringify(payload).slice(0, 300)}`);
      return { url, jobId: id, model };
    }
    if (s.status && /fail|error|cancel/i.test(s.status)) {
      throw new AceMusicError(`ace failed: status=${s.status}`);
    }
  }
  throw new AceMusicError(`ace timed out (request ${id})`);
}
