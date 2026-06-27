import { getOne } from "@/lib/vault";
async function main(){
  process.env.TRIGGER_SECRET_KEY = await getOne("trigger","TRIGGER_SECRET_KEY_YOUTUBE_STUDIO");
  const { runs } = await import("@trigger.dev/sdk");
  const r = await runs.retrieve(process.argv[2]);
  console.log("status:", r.status);
  console.log("output:", JSON.stringify(r.output ?? r.error ?? null, null, 2));
}
main().catch(e=>{console.error(e?.message||e);process.exit(1);});
