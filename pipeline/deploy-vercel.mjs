// Usage, from IslamQA_Assistant after build-vercel.ts: node pipeline/deploy-vercel.mjs <MB per second, e.g. 0.9> <log file>
// Runs the Vercel deploy through a local proxy that caps upload speed, so the upload cannot choke the connection.
import net from "node:net"; import dns from "node:dns/promises"; import {spawn} from "node:child_process"; import fs from "node:fs";
const RATE=Number(process.argv[2])*1024*1024, LOG=process.argv[3]; fs.writeFileSync(LOG,"");
const log=m=>fs.appendFileSync(LOG,new Date().toLocaleTimeString()+" "+m+"\n");
let next=Date.now(),sent=0,open=0; const cache=new Map();
const ip=async h=>{for(let i=0;;i++){try{const a=(await dns.lookup(h,{family:4})).address;cache.set(h,a);return a}catch(e){if(cache.has(h))return cache.get(h);if(i>=5)throw e;await new Promise(r=>setTimeout(r,1500))}}};
const srv=net.createServer(c=>{c.on("error",()=>{});c.once("data",async d=>{
  const m=/^CONNECT ([^:\s]+):(\d+)/.exec(d.toString("latin1")); if(!m||!/(^|\.)(vercel\.com|vercel\.app|vercel-storage\.com|vercel-insights\.com|vercel\.sh)$/.test(m[1])){log("refused "+(m?m[1]:"non-CONNECT"));return c.destroy()}
  try{const u=net.connect({host:await ip(m[1]),port:+m[2],writableHighWaterMark:65536});open++;log(`open ${m[1]} (${open})`);
   u.on("connect",()=>{c.write("HTTP/1.1 200 OK\r\n\r\n");
    c.on("data",b=>{sent+=b.length;next=Math.max(next,Date.now()-50)+b.length/RATE*1000;const ok=u.write(b);const w=next-Date.now();c.pause();
      const go=()=>setTimeout(()=>c.resume(),Math.max(0,w));ok?go():u.once("drain",go)});u.pipe(c)});
   let done=false;const end=e=>{if(!done){done=true;open--;if(e?.message)log("closed "+m[1]+": "+e.message)}c.destroy();u.destroy()};
   u.on("error",end);u.on("close",()=>end());c.on("close",()=>end());
  }catch(e){log("dns "+e.message);c.destroy()}})});
srv.listen(0,"127.0.0.1",async()=>{const P="http://127.0.0.1:"+srv.address().port;
 let l=0;const t=setInterval(()=>{log(`${Math.round(sent/1048576)} MB sent, ${((sent-l)/60/1048576).toFixed(2)} MB/s, ${open} open`);l=sent},60000);
 let code=1;for(let i=1;i<=3&&code;i++){log("attempt "+i);code=await new Promise(r=>{const p=spawn("npx vercel deploy --prebuilt --prod --yes --archive=tgz",{shell:true,env:{...process.env,HTTPS_PROXY:P,HTTP_PROXY:P,https_proxy:P,http_proxy:P,NO_PROXY:"",NO_UPDATE_NOTIFIER:"1"}});
  for(const s of [p.stdout,p.stderr])s.on("data",d=>{fs.appendFileSync(LOG,d);process.stdout.write(d)});p.on("close",r)});log("exit "+code)}
 clearInterval(t);process.exit(code)});
