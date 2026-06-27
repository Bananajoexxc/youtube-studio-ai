import { getOne } from "@/lib/vault";
async function main(){
  process.env.TRIGGER_SECRET_KEY = await getOne("trigger","TRIGGER_SECRET_KEY_YOUTUBE_STUDIO");
  const { runs } = await import("@trigger.dev/sdk");
  await runs.cancel(process.argv[2]);
  console.log("canceled", process.argv[2]);
}
main().catch(e=>{console.error(e?.message||e);process.exit(1);});
