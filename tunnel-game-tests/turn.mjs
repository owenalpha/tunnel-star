import p from 'puppeteer-core';import {spawn} from 'child_process';import fs from 'fs';
const [,,model,stance='.17',turnT='.45']=process.argv,PORT=+process.env.PORT||8300;const s=spawn('node',['srv.mjs'],{env:{...process.env,PORT}});await new Promise(r=>setTimeout(r,400));
const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader']});const g=await b.newPage();g.on('pageerror',e=>console.log('ERR',e.message));g.on('console',m=>{const t=m.text();if(!/^(W0|I0|INFO|Graph)|GPU stall/.test(t))console.log('C',t.slice(0,200))});
await g.goto('http://localhost:'+PORT+'/three/page.html');
const out=await g.evaluate(async(model,stance,turnT)=>{const T=await import('three'),{GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js'),{createPose}=await import('/game/js/pose-core.js');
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
const e=k=>{k=Math.min(1,Math.max(0,k));return k*k*(3-2*k)};const rows=[],shots=[];const P=v=>{v.project(C);return[(v.x+1)/2,(1-v.y)/2]};
for(let i=0;i<30*9;i++){const t=i/30;const a=Math.PI*(e((t-2)/turnT)-e((t-4)/turnT)+e((t-6)/turnT));W.rotation.y=a;const h=t0=>{const d=(t-t0)/turnT;return d>0&&d<1?.12*4*d*(1-d):0};W.position.y=h(2)+h(4)+h(6);W.updateWorldMatrix(true,true);R.render(S,C);
const r=pose.detectForVideo(R.domElement,1000+i*33.3),l=r.landmarks[0],w=r.worldLandmarks[0];const tl=P(wp('LeftFoot')),tr=P(wp('RightFoot'));
if(l)rows.push([t.toFixed(2),(a/Math.PI*180|0),tl[0].toFixed(3),tr[0].toFixed(3),l[27].x.toFixed(3),l[28].x.toFixed(3),(l[11].x-l[12].x).toFixed(3),Math.atan2(w[11].z-w[12].z,w[11].x-w[12].x).toFixed(2),l[0].visibility.toFixed(2),l[7].visibility.toFixed(2),l[27].visibility.toFixed(2),w[0].z.toFixed(2),((w[11].z+w[12].z)/2).toFixed(2)]);else rows.push([t.toFixed(2),'none']);
if([30,66,90].includes(i))shots.push(R.domElement.toDataURL('image/jpeg'))}
return{rows,shots,info}},model,+stance,+turnT).catch(e=>({err:e.message}));
if(out.err)console.log(out.err);else{out.shots.forEach((d,i)=>fs.writeFileSync(`${model}${i}.jpg`,Buffer.from(d.split(',')[1],'base64')));console.log(out.info);console.log('t deg trueL trueR estL estR shW yaw noseV earV ankV');out.rows.forEach((r,i)=>{if(i%15===0||(r[0]>=1.95&&r[0]<2.7&&i%2==0)||(r[0]>=3.95&&r[0]<4.7&&i%2==0))console.log(r.join(' '))});
let ok=0,sw=0,n=0;for(const r of out.rows){if(r.length<3)continue;const[a,b,c,d]=r.slice(2,6).map(Number);n++;Math.abs(a-c)+Math.abs(b-d)<=Math.abs(a-d)+Math.abs(b-c)?ok++:sw++}console.log(model,'labels right',ok,'swapped',sw)}
await b.close();s.kill();process.exit()
