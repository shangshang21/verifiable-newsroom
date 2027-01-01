#!/usr/bin/env python3
"""Rebuild the release from checked application files and pinned public runtime."""
from pathlib import Path, PurePosixPath
import argparse, base64, hashlib, json, shutil, subprocess

ROOT=Path(__file__).resolve().parents[1]
PIN="9211d76cf2d532b027127bc1aca3ef78b112964b"
UPSTREAM="https://github.com/cognizant-ai-labs/agentic-web.git"
MIME={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".json":"application/json; charset=utf-8",".css":"text/css; charset=utf-8",".txt":"text/plain; charset=utf-8",".md":"text/plain; charset=utf-8",".hocon":"text/plain; charset=utf-8",".jpg":"image/jpeg"}
CSP="default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'"
def digest(b):return hashlib.sha256(b).hexdigest()
def js(v):return json.dumps(v,ensure_ascii=False,separators=(",",":")).replace("\u2028","\\u2028").replace("\u2029","\\u2029")
def main():
 p=argparse.ArgumentParser();p.add_argument("--reference",type=Path);a=p.parse_args()
 ref=a.reference.resolve() if a.reference else ROOT/".reference"
 if not ref.exists():
  subprocess.run(["git","clone","--filter=blob:none",UPSTREAM,str(ref)],check=True)
 if not a.reference:subprocess.run(["git","-C",str(ref),"checkout","--detach",PIN],check=True)
 runtime=ref/"skills/agentify-website"
 manifest=json.loads((ROOT/"release-manifest.json").read_text())
 assert manifest["organizerRuntimeCommit"]==PIN
 template=(ROOT/"scripts/worker-template.js").read_text()
 for site,files in manifest["files"].items():
  src=ROOT/("entry" if site=="newsroom" else site); out=ROOT/"dist"/site
  # Never overwrite application source. Only the generated output is replaced.
  if out.exists():shutil.rmtree(out)
  target=out/"public";target.mkdir(parents=True);rows=[]
  for rel,h in sorted(files.items()):
   r=PurePosixPath(rel);assert not r.is_absolute() and ".." not in r.parts
   source=runtime/rel if rel.startswith("runtime/") else src/rel
   assert not source.is_symlink()
   b=source.read_bytes();assert digest(b)==h,(site,rel,"hash mismatch")
   dest=target/rel;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(b)
   if rel=="_headers":continue
   typ=MIME[r.suffix];binary=not typ.endswith("charset=utf-8")
   content=base64.b64encode(b).decode("ascii") if binary else b.decode("utf-8")
   rows.append("  ["+js("/"+rel)+","+js([typ,len(b),binary,content])+"]")
  cors=sorted({"/agent-manifest.json",f"/{site}.network.json","/links.json","/agent-mcp.json","/.well-known/nsdeploy.json","/.well-known/nsdeploy-agent.json"})
  code=template.replace("/* ASSETS */",",\n".join(rows)).replace("/* PUBLIC_CORS */",js(cors)).replace("/* SANDBOX_CSP */",js(CSP))
  if "live-bridge-test.html" in files:
   marker="    // No global frame restriction"
   rule="""    if (key === "/live-bridge-test.html") {
      headers.set("Cache-Control", "no-store");
      headers.set("Referrer-Policy", "no-referrer");
      headers.set("Content-Security-Policy", "default-src 'none'; script-src 'self'; connect-src 'self' https://api.deepseek.com https://verifiable-newsroom-lab.mythic-apple-7097.chatgpt.site; frame-src https://verifiable-newsroom-lab.mythic-apple-7097.chatgpt.site/bridge/action-bridge.html; style-src 'self'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'");
    }
"""
   assert code.count(marker)==1
   code=code.replace(marker,rule+marker)
  (out/"worker.mjs").write_text(code,encoding="utf-8",newline="\n")
  print(site,len(files),"verified source files")
 # Separate test staging avoids modifying the exact public asset tree.
 test_root=ROOT/"dist"/"test"
 if test_root.exists():shutil.rmtree(test_root)
 for site,source_name in (("newsroom","entry"),("reader","reader")):
  dst=test_root/source_name
  shutil.copytree(ROOT/"dist"/site/"public",dst)
  shutil.copytree(ROOT/source_name/"tests",dst/"tests")
if __name__=="__main__":main()
