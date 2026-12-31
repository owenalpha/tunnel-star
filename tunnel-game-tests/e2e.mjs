import p from 'puppeteer-core';import {spawn} from 'child_process';import fs from 'fs';
const [,,model,which='0',dbg='']=process.argv,PORT=+process.env.PORT||8300;const s=spawn('node',['srv.mjs'],{env:{...process.env,PORT}});await new Promise(r=>setTimeout(r,400));
const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader']});const g=await b.newPage();g.on('pageerror',e=>console.log('ERR',e.message));g.on('console',m=>{const t=m.text();if(!/^(W0|I0|INFO|Graph)|GPU stall/.test(t))console.log('C',t.slice(0,200))});
await g.goto('http://localhost:'+PORT+'/three/page.html');
const {C}=await import('../t/v2.mjs');await g.evaluate((c,d)=>{window.CH=c;window.DBG=d},C[+which],dbg);const out=await g.evaluate(async(model,stance)=>{const T=await import('three'),{GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js'),{createPose}=await import('/game/js/pose-core.js');
const buf=await(await fetch('/game/vendor/pose_landmarker_lite.task')).arrayBuffer();const {pose}=await createPose('http://'+location.host+'/game/',buf,false,1,'CPU');
const R=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});R.setSize(640,480);document.body.append(R.domElement);const S=new T.Scene();S.background=new T.Color('#b9b2a6');S.add(new T.HemisphereLight('#fff','#887766',2.5));const L=new T.DirectionalLight('#fff',2);L.position.set(1,3,3);S.add(L);
const fl=new T.Mesh(new T.PlaneGeometry(8,8),new T.MeshStandardMaterial({color:'#8a6a4a'}));fl.rotation.x=-Math.PI/2;S.add(fl);
const G=await new GLTFLoader().loadAsync('/three/m/'+model+'.glb'),o=G.scene,W=new T.Group();W.add(o);S.add(W);let bx=new T.Box3().setFromObject(o,true);const k=1.7/(bx.max.y-bx.min.y);
o.updateWorldMatrix(true,true);const B={};o.traverse(n=>{if(n.isBone){B[n.name.replace(/^mixamorig:?/,'').replace(/_\d+$/,'')]=n}});o.scale.multiplyScalar(k);o.updateWorldMatrix(true,true);
const wp=n=>B[n].getWorldPosition(new T.Vector3());let info=Object.keys(B).slice(0,8).join();
// face the camera (+z): left foot must be at +x
if(wp('LeftFoot').x<wp('RightFoot').x)o.rotation.y+=Math.PI;o.updateWorldMatrix(true,true);
const spin=(n,ax,a)=>{const q=B[n],pq=q.parent.getWorldQuaternion(new T.Quaternion()),r=new T.Quaternion().setFromAxisAngle(ax,a);q.quaternion.premultiply(pq.clone().invert().multiply(r).multiply(pq));q.updateWorldMatrix(true,true)};const Z=new T.Vector3(0,0,1);
// arms down
for(const [n,d] of [['Left',1],['Right',-1]]){const a=wp(n+'Arm'),h=wp(n+'Hand');const ang=Math.atan2(h.y-a.y,(h.x-a.x)*d);spin(n+'Arm',Z,d*(-1.25-ang));spin(n+'UpLeg',Z,d*stance)}
o.updateWorldMatrix(true,true);bx=new T.Box3().setFromObject(o,true);o.position.y-=bx.min.y;
const C=new T.PerspectiveCamera(42,4/3,.1,50);C.position.set(0,1.1,3.1);C.lookAt(0,.95,0);
const {autopilot}=await import('/game/js/auto.js'),{Judge}=await import('/game/js/judge.js'),{Calibration,normalise,framing,COLUMN}=await import('/game/js/body.js');
const tor=wp('LeftArm').y-wp('LeftUpLeg').y,leg=wp('LeftUpLeg').y-wp('LeftFoot').y;let cur=stance;const rows=[],shots=[];const c=window.CH;const j=new Judge(c,(m,g,dt)=>rows.push([(m.turn?'turn':m.type)+(m.foot||'')+(m.lane??'')+' '+m.t.toFixed(1),g]));const cal0=new Calibration();let cal=null,none=0,fr=null;const f2=20;
for(let i=0;i<f2*(c.durationSec+1.5);i++){const t=i/f2-1.5,b=autopilot(c,t);const mx=(b.lAn[0]+b.rAn[0])/2,hw=Math.abs(b.lAn[0]-b.rAn[0])/2;const base=wp('LeftUpLeg').distanceTo(wp('RightUpLeg'))/2;const ang=Math.asin(Math.max(0,Math.min(.9,(hw*COLUMN*tor-base)/leg)));W.rotation.y=0;W.updateWorldMatrix(true,true);for(const [n,d] of [['Left',1],['Right',-1]])spin(n+'UpLeg',Z,d*(ang-cur));cur=ang;
W.rotation.y=b.yaw;W.position.x=-mx*COLUMN*tor;W.position.y=Math.min(b.lAn[1],b.rAn[1])*tor-(1-Math.cos(ang))*leg;W.updateWorldMatrix(true,true);R.render(S,C);
const r=pose.detectForVideo(R.domElement,1000+i*1000/f2),l=r.landmarks[0],w=r.worldLandmarks[0];if(!l){none++;continue}
if(t<0&&t>-1.2)cal0.add(l,w,4/3);if(t>=0&&!cal){cal=cal0.finish();fr=framing(l,4/3)}
if(cal){const q=normalise(l,w,4/3,cal);j.push(t,q);j.expire(t,0);if(window.DBG&&i%4==0)rows.push([t.toFixed(2),'truth',b.lAn[0].toFixed(2),b.rAn[0].toFixed(2),'seen',q.lAn[0].toFixed(2),q.rAn[0].toFixed(2),(q.yaw).toFixed(1)])}
if([95,130].includes(i))shots.push(R.domElement.toDataURL('image/jpeg'))}
rows.push(['TOTAL',c.name,JSON.stringify(j.summary()),'none',none,'framing',fr]);
return{rows,shots,info}},model,.17).catch(e=>({err:e.message}));
if(out.err)console.log(out.err);else{out.shots.forEach((d,i)=>fs.writeFileSync(`e${model}${which}${i}.jpg`,Buffer.from(d.split(',')[1],'base64')));for(const r of out.rows)if(dbg||r[0]==='TOTAL'||r[1]!=='perfect')console.log(r.join(' '))}
await b.close();s.kill();process.exit()
