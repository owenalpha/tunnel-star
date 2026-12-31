import pw from '/opt/node22/lib/node_modules/playwright/index.js';
const b=await pw.chromium.launch(); const p=await b.newPage({viewport:{width:1280,height:720}}); p.on('pageerror',e=>console.log('ERR',e.message)); await p.goto('http://localhost:8123/'); await p.click('#b-h',{force:true}); await p.click('#demo'); 
await p.waitForTimeout(8300); await p.screenshot({path:'/tmp/q1.jpg',type:'jpeg'}); await p.waitForTimeout(2300); await p.screenshot({path:'/tmp/q2.jpg',type:'jpeg'}); await b.close();
