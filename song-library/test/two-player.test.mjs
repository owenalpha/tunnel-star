import {createRequire} from 'module';const {chromium}=createRequire('/opt/node22/lib/node_modules/')('playwright');import {spawn} from 'child_process';import assert from 'assert';
const srv=spawn('python3',['-m','http.server','8125','-d','live'],{stdio:'ignore'});await new Promise(r=>setTimeout(r,800));
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--autoplay-policy=no-user-gesture-required']});
async function run(kind){const c=await b.newContext({viewport:{width:1366,height:768}}),p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://localhost:8125/');await p.setInputFiles('#file','short.mp3');
await p.evaluate(k=>{for(const [n,v] of [['players',k],['level0',1],['level1',3]])document.querySelector(`[name=${n}][value="${v}"]`).click()},kind);
await p.screenshot({path:kind+'-title.png'});
await p.click('#keys');await p.waitForFunction(()=>tunnelGame.state().mode=='results',null,{timeout:50000});await p.waitForTimeout(200);
await p.evaluate(()=>{window.ev=[];for(const t of ['pointerdown','pointerup','click'])addEventListener(t,e=>ev.push([t,e.target.id||e.target.tagName,Math.round(performance.now())]),true)});await p.click('#libResultHeart');console.log(kind,JSON.stringify(await p.evaluate(()=>[ev,document.querySelector('#libResultHeart').getAttribute('aria-pressed'),Math.round(performance.now()),Math.round(tunnelGame.state().t),tunnelGame.state().mode])));await p.screenshot({path:kind+'-results.png'});
const l=await p.evaluate(()=>JSON.parse(localStorage['tunnel.library']));console.log(kind,JSON.stringify(l));
assert.deepEqual(l[0].levels,[1,3]);assert.deepEqual(Object.keys(l[0].best),['1']);assert(l[0].fav);
await p.evaluate(async()=>{const m=await import('./js/library.js');m.songEnded({song:{id:'snap',title:'Snap Happy'},source:'camera',levels:[2,4],results:[{stars:2,score:10},{stars:1,score:5}]})});assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage['tunnel.library']).find(e=>e.key=='snap').best),{2:{stars:2,score:10},4:{stars:1,score:5}});await p.click('#menu');await p.reload();await p.click('#libOpen');await p.click('#libRows .big');await p.waitForFunction(()=>tunnelGame.state().mode=='play',null,{timeout:20000});
const s=await p.evaluate(()=>[tunnelGame.state().players,JSON.parse(localStorage['tunnel.level']),JSON.parse(localStorage['tunnel.level2']),tunnelGame.state().source]);console.log(s);assert.deepEqual(s.slice(0,3),[kind,1,3]);assert.deepEqual(errs,[]);console.log(kind,'ok')}
try{await Promise.all([run('team'),run('versus')])}finally{await b.close();srv.kill()}
