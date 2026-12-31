// options through the generator, the filter, two-player conversion and the practice song, with the autopilot
globalThis.window=globalThis;const {createRequire}=await import('module');const rq=createRequire('/home/user/game/step/');const fs=await import('fs');const {execSync}=await import('child_process');
const G=rq('./generate.js');globalThis.StepLevels=rq('./levels.js');const A=rq('./analyze.js');
const {only,practice,allowed}=await import('../game/js/options.js');const {autopilot}=await import('../game/js/auto.js');const {Judge,forTwo}=await import('../game/js/judge.js');
const run=c=>{const j=new Judge(c);for(let t=-1;t<c.durationSec+1;t+=1/25){j.push(t,autopilot(c,t));j.expire(t,0)}const s=j.summary();return s.pct.toFixed(0)+'%'+(s.miss?' miss '+[...new Set(j.moves.filter(m=>m.result==='miss').map(m=>m.type))]:'')};
const O=[];for(const use of ['all','feet','arms'])for(const noJumps of [false,true])for(const noDucks of [false,true])O.push({use,noJumps,noDucks});
for(const o of O)for(const two of [false,true]){const c=practice(o,two);console.log('practice',o.use,+o.noJumps,+o.noDucks,two?2:1,c.moves.length,'moves',c.durationSec.toFixed(0)+'s',run(two?forTwo(c):c))}
execSync('ffmpeg -loglevel error -y -i /home/user/game/songs/snap-happy.mp3 -ac 1 -ar 44100 -f f32le /tmp/x.raw');const b=fs.readFileSync('/tmp/x.raw');const an=A.analyze(new Float32Array(b.buffer,b.byteOffset,b.length>>2),44100);
for(const l of [2,3,5])for(const o of O){const f=G.generate(an,l,{title:'x',seed:1,...o}),c=only(f,o),m=c.moves.filter(m=>m.t<87);const n={};m.forEach(x=>n[x.type]=(n[x.type]||0)+1);const t2=forTwo(c);console.log(l,o.use,+o.noJumps,+o.noDucks,JSON.stringify(n),'dropped',f.moves.length-c.moves.length,run(c),'two',run(t2),t2.moves.every(x=>allowed(x,o))?'':'BAD')}
