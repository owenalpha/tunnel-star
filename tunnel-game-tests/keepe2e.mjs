import p from 'puppeteer-core';import {spawn} from 'child_process';import fs from 'fs';
const [,,model,camY='1.1',dist='3.1']=process.argv,PORT=+process.env.PORT||8300;const s=spawn('node',['srv.mjs'],{env:{...process.env,PORT}});await new Promise(r=>setTimeout(r,400));
const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader']});const g=await b.newPage();g.on('pageerror',e=>console.log('ERR',e.message));
await g.goto('http://localhost:'+PORT+'/three/page.html');
const out=await g.evaluate(async(model,camY,dist)=>{const T=await import('three'),{GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js'),{createPose}=await import('/game/js/pose-core.js');
const buf=await(await fetch('/game/vendor/pose_landmarker_lite.task')).arrayBuffer();const {pose}=await createPose('http://'+location.host+'/game/',buf,false,1,'CPU');
const R=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});R.setSize(640,480);const S=new T.Scene();S.background=new T.Color('#b9b2a6');S.add(new T.HemisphereLight('#fff','#887766',2.5));const L=new T.DirectionalLight('#fff',2);L.position.set(1,3,3);S.add(L);
const fl=new T.Mesh(new T.PlaneGeometry(8,8),new T.MeshStandardMaterial({color:'#8a6a4a'}));fl.rotation.x=-Math.PI/2;S.add(fl);
const G=await new GLTFLoader().loadAsync('/three/m/'+model+'.glb'),o=G.scene,W=new T.Group();W.add(o);S.add(W);let bx=new T.Box3().setFromObject(o,true);const k=1.7/(bx.max.y-bx.min.y);
o.updateWorldMatrix(true,true);const B={};o.traverse(n=>{if(n.isBone)B[n.name.replace(/^mixamorig:?/,'').replace(/_\d+$/,'')]=n});o.scale.multiplyScalar(k);o.updateWorldMatrix(true,true);
const wp=n=>B[n].getWorldPosition(new T.Vector3());if(wp('LeftFoot').x<wp('RightFoot').x)o.rotation.y+=Math.PI;o.updateWorldMatrix(true,true);
const spin=(n,ax,a)=>{const q=B[n],pq=q.parent.getWorldQuaternion(new T.Quaternion()),r=new T.Quaternion().setFromAxisAngle(ax,a);q.quaternion.premultiply(pq.clone().invert().multiply(r).multiply(pq));q.updateWorldMatrix(true,true)};const Z=new T.Vector3(0,0,1);
for(const [n,d] of [['Left',1],['Right',-1]]){const a=wp(n+'Arm'),h=wp(n+'Hand');spin(n+'Arm',Z,d*(-1.25-Math.atan2(h.y-a.y,(h.x-a.x)*d)))}
o.updateWorldMatrix(true,true);bx=new T.Box3().setFromObject(o,true);o.position.y-=bx.min.y;const y0=o.position.y;
const q0={Left:B.LeftUpLeg.quaternion.clone(),Right:B.RightUpLeg.quaternion.clone()};
const C=new T.PerspectiveCamera(42,4/3,.1,50);C.position.set(0,camY,dist);C.lookAt(0,.95,0);
const tor=wp('LeftArm').y-wp('LeftUpLeg').y,leg=wp('LeftUpLeg').y-wp('LeftFoot').y,foot0=wp('LeftFoot').y;
// aim each leg so that the ankle is at (x,z) from the body's middle; pose eased
const put=(lx,lz,rx,rz,bx,hop)=>{o.position.y=y0;W.position.set(0,0,0);for(const n of ['Left','Right'])B[n+'UpLeg'].quaternion.copy(q0[n]);o.updateWorldMatrix(true,true);const drop=[];
for(const [n,x,z] of [['Left',lx,lz],['Right',rx,rz]]){const h=wp(n+'UpLeg'),f=wp(n+'Foot'),ln=h.distanceTo(f),dx=x-h.x,dz=z-h.z,dy=-Math.sqrt(Math.max(.01,ln*ln-dx*dx-dz*dz));const a=f.clone().sub(h).normalize(),c=new T.Vector3(dx,dy,dz).normalize(),q=new T.Quaternion().setFromUnitVectors(a,c),e=B[n+'UpLeg'],pq=e.parent.getWorldQuaternion(new T.Quaternion());e.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq));e.updateWorldMatrix(true,true);drop.push(wp(n+'Foot').y)}
W.position.set(bx,foot0-Math.min(...drop)+hop,0);W.updateWorldMatrix(true,true)};
const D2=.2;const {autopilot}=await import('/game/js/auto.js'),{Judge}=await import('/game/js/judge.js'),{Calibration,normalise,COLUMN}=await import('/game/js/body.js');
const sp=(t,l,f)=>['L','R'].map(x=>({t,type:'step',foot:x,lane:l,both:true,facing:'front',depth:x===f?'front':'back'})),pr=(t,l,r)=>[['L',l],['R',r]].map(([foot,lane])=>({t,type:'step',foot,lane,both:true,facing:'front'})),H=(t,hand,lane,height)=>({t,type:'hit',hand,lane,height});
const mv=[],St=(t,foot,lane,keep)=>({t,type:'step',foot,lane,...(keep&&{keep})}),Hk=(t,hand,lane,height,keep)=>({...H(t,hand,lane,height),...(keep&&{keep})});let t0=1.5;
for(let n=0;n<3;n++){mv.push(St(t0,'L',-1,2.4),St(t0+.6,'R',1),St(t0+1.2,'R',0),St(t0+1.8,'R',1),St(t0+3,'R',1,2.4),St(t0+3.6,'L',0),St(t0+4.2,'L',-1),St(t0+4.8,'L',0),St(t0+6,'L',-1),Hk(t0+6.6,'R',1,'high',1.8),H(t0+7.2,'L',-1,'mid'),H(t0+8.4,'L',-1,'mid'),Hk(t0+9.4,'L',1,'mid',1.8),H(t0+10,'R',1,'mid'));t0+=12.4}
const c={version:2,level:4,bpm:100,durationSec:t0+1,beats:[],sections:[],moves:mv};const res={},K=COLUMN*tor;const j=new Judge(c,(m,g)=>{const k=m.type==='keep'?'HOLD '+(m.foot?'foot':'hand '+m.height):m.hand?'hand '+(m.lane===(m.hand==='L'?-1:1)?'own ':'across ')+m.height:m.z?(m.swap?'swap front':'split new column'):'step';(res[k]??={})[g]=(res[k][g]||0)+1});
const arm=(n,tx,ty)=>{const s=wp(n+'Arm'),h=wp(n+'Hand'),tgt=new T.Vector3(tx,ty,s.z+.25);const q=new T.Quaternion().setFromUnitVectors(h.sub(s).normalize(),tgt.sub(s).normalize()),e=B[n+'Arm'],pq=e.parent.getWorldQuaternion(new T.Quaternion());e.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq));e.updateWorldMatrix(true,true)};
const cal0=new Calibration();let cal=null,none=0,i=0;const shots=[];
for(let t=-1.5;t<c.durationSec;t+=.05,i++){const b=autopilot(c,t),x=(b.lAn[0]+b.rAn[0])/2,z=b.fore/.14*D2;const hop=Math.max(0,Math.min(b.lAn[1]-b.fore/2,b.rAn[1]+b.fore/2))*tor;put(-(b.lAn[0]-x)*K,-z,-(b.rAn[0]-x)*K,z,-x*K,hop);
const sy=(wp('LeftArm').y+wp('RightArm').y)/2,sx=(wp('LeftArm').x+wp('RightArm').x)/2,cx=(b.lSh[0]+b.rSh[0])/2,cy=(b.lSh[1]+b.rSh[1])/2;for(const [n,k] of [['Left','lWr'],['Right','rWr']])arm(n,sx-(b[k][0]-cx)*tor,sy+(b[k][1]-cy)*tor);
R.render(S,C);const r=pose.detectForVideo(R.domElement,1000+i*50),l=r.landmarks[0],w=r.worldLandmarks[0];if(!l){none++;continue}if(t<-.2)cal0.add(l,w,4/3);else{cal||=cal0.finish();j.push(t,normalise(l,w,4/3,cal));j.expire(t,0)}if([240,500].includes(i))shots.push(R.domElement.toDataURL('image/jpeg'))}
return{res,shots,none}},model,+camY,+dist).catch(e=>({err:e.message+e.stack}));
if(out.err)console.log(out.err);else{out.shots.forEach((d,i)=>fs.writeFileSync(`ke${model}${i}.jpg`,Buffer.from(d.split(',')[1],'base64')));console.log(model,camY,JSON.stringify(out.res),'none',out.none)}
await b.close();s.kill();process.exit()
