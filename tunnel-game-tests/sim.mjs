// Full camera path with synthetic poses arriving LAG late. argv: level lag
import {open,s} from './lib.mjs';const [level,LAG,ex]=[process.argv[2],+process.argv[3],process.argv[4]];const [b,g]=await open({level:level});
const exs=ex?(await import('fs')).readFileSync(ex,'utf8'):null;
const r=await g.evaluate(async(LAG,exs)=>{window.__manual=1;const T=window.tunnelGame,{puppet,toColumns,COLUMN,COLUMN_TWO}=await import('/js/body.js'),{autopilot}=await import('/js/auto.js'),{placeholderChart}=await import('/js/chart.js');
 const ID={nose:0,lSh:11,rSh:12,lEl:13,rEl:14,lWr:15,rWr:16,lHip:23,rHip:24,lKn:25,rKn:26,lAn:27,rAn:28},A=4/3,U=.18;
 const raw=b=>{toColumns(b,COLUMN);const lm=Array.from({length:33},()=>({x:.5,y:.5,visibility:1}));for(const k in ID)lm[ID[k]]={x:1-(b[k][0]*U+A/2)/A+(Math.random()-.5)*.004,y:.88-b[k][1]*U+(Math.random()-.5)*.004,visibility:1};const w=lm.map(()=>({x:0,y:0,z:0}));w[11]={x:.2*Math.cos(b.yaw),z:.2*Math.sin(b.yaw)};w[12]={x:-w[11].x,z:-w[11].z};return[lm,w]};
 T.tracker.load=async()=>{T.tracker.loaded=1};T.tracker.emit=()=>{};T.tracker.camera=async()=>{};
 let chart=null;if(exs){chart=JSON.parse(exs);const c=new OfflineAudioContext(1,44100*3,44100);T.load(chart,await c.startRendering())}
 const log=[];const send=body=>{const[lm,world]=raw(body);T.tracker.onpose({ts:performance.now(),lm,world,aspect:A})};
 const t0=performance.now();let lost=false,sawPause=false,last='';T.start('camera');
 while(performance.now()-t0<130000){await new Promise(r=>setTimeout(r,33));const st=T.state();T.frame(performance.now());if(st.mode!==last){last=st.mode;log.push([last,((performance.now()-t0)/1000).toFixed(1),st.delay])}
  if(st.mode==='results')break;
  if(st.mode==='clap'){const k=(((st.t-LAG)/.75)%1+1)%1,o=Math.sin(Math.PI*k);send(puppet({l:[-.05-o*.7,-.2],r:[.05+o*.7,-.2]}))}
  else if(st.mode==='play'&&!exs&&st.t>29&&0&&!sawPause){/*walk away*/}
  else if(st.mode==='paused'){sawPause=true;send(puppet())}
  else if(st.mode==='play')send(autopilot(st.chart,st.t-LAG));else send(puppet())}
 return{log,sum:T.state().summary,bad:T.state().moves.filter(m=>m.result!=='perfect').map(m=>m.type+(m.dir||m.lane||'')+'@'+m.t.toFixed(1)+m.result)}},LAG,exs).catch(e=>e.message);
console.log(level,LAG,ex||'',JSON.stringify(r));await b.close();s.kill();process.exit()
