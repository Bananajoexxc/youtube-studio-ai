/**
 * Trigger the deployed `quiz-test` task in the Trigger.dev CLOUD and poll to
 * completion. Pulls the prod Trigger secret from the vault (never hard-coded).
 *   npx tsx scripts/run-quiz-test.ts stills   # 4 verification frames → R2
 *   npx tsx scripts/run-quiz-test.ts video    # full ~3-min test video → R2
 */
import { getOne } from "@/lib/vault";

const TERMINAL = new Set([
  "COMPLETED", "CANCELED", "FAILED", "CRASHED",
  "SYSTEM_FAILURE", "EXPIRED", "TIMED_OUT", "INTERRUPTED",
]);

async function main() {
  const mode = (process.argv[2] as "stills" | "video") || "stills";
  const capability = (process.argv[3] as "flag" | "music") || "flag";
  const limit = process.argv[4] ? Number(process.argv[4]) : undefined;

  // Prod secret key for the youtube-studio Trigger project.
  process.env.TRIGGER_SECRET_KEY = await getOne(
    "trigger",
    "TRIGGER_SECRET_KEY_YOUTUBE_STUDIO",
  );

  const payload: Record<string, unknown> = { mode, capability };
  if (limit) payload.limit = limit;
  const { tasks, runs } = await import("@trigger.dev/sdk");
  const handle = await tasks.trigger("quiz-test", payload);
  console.log(`triggered quiz-test (mode=${mode}, cap=${capability}) → run ${handle.id}`);

  const deadline = Date.now() + 28 * 60 * 1000;
  let last = "";
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 8000));
    const run = await runs.retrieve(handle.id);
    if (run.status !== last) {
      last = run.status;
      console.log(`  status: ${run.status}`);
    }
    if (TERMINAL.has(run.status)) {
      console.log(`\n=== ${run.status} ===`);
      console.log(JSON.stringify(run.output ?? { error: run.error }, null, 2));
      if (run.status !== "COMPLETED") process.exit(1);
      return;
    }
  }
  console.log("\nTIMED OUT waiting for the run");
  process.exit(1);
}

main().catch((e) => {
  console.error("RUN-QUIZ-TEST FAILED:", e);
  process.exit(1);
});
