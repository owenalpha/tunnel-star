import {open,s} from './lib.mjs';const [b,g]=await open({level:'3'});await g.setViewport({width:1280,height:720});await g.screenshot();await new Promise(r=>setTimeout(r,300));await g.evaluate(()=>window.__manual=1);
const F=()=>g.evaluate(()=>tunnelGame.frame(+(window.__n||9500))),sh=async n=>{await F();await g.screenshot({path:n,type:'jpeg'})};
await sh('o0.jpg');await g.evaluate(()=>window.__n=36500);await g.click('#guideOpen');for(const n of [6500,1500]){await g.evaluate(n=>window.__n=n,n);await F();}await g.screenshot({path:'o1.jpg',type:'jpeg'});
await g.evaluate(()=>document.getElementById('guide').scrollTop=9999);await F();await g.screenshot({path:'o2.jpg',type:'jpeg'});await g.click('#gClose');
await g.evaluate(()=>{document.getElementById('use-arms').click();document.getElementById('pTeam').click()});await g.evaluate(()=>window.__n=30300);await sh('o3.jpg');console.log('t',await g.evaluate(()=>tunnelGame.state().mode+guide.open));await g.evaluate(()=>{document.getElementById('title').scrollTop=9999});await sh('o4.jpg');
console.log(await g.evaluate(()=>JSON.stringify([localStorage['tunnel.moves'],noJumps.checked,noDucks.disabled,play.getBoundingClientRect().bottom,document.getElementById('title').scrollHeight])));
await b.close();s.kill();process.exit()
