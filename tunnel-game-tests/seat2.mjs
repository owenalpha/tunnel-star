// two synthetic people through PairTracker, setup, clap, play. argv: mode
import {open,s} from './lib.mjs';const M=process.argv[2];const [b,g]=await open({players:JSON.stringify(M),level:'4',level2:'3',moves:'{"use":"arms"}',moves2:'{"use":"feet","noJumps":true}',song:'"learn"',delay:M==='team'?'null':'0.2'});await g.setViewport({width:1280,height:720});
if(M==='team')await g.screenshot({path:'tt.jpg',type:'jpeg'});
const go=g.evaluate(async()=>{window.__manual=1;const T=window.tunnelGame,{puppet}=await import('/js/body.js'),{autopilot}=await import('/js/auto.js');
 const ID={nose:0,lSh:11,rSh:12,lEl:13,rEl:14,lWr:15,rWr:16,lHip:23,rHip:24,lKn:25,rKn:26,lAn:27,rAn:28},A=16/9,X=[.5,1.27],U=[.2,.15],LAG=.2;const apps=[new Float32Array(24).fill(0),new Float32Array(24).fill(0)];apps[0][1]=apps[0][14]=.5;apps[1][6]=apps[1][20]=.5;
 const raw=(b,i)=>{const n=()=>(Math.random()-.5)*.004;const lm=Array.from({length:33},()=>({x:1-X[i]/A,y:.5,z:0,visibility:1}));for(const k in ID)lm[ID[k]]={x:1-(b[k][0]*U[i]+X[i])/A+n(),y:.9-b[k][1]*U[i]+n(),z:0,visibility:i===0&&/Hip|Kn|An/.test(k)?.2:1};if(i===0)for(const k in ID)lm[ID[k]].y+=.28;const w=lm.map(()=>({x:0,y:0,z:0}));w[11]={x:.2*Math.cos(b.yaw),z:.2*Math.sin(b.yaw)};w[12]={x:-w[11].x,z:-w[11].z};return[lm,w]};
 T.tracker.load=async()=>{};T.tracker.emit=()=>{};T.tracker.camera=async()=>{};
 const send=(bs)=>{const o=bs.map((b,i)=>b&&[...raw(b,i),apps[i]]).filter(Boolean);if(Math.random()<.5)o.reverse();T.tracker.onpose({ts:performance.now(),lm:o[0]?.[0],all:o.map(q=>q[0]),worlds:o.map(q=>q[1]),apps:o.map(q=>q[2]),aspect:A})};
 const log=[],t0=performance.now();let l='',away=0;T.start('camera');window.__go=1;
 while(performance.now()-t0<100000&&window.__go){await new Promise(r=>setTimeout(r,33));const st=T.state();T.frame(performance.now());if(st.mode!==l){l=st.mode;log.push([l,((performance.now()-t0)/1000).toFixed(1),st.delay])}if(l==='results')break;
  if(l==='clap'){const k=(((st.t-LAG)/.75)%1+1)%1,o=Math.sin(Math.PI*k),c=puppet({l:[-.05-o*.7,-.2],r:[.05+o*.7,-.2]});send([c,c])}
  else if(l==='play'){const p=T.all.map(p=>autopilot(p.chart,st.t-LAG));if(st.t>20&&st.t<21.2)0;send(p)}else send([puppet(),puppet()])}
 return JSON.stringify({log,share:T.all.map(p=>p.judge?.share),sums:T.all.map(p=>p.judge?.summary()),void:T.all.map(p=>p.judge?.moves.filter(m=>m.result==='void').length),team:T.state().team,miss:T.all.map(p=>p.judge?.moves.filter(m=>m.result==='miss').slice(0,9).map(m=>m.type+(m.foot||m.hand||'')+m.t.toFixed(1)))})}).catch(e=>e.message);
const shot=async(m,n,d=0)=>{await g.waitForFunction(m=>tunnelGame.state().mode===m,{timeout:60000,polling:100},m);await new Promise(r=>setTimeout(r,d));await g.screenshot({path:n,type:'jpeg'})};
await shot('setup','x0'+M+'.jpg',500).catch(()=>{});await shot('play','x1'+M+'.jpg',30000);console.log(M,await go);await new Promise(r=>setTimeout(r,200));await g.screenshot({path:'x2'+M+'.jpg',type:'jpeg'});await b.close();s.kill();process.exit()
