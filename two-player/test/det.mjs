import pw from '/opt/node22/lib/node_modules/playwright/index.js';
const b=await pw.chromium.launch(); const p=await b.newPage(); await p.goto('http://localhost:8124/');
console.log(await p.evaluate(async()=>{ const V=await import('/vendor/vision_bundle.mjs'); const out=[];
 const files={wasmLoaderPath:'/wasm/vision_wasm_internal.js',wasmBinaryPath:'/wasm/vision_wasm_internal.wasm'};
 for(const model of ['lite','full']) for(const conf of [.45,.3]) for (const np of [1,2,3]) { const T=await V.PoseLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:`/vendor/pose_${model}.bin`},runningMode:'IMAGE',numPoses:np,minPoseDetectionConfidence:conf,minPosePresenceConfidence:conf});
  for(const f of ['tw','ch']){ const im=new Image();im.src='/'+f+'.png';await im.decode(); const d=(r)=>T.detect(r).landmarks.map(l=>l[0].x.toFixed(2)+','+l[0].y.toFixed(2)).join(' ')||'none';
   const res=[d(im)]; for(const [x0,x1] of [[.37,1],[.5,1],[.6,.9]]){const c=document.createElement('canvas');c.width=1280*(x1-x0)|0;c.height=720;c.getContext('2d').drawImage(im,-1280*x0,0);res.push(d(c));}
   out.push([model,conf,'n'+np,f,'full:',res[0],'| .37-1:',res[1],'| .5-1:',res[2],'| .6-.9:',res[3]].join(' ')); } T.close(); }
 return out.join('\n'); })); await b.close();
