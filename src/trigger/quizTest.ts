/**
 * `quiz-test` — cloud render of the flag-quiz golden module. Two modes:
 *   - "stills" : renders the 4 verification frames (intro / think / reveal /
 *                level) at 1280x720 → R2, returns presigned URLs (the fast
 *                look-check loop; a few seconds).
 *   - "video"  : renders the full silent timeline → R2, returns a presigned URL
 *                (the ~3-min test the operator asked for). Audio is muxed later.
 *
 * Burns NO paid APIs (just R2). Trigger standalone; payload picks the mode.
 */
import { task } from "@trigger.dev/sdk";
import { join } from "node:path";
import { readdirSync } from "node:fs";
import { renderQuiz, renderQuizStills } from "@/lib/remotionRender";
import { buildQuiz } from "@/lib/quizcraft";
import { flagCapability } from "@/lib/quiz/flagCapability";
import { musicCapability } from "@/lib/quiz/musicCapability";
import { triviaCapability } from "@/lib/quiz/triviaCapability";
import { probe } from "@/lib/ffmpeg";
import { makeRunTempDir, readBytes } from "@/lib/files";
import { putObject, presignDownload } from "@/lib/storage";
import { bootstrapSecrets } from "@/lib/bootstrap";

export interface QuizTestInput {
  mode?: "stills" | "video";
  /** Which capability to render. */
  capability?: "flag" | "music" | "trivia";
  /** flag: questions per tier (~5 → 20). music: total films cap. */
  perTierLimit?: number;
  limit?: number;
  thinkSec?: number;
  title?: string;
  /** music: show poster images on reveal (default false until posters exist). */
  posters?: boolean;
}

export const quizTestTask = task({
  id: "quiz-test",
  machine: "large-1x",
  maxDuration: 1800,
  run: async (payload: QuizTestInput) => {
    await bootstrapSecrets((m, x) => console.log(`[quiz-test] ${m}`, x ?? ""));

    const mode = payload.mode ?? "video";
    const cap = payload.capability ?? "flag";
    const timing = payload.thinkSec ? { thinkSec: payload.thinkSec } : undefined;
    let availablePosters: string[] | undefined;
    try {
      availablePosters = readdirSync(join(process.cwd(), "public/quiz/posters"))
        .filter((f) => f.endsWith(".jpg"))
        .map((f) => f.replace(/\.jpg$/, ""));
    } catch {
      /* none baked */
    }
    const spec =
      cap === "music"
        ? musicCapability({ limit: payload.limit, timing, title: payload.title, posters: payload.posters ?? true, availablePosters })
        : cap === "trivia"
          ? triviaCapability({ perTierLimit: payload.perTierLimit ?? 3, limit: payload.limit, timing, title: payload.title })
          : flagCapability({ perTierLimit: payload.perTierLimit ?? 5, timing, title: payload.title });
    const { props, manifest } = buildQuiz(spec, payload.limit ? { limit: payload.limit } : {});
    const durSec = (manifest.durationInFrames / manifest.fps).toFixed(1);
    console.log(`[quiz-test] cap=${cap} ${manifest.questionCount} questions, ${durSec}s, mode=${mode}`);

    const tmp = await makeRunTempDir("quiz-test");

    if (mode === "stills") {
      const labels = ["intro", "think", "reveal", "level"];
      const outPaths = labels.map((l) => join(tmp, `still-${l}.jpg`));
      await renderQuizStills({
        props,
        frames: manifest.stillFrames,
        outPaths,
        log: (m) => console.log(`[quiz-test] ${m}`),
      });
      const stills: Record<string, string> = {};
      for (let i = 0; i < outPaths.length; i++) {
        const bytes = await readBytes(outPaths[i]);
        const key = `_verify/quiz/${cap}-still-${labels[i]}.jpg`;
        await putObject(key, bytes, { contentType: "image/jpeg" });
        stills[labels[i]] = await presignDownload(key, { expiresIn: 604800 });
      }
      console.log("[quiz-test] stills ready");
      return { ok: true, mode, questionCount: manifest.questionCount, durSec, stills };
    }

    const out = join(tmp, "quiz-test.mp4");
    const t0 = Date.now();
    await renderQuiz({ props, outPath: out, log: (m) => console.log(`[quiz-test] ${m}`) });
    const renderMs = Date.now() - t0;
    const bytes = await readBytes(out);
    const p = await probe(out);
    const key = `_verify/quiz/${cap}-${manifest.questionCount}q.mp4`;
    await putObject(key, bytes, { contentType: "video/mp4" });
    const url = await presignDownload(key, { expiresIn: 604800 });
    const result = {
      ok: p.hasVideo && bytes.length > 100_000,
      mode,
      questionCount: manifest.questionCount,
      sizeMB: +(bytes.length / 1048576).toFixed(1),
      width: p.width,
      height: p.height,
      durationSec: p.durationSec,
      renderMs,
      url,
    };
    console.log("[quiz-test] result", result);
    if (!result.ok) throw new Error(`quiz-test FAILED: ${JSON.stringify(result)}`);
    return result;
  },
});
