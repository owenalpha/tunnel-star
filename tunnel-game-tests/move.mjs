// Moves progress between two separate copies (two browsers), both ways, twice, and with broken codes.
import {open,s} from './lib.mjs';const W=t=>new Promise(r=>setTimeout(r,t));
const open2=async l=>{const[b,g]=await open({});await g.evaluate(l=>{for(const k in l)localStorage.setItem('tunnel.'+k,l[k]);tunnelGame.off=1},l);await g.reload();await W(500);return[b,g]};
const lib=(k,p,fav,best,last)=>({key:k,title:k,fav,plays:p,last,levels:[2],best});
const [b1,A]=await open2({points:'350',owned:'["shape:diamond","kind:fox"]',favTunnels:JSON.stringify([{color:'pink',shape:'star',looks:[{kind:'cat',colour:'rust'}],name:'Mine é ❤'}]),library:JSON.stringify([lib('bounce',5,true,{2:{stars:2,score:7000}},1000),lib('file:My song.mp3|123',3,true,{},2000)]),level:'4',avatar:'{"kind":"fox","colour":"jade"}',tunnelColor:'"pink"',practice:'false',words:JSON.stringify({'My song':{text:'a\nb',lines:[{t:1,s:'a'},{t:2,s:'b'}]}})});
const [b2,B]=await open2({points:'120',owned:'["shape:diamond"]',library:JSON.stringify([lib('bounce',2,false,{2:{stars:3,score:9000}},3000)])});for(const g of[A,B])await g.setViewport({width:1280,height:720});
const st=g=>g.evaluate(()=>JSON.stringify([...['points','owned','level','avatar','tunnelColor'].map(k=>localStorage.getItem('tunnel.'+k)),document.querySelector('#points').textContent,JSON.parse(localStorage.getItem('tunnel.favTunnels')||'[]').map(f=>f.name),JSON.parse(localStorage.getItem('tunnel.library')||'[]').map(e=>[e.key,e.plays,e.fav,JSON.stringify(e.best)]),localStorage.getItem('tunnel.words')?.length]));
const code=async g=>{await g.click('#moveOpen');await g.click('#mCopy');const c=await g.$eval('#mCode',e=>e.value),m=await g.$eval('#mSay',e=>e.textContent);await g.screenshot({path:'mv1.png'});await g.click('#mClose');return[c,m]};
const load=async(g,c)=>{await g.click('#moveOpen');await g.$eval('#mPaste',(e,c)=>{e.value=c},c);const n=g.waitForNavigation({timeout:3000}).catch(()=>0);await g.click('#mLoad');const r=await n;await W(500);const x=await g.evaluate(()=>[document.querySelector('#mSay').textContent,document.querySelector('#note').textContent]);if(!r)await g.click('#mClose');return x};
console.log('A',await st(A));console.log('B',await st(B));const [c,m]=await code(A);console.log(c.length,m);
console.log('broken',await load(B,c.slice(0,-40)),await load(B,''));console.log('B still',await st(B));
console.log(await load(B,'  '+c.replace(/(.{70})/g,'$1\n')));console.log('B',await st(B));await B.screenshot({path:'mv0.png'});
await load(B,c);console.log('again',await B.evaluate(()=>localStorage.getItem('tunnel.points')));
const [d]=await code(B);await load(A,d);console.log('back to A',await st(A));await load(B,(await code(A))[0]);console.log('B',await B.evaluate(()=>localStorage.getItem('tunnel.points')));
await B.setViewport({width:390,height:844});await W(200);await B.screenshot({path:'mv2.png'});await b1.close();await b2.close();s.kill();process.exit()
