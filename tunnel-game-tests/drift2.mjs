// Which songs get the warning about their speed?
import {createRequire} from 'module';import {load,bend,KINDS} from './drift.mjs';import {drift} from '../game/js/drift.js';const A=createRequire('/home/user/game/step/')('./analyze.js');
for(const f of ['tunnel-bounce','bumbumbum','happy-clappy-ukulele','snap-happy']){const x=load(f);for(const k in KINDS){if(k!=='steady'&&/ukulele|snap/.test(f)&&!/3%|6%|12%/.test(k))continue;const b=bend(x,KINDS[k]),d=drift(A.analyze(b.x,44100));console.log(f.padEnd(22),k.padEnd(15),d.low,d.high,(d.share*100).toFixed(1)+'%',d.much?'WARN':'')}}
