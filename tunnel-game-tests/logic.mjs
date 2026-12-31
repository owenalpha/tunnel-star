import {placeholderChart} from '../game/js/chart.js';import {autopilot} from '../game/js/auto.js';import {Judge} from '../game/js/judge.js';import {puppet} from '../game/js/body.js';
for(const l of ['easy','medium','hard']){const c=placeholderChart(l);
 const run=(f,fps=25)=>{const miss={};const j=new Judge(c,(m,g)=>{if(g!=='perfect')miss[m.type+(m.lane??'')+g]=(miss[m.type+(m.lane??'')+g]||0)+1});for(let t=-1;t<c.durationSec+1;t+=1/fps){j.push(t,f(t));j.expire(t,0)}const s=j.summary();return `${s.pct.toFixed(0)}% stars${s.stars} P${s.perfect} G${s.good} M${s.miss} bias ${s.bias?.toFixed(3)} ${JSON.stringify(miss)}`};
 console.log(l,c.moves.length,'moves');console.log(' auto',run(t=>autopilot(c,t)));console.log(' auto 12fps',run(t=>autopilot(c,t),12));
 console.log(' 150ms late uncorrected',run(t=>autopilot(c,t-.15)));console.log(' 600 late',run(t=>autopilot(c,t-.6)));
 console.log(' stand still',run(()=>puppet()));console.log(' arms out',run(()=>puppet({l:[-1.05,.05],r:[1.05,.05]})));
 console.log(' flail',run(t=>puppet({l:[-1.05+.5*Math.sin(9*t),Math.sin(9*t)],r:[1.05,Math.cos(9*t)],jump:Math.max(0,Math.sin(9*t))*.5})))}
