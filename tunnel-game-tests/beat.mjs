// real browser and audio clock: does each move reach the player on a beat of the music, after waits and a pause?
import {open,s} from './lib.mjs';const [b,g]=await open({song:'"pace"'});await g.setViewport({width:1280,height:720});g.on('pageerror',e=>console.log(e.message));const W=t=>new Promise(r=>setTimeout(r,t));const t0=Date.now();
await g.evaluate(async two=>{if(two)document.getElementById('pTeam').click()},process.argv[2]==='two');await g.click('#keys').catch(()=>{});
if(process.argv[2]==='two')await g.click('#demo');await g.waitForFunction(()=>tunnelGame.state().mode==='play',{timeout:30000});console.log('ready after',Date.now()-t0,'ms');
await g.evaluate(async()=>{const {autopilot}=await import('/js/auto.js');window.L=[];const seen=new Set;(function f(){const st=tunnelGame.state(),ps=tunnelGame.all.filter(p=>p.judge);for(const p of ps){const n=p.judge.next;if(!n)continue;if(st.t>=n.t-.001&&!seen.has(n.t)){seen.add(n.t);const x=((st.music%.75)+.75)%.75;L.push(Math.round(1000*(x>.375?x-.75:x)))}
if(st.mode==='play'){const w=p.judge.waited(),need=300+((n.t*37)%7)*230;p.judge.push(st.t,autopilot(p.chart,w>need?n.t:Math.min(st.t,n.t-1.2)))}}requestAnimationFrame(f)})()});
await W(20000);await g.keyboard.press('p');await W(1370);await g.keyboard.press('p');await W(48000);await g.screenshot({path:'y1.jpg',type:'jpeg'});
console.log(await g.evaluate(()=>JSON.stringify({offMs:L,t:tunnelGame.state().t,music:tunnelGame.state().music,done:tunnelGame.all[0].judge.done})));await b.close();s.kill();process.exit()
