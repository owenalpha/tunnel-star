import pw from '/opt/node22/lib/node_modules/playwright/index.js';
const b=await pw.chromium.launch({channel:'chromium',args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture=/root/duo/footage/diff.mjpeg','--autoplay-policy=no-user-gesture-required']});
const c=await b.newContext({viewport:{width:1280,height:720},permissions:['camera']}); const p=await c.newPage(); p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://localhost:8123/'); await p.click('summary'); await p.check('#robot'); await p.click('#m-versus',{force:true}); await p.click('#start');
await p.waitForFunction(()=>__sbs.state==='play',null,{timeout:40000}); await p.waitForTimeout(10000); await p.screenshot({path:'/tmp/robot.jpg',type:'jpeg'});
console.log(await p.evaluate(()=>JSON.stringify([__sbs.state,__sbs.G.judges.map(j=>j.tally),__sbs.perf])));
await p.keyboard.press('Space'); await p.waitForTimeout(400); console.log(await p.evaluate(()=>__sbs.state+' '+document.querySelector('#paused').innerText)); await p.click('#carry'); await p.waitForTimeout(3500); console.log(await p.evaluate(()=>__sbs.state));
await p.click('#exit'); await p.waitForTimeout(500); console.log(await p.evaluate(()=>__sbs.state));
// camera refused
const c2=await b.newContext({viewport:{width:1280,height:720}}); const q=await c2.newPage(); await q.addInitScript(()=>{navigator.mediaDevices.getUserMedia=()=>Promise.reject(Object.assign(new Error('x'),{name:'NotAllowedError'}))}); await q.goto('http://localhost:8123/'); await q.click('#start'); await q.waitForTimeout(600); console.log(await q.evaluate(()=>__sbs.state+' '+document.querySelector('#caption').textContent)); await q.screenshot({path:'/tmp/refused.jpg',type:'jpeg'});
await b.close();
