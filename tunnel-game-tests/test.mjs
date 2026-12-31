// real detector on the shifting photo, then synthetic moves
import {open,s} from './lib.mjs';const [b,g]=await open({delay:'0.2'});await g.setViewport({width:1280,height:720});await g.evaluate(()=>window.__manual=1);
if(process.argv[2]==='real'){await g.evaluate(()=>new Promise(r=>setTimeout(r,200)));await g.click('#camtest');await g.waitForFunction(()=>tunnelGame.state().mode==='test',{timeout:50000});
 const o=await g.evaluate(async()=>{const o=[];let l='';const t=performance.now();while(performance.now()-t<17000){await new Promise(r=>setTimeout(r,25));const q=tunnelGame.state().shown;if(q!==l){l=q;o.push(((performance.now()-t)/1000).toFixed(1)+' '+q)}}return o});console.log(o.join(' | '));
 await g.evaluate(()=>tunnelGame.frame(performance.now()));await g.screenshot({path:'ct1.jpg',type:'jpeg'});await g.click('#tPlay');await g.waitForFunction(()=>tunnelGame.state().mode==='play',{timeout:20000});console.log('play ok');
}else{await g.evaluate(async()=>{const T=tunnelGame,{puppet}=await import('/js/body.js');const ID={nose:0,lSh:11,rSh:12,lEl:13,rEl:14,lWr:15,rWr:16,lHip:23,rHip:24,lKn:25,rKn:26,lAn:27,rAn:28},A=4/3,U=.18;
 T.tracker.load=async()=>{T.tracker.loaded=1};T.tracker.emit=()=>{};T.tracker.camera=async()=>{};
 window.send=c=>{const b=puppet(c),lm=Array.from({length:33},()=>({x:.5,y:.5,visibility:1}));for(const k in ID)lm[ID[k]]={x:1-(b[k][0]*U+A/2)/A,y:.88-b[k][1]*U,visibility:1};const w=lm.map(()=>({x:0,y:0,z:0}));w[11]={x:.2*Math.cos(b.yaw),z:.2*Math.sin(b.yaw)};w[12]={x:-w[11].x,z:-w[11].z};T.tracker.onpose({ts:performance.now(),lm,world:w,aspect:A});T.frame(performance.now())};
 T.start('test');const t=performance.now();while(T.state().mode!=='test'&&performance.now()-t<9000){await new Promise(r=>setTimeout(r,40));if(T.state().mode==='setup')send({})}});
 const C={still:{},left:{x:-1},right:{x:1},jump:{jump:.4},duck:{duck:1},twL:{yaw:.9},twR:{yaw:-.9},lmid:{l:[-1.05,.05]},lhigh:{l:[-.6,1]},rmid:{r:[1.05,.05]},rhigh:{r:[.6,1]},lfoot:{lf:[-.73,0]},rfoot:{rf:[.73,0]},lknee:{lf:[0,.6]},rknee:{rf:[0,.6]},smallJump:{jump:.1}};
 for(const k in C){console.log(k,await g.evaluate(async c=>{for(let i=0;i<4;i++){send(c);await new Promise(r=>setTimeout(r,30))}const r=JSON.stringify(tunnelGame.state().tests);return r},C[k]));if(k==='twL')await g.screenshot({path:'ct2.jpg',type:'jpeg'});await g.evaluate(()=>send({}))}
 await g.evaluate(()=>{const e=document.getElementById('size');e.value=50;e.dispatchEvent(new Event('input'))});console.log('smallJump at 50%',await g.evaluate(()=>{send({jump:.1});return tunnelGame.state().tests+''}));
 await g.setViewport({width:400,height:800});await new Promise(r=>setTimeout(r,300));await g.evaluate(()=>send({l:[-.6,1]}));await g.screenshot({path:'ct3.jpg',type:'jpeg'});
 await g.click('#tCentre');console.log(await g.evaluate(()=>tunnelGame.state().mode));await g.keyboard.press('Escape');console.log(await g.evaluate(()=>tunnelGame.state().mode));}
await b.close();s.kill();process.exit()
