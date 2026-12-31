// new footwork: autopilot through the judge, clean and as a noisy 20 fps camera would see it
import {autopilot} from '../game/js/auto.js';import {Judge} from '../game/js/judge.js';
const S=(t,o)=>Object.entries(o).filter(([k])=>'LR'.includes(k)).map(([foot,lane])=>({t,type:'step',foot,lane,...(o.facing&&{facing:o.facing}),...(o.turn&&{turn:o.turn})}));
const mk=(name,seq,dt)=>({name,version:2,durationSec:seq.length*dt+3,bpm:120,level:4,beats:[],sections:[],moves:seq.flatMap((o,i)=>o?[...(('L' in o||'R' in o)?S(2+i*dt,o):[]),...(o.add||[]).map(a=>({t:2+i*dt,...a}))]:[])});
const rep=(a,n)=>Array.from({length:n},()=>a).flat();
export const C=[mk('slides',rep([{L:-1,R:0},{L:0,R:1},{L:-1,R:0},{L:0,R:0},{L:-1,R:1},{L:0,R:0},{L:1,R:1},{L:0,R:0}],3),.5),
mk('singles',rep([{L:-1},{R:0},{L:0},{R:1},{L:0},{R:0},{L:-1},{R:-1},{L:0},{R:0}],3),.4),
mk('eighths',rep([{L:-1},{R:1},{L:0},{R:0},{L:-1},{R:1},{L:0},{R:0}],6),.21),
mk('turns',rep([{L:-1,R:0},null,{L:0,R:-1,facing:'back',turn:'R'},null,{L:1,R:0,facing:'back'},null,{L:0,R:1,facing:'front',turn:'L'},null,{L:0,R:0},null],3),.4),
mk('stamps',rep([{L:0},{R:0}],10),.4),
mk('mixed',rep([{L:-1,add:[{type:'hit',hand:'L',lane:-1,height:'mid'}]},{R:0},{add:[{type:'jump'}]},null,{add:[{type:'lift',foot:'R'}]},{L:0,R:1,add:[{type:'hit',hand:'R',lane:1,height:'high'}]},null,{R:0}],3),.45)];
if(process.argv[1]?.endsWith('v2.mjs'))for(const c of C){const run=(f,fps,noise=0)=>{const x={};const j=new Judge(c,(m,g,dt)=>{if(g!=='perfect'){const k=(m.turn?'turn':m.type)+(m.foot||m.hand||'')+(m.lane??'')+(m.stamp||'')+' '+g;x[k]=(x[k]||0)+1}});for(let t=-1;t<c.durationSec+1;t+=1/fps){const b=f(t);if(noise)for(const k in b)if(Array.isArray(b[k]))b[k]=b[k].map((v,i)=>i<2?v+(Math.random()-.5)*noise:v);j.push(t,b);j.expire(t,0)}const s=j.summary();return s.pct.toFixed(0)+'% '+JSON.stringify(x)};
console.log(c.name,c.moves.length,'| clean',run(t=>autopilot(c,t),30),'| 20fps noise',run(t=>autopilot(c,t),20,.08),'| 14fps',run(t=>autopilot(c,t),14,.08),'| still',run(()=>autopilot(c,-5),25).slice(0,60))}
