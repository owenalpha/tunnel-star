import {createRequire} from 'module';const {chromium}=createRequire('/opt/node22/lib/node_modules/')('playwright');
import {spawn} from 'child_process';import assert from 'assert';
const srv=spawn('python3',['-m','http.server','8123','-d','game'],{stdio:'ignore'});await new Promise(r=>setTimeout(r,800));
const c=await chromium.launchPersistentContext('/tmp/prof'+Date.now(),{executablePath:'/usr/bin/google-chrome',viewport:{width:1366,height:768},args:['--autoplay-policy=no-user-gesture-required']});
try{
let p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
const U='http://localhost:8123/';await p.goto(U);await p.waitForTimeout(500);await p.screenshot({path:'title.png'});
await p.click('#libOpen');await p.waitForSelector('.none');await p.keyboard.press('Escape');
// demo must not count
await p.click('#demo');await p.waitForFunction(()=>tunnelGame.state().mode=='play',null,{timeout:20000});await p.keyboard.press('Escape');
assert.equal(await p.evaluate(()=>localStorage['tunnel.library']),undefined);
// own file with a hostile title
const {readFileSync}=await import('fs');
await p.setInputFiles('#file',{name:'<img src=x onerror=alert(1)> party.mp3',mimeType:'audio/mpeg',buffer:readFileSync('short.mp3')});
await p.click('#keys');await p.waitForFunction(()=>tunnelGame.state().mode=='play',null,{timeout:20000});
await p.waitForFunction(()=>tunnelGame.state().mode=='results',null,{timeout:45000});
await p.click('#libResultHeart');await p.waitForTimeout(300);await p.screenshot({path:'results.png'});await p.click('#menu');
for(const s of ['ukulele','snap']){await p.selectOption('#song',s);await p.click('#keys');await p.waitForFunction(()=>tunnelGame.state().mode=='play',null,{timeout:20000});await p.keyboard.press('Escape');}
assert.equal(await p.evaluate(()=>JSON.parse(localStorage['tunnel.library'])[0].best[4].stars),2);await p.close();p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(U); // after a restart
await p.click('#libOpen');await p.waitForFunction(()=>document.querySelectorAll('#libRows .big').length==3);
assert.equal(await p.locator('#libRows img').count(),0);
console.log(await p.locator('#libRows .what').allInnerTexts());
await p.evaluate(()=>{const a=JSON.parse(localStorage['tunnel.library']);a.find(e=>e.key=='ukulele').best={2:{stars:3,score:9000},3:{stars:2,score:5000}};localStorage['tunnel.library']=JSON.stringify(a)});await p.reload();await p.click('#libOpen');await p.waitForSelector('#libRows .big');
await p.screenshot({path:'lib.png'});
await p.click('text=Remove >> nth=0');await p.waitForTimeout(200);assert.equal(await p.locator('#libRows .big').count(),2);await p.click('#libNote button');await p.waitForTimeout(200);assert.equal(await p.locator('#libRows .big').count(),3);
await p.click('#library .tabs label:nth-child(2)');await p.waitForTimeout(200);assert.equal(await p.locator('#libRows .big').count(),1);
await p.click('#libRows .chips button:nth-child(3)');await p.click('#libRows .big');
await p.waitForFunction(()=>tunnelGame.state().mode=='play',null,{timeout:20000});let s=await p.evaluate(()=>{const s=tunnelGame.state();return [s.source,s.level,s.song]});console.log(s);assert.equal(s[1],3);await p.keyboard.press('Escape');
// lost copy -> find file
await p.evaluate(()=>new Promise(r=>{const q=indexedDB.open('tunnel-songs');q.onsuccess=()=>{const t=q.result.transaction('files','readwrite');t.objectStore('files').clear();t.oncomplete=r}}));
await p.click('#libOpen');await p.waitForSelector('text=Find file');
for(const [buf,want] of [[Buffer.from('abc'),'not the same'],[readFileSync('short.mp3'),'ready to play']]){const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('text=Find file')]);await fc.setFiles({name:'x.mp3',mimeType:'audio/mpeg',buffer:buf});await p.waitForFunction(w=>libNote.textContent.includes(w),want);}
await p.setViewportSize({width:390,height:800});await p.waitForTimeout(200);await p.screenshot({path:'phone.png'});assert(await p.evaluate(()=>library.scrollWidth<=innerWidth));
// remove for good deletes the copy
await p.click('#libRows li:has-text("party") .remove');await p.click('#library header>button');await p.waitForTimeout(400);
assert.equal(await p.evaluate(()=>new Promise(r=>{const q=indexedDB.open('tunnel-songs');q.onsuccess=()=>{const k=q.result.transaction('files').objectStore('files').count();k.onsuccess=()=>r(k.result)}})),0);
assert.deepEqual(errs,[]);console.log('all passed');
}finally{await c.close();srv.kill()}
