import pw from '/opt/node22/lib/node_modules/playwright/index.js';
const b = await pw.chromium.launch({ args:['--autoplay-policy=no-user-gesture-required'] });
const errs=[]; const shoot=async(vp,name)=>{ const p=await b.newPage({viewport:vp}); p.on('pageerror',e=>errs.push(name+': '+e.message)); p.on('console',m=>m.type()==='error'&&errs.push(name+' c: '+m.text()));
 await p.goto('http://localhost:8123/'); await p.waitForTimeout(6000); await p.screenshot({path:`/tmp/${name}_menu.jpg`,type:'jpeg'});
 await p.click('#demo'); if(vp.width>1000){ for(const s of [9,18.5,38]){ await p.waitForFunction(s=>__sbs.state!=='play'||__sbs.G&&document.querySelector('#s0 .score')&&performance.now()/1000-(window.__t0??=performance.now()/1000)>s,s,{timeout:60000}); await p.screenshot({path:`/tmp/${name}_${s}.jpg`,type:'jpeg'}); }
 await p.waitForFunction(()=>__sbs.state==='done',null,{timeout:60000}); await p.waitForTimeout(300); await p.screenshot({path:`/tmp/${name}_done.jpg`,type:'jpeg'}); console.log(await p.evaluate(()=>document.querySelector('#log').textContent+'\n'+document.querySelector('#done').innerText.slice(0,300))); }
 else { await p.waitForTimeout(9000); await p.screenshot({path:`/tmp/${name}_play.jpg`,type:'jpeg'});} await p.close(); };
await Promise.all([shoot({width:1280,height:720},'wide'),shoot({width:390,height:800},'phone')]);
console.log('errors',errs); await b.close();
