import {createRequire} from 'module'; import {spawn} from 'child_process'; import fs from 'fs'; import readline from 'readline';
const B=JSON.parse(fs.readFileSync('/tmp/boot.json')); const pw=createRequire('/')(B.playwright);
process.env.NO_PROXY='127.0.0.1,localhost';
const s=spawn(B.command,['serve','/tmp/emsite','--shell-dir',B.shellDir,'--runtime-dir',B.runtimeDir],{stdio:['ignore','pipe','ignore']});
try{ const line=await new Promise(r=>readline.createInterface({input:s.stdout}).once('line',r)); const r=JSON.parse(line);
 const b=await pw.chromium.connectOverCDP(r.cdp); const p=await b.contexts()[0].newPage(); p.on('console',m=>m.type()==='error'&&!/webrtc/.test(m.text())&&console.log('con',m.text().slice(0,300)));
 await p.goto(r.shellUrl); await p.waitForTimeout(4000); const a=p.frames().find(f=>f.url().startsWith(r.contentOrigin+'/_f/'));
 for (const model of ['lite','full']) console.log(model,JSON.stringify(await a.evaluate(model=>new Promise(ok=>{const log=[];const w=new Worker('pose-worker.js',{type:'module'});
  w.onerror=e=>ok('onerror '+e.message);w.onmessage=async({data})=>{if(data.type==='progress')return;log.push(data);if(data.type==='ready'){const c=new OffscreenCanvas(640,360);c.getContext('2d').fillRect(0,0,9,9);const bitmap=c.transferToImageBitmap();w.postMessage({type:'frame',bitmap,t:1,want:2},[bitmap]);} if(data.type==='poses'||data.type==='error')ok(log)};w.postMessage({type:'open',model});setTimeout(()=>ok(['timeout',log]),50000)}),model)));
} finally { s.kill('SIGTERM'); setTimeout(()=>process.exit(),1500); }
