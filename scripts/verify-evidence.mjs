// Offline CLI; the browser and command line deliberately share one verifier.
import { lstat, open, realpath } from "node:fs/promises";
import { constants as fs } from "node:fs";
import { pathToFileURL } from "node:url";
import { verifyEditionFile, MAX_FILE_BYTES } from "../reader/file-verify.mjs";

const scope = "structure-and-integrity-only";
const failure = (code, reason) => ({code,result:{ok:false,scope,authenticated:false,reason}});

export async function verifyLocalPacket(path) {
  let fd;
  try {
    const pre = await lstat(path);
    if (!pre.isFile()) return failure(2,"Choose a regular local file (not a link or device).");
    if (pre.size <= 0 || pre.size > MAX_FILE_BYTES) return failure(1,"File is empty or exceeds 256 KiB; no contents read.");
    fd = await open(path, fs.O_RDONLY | (fs.O_NONBLOCK ?? 0) | (fs.O_NOFOLLOW ?? 0));
    const st = await fd.stat();
    if (!st.isFile() || st.dev !== pre.dev || st.ino !== pre.ino)
      return failure(2,"File changed before opening or is not a regular local file.");
    if (st.size <= 0 || st.size > MAX_FILE_BYTES) return failure(1,"File is empty or exceeds 256 KiB; no contents read.");
    const buffer = Buffer.alloc(MAX_FILE_BYTES + 1);
    let n = 0;
    while (n < buffer.length) {
      const {bytesRead} = await fd.read(buffer,n,buffer.length-n,n);
      if (!bytesRead) break;
      n += bytesRead;
    }
    if (n > MAX_FILE_BYTES || n !== st.size) return failure(1,"Unexpected file size or file changed while reading.");
    const checked = await verifyEditionFile(new Blob([buffer.subarray(0,n)]));
    return checked.ok ? {code:0,result:{...checked,kind:checked.kind || "reviewed-edition"}} : {code:1,result:checked};
  } catch {
    return failure(2,"Local file could not be read.");
  } finally {
    await fd?.close().catch(()=>{});
  }
}

export async function main(args=process.argv.slice(2)) {
  const usage = "Usage: node scripts/verify-evidence.mjs <local.json>";
  if (args.length===1 && args[0]==="--help") {
    console.log(usage+"\nStructure and SHA-256 only; no authenticity, truth or transport proof.");
    return 0;
  }
  if(args.length!==1){console.error(usage);return 2;}
  const {code,result}=await verifyLocalPacket(args[0]);
  console.log(JSON.stringify(result));
  return code;
}

let invoked=false;
if(process.argv[1]){
  try { invoked=import.meta.url===pathToFileURL(await realpath(process.argv[1])).href; } catch {}
}
if(invoked)process.exitCode=await main();
