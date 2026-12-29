import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const scene=new THREE.Scene(); scene.background=new THREE.Color(0x9ab2c0); scene.fog=new THREE.FogExp2(0x9ab2c0,.009);
const camera=new THREE.PerspectiveCamera(72,innerWidth/innerHeight,.1,650);
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setSize(innerWidth,innerHeight); renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.12; document.body.appendChild(renderer.domElement);
const adaptive=renderer.capabilities.isWebGL2 && renderer.capabilities.maxTextureSize>=4096;
const quality=adaptive?'high':'balanced'; document.getElementById('fps').textContent=quality.toUpperCase();
scene.add(new THREE.HemisphereLight(0xd9edff,0x4a4033,2.0));
const sun=new THREE.DirectionalLight(0xffe0ad,3.0);sun.position.set(-65,95,45);sun.castShadow=true;
sun.shadow.mapSize.set(adaptive?2048:1024,adaptive?2048:1024);sun.shadow.camera.left=-100;sun.shadow.camera.right=100;sun.shadow.camera.top=100;sun.shadow.camera.bottom=-100;scene.add(sun);
const mat=(color,rough=.85)=>new THREE.MeshStandardMaterial({color,roughness:rough});
const ground=new THREE.Mesh(new THREE.PlaneGeometry(420,420),mat(0x777b65));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
const roadMat=mat(0x292d30), sidewalk=mat(0xaaa69a);
function slab(w,h,d,x,y,z,m){const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;scene.add(o);return o}
for(let i=-4;i<=4;i++){
 slab(420,.12,12,0,.07,i*42,roadMat); slab(12,.12,420,i*42,.07,0,roadMat);
 slab(420,.16,2,0,.15,i*42-7,sidewalk);slab(420,.16,2,0,.15,i*42+7,sidewalk);
 slab(2,.16,420,i*42-7,.15,0,sidewalk);slab(2,.16,420,i*42+7,.15,0,sidewalk);
}
for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
 const x=i*42,z=j*42;
 for(let k=0;k<5;k++){
  const bx=x+(k-2)*6.2+(Math.random()-.5)*1.5,bz=z+(Math.random()-.5)*17;
  const w=4.8+Math.random()*2.5,d=6+Math.random()*7,h=5+Math.random()*12;
  const palette=[0xd4b18b,0xc6c8b8,0xb76f51,0x8a9b9c,0xd5ccaa,0x9a8c7a];
  slab(w,h,d,bx,h/2,bz,mat(palette[Math.floor(Math.random()*palette.length)]));
  slab(w+.2,.25,d+.2,bx,h+.12,bz,mat(0x514b45));
  const winmat=new THREE.MeshStandardMaterial({color:0x42606b,metalness:.25,roughness:.3,emissive:0x15252b});
  for(let yy=2;yy<h-1;yy+=3)for(let xx=-w/2+1;xx<w/2-.5;xx+=2){const win=slab(.85,1.1,.08,bx+xx,yy,bz+d/2+.045,winmat);win.castShadow=false}
 }
}
const trunkGeo=new THREE.CylinderGeometry(.18,.28,3,7),leafGeo=new THREE.IcosahedronGeometry(1.5,1);
const trunkMat=mat(0x59412d),leafMat=mat(0x315d3b),trunks=[],leaves=[];
for(let i=0;i<125;i++){let x=(Math.random()-.5)*350,z=(Math.random()-.5)*350;if(Math.abs(x%42)<10||Math.abs(z%42)<10)continue;trunks.push(new THREE.Vector3(x,1.5,z));leaves.push(new THREE.Vector3(x,4,z))}
const ti=new THREE.InstancedMesh(trunkGeo,trunkMat,trunks.length),li=new THREE.InstancedMesh(leafGeo,leafMat,leaves.length),dummy=new THREE.Object3D();
trunks.forEach((p,i)=>{dummy.position.copy(p);dummy.updateMatrix();ti.setMatrixAt(i,dummy.matrix)});leaves.forEach((p,i)=>{dummy.position.copy(p);dummy.scale.setScalar(.8+Math.random()*.5);dummy.updateMatrix();li.setMatrixAt(i,dummy.matrix)});ti.castShadow=true;li.castShadow=true;scene.add(ti,li);
const player={pos:new THREE.Vector3(0,1.7,8),yaw:0,pitch:0,vel:new THREE.Vector3(),grounded:true};camera.position.copy(player.pos);
const keys={};addEventListener('keydown',e=>{keys[e.code]=true;if(e.code==='KeyE')interact()});addEventListener('keyup',e=>keys[e.code]=false);
let locked=false;renderer.domElement.addEventListener('click',()=>{if(document.getElementById('start').style.display==='none')renderer.domElement.requestPointerLock()});
document.addEventListener('pointerlockchange',()=>locked=document.pointerLockElement===renderer.domElement);
document.addEventListener('mousemove',e=>{if(locked){player.yaw-=e.movementX*.0022;player.pitch-=e.movementY*.002;player.pitch=THREE.MathUtils.clamp(player.pitch,-1.35,1.35)}});
function toast(t){const el=document.getElementById('toast');el.textContent=t;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),2400)}
const marker=new THREE.Group();marker.position.set(28,0,28);scene.add(marker);
const ring=new THREE.Mesh(new THREE.TorusGeometry(2.1,.16,8,32),new THREE.MeshStandardMaterial({color:0xffc12e,emissive:0x8a4d00}));ring.rotation.x=Math.PI/2;ring.position.y=.25;marker.add(ring);
const beam=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,8,8),new THREE.MeshBasicMaterial({color:0xffc12e,transparent:true,opacity:.6}));beam.position.y=4;marker.add(beam);
const clock=new THREE.Clock();let frames=0,last=performance.now();
function interact(){if(player.pos.distanceTo(marker.position)<5){toast('Encargo desbloqueado: encontrá al contacto en el centro.');document.getElementById('mission').innerHTML='<strong>NUEVO OBJETIVO</strong><br>Explorá el distrito y mantenete alerta.'}else toast('No hay nada para interactuar cerca.')}
document.getElementById('play').onclick=()=>{document.getElementById('start').style.display='none';renderer.domElement.requestPointerLock();toast('Distrito 01 cargado. Buena suerte.')};
function update(dt){
 const forward=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw)),right=new THREE.Vector3(Math.cos(player.yaw),0,-Math.sin(player.yaw));let move=new THREE.Vector3();
 if(keys.KeyW)move.add(forward);if(keys.KeyS)move.sub(forward);if(keys.KeyD)move.add(right);if(keys.KeyA)move.sub(right);if(move.lengthSq())move.normalize();
 player.pos.addScaledVector(move,(keys.ShiftLeft?13:7.5)*dt);
 if(keys.Space&&player.grounded){player.vel.y=7;player.grounded=false}player.vel.y-=19*dt;player.pos.y+=player.vel.y*dt;
 if(player.pos.y<1.7){player.pos.y=1.7;player.vel.y=0;player.grounded=true}
 player.pos.x=THREE.MathUtils.clamp(player.pos.x,-195,195);player.pos.z=THREE.MathUtils.clamp(player.pos.z,-195,195);
 camera.position.copy(player.pos);camera.rotation.order='YXZ';camera.rotation.y=player.yaw;camera.rotation.x=player.pitch;
 marker.rotation.y+=dt*.8;ring.material.emissiveIntensity=1+Math.sin(clock.elapsedTime*3)*.5;
 if(player.pos.distanceTo(marker.position)<7)document.getElementById('mission').innerHTML='<strong>INTERACTUAR</strong><br>Presioná E para revisar el punto.';
}
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05);update(dt);frames++;const now=performance.now();if(now-last>1000){document.getElementById('fps').textContent=Math.round(frames*1000/(now-last));frames=0;last=now}renderer.render(scene,camera)}animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,2))});