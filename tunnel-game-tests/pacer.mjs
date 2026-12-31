// After a wait in practice, is the tunnel back on the music's beat when the next move arrives?
import {Pacer} from '../game/js/waiter.js';
const spb=.75,moves=[];for(let i=4;i<120;i+=1+i%3)moves.push(i*spb);const P=new Pacer(spb);P.t=-3;P.leg={m:-3,t:-3,m1:-3,t1:-3};
let k=0,free=0,worst=0;const w={get next(){return k<moves.length?{t:moves[k]}:null}};
for(let m=-3;m<300&&k<moves.length;m+=1/120){const h=P.held,t=P.step(m,[w]);if(P.held&&!h){const d=m/spb-t/spb;worst=Math.max(worst,Math.abs(d-Math.round(d))*spb);free=m+(k%4)*.37}if(P.held&&m>=free)k++}
console.log(`${k} moves with waits, tunnel furthest from the beat on arrival ${(worst*1000).toFixed(1)} ms (one frame is 8.3)`);
