import {Bot} from '../site/sim.js'; import {moveList} from '../site/song.js';
for (const s of [3,11,17,23,101]) console.log(s,new Bot({x:1,moves:moveList('easy').moves,skill:.88,seed:s}).miss.size);
