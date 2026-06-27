/**
 * Image generation via the FREE FLUX.1-schnell HuggingFace Space ($0, no paid
 * key — fal/replicate are out of balance). Same Gradio queue protocol as
 * aceMusicHf. `/infer(prompt, seed, randomize_seed, width, height, steps)`.
 * Returns the generated image URL (download before the Space GCs it).
 */
const SPACE = (process.env.FLUX_HF_SPACE ?? "https://black-forest-labs-flux-1-schnell.hf.space").replace(/\/$/, "");

export class FluxHfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FluxHfError";
  }
}

function authHeaders(): Record<string, string> {
  const tok = process.env.HF_API_KEY || process.env.HF_TOKEN || process.env.HUGGINGFACE_API_KEY;
  return tok ? { Authorization: `Bearer ${tok}` } : {};
}

function parseImageUrl(sse: string): string | undefined {
  const datas = sse.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim());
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

export async function generateFluxHf(args: {
  prompt: string;
  width?: number;
  height?: number;
  steps?: number;
  timeoutMs?: number;
}): Promise<{ url: string }> {
  const data = [args.prompt, 0, true, args.width ?? 1280, args.height ?? 720, args.steps ?? 4];

  const postRes = await fetch(`${SPACE}/gradio_api/call/infer`, {
    method: "POST",
    headers: { "content-type": "application/json", ...authHeaders() },
    body: JSON.stringify({ data }),
  });
  const post = (await postRes.json().catch(() => ({}))) as { event_id?: string };
  if (!postRes.ok || !post.event_id) {
    throw new FluxHfError(`flux submit failed: HTTP ${postRes.status} ${JSON.stringify(post).slice(0, 200)}`);
  }
  const res = await fetch(`${SPACE}/gradio_api/call/infer/${post.event_id}`, {
    headers: { Accept: "text/event-stream", ...authHeaders() },
    signal: AbortSignal.timeout(args.timeoutMs ?? 180_000),
  });
  if (!res.ok) throw new FluxHfError(`flux stream failed: HTTP ${res.status}`);
  const text = await res.text();
  if (/event:\s*error/.test(text)) throw new FluxHfError(`flux error: ${text.slice(-200)}`);
  const url = parseImageUrl(text);
  if (!url) throw new FluxHfError(`flux: no image url: ${text.slice(-200)}`);
  return { url };
}
