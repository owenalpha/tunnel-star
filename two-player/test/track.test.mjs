import { PairTracker, features } from '../site/tracker.js';
import { Bot, camera, outfit } from '../site/sim.js';
import { Body, Judge, Team, measure } from '../site/body.js';
import { moveList, LENGTH } from '../site/song.js';
const A = 16/9;
const mk = s => { let r = s*48271%2147483647||1; return () => (r = r*48271%2147483647)/2147483647; };
// run scenario; path(t)-> [x0|null, x1|null]; score = share of settled frames with the right body in the right slot
function run({ path, looks, heights=[.7,.7], T=12, seed=1, fps=30, colourNoise=.03, bad }) {
  const rnd = mk(seed), tr = new PairTracker();
  const bots = [0,1].map(i => new Bot({ x: path(0)[i], height: heights[i], look: looks[i], seed: seed+i }));
  bots.forEach((b,i)=>{ const f = features(b.pose(0)); tr.enroll(i,{homeX:b.x,torso:f.torso,app:b.look}); });
  let ok=0, wrong=0, run=0, worst=0, finalWrong=0;
  for (let n=0;n<T*fps;n++) { const t=n/fps, x=path(t);
    bots.forEach((b,i)=>{ b.away = x[i]==null; if(x[i]!=null) b.x=x[i]; });
    const dets = camera(bots,t,{noise:.01,dropout:.03,rnd,colourNoise}); if (bad) bad(dets,t,rnd);
    tr.update(dets,t,A);
    let w=false; tr.slots.forEach((s,i)=>{ if(!s.present||t-s.lastSeen>.05) return; const other=bots[1-i], me=bots[i];
      const mine = me.away?9:Math.abs(s.c.x-me.x), theirs= other.away?9:Math.abs(s.c.x-other.x);
      if (Math.abs(me.x-other.x)<.08 && !me.away&&!other.away) return; if (theirs<mine) w=true; });
    if(w){wrong++;run++;worst=Math.max(worst,run)} else {ok++;run=0} if(n>=T*fps-15&&w) finalWrong++; }
  return { wrongShare: wrong/(ok+wrong), worst: worst/fps, endedRight: finalWrong===0, stats: tr.stats };
}
const lerp=(t,a,b,x,y)=> t<a?x:t>b?y:x+(y-x)*(t-a)/(b-a);
const diff=[outfit(0,7),outfit(5,2)], same=[outfit(3,3),outfit(3,3)], close=[outfit(3,7),outfit(4,7)];
const P={
 still: t=>[.5,1.25],
 cross: t=>[lerp(t,3,4.5,.5,1.25),lerp(t,3,4.5,1.25,.5)],
 crossBack: t=>t<6?[lerp(t,2,3.2,.5,1.25),lerp(t,2,3.2,1.25,.5)]:[lerp(t,7,8,1.25,.5),lerp(t,7,8,.5,1.25)],
 bounce: t=>[lerp(t,3,4,.5,.86)-lerp(t,5,6,0,.36),lerp(t,3,4,1.25,.9)+lerp(t,5,6,0,.35)],
 hug: t=>[t<6?lerp(t,3,4,.5,.87):lerp(t,6,7,.87,1.25), t<6?lerp(t,3,4,1.25,.9):lerp(t,6,7,.9,.5)],
 leaveReturn: t=>[t>3&&t<6?null:.5,1.25],
 bothLeaveSwap: t=>t<3?[.5,1.25]:t<6?[null,null]:[1.25,.5],
 leaveReturnOtherSide: t=>[t>3&&t<6?null:t<=3?.5:1.6,1.1],
};
const cases=[['different clothes, same size',diff,[.7,.7]],['adult and child, different clothes',diff,[.75,.5]],['adult and child, SAME clothes',same,[.75,.5]],['same size, similar clothes',close,[.7,.7]],['same size, SAME clothes',same,[.7,.7]]];
for(const [n,looks,heights] of cases){ console.log('\n'+n); for(const [k,path] of Object.entries(P)){ let end=0,w=0,sh=0,N=40; for(let s=1;s<=N;s++){const r=run({path,looks,heights,seed:s*13});end+=r.endedRight;w=Math.max(w,r.worst);sh+=r.wrongShare/N;} console.log(`  ${k.padEnd(22)} ended right ${end}/${N}  longest mix-up ${w.toFixed(2)}s  wrong frames ${(sh*100).toFixed(1)}%`);} }
// duplicates + stranger
{ let end=0,dup=0; for(let s=1;s<=40;s++){const r=run({path:P.cross,looks:diff,seed:s,bad:(d,t,r)=>{ if(d.length===1&&r()<.7) d.push({...d[0],lm:d[0].lm.map(p=>({...p,x:p.x+.004}))}); }}); end+=r.endedRight; dup+=r.stats.duplicates;} console.log('\none body reported twice while crossing: ended right',end+'/40, duplicates dropped',dup); }
{ let took=0; for(let s=1;s<=40;s++){ const tr=new PairTracker(),rnd=mk(s); const b=[new Bot({x:.5,look:diff[0]}),new Bot({x:1.25,look:diff[1]})], st=new Bot({x:.5,height:.7,look:outfit(9,10)}); b.forEach((q,i)=>tr.enroll(i,{homeX:q.x,torso:features(q.pose(0)).torso,app:q.look})); let bad=0; for(let n=0;n<240;n++){const t=n/30; tr.update(t<2?b.map(q=>q.pose(t,.01)):[b[1].pose(t,.01),...(t>3.5?[st.pose(t,.01)]:[])],t,A); if(t>4&&tr.slots[0].present)bad++;} took+=bad>0;} console.log('stranger walks into empty spot: taken for player',took+'/40'); }
// judging through the tracker, all levels, adult+child
console.log('');
for(const lv of ['easy','medium','hard']) for(const [skill,label] of [[1,'does every move'],[0,'just stands']]) for(const h of [[.75,.45]]){
  const ml=moveList(lv).moves, tr=new PairTracker(); const bots=[0,1].map(i=>new Bot({x:[.5,1.25][i],height:h[i],look:diff[i],moves:ml,skill,seed:i+3}));
  const bodies=bots.map((b,i)=>{const d=b.pose(0),m=measure(d.lm,A); tr.enroll(i,{homeX:m.homeX,torso:features(d).torso,app:b.look}); return new Body(m);});
  const J=[new Judge(ml,lv),new Judge(ml,lv)],team=new Team(...J); const rnd=mk(5); const missed={};
  for(let n=0;n<LENGTH*30;n++){const t=n/30; tr.update(camera(bots,t,{noise:.006,rnd}),t,A); tr.slots.forEach((s,i)=>{ if(s.present)bodies[i].update(s.lm,s.world,t); J[i].update(bodies[i],t,s.present&&!tr.overlap).forEach(m=>{if(m.state==='miss')missed[m.type]=(missed[m.type]||0)+1;}); }); team.update(); }
  console.log(lv.padEnd(7),label.padEnd(16),'adult',J[0].score,JSON.stringify(J[0].tally),'child',J[1].score,JSON.stringify(J[1].tally),'team',team.score,JSON.stringify(missed)); }
