import pw from '/opt/node22/lib/node_modules/playwright/index.js';
const name=process.argv[2];
const b=await pw.chromium.launch({channel:'chromium',args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',`--use-file-for-fake-video-capture=/root/duo/footage/${name}.mjpeg`]});
const c=await b.newContext({viewport:{width:1280,height:720},permissions:['camera']}); const p=await c.newPage();
p.on('response',r=>r.status()>=400&&console.log(r.status(),r.url()));
await p.goto('http://localhost:8123/'); await p.click('#start'); await p.waitForFunction(()=>__sbs.state==='setup',null,{timeout:60000});
for(let i=0;i<14;i++){await p.waitForTimeout(700); console.log(JSON.stringify(await p.evaluate(()=>({st:__sbs.state,h:document.querySelector('#hint').textContent,c:[0,1].map(i=>[...document.querySelectorAll('#c'+i+' li')].map(l=>+l.classList.contains('ok')).join('')),v:__sbs.tracker.slots.map(s=>s.lm&&[0,15,16,27,28].map(i=>s.lm[i].v.toFixed(2)+'/'+s.lm[i].y.toFixed(2)).join(' '))}))));
 if(i===7) await p.screenshot({path:`/tmp/r_${name}_setup.jpg`,type:'jpeg'});}
await b.close();
