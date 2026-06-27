import { getOne } from "@/lib/vault";
async function main(){
  process.env.TRIGGER_SECRET_KEY = await getOne("trigger","TRIGGER_SECRET_KEY_YOUTUBE_STUDIO");
  const { runs } = await import("@trigger.dev/sdk");
  const page = await runs.list({ limit: 12 });
  for (const r of page.data) {
    console.log(`${r.id}  ${r.status.padEnd(12)} ${r.taskIdentifier}  created=${r.createdAt}`);
  }
}
main().catch(e=>{console.error(e?.message||e);process.exit(1);});
