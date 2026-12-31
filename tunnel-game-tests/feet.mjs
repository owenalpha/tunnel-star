import {autopilot} from '../game/js/auto.js';import {Judge} from '../game/js/judge.js';import {puppet} from '../game/js/body.js';
const mk=(level,seq,gap)=>{let t=4;const moves=[];for(const c of seq){for(const m of c)moves.push({t,...m});t+=gap}return{version:1,level,bpm:120,durationSec:t+2,beats:[],sections:[],moves}};
const lf=(l=-1)=>({type:'step',foot:'L',lane:l}),rf=(l=1)=>({type:'step',foot:'R',lane:l}),L={type:'lift',foot:'L'},R={type:'lift',foot:'R'},J={type:'jump'},hl={type:'hit',hand:'L',lane:-1,height:'mid'},hr={type:'hit',hand:'R',lane:1,height:'high'},s=l=>({type:'step',lane:l});
const run=(c,f,o={})=>{const x={};const j=new Judge(c,(m,g)=>{if(g!=='perfect'){const k=m.type+(m.foot||m.hand||'')+' '+g;x[k]=(x[k]||0)+1}});for(let t=0;t<c.durationSec;t+=1/(o.fps||28)){const b=f(t);if(o.noise)for(const k in b)if(Array.isArray(b[k]))b[k]=[b[k][0]+(Math.random()-.5)*o.noise,b[k][1]+(Math.random()-.5)*o.noise,1];j.push(t,b)}const q=j.summary();return `${q.pct.toFixed(0)}% ${JSON.stringify(x)}`};
const rep=(a,n)=>Array.from({length:n},()=>a).flat();
const C={march:mk(5,rep([[L],[R]],16),.25),taps:mk(5,rep([[lf()],[rf()]],16),.25),sameFoot:mk(5,rep([[L]],16),.45),combos:mk(5,rep([[J,hl,hr],[L,hr],[R,hl],[lf(),hr],[s(1),hl],[lf(0),hr],[s(0)]],5),.5),slowEasy:mk(1,rep([[L],[R],[lf(),hl]],6),1)};
for(const k in C){console.log(k,'demo',run(C[k],t=>autopilot(C[k],t)),'| 15fps+noise',run(C[k],t=>autopilot(C[k],t),{fps:15,noise:.08}),'| still',run(C[k],()=>puppet()));}
// one lift must not score two; wrong foot must miss
const one=mk(5,[[L],[L],[L]],.45);const single={...one,moves:[one.moves[0]]};console.log('single lift vs 3',run(one,t=>autopilot(single,t)));
const sw={...C.march,moves:C.march.moves.map(m=>({...m,foot:m.foot==='L'?'R':'L'}))};console.log('wrong foot',run(C.march,t=>autopilot(sw,t)));
const parked=mk(5,[[lf()],[lf()]],1);console.log('foot parked out',run(parked,()=>puppet({lf:[-.73,0]})));
