import p from 'puppeteer-core';import {spawn} from 'child_process';
export const s=spawn('node',['/home/user/serve.mjs']);await new Promise(r=>setTimeout(r,400));
export const open=async(ls={})=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture=/home/user/t/cam.mjpeg','--enable-unsafe-swiftshader']});
const g=await b.newPage();g.on('console',m=>{const t=m.text();if(!/^(W0|I0|INFO|Graph)/.test(t))console.log('C',t.slice(0,300))});g.on('pageerror',e=>console.log('ERR',e.message));g.on('requestfailed',r=>console.log('FAIL',r.url().slice(0,120)));
g.on('request',r=>{if(!r.url().includes('localhost')&&!/fonts/.test(r.url()))console.log('EXT',r.url().slice(0,120))});
await g.evaluateOnNewDocument(l=>{for(const k in l)localStorage.setItem('tunnel.'+k,l[k])},ls);await g.setViewport({width:960,height:540});await g.goto('http://localhost:'+(process.env.PORT||8123)+'/');await new Promise(r=>setTimeout(r,500));return[b,g]};
