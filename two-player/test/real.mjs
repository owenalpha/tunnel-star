import pw from '/opt/node22/lib/node_modules/playwright/index.js';
const [name, secs=62, mode='team']=process.argv.slice(2);
const b=await pw.chromium.launch({channel:'chromium',args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',`--use-file-for-fake-video-capture=/root/duo/footage/${name}.mjpeg`,'--autoplay-policy=no-user-gesture-required']});
const c=await b.newContext({viewport:{width:1280,height:720},permissions:['camera']}); const p=await c.newPage(); const out=[];
p.on('pageerror',e=>out.push('ERR '+e.message)); p.on('console',m=>['error'].includes(m.type())&&out.push('con '+m.text().slice(0,200)));
const ext=new Set(); c.on('request',r=>{const h=new URL(r.url()).host; if(h&&h!=='localhost:8123')ext.add(h+' '+r.method());});
await p.goto('http://localhost:8123/'); await p.click('#m-'+mode,{force:true}); await p.click('#start');
await p.waitForFunction(()=>__sbs.state!=='loading',null,{timeout:60000});
out.push('after load: '+await p.evaluate(()=>__sbs.state+' '+document.querySelector('#caption').textContent));
const t0=Date.now(); let last='', shots=0;
while((Date.now()-t0)/1000<secs){ const r=await p.evaluate(()=>{const S=__sbs.tracker.slots; return {st:__sbs.state, ov:__sbs.tracker.overlap, cr:__sbs.tracker.crossed, s:S.map(s=>s.present?[+s.c.x.toFixed(2),+s.torso.toFixed(3),+(s.f.app?.[9]??-1).toFixed(2)]:null)}});
 const id=r.s.map(s=>s? (name==='diff'?(s[2]>.25?'dark':'grey'):(s[1]>.15?'big':'small'))+'@'+s[0].toFixed(1):'-').join(' | '); const line=`${r.st} ${r.ov?'OVERLAP ':''}${r.cr?'crossed ':''}${id}`;
 if(line!==last){out.push(((Date.now()-t0)/1000).toFixed(1)+' '+line);last=line;}
 if(r.st==='setup'&&!shots){shots=1;await p.screenshot({path:`/tmp/r_${name}_setup.jpg`,type:'jpeg'});} if(r.st==='play'&&shots===1&&(Date.now()-t0)>16000){shots=2;await p.screenshot({path:`/tmp/r_${name}_play.jpg`,type:'jpeg'});}
 await p.waitForTimeout(150); }
out.push(await p.evaluate(()=>JSON.stringify({perf:__sbs.perf,stats:__sbs.tracker.stats,tally:__sbs.G.judges.map(j=>j.tally)})));
out.push('outside requests: '+[...ext].join(', ')); console.log(name+'\n'+out.join('\n')); await b.close();
