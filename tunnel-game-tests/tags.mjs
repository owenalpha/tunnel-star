// Words inside the file, words that come with the game (test entry only), gaps, practice.
import {open,s} from './lib.mjs';import {execSync} from 'child_process';import fs from 'fs';const [b,g]=await open({});const W=t=>new Promise(r=>setTimeout(r,t));let e=0;g.on('pageerror',()=>{if(++e>3)process.exit(1)});
const f='/tmp/some other name.mp3',L='[Verse]\nFirst line é\nSecond line\n\n[Chorus]\nThird line';
fs.writeFileSync('/tmp/mk.py',`import struct,sys
t=sys.argv[2]
def fr(v,i,d): n=len(d); s=struct.pack('>I',n) if v==3 else bytes([(n>>k)&127 for k in(21,14,7,0)]); return i+s+b'\\0\\0'+d
for v,enc,w in((3,1,'utf-16'),(4,3,'utf-8')):
  z=b'\\0\\0' if enc==1 else b'\\0'
  d=b''.join([fr(v,b'TIT2',bytes([enc])+'My Own Song'.encode(w)),fr(v,b'USLT',bytes([enc])+b'eng'+(''.encode(w) if enc==1 else b'')+z+t.encode(w))]); n=len(d)
  open(f'/tmp/v{v}.mp3','wb').write(b'ID3'+bytes([v,0,0])+bytes([(n>>k)&127 for k in(21,14,7,0)])+d+open(sys.argv[1],'rb').read())
`);execSync('ffmpeg -loglevel error -y -t 150 -i /home/user/game/songs/snap-happy.mp3 -map_metadata -1 -id3v2_version 0 -write_xing 0 -b:a 96k /tmp/bare.mp3');execSync('python3 /tmp/mk.py /tmp/bare.mp3 "$T"',{env:{...process.env,T:L}});
const up=async p=>{await(await g.$('#file')).uploadFile(p);await W(500)};
for(const v of [3,4]){await up(`/tmp/v${v}.mp3`);await g.click('#wOpen');await W(300);console.log('v'+v,JSON.stringify(await g.evaluate(async()=>[document.querySelector('#wText').value,document.querySelector('#wSay').textContent,(await import('/js/words.js')).parse(document.querySelector('#wText').value).plain])));await g.evaluate(()=>{document.querySelector('#wText').value=''});await g.click('#wClose')}
if(process.env.WORDS){await g.setRequestInterception(true);g.on('request',r=>r.url().endsWith('/words/x.json')?r.respond({contentType:'application/json',body:fs.readFileSync(process.env.WORDS)}):r.continue());
await g.evaluate(async()=>{(await import('/js/words.js')).READY.push({title:'My Own Song',src:'words/x.json'})});await up('/tmp/v4.mp3');console.log('comes timed:',await g.$eval('#wOpen',x=>x.textContent));await g.setViewport({width:1280,height:720});let n=0;
for(const [pr,T] of [[false,9],[false,47.5],[true,0]]){await g.evaluate(q=>{const c=document.querySelector('#practice');if(c.checked!==q)c.click();document.querySelector('#demo').click()},pr);await g.waitForFunction(T=>tunnelGame.state().mode==='play'&&tunnelGame.state().t>T,{timeout:90000},T||11);await g.screenshot({path:`t${n++}.png`});await g.evaluate(()=>document.querySelector('#quit').click());await W(400)}
console.log('saved over it:',await g.evaluate(()=>localStorage.getItem('tunnel.words')))}
await b.close();s.kill();process.exit()
