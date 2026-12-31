// How well do the found beats follow a song whose tempo drifts? Tunnel Bounce, repeated and bent in time by a known amount.
import {createRequire} from 'module';import fs from 'fs';import {execSync} from 'child_process';globalThis.window=globalThis;const rq=createRequire('/home/user/game/step/');
const A=rq('./analyze.js');const SR=44100;
export function load(f){const raw=`/tmp/dr-${f}.raw`;execSync(`ffmpeg -loglevel error -y -t 170 -i /home/user/game/songs/${f}.mp3 -ac 1 -ar ${SR} -f f32le ${raw}`);const b=fs.readFileSync(raw);return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))}
// speed(t in the source) is how fast the song is played there
export function bend(x,speed){const out=[],map=[];let p=0;while(p<x.length-2){const i=p|0,f=p-i;out.push(x[i]*(1-f)+x[i+1]*f);if(out.length%441===1)map.push(p/SR);p+=speed(p/SR)}return{x:Float32Array.from(out),src:t=>{const k=t*100,i=Math.min(map.length-2,k|0);return map[i]+(map[i+1]-map[i])*(k-i)}}}
export const KINDS={steady:t=>1,'slow drift 3%':t=>1+.03*Math.sin(t/20),'drift 6%':t=>1+.06*Math.sin(t/15),'speeds up 10%':t=>1+.1*Math.min(1,t/60),'drift 12%':t=>1+.12*Math.sin(t/10),'wild 20%':t=>1+.2*Math.sin(t/5),'wobble':t=>1+.05*Math.sin(t/2)+.05*Math.sin(t/7)};
if(process.argv[1].endsWith('drift.mjs'))for(const f of ['tunnel-bounce','bumbumbum']){const x=load(f),ref=A.analyze(x,SR).beats;for(const k in KINDS){const b=bend(x,KINDS[k]),a=A.analyze(b.x,SR);
const err=a.beats.map(t=>{const s=b.src(t);return Math.min(...ref.map(r=>Math.abs(r-s)))}).sort((p,q)=>p-q);const off=err.filter(e=>e>.07).length/err.length,gaps=a.beats.slice(1).map((t,i)=>t-a.beats[i]);const w=[];for(let i=0;i+8<a.beats.length;i+=4)w.push(480/(a.beats[i+8]-a.beats[i]));
console.log(f,k,'bpm',a.bpm,'conf',(+a.confidence).toFixed(2),'median err ms',Math.round(err[err.length>>1]*1000),'off beats',(off*100).toFixed(0)+'%','tempo',Math.min(...w).toFixed(1),Math.max(...w).toFixed(1),a.drift?JSON.stringify(a.drift):'')}}
