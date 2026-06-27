/**
 * ACE-Step music generation via the FREE HuggingFace Space (no API key, $0).
 * Calls the Space's Gradio queue API (`/__call__`). Free = rate-limited / cold
 * starts / ZeroGPU quotas, so callers should tolerate slowness + retry. Returns
 * the generated audio URL (download it before the Space GCs the temp file).
 *
 * Gradio call protocol:
 *   POST {space}/gradio_api/call/__call__  { data:[...] } -> { event_id }
 *   GET  {space}/gradio_api/call/__call__/{event_id}      -> SSE; final
 *        `data:` line is [ AudioFileData, json ]
 */
const SPACE = (process.env.ACE_HF_SPACE ?? "https://ace-step-ace-step.hf.space").replace(/\/$/, "");

export class AceHfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AceHfError";
  }
}

/** Optional HF token (vault service "hf" → HF_API_KEY) — raises the ZeroGPU quota. */
function authHeaders(): Record<string, string> {
  const tok = process.env.HF_API_KEY || process.env.HF_TOKEN || process.env.HUGGINGFACE_API_KEY;
  return tok ? { Authorization: `Bearer ${tok}` } : {};
}

function parseAudioUrl(sse: string): string | undefined {
  const datas = sse
    .split(/\r?\n/)
    .filter((l) => l.startsWith("data:"))
    .map((l) => l.slice(5).trim());
  for (let i = datas.length - 1; i >= 0; i--) {
    try {
      const arr = JSON.parse(datas[i]);
      if (Array.isArray(arr) && arr[0] && typeof arr[0] === "object") {
        const a = arr[0] as { url?: string; path?: string };
        if (typeof a.url === "string") return a.url;
        if (typeof a.path === "string") return `${SPACE}/gradio_api/file=${a.path}`;
      }
    } catch {
      /* not the result line */
    }
  }
  return undefined;
}

/** Generate one instrumental clip on the ACE-Step HF Space. `prompt` = style tags. */
export async function generateAceMusicHf(args: {
  prompt: string;
  durationSec?: number;
  lyrics?: string;
  inferStep?: number;
  timeoutMs?: number;
}): Promise<{ url: string }> {
  // /__call__ param order (see /gradio_api/info). Only duration/prompt/lyrics/
  // infer_step differ from defaults; "[inst]" lyrics → instrumental.
  const data = [
    args.durationSec ?? 14, // audio_duration
    args.prompt, // prompt (tags)
    args.lyrics ?? "[inst]", // lyrics
    args.inferStep ?? 30, // infer_step
    15.0, // guidance_scale
    "euler", // scheduler_type
    "apg", // cfg_type
    10.0, // omega_scale
    null, // manual_seeds
    0.5, // guidance_interval
    0.0, // guidance_interval_decay
    3.0, // min_guidance_scale
    true, // use_erg_tag
    false, // use_erg_lyric
    true, // use_erg_diffusion
    null, // oss_steps
    0.0, // guidance_scale_text
    0.0, // guidance_scale_lyric
    false, // audio2audio_enable
    0.5, // ref_audio_strength
    null, // ref_audio_input
    "none", // lora_name_or_path
  ];

  const postRes = await fetch(`${SPACE}/gradio_api/call/__call__`, {
    method: "POST",
    headers: { "content-type": "application/json", ...authHeaders() },
    body: JSON.stringify({ data }),
  });
  const post = (await postRes.json().catch(() => ({}))) as { event_id?: string };
  if (!postRes.ok || !post.event_id) {
    throw new AceHfError(`ace-hf submit failed: HTTP ${postRes.status} ${JSON.stringify(post).slice(0, 200)}`);
  }

  const res = await fetch(`${SPACE}/gradio_api/call/__call__/${post.event_id}`, {
    headers: { Accept: "text/event-stream", ...authHeaders() },
    signal: AbortSignal.timeout(args.timeoutMs ?? 300_000),
  });
  if (!res.ok) throw new AceHfError(`ace-hf stream failed: HTTP ${res.status}`);
  const text = await res.text();
  if (/event:\s*error/.test(text)) throw new AceHfError(`ace-hf generation error: ${text.slice(-300)}`);
  const url = parseAudioUrl(text);
  if (!url) throw new AceHfError(`ace-hf: no audio url in result: ${text.slice(-300)}`);
  return { url };
}
