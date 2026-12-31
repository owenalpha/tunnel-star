import {open,s} from './lib.mjs';const [b,g]=await open({level:'"medium"'});await g.evaluate(()=>window.__manual=1);await g.click('#keys');
const tk=()=>g.evaluate(()=>{tunnelGame.frame(performance.now());return tunnelGame.state().t});const at=async(t,k,d=250)=>{while(await tk()<t-.12)await new Promise(r=>setTimeout(r,20));await g.keyboard.down(k);const e=Date.now()+d;while(Date.now()<e){await tk()}await g.keyboard.up(k)};
const q=60/116;await g.waitForFunction(()=>tunnelGame.state().mode==='play');
await at(8*q,'a');await at(10*q,'d');await at(14*q,' ');await at(16*q,'ArrowLeft');await at(18*q,'a');await at(20*q,'ArrowRight');
while(await tk()<21*q);console.log(JSON.stringify(await g.evaluate(()=>tunnelGame.state().moves.filter(m=>m.result).map(m=>m.type+m.t.toFixed(1)+m.result))));
await g.keyboard.press('p');console.log(await g.evaluate(()=>tunnelGame.state().mode));await new Promise(r=>setTimeout(r,300));await g.keyboard.press('p');await new Promise(r=>setTimeout(r,300));console.log(await g.evaluate(()=>tunnelGame.state().mode));await g.keyboard.press('Escape');console.log(await g.evaluate(()=>tunnelGame.state().mode));await b.close();s.kill();process.exit()
