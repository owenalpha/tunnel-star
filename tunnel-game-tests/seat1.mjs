// one seated player: hips and legs hidden, leaning about, 200 ms late
import {open,s} from './lib.mjs';const [b,g]=await open({level:'4',delay:'0.2',moves:'{"use":"arms"}',song:'"bounce"'});await g.setViewport({width:1280,height:720});
const kind=process.argv[2];
const go=g.evaluate(async(kind)=>{window.__manual=1;const T=window.tunnelGame,{puppet}=await import('/js/body.js'),{autopilot}=await import('/js/auto.js');
const ID={nose:0,lSh:11,rSh:12,lEl:13,rEl:14,lWr:15,rWr:16,lHip:23,rHip:24,lKn:25,rKn:26,lAn:27,rAn:28},A=4/3,U=.33;
const send=bd=>{const t=performance.now()/1000,dx=Math.sin(t*.7)*.12,lm=Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:1}));for(const k in ID){const h=/Hip|Kn|An/.test(k);lm[ID[k]]={x:1-((bd[k][0]+dx)*U+A/2)/A+(Math.random()-.5)*.004,y:.5-(bd[k][1]-2.65)*U+(Math.random()-.5)*.004+(h?Math.random()*.1:0),z:0,visibility:h?.2:1}}
T.tracker.onpose({ts:performance.now(),lm,all:[lm],world:null,worlds:[],aspect:A})};
T.tracker.load=async()=>{};T.tracker.camera=async()=>{};T.start(kind);const log=[],t0=performance.now();let l='';
while(performance.now()-t0<72000){await new Promise(r=>setTimeout(r,40));T.frame(performance.now());const st=T.state();if(st.mode!==l){l=st.mode;log.push([l,st.setup])}if(l==='results')break;
if(l==='play')send(autopilot(st.chart,st.t-.2));else if(l==='test'){send(puppet({l:[-1.05,.05]}));if(performance.now()-t0>9000)return JSON.stringify([log,st.tests,st.shown,st.hint,T.all[0].tests.map(x=>x.s)])}else send(puppet())}
return JSON.stringify([log,T.state().summary])},kind).catch(e=>e.message);
setTimeout(()=>g.screenshot({path:'y'+kind+'.jpg',type:'jpeg'}),kind==='test'?7000:20000);console.log(kind,await go);await b.close();s.kill();process.exit()
