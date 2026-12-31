// The timing test with a simulated player who claps or jumps on the ding and is seen LAG late, with human unevenness. argv: clap|jump|mess LAG [level]
import {open,s} from './lib.mjs';const [kind,LAG,two]=[process.argv[2],+process.argv[3],process.argv[4]];const [b,g]=await open(two?{players:'"team"'}:{});await g.setViewport({width:1280,height:720});
const go=stage=>g.evaluate(async(kind,LAG,stage)=>{const T=window.tunnelGame,{puppet,toColumns,COLUMN}=await import('/js/body.js'),{autopilot}=await import('/js/auto.js');
const ID={nose:0,lSh:11,rSh:12,lEl:13,rEl:14,lWr:15,rWr:16,lHip:23,rHip:24,lKn:25,rKn:26,lAn:27,rAn:28},A=4/3,U=.18;
const raw=b=>{toColumns(b,COLUMN);const lm=Array.from({length:33},()=>({x:.5,y:.5,visibility:1}));for(const k in ID)lm[ID[k]]={x:1-(b[k][0]*U+A/2)/A+(Math.random()-.5)*.004,y:.88-b[k][1]*U+(Math.random()-.5)*.004,visibility:1};const w=lm.map(()=>({x:0,y:0,z:0}));w[11]={x:.2*Math.cos(b.yaw),z:.2*Math.sin(b.yaw)};w[12]={x:-w[11].x,z:-w[11].z};return[lm,w]};
const send=body=>{const[lm,world]=raw(body);T.tracker.onpose({ts:performance.now(),lm,world,aspect:A})},st=()=>T.state();
if(stage==='run'){T.tracker.load=async()=>{T.tracker.loaded=1};T.tracker.emit=()=>{};T.tracker.camera=async()=>{};T.start('timing')}
const wob={},w=n=>wob[n]??=(Math.random()+Math.random()-1)*(kind==='mess'?.5:.05),t0=performance.now();
while(performance.now()-t0<(stage==='save'?2500:stage==='run'?19000:12000)){await new Promise(r=>setTimeout(r,33+Math.random()*12));const q=st();
 if(q.mode==='title')break;
 if(stage==='save'){send(puppet({l:[-.5,1.3],r:[.5,1.3]}));continue}
 if(q.mode==='timing'&&q.music>2){const m=(q.music-LAG)/.75,n=Math.round(m),d=(m-n)*.75-w(n);
  if(kind==='jump'){const e=d>.3?d-.75:d;/* lands at 0 after .4 s in the air */const k=(e+.4)/.4;send(puppet({jump:k>0&&k<1?.35*4*k*(1-k):0}))}else{const o=Math.min(1,Math.abs(d)/.25);send(puppet({l:[-.05-o*.7,-.2],r:[.05+o*.7,-.2]}))}}
 else if(q.mode==='play')send(autopilot(q.chart,q.t-LAG));else send(puppet())}
const r=T.timing?.result;return JSON.stringify({mode:st().mode,delay:st().delay,kind:T.timing?.kind,seen:T.timing?.count,r,kept:localStorage.getItem('tunnel.delay'),note:st().note,two:document.body.dataset.two,sum:st().summary})},kind,LAG,stage);
console.log(kind,LAG,await go('run'));await g.screenshot({path:`tm-${kind}.png`});console.log(await go('save'));
if(kind==='clap'&&!two){await g.evaluate(()=>tunnelGame.start('camera'));console.log('then play',await go('play'));}
await b.close();s.kill();process.exit()
