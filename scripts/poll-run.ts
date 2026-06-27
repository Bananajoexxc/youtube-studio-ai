import { getOne } from "@/lib/vault";
const TERMINAL = new Set(["COMPLETED","FAILED","CANCELED","CRASHED","SYSTEM_FAILURE","EXPIRED","TIMED_OUT","INTERRUPTED"]);
async function main(){
  process.env.TRIGGER_SECRET_KEY = await getOne("trigger","TRIGGER_SECRET_KEY_YOUTUBE_STUDIO");
  const { runs } = await import("@trigger.dev/sdk");
  const id = process.argv[2];
  const deadline = Date.now()+3*60*60*1000;
  let last = "";
  while(Date.now()<deadline){
    await new Promise(r=>setTimeout(r,120000));
    const r = await runs.retrieve(id);
    if(r.status!==last){ last=r.status; console.log("status:", r.status); }
    if(TERMINAL.has(r.status)){ console.log("=== FINAL ===\n"+JSON.stringify(r.output??r.error??null,null,2)); return; }
  }
  console.log("gave up waiting");
}
main().catch(e=>{console.error(e?.message||e);process.exit(1);});
