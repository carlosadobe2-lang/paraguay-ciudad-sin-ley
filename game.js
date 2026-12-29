import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

/* PARAGUAY: CIUDAD SIN LEY — Distrito Centro
   Original procedural PBR maps + instanced street assets.
   No third-party texture files are redistributed by this build. */

const $ = id => document.getElementById(id);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa8c0c8);
scene.fog = new THREE.FogExp2(0xa8c0c8, 0.0038);
const camera = new THREE.PerspectiveCamera(72, innerWidth/innerHeight, .1, 900);
const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:'high-performance'});
renderer.setSize(innerWidth,innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
document.body.appendChild(renderer.domElement);

const isMobile = matchMedia('(max-width: 760px)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
const quality = isMobile ? 'balanced' : 'high';
$('quality').textContent = quality.toUpperCase();
const maxAniso = renderer.capabilities.getMaxAnisotropy();

function proceduralMaps(kind, size=512) {
  const c=document.createElement('canvas'); c.width=c.height=size;
  const ctx=c.getContext('2d'), img=ctx.createImageData(size,size);
  let base=[130,126,115], amp=18, freq=1;
  if(kind==='asphalt'){base=[61,64,62];amp=28;freq=2.5}
  if(kind==='concrete'){base=[151,146,132];amp=24;freq=2}
  if(kind==='stucco'){base=[190,165,132];amp=19;freq=2.2}
  if(kind==='brick'){base=[137,77,54];amp=25;freq=1.8}
  if(kind==='roof'){base=[91,78,64];amp=30;freq=2.6}
  if(kind==='sidewalk'){base=[157,151,137];amp=20;freq=2.1}
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4;
    const n=(Math.random()-.5)*amp + Math.sin(x*.13*freq)*2 + Math.cos(y*.17*freq)*2;
    let mortar=0;
    if(kind==='brick' && (y%48<3 || (Math.floor(y/48)%2===0 ? x%96<3 : (x+48)%96<3))) mortar=-34;
    let v=n+mortar;
    img.data[i]=Math.max(0,base[0]+v);img.data[i+1]=Math.max(0,base[1]+v);img.data[i+2]=Math.max(0,base[2]+v);img.data[i+3]=255;
  }
  ctx.putImageData(img,0,0);
  const color=new THREE.CanvasTexture(c);color.colorSpace=THREE.SRGBColorSpace;color.wrapS=color.wrapT=THREE.RepeatWrapping;color.anisotropy=maxAniso;
  const normalCanvas=document.createElement('canvas');normalCanvas.width=normalCanvas.height=size;
  const nc=normalCanvas.getContext('2d'),ni=nc.createImageData(size,size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4, h=(Math.random()-.5)*18;
    ni.data[i]=128+h;ni.data[i+1]=128+h;ni.data[i+2]=255;ni.data[i+3]=255;
  }
  nc.putImageData(ni,0,0);
  const normal=new THREE.CanvasTexture(normalCanvas);normal.wrapS=normal.wrapT=THREE.RepeatWrapping;normal.anisotropy=maxAniso;
  const roughCanvas=document.createElement('canvas');roughCanvas.width=roughCanvas.height=32;
  const rc=roughCanvas.getContext('2d');rc.fillStyle=kind==='asphalt'?'#e8e8e8':'#c8c8c8';rc.fillRect(0,0,32,32);
  const rough=new THREE.CanvasTexture(roughCanvas);rough.wrapS=rough.wrapT=THREE.RepeatWrapping;
  return {color,normal,rough};
}
function pbr(kind, repeat=1, roughness=.88){
 const m=proceduralMaps(kind);
 m.color.repeat.set(repeat,repeat);m.normal.repeat.set(repeat,repeat);m.rough.repeat.set(repeat,repeat);
 return new THREE.MeshStandardMaterial({map:m.color,normalMap:m.normal,roughnessMap:m.rough,roughness,normalScale:new THREE.Vector2(.28,.28)});
}
const mats={
 asphalt:pbr('asphalt',22),concrete:pbr('concrete',5),sidewalk:pbr('sidewalk',9),
 stucco:pbr('stucco',2),brick:pbr('brick',2),roof:pbr('roof',3),
 white:new THREE.MeshStandardMaterial({color:0xe5ddc9,roughness:.88}),
 dark:new THREE.MeshStandardMaterial({color:0x252a2a,roughness:.82}),
 glass:new THREE.MeshStandardMaterial({color:0x243d48,metalness:.35,roughness:.2,emissive:0x0b171b}),
 rust:new THREE.MeshStandardMaterial({color:0x59402d,metalness:.65,roughness:.7}),
 leaf:new THREE.MeshStandardMaterial({color:0x345b38,roughness:.95}),
 trunk:new THREE.MeshStandardMaterial({color:0x60452f,roughness:1}),
 yellow:new THREE.MeshStandardMaterial({color:0xe4ad38,roughness:.7}),
 red:new THREE.MeshStandardMaterial({color:0x9c4434,roughness:.8})
};
scene.add(new THREE.HemisphereLight(0xdceeff,0x63503b,1.75));
const sun=new THREE.DirectionalLight(0xffd6a0,3.2);
sun.position.set(-95,125,70);sun.castShadow=true;
sun.shadow.mapSize.set(isMobile?1024:2048,isMobile?1024:2048);
sun.shadow.camera.left=-105;sun.shadow.camera.right=105;sun.shadow.camera.top=105;sun.shadow.camera.bottom=-105;
sun.shadow.bias=-.00025;sun.shadow.normalBias=.025;scene.add(sun);
const fill=new THREE.DirectionalLight(0x9abbd2,.55);fill.position.set(80,35,-80);scene.add(fill);

const world=new THREE.Group();scene.add(world);
const boxGeo=new THREE.BoxGeometry(1,1,1);
function cube(parent,x,y,z,w,h,d,material,cast=true,receive=true){
 const o=new THREE.Mesh(boxGeo,material);o.position.set(x,y,z);o.scale.set(w,h,d);o.castShadow=cast;o.receiveShadow=receive;parent.add(o);return o;
}
function cylinder(parent,x,y,z,r1,r2,h,material,segments=8){
 const o=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,segments),material);o.position.set(x,y,z);o.castShadow=true;parent.add(o);return o;
}
const ground=new THREE.Mesh(new THREE.PlaneGeometry(650,650),new THREE.MeshStandardMaterial({color:0x777c69,roughness:1}));
ground.rotation.x=-Math.PI/2;ground.position.y=-.12;ground.receiveShadow=true;world.add(ground);

// Street grid: compact central-Paraguayan blocks with a wider commercial avenue.
const roadMat=mats.asphalt;
for(let n=-5;n<=5;n++){
 const z=n*44,x=n*44;
 cube(world,0,-.035,z,650,.12,13,roadMat,false,true);
 cube(world,x,-.035,0,13,.12,650,roadMat,false,true);
 cube(world,0,.015,z-8,650,.16,2.3,mats.sidewalk);
 cube(world,0,.015,z+8,650,.16,2.3,mats.sidewalk);
 cube(world,x-8,.015,0,2.3,.16,650,mats.sidewalk);
 cube(world,x+8,.015,0,2.3,.16,650,mats.sidewalk);
}
// Main avenue and lane markings
cube(world,0,.035,0,650,.03,18,roadMat,false,false);
const lineMat=new THREE.MeshBasicMaterial({color:0xd9cba3});
for(let x=-300;x<300;x+=14)cube(world,x,.045,0,6,.025,.13,lineMat,false,false);

// Sign textures: Spanish/Guarani-inspired local commercial streets.
function signMaterial(label,bg,fg='#fff0d5'){
 const c=document.createElement('canvas');c.width=512;c.height=128;const g=c.getContext('2d');
 g.fillStyle=bg;g.fillRect(0,0,512,128);g.fillStyle=fg;g.font='900 46px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(label,256,66);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
 return new THREE.MeshStandardMaterial({map:t,roughness:.72});
}
const signs=[
 signMaterial('DESPENSA SAN MIGUEL','#23564a'),signMaterial('COPETIN 24 HS','#9c392d'),
 signMaterial('FERRETERIA CENTRAL','#31506c'),signMaterial('FARMACIA','#f1eee1','#28734b'),
 signMaterial('COMERCIAL ÑA LUZ','#a86b28'),signMaterial('CELULARES • RECARGAS','#292e39')
];
const facadeColors=[0xc5a17b,0xd8cdb4,0xb96d50,0x9caeaa,0xe1d6bd,0x8b988a,0xd2b49a,0xa8a08b];
const facadeMats=facadeColors.map((c,i)=>new THREE.MeshStandardMaterial({color:c,roughness:.92}));
const windowMat=mats.glass;
const balconyMat=new THREE.MeshStandardMaterial({color:0x343b39,metalness:.65,roughness:.6});
function makeBuilding(x,z,seed){
 const group=new THREE.Group();group.position.set(x,0,z);world.add(group);
 const w=10+Math.random()*7,d=11+Math.random()*8,h=7+Math.random()*12;
 const fm=facadeMats[seed%facadeMats.length];
 cube(group,0,h/2,0,w,h,d,fm);
 cube(group,0,h+.13,0,w+.35,.28,d+.35,mats.roof);
 // Ground floor commercial facade and shaded arcade
 cube(group,0,1.65,d/2+.025,w*.92,3.25,.12,mats.dark,false);
 const doorX=-w*.28;
 cube(group,doorX,1.45,d/2+.12,1.35,2.8,.12,mats.rust);
 for(let wx=-w*.12;wx<w*.42;wx+=w*.28){
  cube(group,wx,1.85,d/2+.13,1.65,1.75,.09,windowMat,false);
  cube(group,wx,2.78,d/2+.2,1.85,.12,.22,mats.white,false);
 }
 // Upper windows, shutters, balconies
 const floors=Math.max(1,Math.floor((h-4)/3));
 for(let f=0;f<floors;f++){
  const yy=4.2+f*2.8;
  for(let col=-1;col<=1;col++){
   const xx=col*w*.27;
   cube(group,xx,yy,d/2+.03,1.45,1.5,.1,windowMat,false);
   cube(group,xx,yy-.84,d/2+.25,1.9,.12,.55,balconyMat);
   cube(group,xx,yy-.35,d/2+.48,1.9,.08,.08,balconyMat);
   for(let k=0;k<7;k++)cube(group,xx-.88+k*.29,yy-.61,d/2+.48,.045,.45,.045,balconyMat);
  }
 }
 // Shop signboard, colorful awning and small parapet
 const sign= new THREE.Mesh(new THREE.PlaneGeometry(w*.82,1.05),signs[seed%signs.length]);
 sign.position.set(0,3.45,d/2+.12);group.add(sign);
 cube(group,0,3.0,d/2+.4,w*.94,.13,1.15,seed%2?mats.red:mats.yellow);
 for(let a=-w*.4;a<w*.4;a+=.7)cube(group,a,2.62,d/2+.72,.055,.65,.055,mats.white);
 // AC units and rooftop water tank
 if(seed%3===0){
  cube(group,w*.32,h+.65,-d*.15,1.6,1.2,1.4,mats.dark);
  cylinder(group,-w*.25,h+1.1,0,.8,.8,1.9,mats.dark,12);
 }
 // Side windows
 for(let yy=2.4;yy<h-1;yy+=3.2)cube(group,w/2+.04,yy,0,.1,1.15,1.25,windowMat,false);
 return group;
}
// Dense but varied block frontage.
let seed=0;
for(let gx=-4;gx<=4;gx++)for(let gz=-4;gz<=4;gz++){
 const bx=gx*44,bz=gz*44;
 if(Math.abs(bx)<24&&Math.abs(bz)<24)continue;
 const count=2+(seed%3);
 for(let k=0;k<count;k++){
  const x=bx+(k-(count-1)/2)*9.5+(Math.random()-.5)*2;
  const z=bz+(Math.random()-.5)*14;
  makeBuilding(x,z,seed++);
 }
}

// Instanced tropical trees, palms and street-side saplings.
function instancedTrees(count){
 const trunkG=new THREE.CylinderGeometry(.18,.27,4.2,7);
 const crownG=new THREE.IcosahedronGeometry(1.8,1);
 const trunks=new THREE.InstancedMesh(trunkG,mats.trunk,count);
 const crowns=new THREE.InstancedMesh(crownG,mats.leaf,count);
 const dummy=new THREE.Object3D();let used=0;
 for(let i=0;i<count;i++){
  let x=(Math.random()-.5)*470,z=(Math.random()-.5)*470;
  if(Math.abs(x%44)<11||Math.abs(z%44)<11)continue;
  dummy.position.set(x,2.1,z);dummy.updateMatrix();trunks.setMatrixAt(used,dummy.matrix);
  dummy.position.set(x,5.1,z);dummy.scale.set(.85+Math.random()*.45,1.1+Math.random()*.5,.85+Math.random()*.45);dummy.updateMatrix();crowns.setMatrixAt(used,dummy.matrix);used++;
 }
 trunks.count=crowns.count=used;trunks.castShadow=true;crowns.castShadow=true;world.add(trunks,crowns);
}
instancedTrees(isMobile?100:220);

// Utility poles, transformers, and overhead cable bundles.
const poleMat=new THREE.MeshStandardMaterial({color:0x665a48,roughness:1});
const wireMat=new THREE.LineBasicMaterial({color:0x242b2d,transparent:true,opacity:.72});
for(let i=-4;i<=4;i++){
 const z=i*44+11;
 for(let x=-190;x<=190;x+=38){
  cylinder(world,x,5.3,z,.16,.22,10.6,poleMat,7);
  cube(world,x,10.3,z,.95,.16,.18,mats.rust);
  cube(world,x,11.1,z,.42,.9,.4,mats.dark);
 }
}
for(let z=-165;z<=165;z+=44){
 const pts=[];for(let x=-190;x<=190;x+=10)pts.push(new THREE.Vector3(x,10.6-Math.sin((x+190)/380*Math.PI)*1.3,z));
 const wire=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),wireMat);world.add(wire);
}

// A few parked compact cars with colored bodywork and glass.
function car(x,z,color,rot=0){
 const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=rot;world.add(g);
 const body=new THREE.MeshStandardMaterial({color,metalness:.35,roughness:.38});
 cube(g,0,.75,0,4.1,1.05,1.9,body);
 cube(g,0,1.48,-.05,2.35,.85,1.65,windowMat);
 const tire=new THREE.MeshStandardMaterial({color:0x151719,roughness:1});
 for(const xx of [-1.25,1.25])for(const zz of [-1.02,1.02])cylinder(g,xx,.48,zz,.42,.42,.2,tire,12).rotation.z=Math.PI/2;
 cube(g,0,.28,1.02,1.1,.12,.04,mats.white,false);
}
for(let i=0;i<14;i++)car(-19+(i%4)*2.5,-115+Math.floor(i/4)*55,[0x9e3930,0xaaa99d,0x345b78,0x6b795b][i%4],i%2?Math.PI/2:0);

// Bus stop / plaza focal point
const plaza=new THREE.Group();plaza.position.set(0,0,26);world.add(plaza);
cube(plaza,0,.13,0,27,.25,22,mats.sidewalk);
for(let i=0;i<4;i++){
 cylinder(plaza,-9+i*6,2, -7,.13,.13,4,mats.rust,8);
}
cube(plaza,0,4,-7,25,.25,2,mats.rust);
cube(plaza,0,2.9,-7,25,2,.12,mats.dark);
const stopSign=new THREE.Mesh(new THREE.PlaneGeometry(7,1.7),signMaterial('PARADA DE COLECTIVO','#23564a'));
stopSign.position.set(0,3,-5.9);plaza.add(stopSign);

// Soft cloud layers for a humid subtropical sky (cheap volumetric-style billboards).
const cloudMat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.16,depthWrite:false});
for(let i=0;i<18;i++){
 const cloud=new THREE.Mesh(new THREE.PlaneGeometry(35+Math.random()*35,8+Math.random()*9),cloudMat);
 cloud.position.set((Math.random()-.5)*430,65+Math.random()*30,(Math.random()-.5)*430);
 cloud.rotation.x=-Math.PI/2.5;world.add(cloud);
}

// Mission marker at the central plaza
const marker=new THREE.Group();marker.position.set(15,0,27);world.add(marker);
const ring=new THREE.Mesh(new THREE.TorusGeometry(1.8,.13,10,36),new THREE.MeshStandardMaterial({color:0xffc52e,emissive:0x805000}));
ring.rotation.x=Math.PI/2;ring.position.y=.22;marker.add(ring);
const beam=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,7,8),new THREE.MeshBasicMaterial({color:0xffd04c,transparent:true,opacity:.38}));
beam.position.y=3.5;marker.add(beam);

// Player / input / movement
const player={pos:new THREE.Vector3(0,1.7,52),yaw:0,pitch:0,vel:new THREE.Vector3(),grounded:true};
camera.position.copy(player.pos);
const keys={};let locked=false,missionDone=false;
addEventListener('keydown',e=>{keys[e.code]=true;if(e.code==='KeyE')interact()});
addEventListener('keyup',e=>keys[e.code]=false);
renderer.domElement.addEventListener('click',()=>{if($('start').style.display==='none')renderer.domElement.requestPointerLock()});
document.addEventListener('pointerlockchange',()=>locked=document.pointerLockElement===renderer.domElement);
document.addEventListener('mousemove',e=>{if(locked){player.yaw-=e.movementX*.0022;player.pitch=THREE.MathUtils.clamp(player.pitch-e.movementY*.002,-1.35,1.35)}});
function toast(t){$('toast').textContent=t;$('toast').classList.add('show');setTimeout(()=>$('toast').classList.remove('show'),2500)}
function interact(){
 if(player.pos.distanceTo(marker.position)<5){missionDone=true;$('mission').innerHTML='<strong>OBJETIVO ACTUALIZADO</strong><br>Encontrá al contacto en el centro.';toast('Encargo aceptado. El centro no perdona.')}
 else toast('No hay nada para interactuar cerca.');
}
$('play').onclick=()=>{$('start').style.display='none';renderer.domElement.requestPointerLock();toast('Distrito Centro cargado. ¡Bienvenido!')};

const clock=new THREE.Clock();let frames=0,last=performance.now();
function update(dt){
 const f=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw));
 const r=new THREE.Vector3(Math.cos(player.yaw),0,-Math.sin(player.yaw));
 const move=new THREE.Vector3();
 if(keys.KeyW)move.add(f);if(keys.KeyS)move.sub(f);if(keys.KeyD)move.add(r);if(keys.KeyA)move.sub(r);
 if(move.lengthSq())move.normalize();
 player.pos.addScaledVector(move,(keys.ShiftLeft||keys.ShiftRight?12:6.5)*dt);
 if(keys.Space&&player.grounded){player.vel.y=7;player.grounded=false}
 player.vel.y-=19*dt;player.pos.y+=player.vel.y*dt;
 if(player.pos.y<1.7){player.pos.y=1.7;player.vel.y=0;player.grounded=true}
 player.pos.x=THREE.MathUtils.clamp(player.pos.x,-300,300);player.pos.z=THREE.MathUtils.clamp(player.pos.z,-300,300);
 camera.position.copy(player.pos);camera.rotation.order='YXZ';camera.rotation.y=player.yaw;camera.rotation.x=player.pitch;
 marker.rotation.y+=dt*.7;ring.material.emissiveIntensity=1+Math.sin(clock.elapsedTime*3)*.5;
 if(player.pos.distanceTo(marker.position)<6&&!missionDone)$('mission').innerHTML='<strong>INTERACTUAR</strong><br>Presioná E para revisar el punto.';
}
function animate(){
 requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05);update(dt);
 frames++;const now=performance.now();if(now-last>1000){$('fps').textContent=Math.round(frames*1000/(now-last));frames=0;last=now}
 renderer.render(scene,camera);
}
animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,isMobile?1.25:1.75))});
