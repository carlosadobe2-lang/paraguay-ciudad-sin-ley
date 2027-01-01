import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/utils/SkeletonUtils.js';
import { RGBELoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/RGBELoader.js';
import { Reflector } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/objects/Reflector.js';
import RAPIER from 'https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.17.3/rapier.es.js';
await RAPIER.init();
const physicsWorld = new RAPIER.World({x:0,y:-9.81,z:0});
physicsWorld.timestep = 1/60;
const physicsEvents = new RAPIER.EventQueue(true);

/* PARAGUAY: CIUDAD SIN LEY — Distrito Centro
   Original procedural PBR maps + instanced street assets.
   No third-party texture files are redistributed by this build. */

const $ = id => document.getElementById(id);
const streetAssetLoader = new GLTFLoader();
const isMobile = matchMedia('(max-width: 760px)').matches || matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
const quality = isMobile ? 'balanced' : 'high';
const highTier=!isMobile&&(navigator.hardwareConcurrency||4)>=8&&(navigator.deviceMemory||4)>=8;
let adaptivePixelRatio=Math.min(devicePixelRatio,isMobile?.75:1.0);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa8c0c8);
scene.fog = new THREE.FogExp2(0xa8c0c8, 0.00165);
const camera = new THREE.PerspectiveCamera(58, innerWidth/innerHeight, .1, 1200);
const cameraRaycaster=new THREE.Raycaster();
const renderer = new THREE.WebGLRenderer({antialias:!isMobile, powerPreference:'high-performance',stencil:false});
renderer.setSize(innerWidth,innerHeight);
renderer.setPixelRatio(adaptivePixelRatio);
renderer.shadowMap.enabled = highTier;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = .98;
renderer.useLegacyLights = false;
document.body.appendChild(renderer.domElement);
// Direct rendering: no bloom or post-processing, preserving clear natural contrast.
const composer=null;
let postFXEnabled=false;
// CC0 outdoor HDRI drives physically based reflections and natural ambient illumination.
const pmremGenerator=new THREE.PMREMGenerator(renderer);
pmremGenerator.compileEquirectangularShader();
new RGBELoader().load('./assets/hdri/kloppenheim_06_puresky_1k.hdr',hdr=>{
 const envMap=pmremGenerator.fromEquirectangular(hdr).texture;
 scene.environment=envMap;
 hdr.dispose();pmremGenerator.dispose();
},undefined,error=>console.warn('HDRI opcional no disponible; se mantiene iluminación local.',error));

$('quality').textContent = 'ADAPTIVE';
const maxAniso = Math.min(8,renderer.capabilities.getMaxAnisotropy());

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
 asphalt:pbr('asphalt',1),concrete:pbr('concrete',1),sidewalk:pbr('sidewalk',1),
 stucco:pbr('stucco',1),brick:pbr('brick',1),roof:pbr('roof',1),
 white:new THREE.MeshStandardMaterial({color:0xe5ddc9,roughness:.88}),
 dark:new THREE.MeshStandardMaterial({color:0x252a2a,roughness:.82}),
 glass:new THREE.MeshStandardMaterial({color:0x243d48,metalness:.35,roughness:.2,emissive:0x0b171b}),
 rust:new THREE.MeshStandardMaterial({color:0x59402d,metalness:.65,roughness:.7}),
 leaf:new THREE.MeshStandardMaterial({color:0x345b38,roughness:.95}),
 trunk:new THREE.MeshStandardMaterial({color:0x60452f,roughness:1}),
 yellow:new THREE.MeshStandardMaterial({color:0xe4ad38,roughness:.7}),
 red:new THREE.MeshStandardMaterial({color:0x9c4434,roughness:.8})
};
// Photogrammetry-derived CC0 PBR surfaces from ambientCG, bundled locally by CI.
const pbrTextureLoader=new THREE.TextureLoader();
function applyPBRSet(material,base,repeatU,repeatV){
 const load=(suffix,configure)=>pbrTextureLoader.load(base+suffix,t=>{
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeatU,repeatV);t.anisotropy=maxAniso;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;configure?.(t);
 });
 load('_Color.jpg',t=>{t.colorSpace=THREE.SRGBColorSpace;material.map=t;material.needsUpdate=true;});
 load('_NormalGL.jpg',t=>{material.normalMap=t;material.normalScale.set(.58,.58);material.needsUpdate=true;});
 load('_Roughness.jpg',t=>{material.roughnessMap=t;material.roughness=1;material.needsUpdate=true;});
}
applyPBRSet(mats.asphalt,'./assets/textures/asphalt/Asphalt033_2K-JPG',1,1);
applyPBRSet(mats.sidewalk,'./assets/textures/concrete/Concrete046_2K-JPG',1,1);
applyPBRSet(mats.concrete,'./assets/textures/concrete/Concrete046_2K-JPG',1,1);
applyPBRSet(mats.stucco,'./assets/textures/plaster/Plaster001_2K-JPG',1,1);
applyPBRSet(mats.brick,'./assets/textures/bricks/Bricks097_2K-JPG',1,1);

const hemi=new THREE.HemisphereLight(0xc8d9e8,0x554638,.72);scene.add(hemi);
scene.environmentIntensity=.72;
const sun=new THREE.DirectionalLight(0xffe0bd,3.8);
sun.position.set(-40,45,25);sun.castShadow=highTier;scene.add(sun.target);
sun.shadow.mapSize.set(highTier?2048:1024,highTier?2048:1024);
sun.shadow.camera.left=-38;sun.shadow.camera.right=38;sun.shadow.camera.top=38;sun.shadow.camera.bottom=-38;
sun.shadow.bias=-.00025;sun.shadow.normalBias=.025;scene.add(sun);
const fill=new THREE.DirectionalLight(0x9abbd2,.22);fill.position.set(80,35,-80);scene.add(fill);

const world=new THREE.Group();scene.add(world);
const boxGeo=new THREE.BoxGeometry(1,1,1);
// GIS is generated during the Pages build. If the public OSM service is unavailable,
// the playable procedural district remains available without blocking startup.
const gisData=await fetch('./data/asuncion-center.geojson')
 .then(r=>r.ok?r.json():null).catch(()=>null);
const gisRoads=(gisData?.features||[]).filter(f=>f.geometry?.type==='LineString'&&f.properties?.kind);
function cube(parent,x,y,z,w,h,d,material,cast=highTier,receive=true){
 const o=new THREE.Mesh(boxGeo,material);o.position.set(x,y,z);o.scale.set(w,h,d);o.castShadow=cast;o.receiveShadow=receive;parent.add(o);return o;
}
function cylinder(parent,x,y,z,r1,r2,h,material,segments=8){
 const o=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,segments),material);o.position.set(x,y,z);o.castShadow=highTier;parent.add(o);return o;
}
const SIDEWALK=.15;
// Box whose UVs are measured in metres, so textures never stretch with the size of the object.
function uvBox(w,h,d,tile=2){
 const g=new THREE.BoxGeometry(w,h,d),uv=g.attributes.uv,faces=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
 faces.forEach(([u,v],f)=>{for(let i=f*4;i<f*4+4;i++)uv.setXY(i,uv.getX(i)*u/tile,uv.getY(i)*v/tile);});
 return g;
}
function slab(x,y,z,w,h,d,material){
 const o=new THREE.Mesh(uvBox(w,h,d,3),material);o.position.set(x,y,z);o.receiveShadow=true;world.add(o);return o;
}
const ground=new THREE.Mesh(new THREE.PlaneGeometry(650,650),new THREE.MeshStandardMaterial({color:0x777c69,roughness:1}));
ground.rotation.x=-Math.PI/2;ground.position.y=-.12;ground.receiveShadow=true;world.add(ground);
// One asphalt surface under everything; each block is a raised sidewalk slab on top of it.
slab(0,-.05,0,484,.1,484,mats.asphalt);
const blocks=[];
for(let i=-5;i<5;i++)for(let k=-5;k<5;k++){
 const x0=i*44+6.5,x1=(i+1)*44-6.5;let z0=k*44+6.5,z1=(k+1)*44-6.5;
 if(k===0)z0=9; if(k===-1)z1=-9; // the avenue (z=0) is wider
 slab((x0+x1)/2,SIDEWALK/2,(z0+z1)/2,x1-x0,SIDEWALK,z1-z0,mats.sidewalk);
 blocks.push({i,k,x0,x1,z0,z1});
}
// Real OSM street centerlines are converted to local metre coordinates and
// rendered as independent road ribbons; procedural avenue markings remain fallback.
const roadSurface=new THREE.MeshStandardMaterial({color:0x505556,roughness:.98});
const roadVertices=[];
const roadWidths={motorway:10,trunk:9,primary:8,secondary:7,tertiary:6,residential:5.2,unclassified:4.8,service:3.4,living_street:4};
function toGamePoint(lon,lat){
 return new THREE.Vector3((lon+57.6359)*111320*Math.cos(-25.2867*Math.PI/180),.006,-(lat+25.2867)*111320);
}
for(const feature of gisRoads){
 const coords=feature.geometry.coordinates||[],width=roadWidths[feature.properties.kind]||4.8;
 for(let i=1;i<coords.length;i++){
  const a=toGamePoint(coords[i-1][0],coords[i-1][1]),b=toGamePoint(coords[i][0],coords[i][1]);
  if(Math.max(Math.abs(a.x),Math.abs(a.z),Math.abs(b.x),Math.abs(b.z))>330)continue;
  const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<.5)continue;
  const nx=-dz/len*width/2,nz=dx/len*width/2;
  roadVertices.push(a.x+nx,.006,a.z+nz,a.x-nx,.006,a.z-nz,b.x+nx,.006,b.z+nz,
                    b.x+nx,.006,b.z+nz,a.x-nx,.006,a.z-nz,b.x-nx,.006,b.z-nz);
 }
}
if(roadVertices.length){
 const roadGeometry=new THREE.BufferGeometry();
 roadGeometry.setAttribute('position',new THREE.Float32BufferAttribute(roadVertices,3));
 roadGeometry.computeVertexNormals();
 const roadsMesh=new THREE.Mesh(roadGeometry,roadSurface);roadsMesh.receiveShadow=true;world.add(roadsMesh);
 console.info('GIS streets loaded:',gisRoads.length,'ways');
}
const lineMat=new THREE.MeshBasicMaterial({color:0xd9cba3});
if(!gisRoads.length)for(let x=-214;x<214;x+=6)cube(world,x,.012,0,3,.01,.14,lineMat,false,false);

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
const facadeColors=[0xf0e2c4,0xd9785a,0xe8b84e,0x8fb8c2,0xf2ead8,0x9dbf8a,0xc9664a,0xd8c6a0];
function canvasTexture(w,h,draw,repeat=false){
 const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=maxAniso;if(repeat)t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
}
// Sun-faded paint: stains, damp streaks and patches of exposed render.
function plasterCanvas(seed){
 let n=seed*977+13;const r=()=>{n=(n*1664525+1013904223)>>>0;return n/4294967296;};
 return canvasTexture(512,512,g=>{
  g.fillStyle='#e9e6e0';g.fillRect(0,0,512,512);
  for(let i=0;i<9000;i++){g.fillStyle=r()>.5?'rgba(255,255,255,.12)':'rgba(70,55,40,.07)';g.fillRect(r()*512,r()*512,2+r()*4,2+r()*4);}
  for(let i=0;i<40;i++){const x=r()*512,y=r()*512,gr=g.createLinearGradient(0,y,0,y+60+r()*160);gr.addColorStop(0,'rgba(80,62,45,.16)');gr.addColorStop(1,'rgba(80,62,45,0)');g.fillStyle=gr;g.fillRect(x,y,4+r()*16,220);}
  for(let i=0;i<5;i++){g.fillStyle='rgba(140,105,80,.28)';g.beginPath();g.ellipse(r()*512,r()*512,8+r()*26,5+r()*14,r()*3,0,7);g.fill();}
 },true);
}
const facadeMats=facadeColors.map((color,i)=>{
 const brick=i%4===2;
 const material=new THREE.MeshStandardMaterial({color:brick?0xffffff:color,roughness:brick?.92:.88});
 if(brick)applyPBRSet(material,'./assets/textures/bricks/Bricks097_2K-JPG',1,1);
 else applyPBRSet(material,'./assets/textures/plaster/Plaster001_2K-JPG',1,1);
 return material;
});
const windowMat=mats.glass;
const balconyMat=new THREE.MeshStandardMaterial({color:0x343b39,metalness:.65,roughness:.6});
const shutterMats=[0x2f6b57,0x7a3b2e,0x2e4a78,0x55524c].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.7}));
const awningMats=[0x9c4434,0xe4ad38,0x2f6b57,0x2e4a78].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.85}));
const buildingGroups=[],storeEntrances=[];
const shopMats=[0,1,2,3].map(v=>new THREE.MeshStandardMaterial({roughness:.45,metalness:.1,map:canvasTexture(512,256,g=>{
 g.fillStyle=['#2b2622','#1f2a2c','#33251f','#22242e'][v];g.fillRect(0,0,512,256);
 for(let row=0;row<4;row++){g.fillStyle='#6d5a45';g.fillRect(12,62+row*48,488,5);
  for(let x=16;x<490;x+=14+((x*7+row*13+v*5)%11)){g.fillStyle=['#c9503c','#e0b446','#4d86a8','#d8d2c0','#5f9a62','#a8567e'][(x+row*3+v)%6];const h=16+((x*3+row)%24);g.fillRect(x,62+row*48-h,11,h);}}
 g.strokeStyle='#b9b4a8';g.lineWidth=9;for(const x of [4,170,340,508]){g.beginPath();g.moveTo(x,0);g.lineTo(x,256);g.stroke();}
 const glare=g.createLinearGradient(0,0,512,256);glare.addColorStop(.3,'rgba(255,255,255,0)');glare.addColorStop(.45,'rgba(190,215,240,.22)');glare.addColorStop(.6,'rgba(255,255,255,0)');g.fillStyle=glare;g.fillRect(0,0,512,256);
})}));
const shutterRoll=[0x6f7f8a,0x7b4033,0x3f6150].map(c=>new THREE.MeshStandardMaterial({color:c,metalness:.45,roughness:.55,map:canvasTexture(64,256,g=>{for(let y=0;y<256;y+=12){g.fillStyle='#fff';g.fillRect(0,y,64,8);g.fillStyle='#777';g.fillRect(0,y+8,64,4);}})}));
const windowFrameMat=new THREE.MeshStandardMaterial({roughness:.3,metalness:.25,map:canvasTexture(128,192,g=>{
 const gr=g.createLinearGradient(0,0,128,192);gr.addColorStop(0,'#8fb2c8');gr.addColorStop(.5,'#2c4552');gr.addColorStop(1,'#182630');g.fillStyle=gr;g.fillRect(0,0,128,192);
 g.strokeStyle='#e8e0cc';g.lineWidth=10;g.strokeRect(5,5,118,182);g.beginPath();g.moveTo(64,0);g.lineTo(64,192);g.moveTo(0,70);g.lineTo(128,70);g.stroke();
 g.strokeStyle='rgba(20,20,20,.55)';g.lineWidth=3;for(let x=20;x<128;x+=22){g.beginPath();g.moveTo(x,70);g.lineTo(x,192);g.stroke();}
})});
const tileMat=new THREE.MeshStandardMaterial({roughness:.85,side:THREE.DoubleSide,map:canvasTexture(256,256,g=>{
 g.fillStyle='#9c4a2f';g.fillRect(0,0,256,256);
 for(let x=0;x<256;x+=32){const gr=g.createLinearGradient(x,0,x+32,0);gr.addColorStop(0,'#6f2f1f');gr.addColorStop(.5,'#c96b45');gr.addColorStop(1,'#6f2f1f');g.fillStyle=gr;g.fillRect(x,0,30,256);}
 g.fillStyle='rgba(40,15,8,.45)';for(let y=0;y<256;y+=42)g.fillRect(0,y,256,5);
},true)});
// Seeded random: the city is identical on every visit, so saved positions stay valid.
let seedState=1907;
const rand=()=>{seedState=(seedState*1664525+1013904223)>>>0;return seedState/4294967296;};
// A building faces +z locally; `front` = -1 turns it towards -z.
function makeBuilding(x,z,w,d,h,front,seed,signIndex){
 const group=new THREE.Group();group.position.set(x,0,z);group.rotation.y=front<0?Math.PI:0;world.add(group);
 group.userData.dimensions={w,h,d};
 if(seed%3===0&&w>=6.2){group.userData.storefront={name:['ALMACÉN SAN MIGUEL','FARMACIA DEL CENTRO','KIOSCO COSTANERA','MINIMERCADO ÑANDUTÍ'][Math.floor(seed/3)%4],robbed:false,group};storeEntrances.push(group);}
 buildingGroups.push(group);
 const wall=new THREE.Mesh(uvBox(w,h,d),facadeMats[seed%facadeMats.length]);wall.position.y=h/2;wall.castShadow=highTier;wall.receiveShadow=true;group.add(wall);
 const f=d/2,style=seed%3;
 cube(group,0,h+.12,0,w+.24,.24,d+.24,mats.roof);
 cube(group,0,h-.18,f+.1,w,.22,.2,mats.white);
 // ground floor: shopfront, door and awning
 cube(group,0,1.5,f+.03,w*.92,2.9,.08,mats.dark,false);
 cube(group,-w*.3,1.25,f+.09,1.15,2.35,.06,shutterMats[seed%shutterMats.length]);
 if(seed%4===1)cube(group,w*.14,1.4,f+.09,w*.55,2.4,.05,shutterRoll[seed%3]);
 else cube(group,w*.14,1.45,f+.09,w*.55,2.1,.05,shopMats[seed%4],false);
 cube(group,0,.22,f+.05,w,.44,.08,mats.concrete);
 if(h<5){const roof=cube(group,0,h+.55,f*.5,w+.1,.08,d*.62,tileMat);roof.rotation.x=.32;}
 if(seed%5===2){const vertical=new THREE.Mesh(new THREE.PlaneGeometry(1.5,.55),signs[(signIndex+2)%signs.length]);vertical.position.set(w*.42,3.9,f+.8);vertical.rotation.y=Math.PI/2;group.add(vertical);const back=vertical.clone();back.rotation.y=-Math.PI/2;group.add(back);}
 const awning=cube(group,0,2.85,f+.55,w*.94,.07,1.1,awningMats[seed%awningMats.length]);awning.rotation.x=.22;
 const sign=new THREE.Mesh(new THREE.PlaneGeometry(w*.85,.72),signs[signIndex%signs.length]);
 sign.position.set(0,3.42,f+.13);group.add(sign);
 // upper floors, three different window styles
 const cols=Math.max(2,Math.floor(w/3));
 for(let yy=5.0;yy+1.1<h;yy+=3.0){
  for(let c=0;c<cols;c++){
   const xx=-w/2+(c+.5)*w/cols;
   cube(group,xx,yy,f+.02,1.15,1.6,.06,windowFrameMat,false);
   cube(group,xx,yy+.88,f+.08,1.4,.14,.18,mats.white,false);
   cube(group,xx,yy-.87,f+.08,1.4,.12,.18,mats.white,false);
   if(style===1)for(const s of [-1,1])cube(group,xx+s*.75,yy,f+.08,.3,1.6,.07,shutterMats[(seed+1)%shutterMats.length]);
  }
  if(style===0){
   cube(group,0,yy-1.02,f+.4,w*.94,.12,.8,mats.concrete);
   cube(group,0,yy-.2,f+.76,w*.94,.06,.06,balconyMat);
   for(let bx=-w*.46;bx<=w*.46;bx+=.3)cube(group,bx,yy-.6,f+.76,.035,.8,.035,balconyMat);
  }
  cube(group,w*.5-.5,yy-.3,f+.2,.7,.5,.35,mats.white);
 }
 // side and back windows, rooftop tank
 for(let yy=4.9;yy+1<h;yy+=3)for(const s of [-1,1])cube(group,s*(w/2+.02),yy,0,.06,1.3,1.1,windowMat,false);
 if(seed%3===0){cylinder(group,-w*.2,h+.95,0,.65,.65,1.4,mats.dark,14);}
 return group;
}
// Street-aligned frontage on both sides of every block in the playable area.
const reservedBlocks=new Set(['-2,0','-1,-2','0,-2','-1,1','0,1']); // plaza and heritage landmarks
const lomiteriaSign=signMaterial('LOMITERÍA ÑANDE ROGA','#b3261e','#ffe9a8');
signs.push(lomiteriaSign);
let buildingSeed=0;
for(const b of blocks){
 if(b.i<-4||b.i>3||b.k<-4||b.k>3||reservedBlocks.has(b.i+','+b.k))continue;
 for(const front of [1,-1]){
  const depth=9,inner=2;
  const z=front>0?b.z1-inner-depth/2:b.z0+inner+depth/2;
  let x=b.x0+inner;const end=b.x1-inner;
  while(end-x>5){
   let w=6+rand()*4;if(end-x-w<6)w=end-x;
   const h=rand()<.25?4.2:7+Math.floor(rand()*3)*2.6;
   const lomiteria=b.i===1&&b.k===0&&front<0&&x===b.x0+inner;
   makeBuilding(x+w/2,z,w-.06,depth,h,front,buildingSeed,lomiteria?signs.length-1:Math.floor(rand()*(signs.length-1)));
   buildingSeed++;x+=w;
  }
 }
}

// Merge facade meshes by material; keep one invisible box per building for camera and climbing.
const BUILDING_SECTOR_SIZE=44;
const buildingSectors=new Map();
let buildingStreamClock=0;
function optimizeBuildingMeshes(){
 world.updateMatrixWorld(true);
 const batches=new Map();
 for(const building of buildingGroups){
  const sx=Math.floor(building.position.x/BUILDING_SECTOR_SIZE);
  const sz=Math.floor(building.position.z/BUILDING_SECTOR_SIZE);
  const sectorKey=sx+','+sz;
  if(!batches.has(sectorKey))batches.set(sectorKey,{sx,sz,materials:new Map()});
  const sector=batches.get(sectorKey);
  for(const child of building.children){
   if(!child.isMesh)continue;
   const key=child.material.uuid+'_'+(child.castShadow?1:0)+'_'+(child.receiveShadow?1:0);
   if(!sector.materials.has(key))sector.materials.set(key,{material:child.material,cast:child.castShadow,receive:child.receiveShadow,geometries:[]});
   sector.materials.get(key).geometries.push(child.geometry.clone().applyMatrix4(child.matrixWorld));
   child.geometry.dispose();
  }
 }
 const proxyMaterial=new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:THREE.DoubleSide});
 for(const [key,sector] of batches){
  const group=new THREE.Group();
  group.name='building-sector-'+key;
  const center=new THREE.Vector3((sector.sx+.5)*BUILDING_SECTOR_SIZE,7,(sector.sz+.5)*BUILDING_SECTOR_SIZE);
  group.userData.sectorCenter=center;
  group.userData.sectorRadius=39;
  group.visible=false;
  world.add(group);
  buildingSectors.set(key,{group,center,batches:[...sector.materials.values()],meshes:[],extraModels:[],active:false});
 }
 // Preserve lightweight invisible collision/climbing proxies; visual geometry is built per sector on demand.
 for(const building of buildingGroups){
  const {w,h,d}=building.userData.dimensions;
  building.clear();
  const proxy=new THREE.Mesh(boxGeo,proxyMaterial);proxy.position.y=h/2;proxy.scale.set(w,h,d);building.add(proxy);
  building.updateMatrixWorld(true);
 }
}
function buildBuildingSector(sector){
 if(sector.meshes.length)return;
 for(const batch of sector.batches){
  const copies=batch.geometries.map(g=>g.clone());
  const geometry=mergeGeometries(copies,false);
  copies.forEach(g=>g.dispose());
  geometry.computeBoundingSphere();
  const mesh=new THREE.Mesh(geometry,batch.material);
  mesh.castShadow=batch.cast;mesh.receiveShadow=batch.receive;mesh.frustumCulled=true;
  sector.group.add(mesh);sector.meshes.push(mesh);
 }
 for(const model of sector.extraModels){
  sector.group.add(model);
  model.traverse(o=>{if(o.isMesh)sector.meshes.push(o);});
 }
}
function unloadBuildingSector(sector){
 for(const model of sector.extraModels)sector.group.remove(model);
 for(const mesh of sector.meshes){
  if(mesh.parent===sector.group)sector.group.remove(mesh);
  mesh.geometry.dispose();
 }
 sector.meshes.length=0;
}
function updateBuildingStreaming(dt){
 buildingStreamClock+=dt;
 if(buildingStreamClock<.12)return;
 buildingStreamClock=0;
 camera.updateMatrixWorld();
 const viewProjection=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
 const frustum=new THREE.Frustum().setFromProjectionMatrix(viewProjection);
 const cameraForward=camera.getWorldDirection(new THREE.Vector3());
 const playerX=player.pos.x,playerZ=player.pos.z;
 for(const sector of buildingSectors.values()){
  const dx=sector.center.x-camera.position.x,dz=sector.center.z-camera.position.z;
  const cameraDistanceSq=dx*dx+dz*dz;
  const px=sector.center.x-playerX,pz=sector.center.z-playerZ;
  const playerDistanceSq=px*px+pz*pz;
  const distance=Math.sqrt(cameraDistanceSq);
  const sphere=new THREE.Sphere(sector.center,sector.group.userData.sectorRadius);
  const inFrustum=frustum.intersectsSphere(sphere);
  const forwardDot=(dx*cameraForward.x+dz*cameraForward.z)/Math.max(1,distance);
  // Predict sectors just ahead of the camera/player so geometry is ready before a quick turn.
  const predicted=distance<145&&forwardDot>-.18;
  const keepNearPlayer=playerDistanceSq<92*92;
  const activate=keepNearPlayer||(distance<225&&(inFrustum||predicted));
  const deactivate=playerDistanceSq>112*112&&distance>252&&(!inFrustum||distance>275);
  if(!sector.active&&activate){
   buildBuildingSector(sector);
   sector.active=true;sector.group.visible=true;
  }else if(sector.active&&deactivate){
   sector.active=false;sector.group.visible=false;
   unloadBuildingSector(sector);
  }
 }
}
optimizeBuildingMeshes();

// Small reusable interiors sit outside the playable street grid but inside the streamed world bounds.
const STORE_ROOM={x:280,z:280};
cube(world,STORE_ROOM.x,-.1,STORE_ROOM.z,14,.2,12,mats.concrete,false,true);
fixedBox(STORE_ROOM.x,-.1,STORE_ROOM.z,14,.2,12);
const storeWallMat=new THREE.MeshStandardMaterial({color:0x9a8b70,roughness:.92});
cube(world,STORE_ROOM.x-7,2.1,STORE_ROOM.z, .25,4,12,storeWallMat,false,true);
cube(world,STORE_ROOM.x+7,2.1,STORE_ROOM.z, .25,4,12,storeWallMat,false,true);
cube(world,STORE_ROOM.x,2.1,STORE_ROOM.z-6,14,4,.25,storeWallMat,false,true);
cube(world,STORE_ROOM.x-4.4,2.1,STORE_ROOM.z+6,5.2,4,.25,storeWallMat,false,true);
cube(world,STORE_ROOM.x+4.4,2.1,STORE_ROOM.z+6,5.2,4,.25,storeWallMat,false,true);
fixedBox(STORE_ROOM.x-7,2.1,STORE_ROOM.z,.25,4,12);
fixedBox(STORE_ROOM.x+7,2.1,STORE_ROOM.z,.25,4,12);
fixedBox(STORE_ROOM.x,2.1,STORE_ROOM.z-6,14,4,.25);
fixedBox(STORE_ROOM.x-4.4,2.1,STORE_ROOM.z+6,5.2,4,.25);
fixedBox(STORE_ROOM.x+4.4,2.1,STORE_ROOM.z+6,5.2,4,.25);
cube(world,STORE_ROOM.x,3.9,STORE_ROOM.z,14,.2,12,mats.roof,false,true);
const storeShelfMat=new THREE.MeshStandardMaterial({color:0x4e5a54,roughness:.78});
const storeProductMats=[0xd8a84d,0x9b4e3f,0x4c7e9d,0x6d9858].map(color=>new THREE.MeshStandardMaterial({color,roughness:.7}));
for(const x of [STORE_ROOM.x-5.6,STORE_ROOM.x+5.6]){
 cube(world,x,1.25,STORE_ROOM.z-1.2,.7,2.5,4.8,storeShelfMat,false,true);
 for(let y=0;y<3;y++)for(let z=-2;z<=2;z+=1.1)cube(world,x, .55+y*.72,STORE_ROOM.z-1.2+z,.5,.38,.48,storeProductMats[(y+Math.round(z)+4)%storeProductMats.length],false,true);
}
const storeCounter=cube(world,STORE_ROOM.x, .62,STORE_ROOM.z-2.7,4.2,1.24,.9,new THREE.MeshStandardMaterial({color:0x79543a,roughness:.85}),false,true);
const storeRegister=cube(world,STORE_ROOM.x+.8,1.32,STORE_ROOM.z-2.7,.48,.18,.38,new THREE.MeshStandardMaterial({color:0x242a2a,metalness:.4,roughness:.5}),false,true);
const storeInteriorLight=new THREE.PointLight(0xffd9a0,2.2,18);storeInteriorLight.position.set(STORE_ROOM.x,3.3,STORE_ROOM.z);world.add(storeInteriorLight);
for(let i=0;i<storeEntrances.length;i++){
 const building=storeEntrances[i],{w,d}=building.userData.dimensions;
 const local=new THREE.Vector3(-w*.3,1.1,d/2+.55);building.updateMatrixWorld(true);
 const door=building.localToWorld(local.clone());
 const marker=new THREE.Mesh(new THREE.TorusGeometry(.48,.055,8,24),new THREE.MeshStandardMaterial({color:0x62d9b4,emissive:0x1b8c72,emissiveIntensity:1.5,roughness:.35}));
 marker.position.copy(door);marker.rotation.y=building.rotation.y;world.add(marker);
 building.userData.storefront.marker=marker;
 building.userData.storefront.entry=door;
 building.userData.storefront.interior={x:STORE_ROOM.x,z:STORE_ROOM.z};
}

// Rapier: ground (top at y=0), raised sidewalks and one collider per building, matching what is drawn.
function fixedBox(x,y,z,w,h,d,rot=0){
 const body=physicsWorld.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x,y,z).setRotation({x:0,y:Math.sin(rot/2),z:0,w:Math.cos(rot/2)}));
 return physicsWorld.createCollider(RAPIER.ColliderDesc.cuboid(w/2,h/2,d/2),body);
}
fixedBox(0,-.25,0,650,.5,650);
for(const b of blocks)fixedBox((b.x0+b.x1)/2,SIDEWALK/2,(b.z0+b.z1)/2,b.x1-b.x0,SIDEWALK,b.z1-b.z0);
for(const b of buildingGroups){const {w,h,d}=b.userData.dimensions;fixedBox(b.position.x,h/2,b.position.z,w,h,d);}

// Trees along the avenue: CC0 models (mango, jacaranda, oak, palm) drawn with instancing.
const TREE_TYPES=[['mango-tree',6.4],['purple-jacaranda-tree',7],['large-green-oak-tree',7.4],['queen-palm-tree',8.2]];
const treeSpots=TREE_TYPES.map(()=>[]);
{
 let i=0;
 for(let x=-154;x<=154;x+=11)for(const z of [-9.9,9.9]){
  if(Math.abs(x-Math.round(x/44)*44)<9||(x>48&&x<64&&z>0)||(x<-52&&x>-80&&z>0))continue;
  if(isMobile&&i%2){i++;continue;} // half the trees on phones
  treeSpots[(i*3+(z>0?1:0))%4].push([x+((i*5)%3-1),z]);i++;
 }
}
const modelLoader=new GLTFLoader();
const loadModel=slug=>new Promise(resolve=>modelLoader.load('./assets/models/'+slug+'.glb',g=>resolve(g.scene),undefined,()=>{console.warn('Modelo no disponible:',slug);resolve(null);}));

// Real CC0 street architecture: selected block buildings use detailed textured
// GLBs while the original collision boxes and procedural storefront gameplay stay intact.
(async()=>{
 const sources=await Promise.all(['realistic-city-building','realistic-house','brick-apartment-building'].map(loadModel));
 const available=sources.filter(Boolean);
 if(!available.length){console.warn('Edificios CC0 no disponibles; se conserva la arquitectura procedural.');return;}
 const candidates=buildingGroups.filter((b,i)=>i%5===2&&b.userData.dimensions.h>=5.5);
 candidates.forEach((building,index)=>{
  const source=available[index%available.length],model=source.clone(true);
  model.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3());
  const {w,h,d}=building.userData.dimensions;
  const scale=Math.min(h/Math.max(size.y,.01),w/Math.max(size.x,.01),d/Math.max(size.z,.01))*1.02;
  model.scale.setScalar(scale);
  model.position.set(-((box.min.x+box.max.x)/2)*scale,-box.min.y*scale,-((box.min.z+box.max.z)/2)*scale);
  model.traverse(o=>{if(o.isMesh){o.castShadow=highTier;o.receiveShadow=true;}});
  const sx=Math.floor(building.position.x/BUILDING_SECTOR_SIZE),sz=Math.floor(building.position.z/BUILDING_SECTOR_SIZE);
  const sector=buildingSectors.get(sx+','+sz);
  if(!sector){console.warn('No building streaming sector for CC0 model',building.position);return;}
  sector.extraModels.push(model);
  if(sector.active){
   sector.group.add(model);
   model.traverse(o=>{if(o.isMesh)sector.meshes.push(o);});
  }
 });
 console.info('CC0_BUILDINGS_READY',candidates.length);
})();
// Tree visuals are grouped by the same 44 m world sectors as architecture.
const treeSectors=new Map();
let treeStreamClock=0;
function updateTreeStreaming(dt){
 treeStreamClock+=dt;
 if(treeStreamClock<.3)return;
 treeStreamClock=0;
 const px=player.pos.x,pz=player.pos.z;
 for(const sector of treeSectors.values()){
  const dx=sector.center.x-px,dz=sector.center.z-pz;
  sector.group.visible=dx*dx+dz*dz<190*190;
 }
}
const leafFallback=new THREE.IcosahedronGeometry(1.8,1);
TREE_TYPES.forEach(async([slug,height],type)=>{
 const spots=treeSpots[type];
 for(const [x,z] of spots){const body=physicsWorld.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x,1.5,z));physicsWorld.createCollider(RAPIER.ColliderDesc.cylinder(1.5,.22),body);}
 const model=await loadModel(slug),parts=[];
 if(model){
  model.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(model),k=height/(box.max.y-box.min.y),c=box.getCenter(new THREE.Vector3());
  const norm=new THREE.Matrix4().makeScale(k,k,k).multiply(new THREE.Matrix4().makeTranslation(-c.x,-box.min.y,-c.z));
  model.traverse(o=>{if(o.isMesh)parts.push([o.geometry.clone().applyMatrix4(o.matrixWorld).applyMatrix4(norm),o.material]);});
 }else parts.push([new THREE.CylinderGeometry(.18,.27,4.2,7).translate(0,2.1,0),mats.trunk],[leafFallback.clone().translate(0,5.1,0),mats.leaf]);
 const buckets=new Map();
 for(let i=0;i<spots.length;i++){
  const [x,z]=spots[i],sx=Math.floor(x/BUILDING_SECTOR_SIZE),sz=Math.floor(z/BUILDING_SECTOR_SIZE),key=sx+','+sz;
  if(!buckets.has(key))buckets.set(key,{sx,sz,spots:[]});
  buckets.get(key).spots.push({x,z,index:i});
 }
 for(const [key,bucket] of buckets){
  let sector=treeSectors.get(key);
  if(!sector){
   const group=new THREE.Group();
   const center=new THREE.Vector3((bucket.sx+.5)*BUILDING_SECTOR_SIZE,0,(bucket.sz+.5)*BUILDING_SECTOR_SIZE);
   sector={group,center};treeSectors.set(key,sector);world.add(group);
  }
  const dummy=new THREE.Object3D();
  for(const [geometry,material] of parts){
   const mesh=new THREE.InstancedMesh(geometry,material,bucket.spots.length);
   bucket.spots.forEach(({x,z,index},i)=>{dummy.position.set(x,SIDEWALK,z);dummy.rotation.y=(index*2.4)%6.28;dummy.scale.setScalar(.88+(index%4)*.08);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
   mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=highTier;mesh.receiveShadow=true;sector.group.add(mesh);
  }
 }
});
// CC0 fauna from Mint: neighborhood dogs/cats and pigeons make plazas feel inhabited.
// Each source GLB is loaded once, normalized to a real-world scale, then cloned sparingly.
const faunaActors=[];
async function spawnFauna(slug,height,placements){
 const source=await loadModel(slug);
 if(!source){console.warn('Fauna opcional no disponible:',slug);return;}
 source.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(source),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
 const scale=height/Math.max(.001,size.y);
 const normalized=new THREE.Group(),model=source.clone(true);
 model.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
 model.scale.setScalar(scale);normalized.add(model);
 for(let i=0;i<placements.length;i++){
  const [x,z,yaw=0]=placements[i],actor=normalized.clone();
  actor.position.set(x,.16,z);actor.rotation.y=yaw;
  actor.userData.fauna={baseY:.16,phase:i*1.7+placements.length,kind:slug};
  world.add(actor);faunaActors.push(actor);
 }
}
spawnFauna('golden-retriever-dog',.88,[[-32,-205,1.1],[42,-208,-1.8]]);
spawnFauna('tabby-house-cat',.34,[[-86,18,.5],[74,61,2.4]]);
spawnFauna('city-pigeon',.22,[[-8,-204,0],[2,-202,1.2],[9,-206,2.3],[18,-203,-.7],[28,-207,2.8],[35,-201,.4]]);

// Costanera furniture: repeated meshes use instancing to keep draw calls low.
const benchWood=new THREE.MeshStandardMaterial({color:0x79543a,roughness:.86});
const benchIron=new THREE.MeshStandardMaterial({color:0x30383a,metalness:.68,roughness:.58});
function addInstancedBoxes(specs,material){
 if(!specs.length)return;
 const mesh=new THREE.InstancedMesh(boxGeo,material,specs.length),dummy=new THREE.Object3D();
 specs.forEach((p,i)=>{dummy.position.set(p[0],p[1],p[2]);dummy.rotation.y=p[6]||0;dummy.scale.set(p[3],p[4],p[5]);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
 mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.castShadow=highTier;mesh.receiveShadow=true;world.add(mesh);return mesh;
}
const benchSeats=[],benchBacks=[],benchLegs=[],binBodies=[],binLids=[];
for(let x=-270;x<=270;x+=45){
 const z=-207;
 benchSeats.push([x,.72,z,2.05,.12,.48,0]);
 benchBacks.push([x,1.13,z-.2,2.05,.62,.09,0]);
 for(const dx of [-.78,.78])benchLegs.push([x+dx,.36,z,.11,.72,.12,0]);
 binBodies.push([x+9,.48,z+.9,.48,.9,.48,0]);
 binLids.push([x+9,.95,z+.9,.54,.1,.54,0]);
}
addInstancedBoxes(benchSeats,benchWood);addInstancedBoxes(benchBacks,benchWood);
addInstancedBoxes(benchLegs,benchIron);addInstancedBoxes(binBodies,mats.dark);addInstancedBoxes(binLids,benchIron);
for(let x=-260;x<=260;x+=65)cube(world,x,.32,-213,2.8,.55,1.2,mats.concrete,false,true);

// Utility poles, transformers, and overhead cable bundles.
const poleMat=new THREE.MeshStandardMaterial({color:0x665a48,roughness:1});
const wireMat=new THREE.LineBasicMaterial({color:0x242b2d,transparent:true,opacity:.72});
// Utility poles are instanced: one draw call per component instead of hundreds.
const polePositions=[];
for(let i=-3;i<=3;i++){
 const z=i*44+(i===0?9.5:7.4);
 for(let x=-165;x<=165;x+=55)polePositions.push([x,z]);
}
const poleDummy=new THREE.Object3D();
const poleInstances=new THREE.InstancedMesh(new THREE.CylinderGeometry(.18,.22,10.6,7),poleMat,polePositions.length);
const crossInstances=new THREE.InstancedMesh(boxGeo,mats.rust,polePositions.length);
const transformerInstances=new THREE.InstancedMesh(boxGeo,mats.dark,polePositions.length);
polePositions.forEach(([x,z],i)=>{
 poleDummy.position.set(x,5.3,z);poleDummy.scale.set(1,1,1);poleDummy.updateMatrix();poleInstances.setMatrixAt(i,poleDummy.matrix);
 poleDummy.position.set(x,10.3,z);poleDummy.scale.set(.95,.16,.18);poleDummy.updateMatrix();crossInstances.setMatrixAt(i,poleDummy.matrix);
 poleDummy.position.set(x,11.1,z);poleDummy.scale.set(.42,.9,.4);poleDummy.updateMatrix();transformerInstances.setMatrixAt(i,poleDummy.matrix);
 const body=physicsWorld.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x,5.3,z));
 physicsWorld.createCollider(RAPIER.ColliderDesc.cylinder(5.25,.18).setFriction(.7),body);
});
poleInstances.castShadow=highTier;crossInstances.castShadow=highTier;transformerInstances.castShadow=highTier;
world.add(poleInstances,crossInstances,transformerInstances);
for(let z=-165;z<=165;z+=44){
 const pts=[];for(let x=-190;x<=190;x+=10)pts.push(new THREE.Vector3(x,10.6-Math.sin((x+190)/380*Math.PI)*1.3,z));
 const wire=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),wireMat);world.add(wire);
}


// Warm street lamps and local pools of light for the evening cycle.
const streetLampLights=[];
const lampMetal=new THREE.MeshStandardMaterial({color:0x333b3b,metalness:.72,roughness:.48});
const lampGlow=new THREE.MeshStandardMaterial({color:0xffd58b,emissive:0xffa83a,emissiveIntensity:1.6,roughness:.3});
for(let i=-3;i<=3;i++){
 if(isMobile&&Math.abs(i)%2===1)continue;
 for(const side of [-1,1]){
  const x=i*44+11,z=side*9.5;
  cylinder(world,x,3.1,z,.085,.11,6.2,lampMetal,8);
  const arm=cube(world,x+1.0,6.05,z,.12,.12,.95,lampMetal);arm.rotation.z=-.12;
  const lamp=cube(world,x+1.38,5.94,z,.42,.15,.3,lampGlow,false);
  if(highTier){const light=new THREE.PointLight(0xffc77b,0,18,2);light.position.set(x+1.38,5.7,z);world.add(light);streetLampLights.push(light);}
 }
}

// Blue corner street-name plates inspired by Asuncion signage.
const streetNames=['PALMA','ESTRELLA','OLIVA','INDEPENDENCIA NACIONAL','CHILE','ALBERDI','14 DE MAYO','15 DE AGOSTO','N.S. DE LA ASUNCIÓN','PARAGUAYO INDEPENDIENTE','COLÓN','AYOLAS','CERRO CORÁ','AZARA','ANTEQUERA','TACUARY'];
function streetPlate(label){const c=document.createElement('canvas');c.width=512;c.height=112;const g=c.getContext('2d');g.fillStyle='#164d78';g.fillRect(0,0,512,112);g.strokeStyle='#e7edf0';g.lineWidth=7;g.strokeRect(4,4,504,104);g.fillStyle='#fff';g.font='bold 38px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(label,256,57,475);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return new THREE.MeshStandardMaterial({map:t,roughness:.7,metalness:.12});}
function cornerStreetSign(x,z,a,b){const g=new THREE.Group();g.position.set(x,0,z);world.add(g);cylinder(g,0,2.15,0,.075,.095,4.3,poleMat,8);cube(g,0,4.23,0,.12,.12,.12,mats.rust);const one=new THREE.Mesh(new THREE.PlaneGeometry(2.8,.62),streetPlate(a));one.position.set(1.42,3.83,0);one.rotation.y=Math.PI/2;g.add(one);const two=new THREE.Mesh(new THREE.PlaneGeometry(2.8,.62),streetPlate(b));two.position.set(0,3.25,1.42);g.add(two);for(const p of [one,two]){const back=p.clone();back.rotation.y+=Math.PI;g.add(back);}}
// Menos carteles, materiales compartidos: mantiene identidad local sin cientos de draw calls.
const streetPlateMaterials=new Map();
const createStreetPlateMaterial=streetPlate;
streetPlate=(label)=>{
 if(!streetPlateMaterials.has(label))streetPlateMaterials.set(label,createStreetPlateMaterial(label));
 return streetPlateMaterials.get(label);
};
for(let ix=-1;ix<=1;ix++)for(let iz=-1;iz<=1;iz++){const n=(ix+1)*3+(iz+1);cornerStreetSign(ix*44+7.4,iz*44+(iz===0?9.8:7.4),streetNames[(n*2)%streetNames.length],streetNames[(n*2+1)%streetNames.length]);}

// Vehicles: length along +X, wheels spin around their axle (local Z), front wheels steer around Y.
const tireMat=new THREE.MeshStandardMaterial({color:0x141517,roughness:.92});
const hubMat=new THREE.MeshStandardMaterial({color:0xb9bfc0,metalness:.85,roughness:.3});
const headMat=new THREE.MeshStandardMaterial({color:0xfff2cf,emissive:0x6b5a30,roughness:.2});
const tailMat=new THREE.MeshStandardMaterial({color:0xa81812,emissive:0x3a0503,roughness:.3});
function makeWheel(parent,x,z,r){
 const steer=new THREE.Group();steer.position.set(x,r,z);parent.add(steer);
 const spin=new THREE.Group();steer.add(spin);
 const tire=new THREE.Mesh(new THREE.CylinderGeometry(r,r,.23,24),tireMat);tire.rotation.x=Math.PI/2;tire.castShadow=highTier;spin.add(tire);
 const rim=new THREE.Mesh(new THREE.CylinderGeometry(r*.6,r*.6,.245,18),hubMat);rim.rotation.x=Math.PI/2;spin.add(rim);
 for(let a=0;a<5;a++){const spoke=new THREE.Mesh(boxGeo,tireMat);spoke.scale.set(r*.95,.05,.255);spoke.rotation.z=a*Math.PI/5;spin.add(spoke);}
 return {steer,spin,r,front:x>0};
}
function prism(parent,points,width,material,bevel=.06){
 const shape=new THREE.Shape();points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));
 const g=new THREE.ExtrudeGeometry(shape,{depth:width-bevel*2,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2});
 g.translate(0,0,-(width-bevel*2)/2);
 const m=new THREE.Mesh(g,material);m.castShadow=highTier;parent.add(m);return m;
}
const CAR_STYLES={
 sedan:{len:4.45,roof:[[-1.35,.93],[-.75,1.42],[.45,1.42],[1.1,.93]]},
 hatch:{len:3.95,roof:[[-1.9,.93],[-1.65,1.5],[.35,1.5],[1.0,.93]]},
 pickup:{len:4.9,roof:[[-.45,.98],[-.3,1.72],[.85,1.72],[1.4,.98]]}
};
function buildCar(color,style='sedan'){
 const S=CAR_STYLES[style],L=S.len/2,W=1.76,r=.33,axle=L-.8;
 const root=new THREE.Group();
 const paint=new THREE.MeshStandardMaterial({color,metalness:.55,roughness:.3});
 // side profile with real wheel arches cut out of the lower edge
 const shape=[[-L,.36]];
 for(const cx of [-axle,axle]){for(let a=0;a<=8;a++){const t=Math.PI-a*Math.PI/8;shape.push([cx+Math.cos(t)*(r+.07),r+Math.sin(t)*(r+.07)]);}}
 shape.push([L,.36],[L,.74],[L-.25,.86],[1.1,.96],[-L+.2,.98],[-L,.86]);
 prism(root,shape,W,paint);
 prism(root,S.roof,W-.18,windowMat,.04);
 prism(root,[[S.roof[1][0]-.04,S.roof[1][1]-.02],[S.roof[2][0]+.04,S.roof[2][1]-.02],[S.roof[2][0]-.02,S.roof[2][1]+.07],[S.roof[1][0]+.02,S.roof[1][1]+.07]],W-.14,paint,.02);
 cube(root,(S.roof[1][0]+S.roof[2][0])/2,(.95+S.roof[1][1])/2,0,.09,S.roof[1][1]-.93,W-.12,paint);
 for(const s of [-1,1]){
  cube(root,L+.05,.68,s*.6,.05,.15,.34,headMat,false);
  cube(root,-L-.05,.74,s*.62,.05,.17,.3,tailMat,false);
  cube(root,S.roof[3][0]-.05,1.04,s*(W/2+.07),.16,.12,.18,paint);
 }
 for(const x of [-L-.04,L+.04]){cube(root,x,.46,0,.14,.2,W-.1,mats.dark);cube(root,x*1.018,.55,0,.02,.13,.42,mats.white,false);}
 const wheels=[];for(const x of [-axle,axle])for(const z of [-.78,.78])wheels.push(makeWheel(root,x,z,r));
 return {root,wheels,len:S.len,width:W,height:S.roof[1][1]+.07};
}
function buildBus(line,color){
 const root=new THREE.Group();
 const paint=new THREE.MeshStandardMaterial({color:0xe9e6dc,metalness:.3,roughness:.4});
 const stripe=new THREE.MeshStandardMaterial({color,metalness:.3,roughness:.4});
 cube(root,0,1.05,0,9.6,1.15,2.45,paint);cube(root,0,.62,0,9.62,.3,2.47,stripe);
 cube(root,0,2.12,0,9.5,1.0,2.4,windowMat);cube(root,0,2.82,0,9.6,.42,2.45,paint);
 for(let x=-4.7;x<=4.75;x+=1.18)cube(root,x,2.12,0,.1,1.0,2.46,paint);
 const plate=signMaterial('LÍNEA '+line,'#101214','#ffd36a');
 for(const s of [-1,1]){
  const p=new THREE.Mesh(new THREE.PlaneGeometry(1.8,.4),plate);p.position.set(s*4.82,2.83,0);p.rotation.y=s*Math.PI/2;root.add(p);
  cube(root,4.83,.9,s*.9,.04,.18,.3,headMat,false);cube(root,-4.83,.9,s*.9,.04,.3,.2,tailMat,false);
 }
 const wheels=[];for(const x of [-3.2,3.1])for(const z of [-1.13,1.13])wheels.push(makeWheel(root,x,z,.48));
 return {root,wheels,len:9.6,width:2.45,height:3.03};
}
// Replace the code-built body with the CC0 model once it has downloaded.
const vehicleModels=new Map();
const fetchVehicleModel=slug=>new Promise(resolve=>new GLTFLoader().load('./assets/models/'+slug+'.glb',g=>resolve(g.scene),undefined,()=>resolve(null)));
function dressVehicle(v,slug,line){
 if(!vehicleModels.has(slug))vehicleModels.set(slug,(async()=>{
  return await fetchVehicleModel(slug)||await fetchVehicleModel('realistic-modern-car')||await fetchVehicleModel('black-car');
 })());
 vehicleModels.get(slug).then(source=>{
  if(!source)return;
  const model=source.clone(true),holder=new THREE.Group();holder.add(model);
  holder.updateMatrixWorld(true);
  const sourceBounds=new THREE.Box3().setFromObject(holder),sourceSize=sourceBounds.getSize(new THREE.Vector3());
  if(!Number.isFinite(sourceSize.x)||!Number.isFinite(sourceSize.y)||!Number.isFinite(sourceSize.z)||Math.max(sourceSize.x,sourceSize.y,sourceSize.z)<.2){
   console.warn('Modelo de vehículo inválido; se conserva el vehículo procedural:',slug);return;
  }
  holder.updateMatrixWorld(true);
  let box=new THREE.Box3().setFromObject(holder);const size=box.getSize(new THREE.Vector3());
  holder.rotation.y=size.z>size.x?Math.PI/2:0; // model front (+Z) to vehicle front (+X)
  holder.scale.setScalar(v.len/Math.max(size.x,size.z));
  holder.updateMatrixWorld(true);box=new THREE.Box3().setFromObject(holder);
  const c=box.getCenter(new THREE.Vector3());holder.position.set(-c.x,-box.min.y,-c.z);
  holder.updateMatrixWorld(true);
  model.traverse(o=>{if(o.isMesh){o.castShadow=highTier;o.receiveShadow=true;}});
  // Keep the procedural wheel assemblies as a fallback for static GLBs without separate wheel nodes.
  const fallbackWheels=v.wheels.map(w=>w.steer);
  const found=[];
  model.traverse(o=>{if(/wheel/i.test(o.name)&&!/steering/i.test(o.name)){for(let p=o.parent;p;p=p.parent)if(found.includes(p))return;found.push(o);}});
  const modelWheels=found.length===4?found.map(node=>{
   const wb=new THREE.Box3().setFromObject(node),centre=wb.getCenter(new THREE.Vector3()),r=Math.max(.2,(wb.max.y-wb.min.y)/2);
   const parent=node.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
   return {node,r,front:centre.x>0,base:node.quaternion.clone(),angle:0,axle:new THREE.Vector3(0,0,1).applyQuaternion(parent),up:new THREE.Vector3(0,1,0).applyQuaternion(parent)};
  }):[];
  const height=box.max.y-box.min.y;
  v.root.clear();v.root.add(holder);
  if(modelWheels.length===4){v.wheels.length=0;v.wheels.push(...modelWheels);}
  else for(const wheel of fallbackWheels)v.root.add(wheel);
  if(line){
   const plate=signMaterial('LÍNEA '+line,'#101214','#ffd36a');
   for(const s of [-1,1]){const p=new THREE.Mesh(new THREE.PlaneGeometry(1.6,.34),plate);p.position.set(s*(v.len/2+.02),height*.86,0);p.rotation.y=s*Math.PI/2;v.root.add(p);}
  }
 });
}
const _spin=new THREE.Quaternion(),_turn=new THREE.Quaternion();
function spinWheels(vehicle,speed,dt,steer=0){
  for(const w of vehicle.wheels){
  if(!w.node){w.spin.rotation.z-=speed*dt/w.r;w.steer.rotation.y=w.front?steer:0;continue;}
  w.angle-=speed*dt/w.r;
  w.node.quaternion.copy(_turn.setFromAxisAngle(w.up,w.front?steer:0)).multiply(_spin.setFromAxisAngle(w.axle,w.angle)).multiply(w.base);
 }
}
// Parked vehicles remain individually addressable so the player can steal them.
const parkedCars=[];
const paints=[0x8f2f28,0xb9bcb6,0x2f547a,0x5c6e52,0x232629,0xb58a3c,0xe4e1d8,0x6d3f63];
[[-30,-7.6,'sedan'],[-19,-7.6,'hatch'],[21,-7.6,'pickup'],[33,-7.6,'sedan'],[-27,7.6,'pickup'],[-15,7.6,'sedan'],[52,7.6,'hatch'],[63,-7.6,'sedan']].forEach(([x,z,style],i)=>{
 const v=buildCar(paints[i%paints.length],style);dressVehicle(v,style==='hatch'?'hybrid-hatchback-car':style==='pickup'?'rusty-old-pickup-truck':['black-sedan-car','blue-sedan-car','burgundy-sedan-car','beige-sedan-car'][i%4]);v.root.position.set(x,0,z);v.root.rotation.y=z>0?0:Math.PI;world.add(v.root);
 const collider=fixedBox(x,v.height/2,z,v.len,v.height,v.width,z>0?0:Math.PI);
 parkedCars.push(Object.assign(v,{body:collider.parent(),collider,role:'parked',current:0,z,direction:0}));
});
// Moving traffic (right-hand driving): eastbound uses +z, westbound uses -z.
const trafficCars=[];
function createTrafficVehicle(v,x,direction,speed,slug,line,wait=0,lane){
 dressVehicle(v,slug,line);
 const z=lane??(direction>0?3.3:-3.3);
 v.root.position.set(x,0,z);v.root.rotation.y=direction>0?0:Math.PI;world.add(v.root);
 const body=physicsWorld.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x,v.height/2,z));
 physicsWorld.createCollider(RAPIER.ColliderDesc.cuboid(v.len/2,v.height/2,v.width/2),body);
 trafficCars.push(Object.assign(v,{body,direction,speed,current:wait?0:speed,z,wait,role:'traffic'}));
}
const BUS='indian-state-transport-bus';
// A traffic jam around the starting point; it starts moving after a while.
createTrafficVehicle(buildCar(0xb9bcb6,'sedan'),16.8,1,6,'beige-sedan-car',null,25,-2.7);
createTrafficVehicle(buildCar(0x232629,'sedan'),14.4,1,6,'black-sedan-car',null,25);
createTrafficVehicle(buildCar(0x2f547a,'sedan'),23.4,1,6,'blue-sedan-car',null,25);
createTrafficVehicle(buildCar(0x8f2f28,'hatch'),24.6,-1,6,'hybrid-hatchback-car',null,25);
createTrafficVehicle(buildBus('12',0xd2562f),34,-1,5.5,BUS,'12',25);
createTrafficVehicle(buildBus('30',0x2456a6),35,1,5.5,BUS,'30',25);
createTrafficVehicle(buildCar(0x5c6e52,'sedan'),47,1,7,'green-sedan-car',null,25);
createTrafficVehicle(buildCar(0x8f2f28,'pickup'),50,-1,7,'rusty-old-pickup-truck',null,25);
createTrafficVehicle(buildCar(0x6d3f63,'sedan'),-60,-1,8,'burgundy-sedan-car');
if(!isMobile){createTrafficVehicle(buildCar(0x2f547a,'sedan'),-110,1,8,'blue-sedan-car');createTrafficVehicle(buildCar(0xe4e1d8,'sedan'),110,-1,7,'beige-sedan-car');}
// Drivers brake for the player, the player's car and the vehicle in front.
function updateTraffic(dt){
 const obstacles=[{x:player.pos.x,z:player.pos.z,half:.4}];
 const own=playerCar.body.translation();obstacles.push({x:own.x,z:own.z,half:2.2});
 for(const c of trafficCars)obstacles.push({x:c.root.position.x,z:c.z,half:c.len/2,car:c});
 for(const car of trafficCars){
  const dx=car.root.position.x-player.pos.x,dz=car.z-player.pos.z;
  const distanceSq=dx*dx+dz*dz;
  car.root.visible=distanceSq<260*260;
  // Distant traffic keeps moving on its lane but collision checks and wheel animation run at 5 Hz.
  let stepDt=dt;
  if(distanceSq>145*145){
   car.lodClock=(car.lodClock||0)+stepDt;
   if(car.lodClock<.2){
    const nx=car.root.position.x+car.direction*car.current*stepDt;
    car.root.position.x=nx>210?-210:nx<-210?210:nx;
    car.body.setNextKinematicTranslation({x:car.root.position.x,y:car.height/2,z:car.z});
    continue;
   }
   stepDt=car.lodClock;car.lodClock=0;
  }
  const x=car.root.position.x;let blocked=false;
  for(const o of obstacles){
   if(o.car===car||Math.abs(o.z-car.z)>car.width/2+.9)continue;
   const gap=(o.x-x)*car.direction-o.half-car.len/2;
   if((o.x-x)*car.direction>0&&gap<3.5){blocked=true;break;}
  }
  if(car.wait>0){car.wait-=stepDt;blocked=true;}
  car.current=blocked?Math.max(0,car.current-22*stepDt):Math.min(car.speed,car.current+4*stepDt);
  let nx=x+car.direction*car.current*stepDt;
  if(nx>210)nx=-210;if(nx<-210)nx=210;
  car.root.position.x=nx;
  car.body.setNextKinematicTranslation({x:nx,y:car.height/2,z:car.z});
  spinWheels(car,car.current,stepDt);
 }
}

// One fully drivable vehicle using a dynamic Rapier rigid body.
function makeDriveableVehicle(v,x,z,yaw=0,velocityX=0,velocityZ=0){
 if(v.body)physicsWorld.removeRigidBody(v.body);
 v.root.position.set(x,0,z);v.root.rotation.y=yaw;
 const body=physicsWorld.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
  .setTranslation(x,.9,z).setRotation({x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)})
  .enabledTranslations(true,false,true).setLinearDamping(.16).setAngularDamping(2.2)
  .enabledRotations(false,true,false).setCanSleep(false));
 const collider=physicsWorld.createCollider(RAPIER.ColliderDesc.cuboid(v.len/2,.65,v.width/2)
  .setMass(1120).setFriction(.0).setRestitution(.08),body);
 body.setLinvel({x:velocityX,y:0,z:velocityZ},true);
 return Object.assign(v,{body,collider,steer:0,role:'player',direction:0,current:0});
}
function createDriveableCar(x,z){
 const v=buildCar(0x596b73,'sedan');dressVehicle(v,'green-sedan-car');world.add(v.root);
 return makeDriveableVehicle(v,x,z,0);
}
let playerCar=createDriveableCar(27,6.4);
function syncPlayerCar(dt,steer){
 const p=playerCar.body.translation(),r=playerCar.body.rotation(),v=playerCar.body.linvel();
 const forward=new THREE.Vector3(1,0,0).applyQuaternion(new THREE.Quaternion(r.x,r.y,r.z,r.w));
 playerCar.root.position.set(p.x,p.y-.9,p.z);playerCar.root.quaternion.set(r.x,r.y,r.z,r.w);
 spinWheels(playerCar,v.x*forward.x+v.z*forward.z,dt,steer);
}
let driving=false,activeStore=null;
function nearestVehicle(){
 const candidates=[playerCar,...trafficCars,...parkedCars];
 let best=null,bestDistance=6.2;
 for(const car of candidates){
  if(!car||!car.root||car.len>6||!car.wheels||car.wheels.length!==4)continue;
  const x=car.root.position.x,z=car.root.position.z,d=Math.hypot(x-player.pos.x,z-player.pos.z);
  if(d<bestDistance){bestDistance=d;best=car;}
 }
 return best?{car:best,distance:bestDistance}:null;
}
function parkCurrentVehicle(){
 if(!playerCar?.body)return;
 const p=playerCar.body.translation(),r=playerCar.body.rotation();
 const q=new THREE.Quaternion(r.x,r.y,r.z,r.w);
 playerCar.root.position.set(p.x,p.y-.9,p.z);playerCar.root.quaternion.copy(q);
 const collider=fixedBox(p.x,.72,p.z,playerCar.len,1.44,playerCar.width,playerCar.root.rotation.y);
 physicsWorld.removeRigidBody(playerCar.body);
 Object.assign(playerCar,{body:collider.parent(),collider,role:'parked',current:0,direction:0});
 parkedCars.push(playerCar);
}
function enterVehicle(target=null){
 const found=target?{car:target,distance:0}:nearestVehicle();
 if(!found)return false;
 const car=found.car;
 if(car!==playerCar){
  const x=car.root.position.x,z=car.root.position.z,yaw=car.root.rotation.y;
  let vx=0,vz=0;
  if(car.role==='traffic'){vx=car.direction*car.current;const i=trafficCars.indexOf(car);if(i>=0)trafficCars.splice(i,1);}
  else if(car.role==='parked'){const i=parkedCars.indexOf(car);if(i>=0)parkedCars.splice(i,1);}
  parkCurrentVehicle();
  playerCar=makeDriveableVehicle(car,x,z,yaw,vx,vz);
  raiseWanted(1);
  for(const npc of npcActors){const d=Math.hypot(npc.position.x-x,npc.position.z-z);if(d<18){npc.userData.panicTimer=Math.max(npc.userData.panicTimer||0,5);npc.userData.fleeReason='carjacking';}}
  toast('Robaste el vehículo. ¡Los testigos pueden alertar a la policía!');
 }else toast('Subiste a tu vehículo.');
 driving=true;playerAvatar.visible=false;playerCollider.setEnabled(false);
 $('vehicle-hud').style.display='block';
 return true;
}
function exitVehicle(){
 const p=playerCar.body.translation(),r=playerCar.body.rotation(),q=new THREE.Quaternion(r.x,r.y,r.z,r.w);
 const side=new THREE.Vector3(0,0,-1).applyQuaternion(q),forward=new THREE.Vector3(1,0,0).applyQuaternion(q);
 const x=p.x+side.x*1.8,z=p.z+side.z*1.8;
 player.pos.set(x,SIDEWALK,z);player.yaw=Math.atan2(-forward.x,-forward.z);
 playerCollider.setEnabled(true);playerBody.setTranslation({x,y:SIDEWALK+.93,z},true);
 playerAvatar.visible=true;driving=false;$('vehicle-hud').style.display='none';toast('Bajaste del vehículo.');
}
function updateVehicle(dt){
 const body=playerCar.body;
 vehicleImpactCooldown=Math.max(0,vehicleImpactCooldown-dt);
 let velocity=body.linvel(),rotation=body.rotation();
 const q=new THREE.Quaternion(rotation.x,rotation.y,rotation.z,rotation.w);
 const forward=new THREE.Vector3(1,0,0).applyQuaternion(q);
 const side=new THREE.Vector3(0,0,1).applyQuaternion(q);
 // tyre grip: cancel most of the sideways slide so the car follows its wheels
 const slip=(velocity.x*side.x+velocity.z*side.z)*Math.min(1,8*dt);
 body.setLinvel({x:velocity.x-side.x*slip,y:velocity.y,z:velocity.z-side.z*slip},true);
 velocity=body.linvel();
 const speed=Math.hypot(velocity.x,velocity.z);$('vehicle-speed').textContent=Math.round(speed*3.6);
 const throttle=(keys.KeyW?1:0)-(keys.KeyS?1:0);
 const steer=(keys.KeyA?1:0)-(keys.KeyD?1:0);
 const acceleration=throttle>0?9:throttle<0?-6:0;
 if(acceleration)body.applyImpulse({x:forward.x*1120*acceleration*dt,y:0,z:forward.z*1120*acceleration*dt},true);
 if(keys.Space){const factor=Math.max(0,1-4*dt);body.setLinvel({x:velocity.x*factor,y:velocity.y,z:velocity.z*factor},true);}
 const along=velocity.x*forward.x+velocity.z*forward.z;
 body.setAngvel({x:0,y:steer*1.6*THREE.MathUtils.clamp(along/6,-1,1),z:0},true);
 const maxSpeed=keys.ShiftLeft||keys.ShiftRight?28:17;
 velocity=body.linvel();const planar=Math.hypot(velocity.x,velocity.z);
 if(planar>maxSpeed){const k=maxSpeed/planar;body.setLinvel({x:velocity.x*k,y:velocity.y,z:velocity.z*k},true);}
 const before=Math.hypot(body.linvel().x,body.linvel().z);
 physicsWorld.timestep=Math.max(1/120,Math.min(dt,1/30));
 physicsWorld.step(physicsEvents);
 const impactLoss=before-Math.hypot(body.linvel().x,body.linvel().z);
 if(before>8&&impactLoss>6&&vehicleImpactCooldown<=0){playerHealth=Math.max(0,playerHealth-Math.min(35,Math.round(impactLoss*1.4)));vehicleImpactCooldown=1.4;toast('Choque fuerte: el vehículo sufrió un impacto.');updatePlayerHUD();}
 syncPlayerCar(dt,steer*.45);
 const p=body.translation();
 player.pos.set(p.x,0,p.z);player.yaw=Math.atan2(-forward.x,-forward.z);
 followCamera(new THREE.Vector3(p.x,p.y+.5,p.z),new THREE.Vector3(p.x-forward.x*7.5,p.y+2.4,p.z-forward.z*7.5),dt);
}
// Third-person camera with exponential damping; resolve wall collision before smoothing.
let cameraFollowReady=false;
const cameraLookTarget=new THREE.Vector3();
function followCamera(target,desired,dt=1/60){
 const dir=desired.clone().sub(target),len=dir.length();dir.normalize();
 cameraRaycaster.set(target,dir);cameraRaycaster.far=len;
 const hits=cameraRaycaster.intersectObjects(buildingGroups,true);
 const safeDesired=hits.length?target.clone().addScaledVector(dir,Math.max(.6,hits[0].distance-.3)):desired;
 if(!cameraFollowReady){camera.position.copy(safeDesired);cameraLookTarget.copy(target);cameraFollowReady=true;}
 const alpha=1-Math.exp(-dt*8.5);
 camera.position.lerp(safeDesired,alpha);
 cameraLookTarget.lerp(target,1-Math.exp(-dt*10));
 camera.lookAt(cameraLookTarget);
}


// Painted kerbs, zebra crossings and worn patches on the avenue.
{
 const yellow=new THREE.MeshStandardMaterial({color:0xd7ac32,roughness:.8}),black=new THREE.MeshStandardMaterial({color:0x2a2a28,roughness:.85});
 const paint=new THREE.MeshStandardMaterial({color:0xcfc9b8,roughness:.75,transparent:true,opacity:.85});
 const items=[[],[],[]],m=new THREE.Matrix4(),put=(list,x,y,z,w,h,d)=>list.push(m.makeScale(w,h,d).setPosition(x,y,z).clone());
 for(let x=-130;x<130;x+=1.1){if(Math.abs(x-Math.round(x/44)*44)<6.6)continue;for(const z of [-9,9])put(items[Math.round((x+130)/1.1)%2],x,.085,z,1.08,.17,.18);}
 for(let x=-132;x<=132;x+=44)for(const side of [-8.4,8.4])for(let z=-7.6;z<=7.6;z+=1.1)put(items[2],x+side,.012,z,2.6,.008,.55);
 items.forEach((list,i)=>{const mesh=new THREE.InstancedMesh(boxGeo,[yellow,black,paint][i],list.length);list.forEach((mm,j)=>mesh.setMatrixAt(j,mm));mesh.receiveShadow=true;world.add(mesh);});
 const grime=new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,map:canvasTexture(256,256,g=>{const gr=g.createRadialGradient(128,128,10,128,128,128);gr.addColorStop(0,'rgba(10,8,6,.34)');gr.addColorStop(1,'rgba(10,8,6,0)');g.fillStyle=gr;g.fillRect(0,0,256,256);})});
 for(let i=0;i<60;i++){const p=new THREE.Mesh(new THREE.PlaneGeometry(2+(i%5),.8+(i%3)*.5),grime);p.rotation.x=-Math.PI/2;p.position.set(-90+i*3.1,.006+i*.00002,((i*7)%15)-7);world.add(p);}
}
// Downtown towers on the horizon, as seen looking along the avenue.
{
 const windows=canvasTexture(128,256,g=>{g.fillStyle='#c8ccd2';g.fillRect(0,0,128,256);g.fillStyle='#5d7083';for(let y=6;y<256;y+=14)for(let x=6;x<128;x+=20)g.fillRect(x,y,13,8);},true);
 const tower=new THREE.MeshStandardMaterial({map:windows,roughness:.6});
 let n=41;const r=()=>{n=(n*1664525+1013904223)>>>0;return n/4294967296;};
 for(let i=0;i<34;i++){
  const side=i%2?1:-1,x=side*(255+r()*120),z=-170+r()*340,h=28+r()*62,w=10+r()*12;
  const o=new THREE.Mesh(boxGeo,tower);o.scale.set(w,h,w);o.position.set(x,h/2,z);world.add(o);
 }
}
// Low-hanging cable bundles across the avenue.
{
 const cable=new THREE.LineBasicMaterial({color:0x17191a});
 for(let x=-110;x<=110;x+=16)for(let k=0;k<2;k++){
  const pts=[];for(let t=0;t<=1.001;t+=.1)pts.push(new THREE.Vector3(x+k*.4+t*(k-1)*3,8.6+k*.45-Math.sin(t*Math.PI)*(.5+k*.2),-10+t*20));
  world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),cable));
 }
}
// Painted sky with cumulus clouds.
const skyDome=new THREE.Mesh(new THREE.SphereGeometry(900,32,16),new THREE.MeshBasicMaterial({side:THREE.BackSide,fog:false,depthWrite:false,toneMapped:false,map:canvasTexture(2048,1024,g=>{
 const gr=g.createLinearGradient(0,0,0,520);gr.addColorStop(0,'#1f5cb0');gr.addColorStop(.82,'#4f90d6');gr.addColorStop(1,'#cfd6d8');g.fillStyle=gr;g.fillRect(0,0,2048,1024);
 let n=5;const r=()=>{n=(n*1664525+1013904223)>>>0;return n/4294967296;};
 for(let c=0;c<46;c++){const cx=r()*2048,cy=300+r()*185,s=.5+r()*.9;
  for(let i=0;i<34;i++){const x=cx+(r()-.5)*170*s,y=cy+(r()-.5)*38*s,rad=(14+r()*26)*s,p=g.createRadialGradient(x,y,0,x,y,rad);p.addColorStop(0,'rgba(255,250,240,.55)');p.addColorStop(1,'rgba(255,250,240,0)');g.fillStyle=p;g.beginPath();g.arc(x,y,rad,0,7);g.fill();}}
})}));
world.add(skyDome);

// Bus stop / plaza focal point
const plaza=new THREE.Group();plaza.position.set(-66,.03,22);world.add(plaza);
for(let i=0;i<4;i++){
 cylinder(plaza,-9+i*6,2, -7,.13,.13,4,mats.rust,8);
 fixedBox(-75+i*6,2,15,.3,4,.3);
}
cube(plaza,0,4,-7,25,.25,2,mats.rust);
cube(plaza,0,2.9,-7,25,2,.12,mats.dark);
const stopSign=new THREE.Mesh(new THREE.PlaneGeometry(7,1.7),signMaterial('PARADA DE COLECTIVO','#23564a'));
stopSign.position.set(0,3,-5.9);plaza.add(stopSign);

// Asuncion heritage and Costanera extension (interpretive game-scale reconstruction).
const heritageMat=new THREE.MeshStandardMaterial({color:0xcfc2a8,roughness:.92});
const terracottaMat=new THREE.MeshStandardMaterial({color:0x985a43,roughness:.94});
const riverMat=new THREE.MeshStandardMaterial({color:0x315e70,roughness:.22,metalness:.12});
function heritageLandmark(label,x,z,w,h,d,mat,kind='classic'){
 const g=new THREE.Group();g.position.set(x,0,z);world.add(g);
 cube(g,0,h/2,0,w,h,d,mat);cube(g,0,h+.18,0,w+.7,.36,d+.7,heritageMat);
 for(let i=0;i<Math.floor(w/3);i++){const xx=-w/2+1.6+i*3;
  cube(g,xx,3.2,d/2+.12,1.35,2.4,.16,mats.glass,false);
  cube(g,xx,4.48,d/2+.2,1.55,.13,.2,heritageMat,false);
  cube(g,xx,2,d/2+.22,1.6,.12,.3,mats.rust,false);}
 for(let xx=-w/2+.35;xx<w/2;xx+=w/3)cube(g,xx,h/2,d/2+.16,.22,h-.4,.24,heritageMat);
 if(kind==='palace'){for(let i=-2;i<=2;i++)cylinder(g,i*2,3.2,d/2+.5,.17,.17,6,heritageMat,12);}
 if(kind==='pantheon'){const dome=new THREE.Mesh(new THREE.SphereGeometry(w*.22,24,16,0,Math.PI*2,0,Math.PI/2),heritageMat);dome.scale.y=.8;dome.position.set(0,h,d*.05);g.add(dome);}
 const p=new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w*.8,12),.8),signMaterial(label,'#303a37'));p.position.set(0,2.7,d/2+.25);g.add(p);
 fixedBox(x,h/2,z,w,h,d);g.userData.dimensions={w,h,d};buildingGroups.push(g);return g;
}
heritageLandmark('PALACIO DE LÓPEZ',-22,-66,27,13,12,mats.white,'palace');
heritageLandmark('PANTEÓN NACIONAL',22,-66,18,11,13,heritageMat,'pantheon');
heritageLandmark('EL CABILDO',-22,66,22,9,12,terracottaMat);
heritageLandmark('ANTIGUA ESTACIÓN',22,66,25,8,13,heritageMat);
// Wide Paraguay River horizon and Costanera promenade, lamps, benches and palms.
// Real planar water reflection on capable GPUs; a cheap PBR water surface is the fallback.
let river,riverFallback=null;
if(highTier){
 river=new Reflector(new THREE.PlaneGeometry(650,110),{clipBias:.002,textureWidth:1024,textureHeight:512,color:0x536f78});
 river.rotation.x=-Math.PI/2;river.position.set(0,-.17,-270);river.material.transparent=true;river.material.opacity=.86;
 riverFallback=new THREE.Mesh(new THREE.PlaneGeometry(650,110),riverMat);
 riverFallback.rotation.x=-Math.PI/2;riverFallback.position.set(0,-.18,-270);riverFallback.visible=false;world.add(riverFallback);
}else{river=new THREE.Mesh(new THREE.PlaneGeometry(650,110),riverMat);river.rotation.x=-Math.PI/2;river.position.set(0,-.18,-270);}
world.add(river);
cube(world,0,.08,-211,650,.22,15,mats.sidewalk,false,true);
for(let x=-300;x<=300;x+=18){
 cube(world,x,.32,-217,3.4,.13,.55,heritageMat,false);
 if(x%36===0){cylinder(world,x,3,-224,.1,.1,5.6,poleMat,8);const lamp=new THREE.Mesh(new THREE.SphereGeometry(.2,12,8),new THREE.MeshBasicMaterial({color:0xffdda0}));lamp.position.set(x,5.9,-224);world.add(lamp);if(highTier){const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.08,.72,8,10,1,true),new THREE.MeshBasicMaterial({color:0xffd99a,transparent:true,opacity:.055,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));shaft.position.set(x,2,-224);shaft.renderOrder=2;world.add(shaft);}}
}
for(let x=-270;x<=270;x+=45){cube(world,x,.42,-194,3.4,.7,.55,mats.rust);
 const palm=cylinder(world,x+12,3,-224,.22,.28,6,mats.trunk,9);
 for(let a=0;a<6;a++){const leaf=new THREE.Mesh(new THREE.ConeGeometry(.38,3.5,7),mats.leaf);leaf.position.set(x+12+Math.cos(a)*1.2,6,-224+Math.sin(a)*1.2);leaf.rotation.z=Math.cos(a)*.5;leaf.rotation.x=Math.sin(a)*.5;world.add(leaf);}
}
scene.background=new THREE.Color(0x9bb7c4);scene.fog=new THREE.FogExp2(0x9bb7c4,isMobile?.0042:.0031);
sun.color.setHex(0xffdfc2);sun.intensity=isMobile?3.4:4.1;renderer.toneMappingExposure=1.0;
// Mission marker at the central plaza
const marker=new THREE.Group();marker.position.set(56,SIDEWALK,10);world.add(marker);
const ring=new THREE.Mesh(new THREE.TorusGeometry(1.8,.13,10,36),new THREE.MeshStandardMaterial({color:0xffc52e,emissive:0x805000}));
ring.rotation.x=Math.PI/2;ring.position.y=.22;marker.add(ring);
const beam=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,7,8),new THREE.MeshBasicMaterial({color:0xffd04c,transparent:true,opacity:.38}));
beam.position.y=3.5;marker.add(beam);

// Human characters: smooth anatomical forms, procedural textile/skin maps and layered clothing.
function fabricTexture(base,seed=1){
 const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');
 x.fillStyle=base;x.fillRect(0,0,512,512);
 let s=seed;const rand=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296};
 for(let i=0;i<10000;i++){const v=rand();x.fillStyle=v>.5?'#ffffff18':'#00000018';x.fillRect(rand()*512,rand()*512,1+rand()*2,1);}
 for(let i=0;i<512;i+=8){x.fillStyle='#ffffff0a';x.fillRect(0,i,512,1)}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=maxAniso;return t;
}
function cloth(hex,seed){return new THREE.MeshStandardMaterial({map:fabricTexture('#'+hex,seed),roughness:.94})}
function skinMaterial(tone){
 const c=document.createElement('canvas');c.width=512;c.height=512;const x=c.getContext('2d');
 x.fillStyle=tone;x.fillRect(0,0,512,512);
 for(let i=0;i<3500;i++){x.fillStyle=i%2?'#ffffff0b':'#48291b0c';x.beginPath();x.arc(Math.random()*512,Math.random()*512,Math.random()*1.6,0,Math.PI*2);x.fill()}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
 return new THREE.MeshStandardMaterial({map:t,roughness:.88});
}
const skinTones=['#b87953','#9d6247','#d09a70','#784b38','#bd8866','#e0b28c'];
const hairTones=[0x211914,0x34251e,0x51402f,0x191817,0x77736a];
const eyeMat=new THREE.MeshStandardMaterial({color:0x241b17,roughness:.5});
const whiteEye=new THREE.MeshStandardMaterial({color:0xf0e7d8,roughness:.6});
const shoeMat=new THREE.MeshStandardMaterial({color:0x282725,roughness:.9});
const sphereGeo=new THREE.SphereGeometry(1,20,16);
const capsuleGeo=new THREE.CapsuleGeometry(.16,.55,5,10);
function ellipsoid(parent,material,pos,scale,geo=sphereGeo){
 const m=new THREE.Mesh(geo,material);m.position.set(...pos);m.scale.set(...scale);m.castShadow=highTier;m.receiveShadow=true;parent.add(m);return m;
}
function createPerson({name='Vecino',role='Vecina',skin=0,shirt='476c55',pants='343b43',hair=0,hat=false,gender='m',historic=false,prop='none'}={}){
 const root=new THREE.Group();root.userData={name,role,historic};
 const sk=skinMaterial(skinTones[skin%skinTones.length]), top=cloth(shirt,skin+4), bottom=cloth(pants,skin+8);
 const hairMat=new THREE.MeshStandardMaterial({color:hairTones[hair%hairTones.length],roughness:1});
 const body=ellipsoid(root,top,[0,1.34,0],[.34,.49,.22]);
 ellipsoid(root,sk,[0,1.91,0],[.255,.31,.245]);
 ellipsoid(root,sk,[0,1.62,0],[.12,.17,.13]);
 // ears and facial features face forward along local -Z
 for(const side of [-1,1]){
  ellipsoid(root,sk,[side*.255,1.92,-.005],[.055,.09,.045]);
  ellipsoid(root,whiteEye,[side*.092,1.965,-.218],[.047,.034,.018]);
  ellipsoid(root,eyeMat,[side*.092,1.965,-.237],[.019,.025,.012]);
 }
 ellipsoid(root,sk,[0,1.89,-.255],[.045,.075,.045]);
 ellipsoid(root,new THREE.MeshStandardMaterial({color:0x794637,roughness:1}),[0,1.79,-.226],[.075,.018,.018]);
 // Hair cap and rear hair; optional everyday cap / hat
 ellipsoid(root,hairMat,[0,2.13,.015],[.265,.16,.255]);
 ellipsoid(root,hairMat,[0,1.98,.19],[.23,.22,.09]);
 if(hat){
  const hatMat=new THREE.MeshStandardMaterial({color:historic?0x2c2924:0x9a8359,roughness:.94});
  ellipsoid(root,hatMat,[0,2.19,0],[.28,.075,.27]);
  ellipsoid(root,hatMat,[0,2.15,-.035],[.34,.035,.32]);
 }
 // Neck and articulated shoulders/hips
 const arms=[],legs=[];
 for(const side of [-1,1]){
  const shoulder=new THREE.Group();shoulder.position.set(side*.36,1.62,0);root.add(shoulder);
  const upper=ellipsoid(shoulder,top,[0,-.27,0],[.13,.34,.14],capsuleGeo);
  ellipsoid(shoulder,sk,[0,-.62,-.01],[.105,.105,.105]);
  const hip=new THREE.Group();hip.position.set(side*.17,1.02,0);root.add(hip);
  ellipsoid(hip,bottom,[0,-.31,0],[.145,.39,.15],capsuleGeo);
  ellipsoid(hip,shoeMat,[0,-.69,-.055],[.14,.09,.23]);
  arms.push(shoulder);legs.push(hip);
 }
 // Outfit details: collar, belt, pockets, shirt seams
 ellipsoid(root,top,[0,1.72,-.12],[.17,.11,.12]);
 const beltMat=new THREE.MeshStandardMaterial({color:0x30251c,roughness:.85});
 const belt=new THREE.Mesh(new THREE.TorusGeometry(.245,.025,6,20),beltMat);belt.position.set(0,1.05,0);belt.rotation.x=Math.PI/2;root.add(belt);
 if(gender==='f'){
  ellipsoid(root,hairMat,[-.22,1.94,.02],[.075,.27,.09]);ellipsoid(root,hairMat,[.22,1.94,.02],[.075,.27,.09]);
  for(const side of [-1,1])ellipsoid(root,new THREE.MeshStandardMaterial({color:0xb58b42,metalness:.65,roughness:.35}),[side*.27,1.83,-.01],[.035,.055,.025]);
  // Long skirt layer over legs
  const skirt=new THREE.Mesh(new THREE.CylinderGeometry(.22,.42,.62,18),bottom);skirt.position.y=.75;skirt.castShadow=highTier;root.add(skirt);
 }
 if(role==='vendedora'||role==='chipera'){
  const apron=ellipsoid(root,cloth('d6c9ae',22),[0,1.12,-.02],[.3,.43,.025]);apron.position.z=-.2;
 }
 if(prop==='terere'){
  const thermos=ellipsoid(root,new THREE.MeshStandardMaterial({color:0x9b9d94,metalness:.65,roughness:.28}),[.48,.94,-.12],[.12,.34,.12]);
  const mate=ellipsoid(root,new THREE.MeshStandardMaterial({color:0x76502d,roughness:.8}),[-.43,1.0,-.2],[.12,.11,.12]);
  const straw=cylinder(root,-.42,1.17,-.2,.012,.012,.22,balconyMat,6);
 }
 if(prop==='guitar'){
  const wood=new THREE.MeshStandardMaterial({color:0x92552c,roughness:.6});
  ellipsoid(root,wood,[.42,1.02,-.12],[.2,.28,.075]);
  cube(root,.42,1.34,-.12,.07,.55,.07,wood);
 }
 if(prop==='basket'){
  const basket=new THREE.MeshStandardMaterial({color:0x987144,roughness:1});
  ellipsoid(root,basket,[.42,.92,-.1],[.27,.2,.2]);
 }
 root.userData.limbs={arms,legs};root.userData.walkPhase=Math.random()*6.28;
 return root;
}
const citizenTypes=[
 {role:'vendedor de tereré',shirt:'4d7762',pants:'343d42',prop:'terere',hat:true},
 {role:'chipera',shirt:'b64f39',pants:'493b36',prop:'basket',gender:'f',hat:true},
 {role:'estudiante',shirt:'d7d0bb',pants:'263b57',hair:1},
 {role:'motociclista',shirt:'292e35',pants:'3a3936',hair:0},
 {role:'albañil',shirt:'c28c4b',pants:'5b5141',hat:true},
 {role:'músico',shirt:'394c67',pants:'28282a',prop:'guitar'},
 {role:'artesana',shirt:'9b594b',pants:'55443a',gender:'f',prop:'basket'},
 {role:'vecina',shirt:'657c72',pants:'544a44',gender:'f'},
 {role:'lustrabotas',shirt:'66513d',pants:'292c32'},
 {role:'funcionario',shirt:'c9c4b3',pants:'38404a'}
];
const FEMALE_ROLES=['chipera','artesana','vecina'];
function gender(actor){return FEMALE_ROLES.some(r=>(actor.userData.role||'').toLowerCase().includes(r))?'f':'m';}
const npcGroup=new THREE.Group();world.add(npcGroup);const npcActors=[];
function makeNPC(data,x,z,index){
 const type=citizenTypes[index%citizenTypes.length];
 const actor=createPerson({...type,...data});
 actor.userData.idleVariant=['idle_look_around','idle_breathe','idle_nervous','idle_waiting','idle_neutral_02'][index%5];
 actor.userData.walkVariant=['walk','walk_cool','walk_stroll','walk_slow'][index%4];
 actor.position.set(x,SIDEWALK,z);actor.rotation.y=Math.random()*Math.PI*2;
 actor.scale.setScalar(gender(actor)==='f'?.71:.76); // procedural fallback: ~1.62 m / ~1.74 m
 const npcBody=physicsWorld.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x,SIDEWALK+.87,z));
 const npcCollider=physicsWorld.createCollider(RAPIER.ColliderDesc.capsule(.59,.28).setFriction(.1),npcBody);
 actor.userData.physicsBody=npcBody;actor.userData.physicsCollider=npcCollider;
 actor.userData.origin=new THREE.Vector3(x,0,z);
 actor.userData.target=new THREE.Vector3(x+(Math.random()-.5)*12,0,z);
 actor.userData.speed=.8+Math.random()*.6;
 npcGroup.add(actor);actor.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false}});npcActors.push(actor);return actor;
}
// Dense, visible street population with a wider spread around the starting district.
for(let i=0;i<(isMobile?14:24);i++){
 const lane=i%3===0?-10.6:i%3===1?10.6:15.2;
 const x=-76+i*6.4;
 makeNPC({},x,lane,i);
}
// Story characters stand at fixed, reachable places.
const placeStoryNPC=(index,x,z)=>{
 const a=npcActors[index];if(!a)return;
 a.position.set(x,SIDEWALK,z);a.userData.origin.set(x,0,z);a.userData.target.set(x,0,z);a.userData.still=true;
 a.userData.physicsBody.setTranslation({x,y:SIDEWALK+.87,z},true);
};
placeStoryNPC(0,0,-188);   // vendedor de tereré en la Costanera
placeStoryNPC(1,16.4,.3);    // chipera entre los autos, como en la imagen
placeStoryNPC(5,-74,20);    // músico de la plaza
placeStoryNPC(6,-58,26);    // artesana en la plaza
// Historical encounters are respectful, clearly labelled artistic reconstructions, not photoreal likeness claims.
const flores=makeNPC({name:'José Asunción Flores',role:'Compositor · creador de la guarania',shirt:'292f36',pants:'24272b',hair:1,hat:false,historic:true,prop:'guitar'},-71,14,5);
const mangore=makeNPC({name:'Agustín Pío Barrios “Mangoré”',role:'Guitarrista y compositor',shirt:'6b4b36',pants:'282b31',hair:2,historic:true,prop:'guitar'},-61,14,5);
for(const a of [flores,mangore]){a.userData.still=true;a.userData.origin.copy(a.position);a.userData.target.copy(a.position);}
function namePlate(actor){
 const c=document.createElement('canvas');c.width=512;c.height=96;const ctx=c.getContext('2d');
 ctx.fillStyle=actor.userData.historic?'#6b4b20dd':'#14201ddd';ctx.fillRect(0,0,512,96);
 ctx.fillStyle='#f5e8cb';ctx.font='bold 29px Arial';ctx.textAlign='center';ctx.fillText(actor.userData.name,256,39);
 ctx.fillStyle='#e3bb69';ctx.font='20px Arial';ctx.fillText(actor.userData.role,256,70);
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
 const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));
 s.position.set(0,2.65,0);s.scale.set(2.6,.49,1);actor.add(s);actor.userData.namePlate=s;return s;
}
const playerAvatar=createPerson({name:'Protagonista',role:'Jugador',shirt:'273d4b',pants:'292e35',hair:1});
world.add(playerAvatar);playerAvatar.scale.setScalar(.76);
npcActors.forEach(namePlate);

// Rigged, textured adults from Microsoft Rocketbox (MIT), converted with Blender in CI
// (blender/build_characters.py). Each file carries idle / walk / run / talk clips.
const humanLoader=new GLTFLoader();
const HEIGHTS={m:1.74,f:1.62};
const loadGLB=name=>new Promise(resolve=>humanLoader.load('./assets/characters/'+name+'.glb',resolve,undefined,error=>{console.warn('Personaje no disponible:',name,error.message||error);resolve(null);}));
function findBone(model,suffix){
 let found=null;const wanted=suffix.replace(/[^a-z0-9]/gi,'').toLowerCase();
 model.traverse(o=>{if(!found&&o.isBone&&o.name.replace(/[^a-z0-9]/gi,'').toLowerCase().endsWith(wanted))found=o;});
 return found;
}
function skinnedBounds(root){
 root.updateMatrixWorld(true); // bones must be current before measuring a skinned mesh
 root.traverse(o=>{if(o.isSkinnedMesh){o.skeleton.update();o.computeBoundingBox();}});
 return new THREE.Box3().setFromObject(root);
}
function attachHuman(actor,gltf,height){
 const label=actor.children.find(o=>o.isSprite)||null;
 const model=cloneSkinned(gltf.scene);
 const probe=new THREE.Group();probe.add(model);const candidateBounds=skinnedBounds(probe);
 const candidateSize=candidateBounds.getSize(new THREE.Vector3());
 if(!Number.isFinite(candidateSize.y)||candidateSize.y<.5||candidateSize.y>4||candidateSize.x<.05||candidateSize.z<.05){
  console.warn('Modelo humano inválido; se conserva el peatón procedural:',actor.userData.name,candidateSize);
  return;
 }
 actor.clear();actor.scale.setScalar(1);
 const holder=new THREE.Group();holder.add(model);
 model.traverse(o=>{if(o.isMesh){o.castShadow=highTier;o.frustumCulled=false;}});
 let box=skinnedBounds(holder);
 holder.scale.setScalar(height/Math.max(box.max.y-box.min.y,.001));
 // Turn the model so its toes point to -Z, the game's forward direction.
 holder.updateMatrixWorld(true);
 const foot=findBone(model,'L Foot'),toe=findBone(model,'L Toe0');
 let yaw=Math.PI;
 if(foot&&toe){
  const d=toe.getWorldPosition(new THREE.Vector3()).sub(foot.getWorldPosition(new THREE.Vector3()));
  // Calibrate each source rig's measured toe direction to the game's -Z forward axis.
  // Preserve the exact angle instead of snapping to 90-degree steps.
  yaw=Math.PI-Math.atan2(d.x,d.z);
 }
 holder.rotation.y=yaw;
 box=skinnedBounds(holder);holder.position.y=-box.min.y;
 actor.add(holder);
 if(label){label.position.set(0,height+.3,0);actor.add(label);}
 const mixer=new THREE.AnimationMixer(model),actions={};
 for(const name of ['idle','walk','run','talk','idle_breathe','idle_look_around','idle_breathe_02','idle_neutral_02','idle_nervous','idle_waiting','walk_cool','walk_stroll','walk_slow','run_slow','walk_fast','run_fast','walk_start','walk_stop','run_start','run_stop','crouch_idle','crouch_in','crouch_out','turn_left_90','turn_right_90']){
  const normalized=name.replace(/[^a-z]/g,'');
  const clip=gltf.animations.find(c=>c.name.toLowerCase().replace(/[^a-z]/g,'').includes(normalized));
  if(clip)actions[name]=mixer.clipAction(clip);
 }
 const restBones=[];
 model.traverse(o=>{if(o.isBone)restBones.push({bone:o,quaternion:o.quaternion.clone()});});
 const bones=restBones.map(item=>item.bone);
 // Cache all limb references once; traversing the full 80-bone rig every frame
 // for every pedestrian was wasting CPU in the procedural fallback.
 const poseBones={};
 for(const side of ['L','R'])poseBones[side]={
  upper:findBone(model,side+' UpperArm'),fore:findBone(model,side+' Forearm'),hand:findBone(model,side+' Hand'),
  thigh:findBone(model,side+' Thigh')||findBone(model,side+' UpperLeg'),
  calf:findBone(model,side+' Calf')||findBone(model,side+' LowerLeg'),foot:findBone(model,side+' Foot')
 };
 Object.assign(actor.userData,{human:true,height,mixer,actions,active:null,holder,model,restBones,poseBones,animationBroken:false});
 // Probe a real walk cycle at two non-periodic sample points. Some exporters
 // preserve clip names and channels while binding no useful transforms in Three.js.
 let walkResponsive=false;
 if(actions.walk&&bones.length){
  mixer.stopAllAction();actions.walk.reset().play();
  mixer.update(.137);model.updateMatrixWorld(true);
  const poseA=bones.map(b=>b.quaternion.clone());
  mixer.update(.271);model.updateMatrixWorld(true);
  walkResponsive=bones.some((b,i)=>Math.abs(b.quaternion.x-poseA[i].x)+Math.abs(b.quaternion.y-poseA[i].y)+Math.abs(b.quaternion.z-poseA[i].z)+Math.abs(b.quaternion.w-poseA[i].w)>.0005);
  mixer.stopAllAction();
  for(const item of restBones)item.bone.quaternion.copy(item.quaternion);
  model.updateMatrixWorld(true);
 }
 actor.userData.animationBroken=!walkResponsive;
 if(!walkResponsive)console.warn('Clip walk sin movimiento efectivo; usando rig procedural:',actor.userData.name,gltf.animations.map(c=>c.name));
 if(!actions.idle)console.warn('Rig sin clip idle; se activa animación procedural:',actor.userData.name,gltf.animations.map(c=>c.name));
 playAction(actor,'idle');
 if(!actor.userData.animationBroken)mixer.update(.17);
}
function playPlayerAction(actor,name,speed=1,dt=1/60){
 const u=actor.userData,actions=u.actions||{};
 if(u.transitionNext)return;
 const previous=u.playerAction||'idle_breathe';
 let transition=null;
 if(name==='crouch_idle'&&previous!=='crouch_idle')transition='crouch_in';
 else if(previous==='crouch_idle'&&name!=='crouch_idle')transition='crouch_out';
 else if((name==='walk'||name==='walk_fast')&&previous==='idle_breathe')transition='walk_start';
 else if(name==='idle_breathe'&&(previous==='walk'||previous==='walk_fast'))transition='walk_stop';
 else if(name==='run_fast'&&previous!=='run_fast')transition='run_start';
 else if(previous==='run_fast'&&(name==='walk'||name==='walk_fast'||name==='idle_breathe'))transition='run_stop';
 const clip=transition&&actions[transition];
 if(clip){
  clip.reset().setLoop(THREE.LoopOnce,1);clip.clampWhenFinished=true;clip.fadeIn(.12).play();
  if(u.active)u.active.fadeOut(.12);
  u.active=clip;u.transitionAction=clip;u.transitionNext={name,speed};u.playerAction=name;
  if(!u.transitionListener){
   u.transitionListener=true;
   u.mixer.addEventListener('finished',event=>{
    if(event.action!==u.transitionAction||!u.transitionNext)return;
    const next=u.transitionNext;u.transitionNext=null;u.transitionAction=null;
    playAction(actor,next.name,next.speed,1/60);
   });
  }
  return;
 }
 u.playerAction=name;
 playAction(actor,name,speed,dt);
}
function playAction(actor,name,speed=1,dt=1/60){
 if(actor.userData.animationBroken)return;
 const actions=actor.userData.actions;
 const next=actions?.[name]||(name==='idle'?actions?.walk:null)||actions?.idle;
 if(!next)return;
 const active=actor.userData.active;
 const targetSpeed=name==='idle'&&!actions?.idle?0:speed; // freeze the first walk pose as a natural standing fallback
 if(next===active){next.setEffectiveTimeScale(THREE.MathUtils.damp(next.getEffectiveTimeScale(),targetSpeed,5,dt));return;}
 // Explicit complementary fades are more reliable for clips exported from Blender.
 next.reset().setEffectiveTimeScale(targetSpeed).fadeIn(.22).play();
 if(active)active.fadeOut(.22);
 actor.userData.active=next;
}
// Rotate a bone so the segment bone->child points along a world direction (independent of rig axes).
const _a=new THREE.Vector3(),_b=new THREE.Vector3(),_q=new THREE.Quaternion(),_w=new THREE.Quaternion(),_p=new THREE.Quaternion();
function aimBone(bone,child,dir,weight=1){
 if(!bone||!child)return;
 bone.updateWorldMatrix(true,true);
 bone.getWorldPosition(_a);child.getWorldPosition(_b);_b.sub(_a).normalize();
 _q.setFromUnitVectors(_b,dir.clone().normalize());
 bone.getWorldQuaternion(_w);bone.parent.getWorldQuaternion(_p);
 bone.quaternion.slerp(_p.invert().multiply(_q.multiply(_w)),weight);
}
function armBones(actor,side){
 const u=actor.userData;
 if(u.poseBones?.[side])return [u.poseBones[side].upper,u.poseBones[side].fore,u.poseBones[side].hand];
 u.arms||={};
 return u.arms[side]||=[findBone(u.model,side+' UpperArm'),findBone(u.model,side+' Forearm'),findBone(u.model,side+' Hand')];
}
// Fallback for GLBs whose animation tracks were not exported or renamed by Blender.
// Restores the bind pose before posing, so the rotations never accumulate.
function proceduralHumanPose(actor,mode='idle',phase=0){
 const u=actor.userData;if(!u.human||u.active)return;
 for(const item of u.restBones||[])item.bone.quaternion.copy(item.quaternion);
 u.model.updateMatrixWorld(true);
 const forward=new THREE.Vector3(0,0,-1).applyQuaternion(actor.quaternion);
 const down=new THREE.Vector3(0,-1,0),up=new THREE.Vector3(0,1,0);
 for(const side of ['L','R']){
  const sign=side==='L'?-1:1;
  const [upper,fore,hand]=armBones(actor,side);
  const swing=mode==='walk'||mode==='run'?Math.sin(phase+(side==='L'?0:Math.PI))*(mode==='run'?.34:.22):0;
  const armDir=down.clone().addScaledVector(forward,.18+swing).add(new THREE.Vector3(sign*.08,0,0));
  aimBone(upper,fore,armDir);
  aimBone(fore,hand,down.clone().addScaledVector(forward,.32).normalize());
  const leg=u.poseBones?.[side]||{};
  const thigh=leg.thigh||findBone(u.model,side+' Thigh')||findBone(u.model,side+' UpperLeg');
  const calf=leg.calf||findBone(u.model,side+' Calf')||findBone(u.model,side+' LowerLeg');
  const foot=leg.foot||findBone(u.model,side+' Foot');
  const legSwing=mode==='walk'||mode==='run'?Math.sin(phase+(side==='L'?0:Math.PI))*(mode==='run'?.48:.3):0;
  aimBone(thigh,calf,down.clone().addScaledVector(forward,legSwing));
  aimBone(calf,foot,down.clone().addScaledVector(forward,Math.max(0,legSwing)*.55).addScaledVector(up,Math.max(0,legSwing)*.12));
 }
 u.model.updateMatrixWorld(true);
}
// Chipa basket carried on the head, as in the reference picture.
function chipaBasket(){
 const g=new THREE.Group(),wicker=new THREE.MeshStandardMaterial({color:0x8a5a2b,roughness:1}),chipa=new THREE.MeshStandardMaterial({color:0xd9a24e,roughness:.8});
 const tray=new THREE.Mesh(new THREE.CylinderGeometry(.29,.2,.13,20),wicker);g.add(tray);
 for(const [n,r,y] of [[9,.2,.09],[5,.11,.15],[1,0,.2]])for(let i=0;i<n;i++){
  const c=new THREE.Mesh(new THREE.SphereGeometry(.07,12,8),chipa);c.scale.y=.75;c.position.set(Math.cos(i/n*6.28)*r,y,Math.sin(i/n*6.28)*r);g.add(c);
 }
 return g;
}
const chipera=npcActors[1];
// Red gingham apron.
function apron(){
 const gingham=canvasTexture(128,128,g=>{g.fillStyle='#f1e4dc';g.fillRect(0,0,128,128);g.fillStyle='rgba(175,36,30,.6)';for(let i=0;i<128;i+=16){g.fillRect(i,0,8,128);g.fillRect(0,i,128,8);}},true);
 const m=new THREE.Mesh(new THREE.CylinderGeometry(.17,.25,.66,16,1,true,-1.15,2.3),new THREE.MeshStandardMaterial({map:gingham,roughness:.9,side:THREE.DoubleSide}));
 m.rotation.y=Math.PI;m.scale.z=.78;return m;
}
let policeModel=null;
async function loadPeople(){
 // Use six genuinely different Rocketbox meshes for the pedestrian crowd.
 // The CC0 Grab3D rigs remain available for the player, but are not cloned
 // across every NPC (that was the source of the repeated-face problem).
 const names=['male1','male2','male3','female1','female2','female3','cc0-male','cc0-female','police'];
 const loaded=await Promise.all(names.map(loadGLB));
 const assets=Object.fromEntries(names.map((name,i)=>[name,loaded[i]]));
 const males=['male1','male2','male3'].map(n=>assets[n]).filter(Boolean);
 const females=['female1','female2','female3'].map(n=>assets[n]).filter(Boolean);
 policeModel=assets.police||null;
 const playerModel=assets.male1||assets['cc0-male']||males[0];
 if(playerModel)attachHuman(playerAvatar,playerModel,HEIGHTS.m);
 npcActors.forEach((actor,index)=>{
  const g=gender(actor),pool=g==='f'?females:males;
  if(!pool.length)return;
  // Stable round-robin distribution: adjacent pedestrians get different faces,
  // silhouettes, hair and clothing instead of clones of one base mesh.
  const model=pool[index%pool.length];
  attachHuman(actor,model,HEIGHTS[g]*(.97+Math.random()*.06));
 });
 if(chipera){
  const basket=chipaBasket();chipera.add(basket);
  basket.position.y=chipera.userData.human?chipera.userData.height+.04:2.35;
  chipera.userData.basket=basket;
  const cloth=apron();cloth.position.y=chipera.userData.human?chipera.userData.height*.56:1.25;chipera.add(cloth);
  if(chipera.userData.human){const label=chipera.children.find(o=>o.isSprite);if(label)label.position.y+=.35;}
 }
 // Optional pack built from your own .blend (blender/build_reference_pack.py) replaces the protagonist.
 const own=await new Promise(resolve=>humanLoader.load('./blender/paraguay_reference_pack.glb',resolve,undefined,()=>resolve(null)));
 if(own)attachHuman(playerAvatar,own,HEIGHTS.m);
 initPlayerWeapons();
 window.__peopleReady=true;
}
loadPeople();
function playerArmChain(side){
 const prefix=side==='L'?'Left':'Right',model=playerAvatar.userData.model;
 if(!model)return [null,null,null];
 return [findBone(model,side+' UpperArm')||findBone(model,side+' Arm')||findBone(model,prefix+'Arm')||findBone(model,prefix+'UpArm')||findBone(model,prefix+'Shoulder'),
         findBone(model,side+' Forearm')||findBone(model,side+' LowerArm')||findBone(model,prefix+'ForeArm')||findBone(model,prefix+'LowerArm'),
         findBone(model,side+' Hand')||findBone(model,prefix+'Hand')];
}
function updatePlayerWeaponPose(dt){
 if(!playerAvatar.userData.human||!weaponRoot)return;
 const holder=playerAvatar.userData.holder||playerAvatar;
 // Keep the weapon aligned to the character's local forward axis, at the hands,
 // rather than floating in front of the torso as a camera-space prop.
 const targetX=player.aiming?.205:.255;
 const targetY=player.aiming?1.43:1.23;
 const targetZ=player.aiming?-.43:-.32;
 const recoil=weaponRoot.userData.recoil||0;
 weaponRoot.position.x=THREE.MathUtils.damp(weaponRoot.position.x,targetX,18,dt);
 weaponRoot.position.y=THREE.MathUtils.damp(weaponRoot.position.y,targetY,18,dt);
 weaponRoot.position.z=THREE.MathUtils.damp(weaponRoot.position.z,targetZ+recoil*.12,22,dt);
 weaponRoot.rotation.x=THREE.MathUtils.damp(weaponRoot.rotation.x,recoil*.16,24,dt);
 weaponRoot.rotation.y=THREE.MathUtils.damp(weaponRoot.rotation.y,0,18,dt);
 weaponRoot.userData.recoil=Math.max(0,recoil-dt*6.5);
 holder.updateWorldMatrix(true,true);
 weaponRoot.updateWorldMatrix(true,true);
 const weaponWorld=weaponRoot.getWorldPosition(new THREE.Vector3());
 const weaponQ=weaponRoot.getWorldQuaternion(new THREE.Quaternion());
 const right=new THREE.Vector3(1,0,0).applyQuaternion(weaponQ);
 const down=new THREE.Vector3(0,-1,0).applyQuaternion(weaponQ);
 const forward=new THREE.Vector3(0,0,-1).applyQuaternion(weaponQ);
 // Right hand closes around the pistol grip / trigger area.
 const rightGrip=weaponWorld.clone().addScaledVector(down,.135).addScaledVector(forward,.015);
 // Long guns use the forward handguard; pistols keep the support hand tucked near the chest.
 const leftGrip=equippedWeapon==='pistol'
  ?weaponWorld.clone().addScaledVector(right,-.19).addScaledVector(down,.04).addScaledVector(forward,.03)
  :weaponWorld.clone().addScaledVector(right,-.015).addScaledVector(down,.015).addScaledVector(forward,.36);
 const [ru,rf,rh]=playerArmChain('R'),[lu,lf,lh]=playerArmChain('L');
 // Analytic two-bone IK: preserve measured upper/lower-arm lengths and
 // bias the elbow to a stable pole so the arm bends naturally instead of
 // flipping when the weapon or camera crosses the body midline.
 const solveArmIK=(upper,fore,hand,target,side,weight)=>{
  if(!upper||!fore||!hand)return;
  upper.updateWorldMatrix(true,true);fore.updateWorldMatrix(true,true);hand.updateWorldMatrix(true,true);
  const shoulder=upper.getWorldPosition(new THREE.Vector3());
  const elbow=fore.getWorldPosition(new THREE.Vector3());
  const wrist=hand.getWorldPosition(new THREE.Vector3());
  const upperLen=Math.max(.08,shoulder.distanceTo(elbow));
  const lowerLen=Math.max(.08,elbow.distanceTo(wrist));
  const reach=target.clone().sub(shoulder);
  const rawDistance=reach.length();
  if(rawDistance<1e-5)return;
  const maxReach=upperLen+lowerLen-.012,minReach=Math.abs(upperLen-lowerLen)+.012;
  const distance=THREE.MathUtils.clamp(rawDistance,minReach,maxReach);
  const axis=reach.normalize();
  const clampedTarget=shoulder.clone().addScaledVector(axis,distance);
  // Elbow pole points outward from the torso and slightly down; this remains
  // consistent for both sides and avoids the characteristic straight/T arm.
  const pole=new THREE.Vector3(side==='L'?-1:1,-.24,.12).applyQuaternion(holder.getWorldQuaternion(new THREE.Quaternion()));
  pole.addScaledVector(axis,-pole.dot(axis));
  if(pole.lengthSq()<1e-5)pole.set(side==='L'?-1:1,0,0);
  pole.normalize();
  const along=(upperLen*upperLen-lowerLen*lowerLen+distance*distance)/(2*distance);
  const height=Math.sqrt(Math.max(0,upperLen*upperLen-along*along));
  const elbowTarget=shoulder.clone().addScaledVector(axis,along).addScaledVector(pole,height);
  aimBone(upper,fore,elbowTarget.sub(shoulder),weight);
  upper.updateWorldMatrix(true,true);fore.updateWorldMatrix(true,true);
  const newFore=fore.getWorldPosition(new THREE.Vector3());
  aimBone(fore,hand,clampedTarget.sub(newFore),Math.min(1,weight+.08));
 };
 solveArmIK(ru,rf,rh,rightGrip,'R',player.aiming?.99:.9);
 solveArmIK(lu,lf,lh,leftGrip,'L',player.aiming?.98:.86);
}
function holdBasket(actor){
 if(!actor.userData.human)return;
 const up=new THREE.Vector3(0,1,0),q=actor.getWorldQuaternion(new THREE.Quaternion());
 for(const side of ['L','R']){
  const [upper,fore,hand]=armBones(actor,side);if(!upper||!fore||!hand)continue;
  upper.getWorldPosition(_a);
  const out=_a.clone().sub(actor.getWorldPosition(new THREE.Vector3())).setY(0).normalize();
  aimBone(upper,fore,out.clone().multiplyScalar(.85).add(up.clone().multiplyScalar(.45)));
  aimBone(fore,hand,out.clone().multiplyScalar(-.55).add(up));
 }
}

let nearbyNPC=null;
const weaponDefs={pistol:{label:'PISTOLA',capacity:12,damage:42,cooldown:.28,range:70,mag:12,reserve:72},smg:{label:'SUBFUSIL',capacity:30,damage:19,cooldown:.085,range:65,mag:30,reserve:150},shotgun:{label:'ESCOPETA',capacity:6,damage:28,cooldown:.72,range:28,mag:6,reserve:36},rifle:{label:'RIFLE',capacity:30,damage:38,cooldown:.14,range:110,mag:30,reserve:120}};
let equippedWeapon='pistol',weaponCooldown=0,weaponRoot=null,muzzleFlash=null,muzzleFlashTimer=0,weaponReloadTimer=0,weaponReloadName=null;
const bulletTracers=[];
function updateWeaponHUD(){const w=weaponDefs[equippedWeapon],hud=$('weapon-hud');if(!hud)return;hud.style.display='block';$('weapon-name').textContent=w.label;$('weapon-ammo').textContent=w.mag+' / '+w.reserve;}
function weaponPart(parent,geo,material,pos,rot){const m=new THREE.Mesh(geo,material);m.position.set(...pos);if(rot)m.rotation.set(...rot);m.castShadow=false;m.receiveShadow=false;parent.add(m);return m;}
function buildWeaponModel(name){
 const g=new THREE.Group(),metal=new THREE.MeshStandardMaterial({color:0x202629,metalness:.82,roughness:.28}),steel=new THREE.MeshStandardMaterial({color:0x596165,metalness:.9,roughness:.22}),polymer=new THREE.MeshStandardMaterial({color:0x171a1b,roughness:.72}),rubber=new THREE.MeshStandardMaterial({color:0x090b0c,roughness:.96});
 const long=name!=='pistol',barrel=name==='shotgun'?.72:name==='rifle'?.62:name==='smg'?.42:.24;
 weaponPart(g,new THREE.BoxGeometry(long?.14:.12,long?.13:.12,long?.38:.27),metal,[0,0,-.16]);
 weaponPart(g,new THREE.CylinderGeometry(name==='shotgun'?.035:.022,name==='shotgun'?.035:.022,barrel,12),steel,[0,.015,-.39-barrel/2],[Math.PI/2,0,0]);
 weaponPart(g,new THREE.BoxGeometry(.105,.19,.17),polymer,[0,-.145,-.015],[.18,0,0]);
 weaponPart(g,new THREE.BoxGeometry(.085,.035,.17),rubber,[0,-.24,.015]);
 weaponPart(g,new THREE.BoxGeometry(.035,.06,.16),steel,[.01,.105,-.12]);
 weaponPart(g,new THREE.BoxGeometry(.045,.045,.07),steel,[0,.105,-.31]);
 if(long){
  weaponPart(g,new THREE.BoxGeometry(.105,.11,name==='rifle'?.32:.24),polymer,[0,-.015,.23]);
  weaponPart(g,new THREE.BoxGeometry(.095,.13,name==='shotgun'?.28:.2),rubber,[0,-.015,.43]);
  weaponPart(g,new THREE.BoxGeometry(.115,.095,name==='shotgun'?.42:.28),polymer,[0,.005,-.38]);
  if(name!=='shotgun')weaponPart(g,new THREE.BoxGeometry(.085,.18,.12),polymer,[0,-.16,-.1]);
  weaponPart(g,new THREE.BoxGeometry(.025,.035,.1),steel,[0,.09,-.42]);
 }else{
  weaponPart(g,new THREE.BoxGeometry(.1,.045,.2),steel,[0,.065,-.14]);
  weaponPart(g,new THREE.BoxGeometry(.035,.055,.045),steel,[0,.105,-.29]);
 }
 const guard=new THREE.Mesh(new THREE.TorusGeometry(.055,.009,5,12,Math.PI),steel);guard.rotation.x=Math.PI/2;guard.position.set(0,-.12,-.05);g.add(guard);
 return {group:g,barrel};
}
function equipWeapon(name){if(!weaponDefs[name])return;weaponReloadTimer=0;weaponReloadName=null;equippedWeapon=name;if(weaponRoot){weaponRoot.clear();const built=buildWeaponModel(name);weaponRoot.add(built.group);muzzleFlash=new THREE.Mesh(new THREE.SphereGeometry(.075,8,6),new THREE.MeshBasicMaterial({color:0xffd37b}));muzzleFlash.position.set(0,.015,-.39-built.barrel);muzzleFlash.visible=false;weaponRoot.add(muzzleFlash);}updateWeaponHUD();}
function initPlayerWeapons(){if(weaponRoot)weaponRoot.parent?.remove(weaponRoot);weaponRoot=new THREE.Group();weaponRoot.position.set(.29,1.34,-.38);(playerAvatar.userData.holder||playerAvatar).add(weaponRoot);equipWeapon(equippedWeapon);}
function reloadWeapon(){const w=weaponDefs[equippedWeapon],needed=w.capacity-w.mag;if(weaponReloadTimer>0||needed<=0||w.reserve<=0){toast('No necesitás recargar.');return;}weaponReloadName=equippedWeapon;weaponReloadTimer=equippedWeapon==='shotgun'?1.65:equippedWeapon==='rifle'||equippedWeapon==='smg'?1.45:1.2;toast('Recargando '+w.label.toLowerCase()+'…');}
function shoot(){
 if(driving||player.dodgeTimer>0||weaponCooldown>0||weaponReloadTimer>0)return;const w=weaponDefs[equippedWeapon];if(w.mag<=0){toast('Sin munición. Presioná R para recargar.');return;}
 w.mag--;weaponCooldown=w.cooldown;updateWeaponHUD();if(muzzleFlash){muzzleFlash.visible=true;muzzleFlashTimer=.055;}if(weaponRoot)weaponRoot.userData.recoil=Math.min(1,(weaponRoot.userData.recoil||0)+.72);
 const people=policeOfficer?[...npcActors,policeOfficer]:npcActors,origin=new THREE.Vector3(),direction=new THREE.Vector3();camera.getWorldPosition(origin);
 const pellets=equippedWeapon==='shotgun'?7:1,spread=player.aiming?.0035:equippedWeapon==='pistol'?.012:equippedWeapon==='smg'?.025:.018;let firstEnd=null,confirmed=false;
 for(let pellet=0;pellet<pellets;pellet++){
  const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((Math.random()-.5)*spread,(Math.random()-.5)*spread),camera);ray.far=w.range;direction.copy(ray.ray.direction);
  const hit=ray.intersectObjects(people,true)[0]||null;if(pellet===0)firstEnd=hit?hit.point.clone():origin.clone().addScaledVector(direction,w.range);
  if(!hit)continue;let actor=hit.object;while(actor&&!people.includes(actor))actor=actor.parent;if(!actor)continue;
  const u=actor.userData;if(u.dead)continue;u.health=(u.health??100)-w.damage/pellets*(equippedWeapon==='shotgun'?1.35:1);u.hitTimer=.55;u.panicTimer=Math.max(u.panicTimer||0,8);u.fleeReason='gunfire';u.knockback=direction.clone().multiplyScalar(2.6);u.yawTarget=Math.atan2(-direction.x,-direction.z);confirmed=true;
  if(u.health<=0){u.dead=true;u.deadTimer=0;u.deathTilt=direction.x>=0?-1:1;u.panicTimer=0;raiseWanted(3);toast('Peatón abatido. La policía fue alertada.');}
  else{raiseWanted(actor===policeOfficer?3:1);if(!u.hitNotice){u.hitNotice=true;toast(actor===policeOfficer?'Impactaste a un agente.':'El peatón recibió un impacto y huye.');}}
 }
 const end=firstEnd||origin.clone().addScaledVector(camera.getWorldDirection(new THREE.Vector3()),w.range);
 const tracer=new THREE.Line(new THREE.BufferGeometry().setFromPoints([origin,end]),new THREE.LineBasicMaterial({color:0xffd58a,transparent:true,opacity:.9}));scene.add(tracer);bulletTracers.push({line:tracer,time:.075});
 // Gunshots are heard by nearby pedestrians; witnesses scatter even when nobody is hit.
 for(const npc of npcActors){const d=Math.hypot(npc.position.x-player.pos.x,npc.position.z-player.pos.z);if(d<48&&!npc.userData.dead){npc.userData.panicTimer=Math.max(npc.userData.panicTimer||0,5+Math.random()*3);npc.userData.fleeReason='gunfire';}}
 if(!confirmed&&npcActors.some(n=>Math.hypot(n.position.x-player.pos.x,n.position.z-player.pos.z)<38))raiseWanted(1);
}
function dodge(){
 if(driving||player.dodgeCooldown>0||player.dodgeTimer>0||player.climbing)return;
 const forward=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw)),right=new THREE.Vector3(Math.cos(player.yaw),0,-Math.sin(player.yaw));
 const dir=new THREE.Vector3();if(keys.KeyW)dir.add(forward);if(keys.KeyS)dir.sub(forward);if(keys.KeyD)dir.add(right);if(keys.KeyA)dir.sub(right);if(!dir.lengthSq())dir.copy(forward);dir.normalize();
 player.dodgeDirection.copy(dir);player.dodgeTimer=.42;player.dodgeCooldown=1.05;player.hitInvulnerability=.48;player.aiming=false;player.crouching=false;player.stamina=Math.max(0,player.stamina-12);playerAvatar.rotation.y=player.yaw;
}

function dampAngle(current,target,dt,response=9){
 const delta=Math.atan2(Math.sin(target-current),Math.cos(target-current));
 return current+delta*(1-Math.exp(-response*dt));
}
function updateNPCs(dt){
 for(const actor of npcActors){
  const p=actor.position,u=actor.userData,t=u.target;
  const dxPlayer=player.pos.x-p.x,dzPlayer=player.pos.z-p.z;
  const playerDistanceSq=dxPlayer*dxPlayer+dzPlayer*dzPlayer;
  const near=playerDistanceSq<6.76,visibleRange=playerDistanceSq<900;
  const simulationRange=playerDistanceSq<4900;
  // Pedestrians notice a weapon being deliberately aimed at close range; crouching lowers the detection radius.
  const threatRange=player.crouching?4.2:10;
  if(player.aiming&&playerDistanceSq<threatRange*threatRange&&!u.dead){u.threatTimer=(u.threatTimer||0)+dt;if(u.threatTimer>.55&&!u.threatened){u.threatened=true;u.panicTimer=Math.max(u.panicTimer||0,6);u.fleeReason='weapon-threat';raiseWanted(1);}}else{u.threatTimer=Math.max(0,(u.threatTimer||0)-dt*1.8);if(u.threatTimer===0)u.threatened=false;}
  // Far NPCs retain their state; medium-distance NPCs update at 5 Hz instead of every frame.
  if(!visibleRange&&!u.panicTimer&&!u.hitTimer&&!u.dead){actor.visible=false;}
  else actor.visible=true;
  if(!simulationRange&&!u.panicTimer&&!u.hitTimer&&!u.dead)continue;
  let stepDt=dt;
  if(playerDistanceSq>900){
   u.lodClock=(u.lodClock||0)+stepDt;
   if(u.lodClock<.2)continue;
   stepDt=u.lodClock;u.lodClock=0;
  }
  let moving=false,desiredSpeed=0;
  if(u.dead){u.deadTimer=(u.deadTimer||0)+stepDt;actor.rotation.z=THREE.MathUtils.damp(actor.rotation.z,(u.deathTilt||1)*Math.PI*.48,5,stepDt);actor.position.y=THREE.MathUtils.damp(actor.position.y,.08,5,stepDt);if(u.deadTimer>12)actor.visible=false;u.physicsBody?.setNextKinematicTranslation({x:p.x,y:.08,z:p.z});continue;}
  if(u.hitTimer>0){u.hitTimer=Math.max(0,u.hitTimer-stepDt);actor.rotation.z=THREE.MathUtils.damp(actor.rotation.z,(u.knockback?.x||.2)*.08,8,stepDt);}else actor.rotation.z=THREE.MathUtils.damp(actor.rotation.z,0,5,stepDt);
  if(u.panicTimer>0){u.panicTimer=Math.max(0,u.panicTimer-stepDt);let ax=p.x-player.pos.x,az=p.z-player.pos.z,len=Math.max(.001,Math.hypot(ax,az));ax/=len;az/=len;t.set(p.x+ax*20,0,p.z+az*20);u.yawTarget=Math.atan2(-ax,-az);desiredSpeed=3.8;}
  else if(near&&!driving){
   const dx=player.pos.x-p.x,dz=player.pos.z-p.z;
   u.yawTarget=Math.atan2(-dx,-dz);
  }else if(!u.still){
   const dx=t.x-p.x,dz=t.z-p.z,dist=Math.hypot(dx,dz);
   if(dist<.4){t.set(u.origin.x+(Math.random()-.5)*14,0,u.origin.z);}
   else{u.yawTarget=Math.atan2(-dx,-dz);desiredSpeed=u.speed*Math.min(1,dist/1.1);}
  }
  const oldYaw=actor.rotation.y;
  actor.rotation.y=dampAngle(actor.rotation.y,u.yawTarget??actor.rotation.y,stepDt,5.5);
  u.motionSpeed=THREE.MathUtils.damp(u.motionSpeed||0,desiredSpeed,4.2,stepDt);
  if(u.motionSpeed>.06&&(!near||u.panicTimer>0)){
   const dx=t.x-p.x,dz=t.z-p.z,dist=Math.max(.001,Math.hypot(dx,dz));
   const step=Math.min(dist,u.motionSpeed*stepDt);p.x+=dx/dist*step;p.z+=dz/dist*step;moving=true;
  }
  const turnDelta=Math.atan2(Math.sin(actor.rotation.y-oldYaw),Math.cos(actor.rotation.y-oldYaw));
  if(u.hitTimer<=0){
   actor.rotation.z=THREE.MathUtils.damp(actor.rotation.z,THREE.MathUtils.clamp(-turnDelta*2.2,-.075,.075),5,stepDt);
   actor.rotation.x=THREE.MathUtils.damp(actor.rotation.x,moving?-.035:0,4,stepDt);
  }
  u.physicsBody?.setNextKinematicTranslation({x:p.x,y:SIDEWALK+.87,z:p.z});
  if(u.namePlate)u.namePlate.visible=near; // cached label: avoid a child scan for every pedestrian on every frame
  const gaitMode=u.panicTimer>0?'run':'walk';
  const gaitRate=moving?THREE.MathUtils.clamp(u.motionSpeed/(gaitMode==='run'?3.8:u.speed>1.1?1.55:1.05),.7,1.4):1;
  const npcAction=moving?(gaitMode==='run'?(u.speed<.95?'run_slow':'run_fast'):(u.walkVariant==='walk'?(u.speed>1.1?'walk_fast':'walk'):u.walkVariant)):(near?'talk':u.idleVariant||'idle');
  const phase=u.walkPhase+=stepDt*(moving?gaitRate*(gaitMode==='run'?10.5:8.2):1.5);
  if(moving)actor.position.y=SIDEWALK+Math.abs(Math.sin(phase*2))*.022;
  else actor.position.y=THREE.MathUtils.damp(actor.position.y,SIDEWALK,5,stepDt);
  if(u.human){
   if(visibleRange){
    playAction(actor,npcAction,moving?gaitRate:1,stepDt);
    // Keep close rigs smooth while reducing animation-mixer work for mid-distance crowds.
    // Accumulate elapsed time so throttling never makes clips run slower.
    const animationStep=playerDistanceSq<144?1/30:1/15;
    u.animationClock=(u.animationClock||0)+stepDt;
    if(u.animationClock>=animationStep){
     const animationDt=u.animationClock;
     u.animationClock=0;
     u.mixer.update(animationDt);
    }
    if(!u.active)proceduralHumanPose(actor,moving?gaitMode:(near?'talk':'idle'),phase);
    if(u.basket&&playerDistanceSq<400)holdBasket(actor);
   }
  }else if(u.limbs&&visibleRange){
   const {legs,arms}=u.limbs;
   legs[0].rotation.x=moving?Math.sin(phase)*.48:0;legs[1].rotation.x=moving?-Math.sin(phase)*.48:0;
   arms[0].rotation.x=moving?-Math.sin(phase)*.35:0;arms[1].rotation.x=moving?Math.sin(phase)*.35:0;
  }
 }
 let best=3.2;nearbyNPC=null;
 for(const actor of npcActors){const d=Math.hypot(player.pos.x-actor.position.x,player.pos.z-actor.position.z);if(d<best){best=d;nearbyNPC=actor}}
 if(nearbyNPC&&lomiteriaDone&&!missionDone && storyStage===0)$('mission').innerHTML='<strong>'+nearbyNPC.userData.name+'</strong><br>'+nearbyNPC.userData.role+' · E para conversar';
}
let storyStage=0;
let playerHealth=100,playerCash=250000,wantedLevel=0,wantedTimer=0,policeOfficer=null,policeHitCooldown=0,respawnTimer=0,hudRefresh=0,missionDone=false,vehicleImpactCooldown=0;
function updatePlayerHUD(){
 $('health').textContent=Math.max(0,Math.round(playerHealth))+'%';
 $('cash').textContent='₲ '+Math.round(playerCash).toLocaleString('es-PY');
 const stars='★'.repeat(wantedLevel)+'☆'.repeat(3-wantedLevel);
 const wantedEl=$('wanted-level');if(wantedEl)wantedEl.textContent=stars;
 $('health-bar').style.width=Math.max(0,playerHealth)+'%';
}
function raiseWanted(level=1){
 wantedLevel=Math.min(3,Math.max(wantedLevel,level));wantedTimer=48;
 updatePlayerHUD();toast('ALERTA: la policía fue avisada. Perdé de vista a la patrulla.');
}
function updateRespawn(dt){
 if(playerHealth<=0&&respawnTimer<=0){respawnTimer=3;toast('Te detuvieron. Regresás al último punto seguro.');}
 if(respawnTimer>0){
  respawnTimer-=dt;
  if(respawnTimer<=0){
   if(driving)exitVehicle();
   playerHealth=100;wantedLevel=0;wantedTimer=0;
   player.pos.copy(SPAWN);playerBody.setTranslation({x:SPAWN.x,y:.93,z:SPAWN.z},true);
   updatePlayerHUD();saveGameNow();
  }
 }
}
function updatePolice(dt){
 updateRespawn(dt);
 if(wantedLevel<=0){
  if(policeOfficer){world.remove(policeOfficer);policeOfficer=null;}
  return;
 }
 if(!policeOfficer){
  policeOfficer=createPerson({name:'Agente',role:'Policía',shirt:'233b5b',pants:'17243a',hair:2,hat:true});
  if(policeModel)attachHuman(policeOfficer,policeModel,1.76);else policeOfficer.scale.setScalar(.76);
  policeOfficer.position.copy(player.pos).add(new THREE.Vector3(18,0,0));
  world.add(policeOfficer);
 }
 const dx=player.pos.x-policeOfficer.position.x,dz=player.pos.z-policeOfficer.position.z,dist=Math.hypot(dx,dz);
 if(dist>1.65){
  const targetSpeed=2.5+wantedLevel*.45;
  policeOfficer.userData.motionSpeed=THREE.MathUtils.damp(policeOfficer.userData.motionSpeed||0,targetSpeed,4.5,dt);
  const step=Math.min(dist-1.55,policeOfficer.userData.motionSpeed*dt);
  policeOfficer.position.x+=dx/Math.max(dist,.001)*step;
  policeOfficer.position.z+=dz/Math.max(dist,.001)*step;
  policeOfficer.rotation.y=dampAngle(policeOfficer.rotation.y,Math.atan2(-dx,-dz),dt,8);
  if(policeOfficer.userData.human)playAction(policeOfficer,'run',.8,dt);
  const phase=clock.elapsedTime*8;
  const limbs=policeOfficer.userData.limbs;
  if(limbs&&!policeOfficer.userData.human){limbs.legs[0].rotation.x=Math.sin(phase)*.5;limbs.legs[1].rotation.x=-Math.sin(phase)*.5;limbs.arms[0].rotation.x=-Math.sin(phase)*.3;limbs.arms[1].rotation.x=Math.sin(phase)*.3;}
 } else if(policeHitCooldown<=0){
  if(policeOfficer.userData.human)playAction(policeOfficer,'idle');
  if(player.hitInvulnerability<=0)playerHealth=Math.max(0,playerHealth-(7+wantedLevel*2));policeHitCooldown=1.25;
  toast('La policía te alcanzó. Alejate para escapar.');
  updatePlayerHUD();
 }
 policeOfficer.userData.mixer?.update(dt);
 policeHitCooldown=Math.max(0,policeHitCooldown-dt);
 wantedTimer-=dt;
 if(wantedTimer<=0){wantedLevel=0;wantedTimer=0;updatePlayerHUD();toast('La búsqueda policial terminó.');}
}

let lomiteriaDone=false;
const storyObjectives=[
 'Buscá a la chipera del centro y preguntale por el encargo.',
 'Encontrá a la artesana: conoce las historias de las calles.',
 'Hablá con el músico sobre la guarania y la memoria del barrio.',
 'Llevá el mensaje hasta el vendedor de tereré en la Costanera.',
 'Capítulo completado. Explorá Asunción y conocé a sus habitantes.'
];
function setStoryObjective(){
 missionDone=storyStage>=4;lomiteriaDone=true;
 $('mission').innerHTML='<strong>CAPÍTULO '+Math.min(storyStage+1,4)+'</strong><br>'+storyObjectives[storyStage];
}
function talkToNPC(){
 if(nearbyNPC){
  const role=(nearbyNPC.userData.role||'').toLowerCase();
  const historic=nearbyNPC.userData.historic;
  if(storyStage===0 && role.includes('chipera')){
   storyStage=1;toast('Chipera: “Mba’éichapa. Si querés entender el centro, hablá con la artesana de la plaza.”');setStoryObjective();return;
  }
  if(storyStage===1 && role.includes('artesana')){
   storyStage=2;toast('Artesana: “Cada tejido guarda una historia. El músico de la plaza conoce la memoria de estas calles.”');setStoryObjective();return;
  }
  if(storyStage===2 && (role.includes('músico')||historic)){
   storyStage=3;toast('Músico: “La guarania también es ciudad. Ahora llevá este recado hacia la Costanera.”');setStoryObjective();return;
  }
  if(storyStage===3 && role.includes('tereré')){
   storyStage=4;playerCash+=250000;playerHealth=Math.min(100,playerHealth+25);missionDone=true;toast('Vendedor: “Jaha, che ra’a. Encargo cumplido. Recompensa: ₲ 250.000.”');setStoryObjective();updatePlayerHUD();saveGameNow();return;
  }
  const lines=historic?
   (nearbyNPC===flores?'La guarania nació en 1925. La música también cuenta nuestra historia.':'La guitarra paraguaya puede contar historias sin decir una palabra.'):
   ['¿Mba’éichapa? ¿Un tereré para este calor?','Acá nos conocemos todos, nde.','El colectivo pasa cuando quiere, ¡jaha!','Hay chipita calentita, recién salida.','¿Escuchaste la guarania que suena en la plaza?'][Math.floor(Math.random()*5)];
  toast(lines);
 } else if(player.pos.distanceTo(marker.position)<5){
  if(storyStage===0){toast('Encargo nuevo: encontrá a la chipera del centro.');setStoryObjective();}
  else toast('Seguí el encargo y buscá a la persona indicada.');
 } else toast('No hay nadie cerca para conversar.');
}
// Player / input / movement
const SPAWN=new THREE.Vector3(12,0,0);
const player={pos:SPAWN.clone(),yaw:-Math.PI/2,pitch:0,vel:new THREE.Vector3(),grounded:true,aiming:false,crouching:false,stamina:100,dodgeTimer:0,dodgeCooldown:0,dodgeDirection:new THREE.Vector3(),hitInvulnerability:0};
playerAvatar.position.copy(player.pos);
const playerBody=physicsWorld.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(player.pos.x,.92,player.pos.z));
const playerCollider=physicsWorld.createCollider(RAPIER.ColliderDesc.capsule(.6,.3).setFriction(.0).setRestitution(0),playerBody);

// Local autosave: mission chapter and last safe district position survive reloads.
let saveTimer=0;
function saveGameNow(){
 try{
  const p=driving?playerCar.body.translation():player.pos;
  localStorage.setItem('pcls-save-v4',JSON.stringify({v:1,storyStage,playerCash,playerHealth,x:p.x,y:0,z:p.z,updated:Date.now()}));
 }catch(error){console.info('Guardado local no disponible en este navegador.',error);}
}
try{
 const saved=JSON.parse(localStorage.getItem('pcls-save-v4')||'null');
 if(saved?.v===1){
  storyStage=THREE.MathUtils.clamp(Number(saved.storyStage)||0,0,4);
  playerCash=THREE.MathUtils.clamp(Number(saved.playerCash)||250000,0,999999999);
  playerHealth=THREE.MathUtils.clamp(Number(saved.playerHealth)||100,1,100);
  if(Number.isFinite(saved.x)&&Number.isFinite(saved.z)){
   player.pos.set(THREE.MathUtils.clamp(saved.x,-290,290),0,THREE.MathUtils.clamp(saved.z,-290,290));
   playerBody.setTranslation({x:player.pos.x,y:SIDEWALK+.93,z:player.pos.z},true);
   playerAvatar.position.copy(player.pos);
  }
  setStoryObjective();updatePlayerHUD();
 }
}catch(error){console.info('No se pudo recuperar la partida guardada.',error);}
addEventListener('pagehide',saveGameNow);

const characterController=physicsWorld.createCharacterController(.02);
characterController.setSlideEnabled(true);
characterController.setMaxSlopeClimbAngle(Math.PI/4);
characterController.setMinSlopeSlideAngle(Math.PI/3);
characterController.setApplyImpulsesToDynamicBodies(true);
characterController.enableAutostep(.35,.2,true);
characterController.enableSnapToGround(.18);
camera.position.set(8.5,2.4,.55);camera.lookAt(12,1.5,.55);
const keys={};let locked=false;player.climbing=false;player.punchTimer=0;
addEventListener('keydown',e=>{if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();keys[e.code]=true;if(e.code==='KeyE')interact();if(e.code==='KeyF')punch();if(e.code==='KeyG')shoot();if(e.code==='KeyR')reloadWeapon();if(e.code==='KeyX')player.crouching=!player.crouching;if(e.code==='KeyV'&&!e.repeat)dodge();if(e.code==='Digit1')equipWeapon('pistol');if(e.code==='Digit2')equipWeapon('smg');if(e.code==='Digit3')equipWeapon('shotgun');if(e.code==='Digit4')equipWeapon('rifle')});
document.querySelectorAll('#touch-controls [data-code]').forEach(button=>{
 const code=button.dataset.code;
 const release=()=>{keys[code]=false;button.classList.remove('pressed')};
 button.addEventListener('pointerdown',e=>{e.preventDefault();keys[code]=true;button.classList.add('pressed');button.setPointerCapture?.(e.pointerId)});
 ['pointerup','pointercancel','lostpointercapture'].forEach(name=>button.addEventListener(name,release));
});
document.querySelectorAll('#touch-controls [data-action]').forEach(button=>{
 button.addEventListener('pointerdown',e=>{e.preventDefault();const action=button.dataset.action;if(action==='interact')interact();else if(action==='shoot')shoot();else if(action==='aim'){player.aiming=!player.aiming;button.classList.toggle('pressed',player.aiming);}else if(action==='reload')reloadWeapon();else if(action==='crouch'){player.crouching=!player.crouching;button.classList.toggle('pressed',player.crouching);}else if(action==='next-weapon'){const order=['pistol','smg','shotgun','rifle'];equipWeapon(order[(order.indexOf(equippedWeapon)+1)%order.length]);}else if(action==='dodge')dodge();else punch();});
});
let touchLook=null;
renderer.domElement.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')touchLook={id:e.pointerId,x:e.clientX,y:e.clientY}});
renderer.domElement.addEventListener('pointermove',e=>{
 if(!touchLook||touchLook.id!==e.pointerId)return;
 const dx=e.clientX-touchLook.x,dy=e.clientY-touchLook.y;touchLook.x=e.clientX;touchLook.y=e.clientY;
 player.yaw-=dx*.006;player.pitch=THREE.MathUtils.clamp(player.pitch-dy*.004,-1.25,1.25);
});
['pointerup','pointercancel'].forEach(name=>renderer.domElement.addEventListener(name,e=>{if(touchLook?.id===e.pointerId)touchLook=null}));
addEventListener('keyup',e=>keys[e.code]=false);
renderer.domElement.addEventListener('click',()=>{if(!isMobile&&$('start').style.display==='none')renderer.domElement.requestPointerLock()});
renderer.domElement.addEventListener('contextmenu',e=>e.preventDefault());
renderer.domElement.addEventListener('pointerdown',e=>{if(!isMobile&&locked&&e.button===0)shoot();if(!isMobile&&e.button===2){player.aiming=true;}});
addEventListener('pointerup',e=>{if(e.button===2)player.aiming=false;});
document.addEventListener('pointerlockchange',()=>locked=document.pointerLockElement===renderer.domElement);
document.addEventListener('mousemove',e=>{if(locked){player.yaw-=e.movementX*.0022;player.pitch=THREE.MathUtils.clamp(player.pitch-e.movementY*.002,-1.35,1.35)}});
function toast(t){$('toast').textContent=t;$('toast').classList.add('show');setTimeout(()=>$('toast').classList.remove('show'),2500)}
function nearbyStore(){
 let best=null,distance=3.2;
 for(const group of storeEntrances){
  const store=group.userData.storefront;if(!store?.entry)continue;
  const d=Math.hypot(player.pos.x-store.entry.x,player.pos.z-store.entry.z);
  if(d<distance){distance=d;best=store;}
 }
 return best;
}
function enterStore(store){
 activeStore=store;playerMoveVelocity.set(0,0,0);player.vel.set(0,0,0);
 player.pos.set(STORE_ROOM.x,0,STORE_ROOM.z+3.8);playerBody.setTranslation({x:player.pos.x,y:.93,z:player.pos.z},true);
 playerAvatar.position.copy(player.pos);playerAvatar.visible=true;cameraFollowReady=false;
 mapCanvas.style.display='none';toast('Entraste a '+store.name+'. E en el mostrador para robar la caja; E en la puerta para salir.');
}
function exitStore(){
 const store=activeStore,group=store?.group;
 if(!group)return;
 const forward=new THREE.Vector3(0,0,1).applyQuaternion(group.quaternion);
 const exit=store.entry.clone().addScaledVector(forward,1.6);
 player.pos.set(exit.x,0,exit.z);playerBody.setTranslation({x:exit.x,y:.93,z:exit.z},true);
 playerAvatar.position.copy(player.pos);player.yaw=Math.atan2(-forward.x,-forward.z);
 activeStore=null;cameraFollowReady=false;mapCanvas.style.display='';
 toast('Saliste del local.');
}
function interact(){
 if(driving){exitVehicle();return;}
 if(activeStore){
  const counterDistance=Math.hypot(player.pos.x-STORE_ROOM.x,player.pos.z-(STORE_ROOM.z-2.7));
  const doorDistance=Math.hypot(player.pos.x-STORE_ROOM.x,player.pos.z-(STORE_ROOM.z+4.8));
  if(counterDistance<2.6&&!activeStore.robbed){
   activeStore.robbed=true;const reward=75000+Math.floor(Math.random()*75000);
   playerCash+=reward;raiseWanted(2);
   for(const npc of npcActors){const d=Math.hypot(npc.position.x-player.pos.x,npc.position.z-player.pos.z);if(d<55){npc.userData.panicTimer=Math.max(npc.userData.panicTimer||0,8);npc.userData.fleeReason='store-robbery';}}
   toast('Robaste la caja: ₲ '+reward.toLocaleString('es-PY')+'. ¡Alarma activada!');
   updatePlayerHUD();saveGameNow();return;
  }
  if(doorDistance<2.8){exitStore();return;}
  toast(activeStore.robbed?'La caja está vacía. Buscá la salida.':'Acercate al mostrador para abrir la caja.');
  return;
 }
 const store=nearbyStore();if(store){enterStore(store);return;}
 const nearby=nearestVehicle();
 if(nearby){enterVehicle(nearby.car);return;}
 talkToNPC();
}
function punch(){
 if(driving||player.punchTimer>0)return;
 player.aiming=false;
 player.punchTimer=.4;
 const f=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw));
 const inFront=o=>{const dx=o.position.x-player.pos.x,dz=o.position.z-player.pos.z,d=Math.hypot(dx,dz);return d<1.6&&(dx*f.x+dz*f.z)/Math.max(d,.001)>.4?d:Infinity;};
 const hit=npcActors.map(a=>({a,d:inFront(a)})).filter(x=>x.d<Infinity).sort((a,b)=>a.d-b.d)[0];
 if(hit){
  hit.a.position.x+=f.x*.7;hit.a.position.z+=f.z*.7;hit.a.userData.origin.x=hit.a.position.x;
  hit.a.userData.panicTimer=Math.max(hit.a.userData.panicTimer||0,3.5);hit.a.userData.hitTimer=.38;hit.a.userData.knockback=f.clone().multiplyScalar(1.4);hit.a.userData.health=Math.max(0,(hit.a.userData.health??100)-18);
  raiseWanted(Math.min(3,wantedLevel+1));toast('Golpe: '+hit.a.userData.name+' retrocede y huye. La policía fue alertada.');
 }else if(policeOfficer&&inFront(policeOfficer)<Infinity){wantedTimer=48;toast('Golpeaste a un agente. La búsqueda continúa.');}
 else toast('Puñetazo al aire.');
}
function nearestClimbable(){
 let best=null,bestD=.9;
 for(const b of buildingGroups){
  const box=new THREE.Box3().setFromObject(b);
  const x=THREE.MathUtils.clamp(player.pos.x,box.min.x,box.max.x),z=THREE.MathUtils.clamp(player.pos.z,box.min.z,box.max.z),d=Math.hypot(player.pos.x-x,player.pos.z-z);
  if(d<bestD&&player.pos.y<box.max.y-.05){best={box,d,x,z};bestD=d;}
 }
 return best;
}
$('play').onclick=()=>{$('start').style.display='none';if(!isMobile)renderer.domElement.requestPointerLock();toast('Distrito Centro cargado. ¡Bienvenido!')};

const clock=new THREE.Clock();let frames=0,last=performance.now();

// Slow daylight cycle: warm Paraguayan afternoon gradually transitions to evening.
let dayClock=.64;
const skyDay=new THREE.Color(0xc3d3df),skyDusk=new THREE.Color(0xb98a78),skyNight=new THREE.Color(0x101b2c),skyScratch=new THREE.Color(),white=new THREE.Color(0xffffff);
const hemisphereLight=hemi;
function updateEnvironment(dt){
 dayClock=(dayClock+dt/1800)%1;
 const sunAngle=dayClock*Math.PI*2-Math.PI/2;
 const daylight=THREE.MathUtils.clamp((Math.sin(sunAngle)+.12)/.72,0,1);
 const dusk=1-Math.min(1,Math.abs(daylight-.45)*2.2);
 const sky=skyScratch.copy(skyNight).lerp(skyDusk,dusk*.55).lerp(skyDay,daylight);
 scene.background.copy(sky);scene.fog.color.copy(sky);
 skyDome.material.color.copy(white).lerp(skyNight,1-daylight);skyDome.position.copy(camera.position).setY(0);
 sun.target.position.copy(player.pos);
 sun.position.set(player.pos.x-32,12+Math.max(0,Math.sin(sunAngle))*40,player.pos.z+22);
 sun.intensity=.12+daylight*4.0;
 hemisphereLight.intensity=.28+daylight*.68;
 scene.fog.density=isMobile?.0018:.00125;
 renderer.toneMappingExposure=.92+daylight*.12;
 for(const lamp of streetLampLights)lamp.intensity=(1-daylight)*1.8;
}


// Compact live district map (schematic streets, player, mission and nearby people).
const mapCanvas=$('minimap'),mapCtx=mapCanvas.getContext('2d');
let mapTick=0;
function drawMinimap(dt){
 mapTick+=dt;if(mapTick<.12)return;mapTick=0;
 const w=mapCanvas.width,h=mapCanvas.height,cx=w/2,cy=h/2,scale=.43;
 mapCtx.clearRect(0,0,w,h);
 mapCtx.fillStyle='rgba(12,19,20,.82)';mapCtx.beginPath();mapCtx.arc(cx,cy,68,0,Math.PI*2);mapCtx.fill();
 mapCtx.save();mapCtx.beginPath();mapCtx.arc(cx,cy,68,0,Math.PI*2);mapCtx.clip();
 mapCtx.translate(cx-player.pos.x*scale,cy-player.pos.z*scale);
 mapCtx.strokeStyle='#7c8179';mapCtx.lineWidth=5;
 for(let n=-5;n<=5;n++){mapCtx.beginPath();mapCtx.moveTo(-320,n*44*scale);mapCtx.lineTo(320,n*44*scale);mapCtx.stroke();mapCtx.beginPath();mapCtx.moveTo(n*44*scale,-320);mapCtx.lineTo(n*44*scale,320);mapCtx.stroke();}
 mapCtx.fillStyle='#e7b94e';mapCtx.beginPath();mapCtx.arc(marker.position.x*scale,marker.position.z*scale,4,0,Math.PI*2);mapCtx.fill();
 mapCtx.fillStyle='#d9d4c6';for(const n of npcActors){mapCtx.beginPath();mapCtx.arc(n.position.x*scale,n.position.z*scale,1.8,0,Math.PI*2);mapCtx.fill();}
 if(policeOfficer){mapCtx.fillStyle='#e45b4b';mapCtx.beginPath();mapCtx.arc(policeOfficer.position.x*scale,policeOfficer.position.z*scale,3.2,0,Math.PI*2);mapCtx.fill();}
 mapCtx.restore();
 mapCtx.save();mapCtx.translate(cx,cy);mapCtx.rotate(-player.yaw);
 mapCtx.fillStyle='#f4c45e';mapCtx.beginPath();mapCtx.moveTo(0,-9);mapCtx.lineTo(6,7);mapCtx.lineTo(0,4);mapCtx.lineTo(-6,7);mapCtx.closePath();mapCtx.fill();mapCtx.restore();
 mapCtx.fillStyle='#111';mapCtx.beginPath();mapCtx.arc(w-12,cy,9,0,7);mapCtx.fill();mapCtx.fillStyle='#fff';mapCtx.font='bold 11px Arial';mapCtx.textAlign='center';mapCtx.fillText('N',w-12,cy+4);
}

const playerMoveVelocity=new THREE.Vector3(),previousMoveVelocity=new THREE.Vector3(),playerMoveAcceleration=new THREE.Vector3();
let locomotionPhase=0;
function update(dt){
 saveTimer+=dt;if(saveTimer>=8){saveTimer=0;saveGameNow();}
 updateEnvironment(dt);updateTraffic(dt);
 for(const actor of faunaActors){const f=actor.userData.fauna;if(!f)continue;
  const dx=actor.position.x-player.pos.x,dz=actor.position.z-player.pos.z;
  const active=dx*dx+dz*dz<42*42;
  actor.visible=active;
  if(!active)continue;
  const t=clock.elapsedTime+f.phase;actor.position.y=f.baseY+Math.sin(t*2.1)*.018;
  if(f.kind==='city-pigeon')actor.rotation.y+=Math.sin(t*1.3+f.phase)*.0008;
 }
 hudRefresh+=dt;if(hudRefresh>.2){hudRefresh=0;updatePlayerHUD();}
 weaponCooldown=Math.max(0,weaponCooldown-dt);player.dodgeCooldown=Math.max(0,player.dodgeCooldown-dt);player.hitInvulnerability=Math.max(0,player.hitInvulnerability-dt);if(player.dodgeTimer>0)player.dodgeTimer=Math.max(0,player.dodgeTimer-dt);if(weaponReloadTimer>0){weaponReloadTimer=Math.max(0,weaponReloadTimer-dt);if(weaponReloadTimer===0&&weaponReloadName){const rw=weaponDefs[weaponReloadName],amount=Math.min(rw.capacity-rw.mag,rw.reserve);rw.mag+=amount;rw.reserve-=amount;weaponReloadName=null;updateWeaponHUD();toast('Cargador listo.');}}if(muzzleFlashTimer>0){muzzleFlashTimer-=dt;if(muzzleFlashTimer<=0&&muzzleFlash)muzzleFlash.visible=false;}
 for(let i=bulletTracers.length-1;i>=0;i--){const tracer=bulletTracers[i];tracer.time-=dt;tracer.line.material.opacity=Math.max(0,tracer.time/.075);if(tracer.time<=0){scene.remove(tracer.line);tracer.line.geometry.dispose();tracer.line.material.dispose();bulletTracers.splice(i,1);}}
 if(driving){updateVehicle(dt);updateNPCs(dt);updatePolice(dt);drawMinimap(dt);return;}
 const f=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw));
 const r=new THREE.Vector3(Math.cos(player.yaw),0,-Math.sin(player.yaw));
 const move=new THREE.Vector3();
 if(keys.KeyW)move.add(f);if(keys.KeyS)move.sub(f);if(keys.KeyD)move.add(r);if(keys.KeyA)move.sub(r);
 if(move.lengthSq())move.normalize();
 const wantsSprint=(keys.ShiftLeft||keys.ShiftRight)&&!player.crouching&&!player.aiming&&move.lengthSq()>0;
 if(wantsSprint&&player.stamina>0)player.stamina=Math.max(0,player.stamina-dt*19);else player.stamina=Math.min(100,player.stamina+dt*(player.crouching?12:8));
 const fast=wantsSprint&&player.stamina>0;
 const moveSpeed=player.crouching?1.05:player.aiming?1.35:fast?5.15:2.05;
 const desiredVelocity=move.clone().multiplyScalar(moveSpeed);
 const velocityResponse=move.lengthSq()?(fast?8.5:player.crouching?7:9.2):6.4;
 if(player.dodgeTimer>0){playerMoveVelocity.copy(player.dodgeDirection).multiplyScalar(8.2*(.72+.28*player.dodgeTimer/.42));}else playerMoveVelocity.lerp(desiredVelocity,1-Math.exp(-velocityResponse*dt));
 playerMoveAcceleration.copy(playerMoveVelocity).sub(previousMoveVelocity).multiplyScalar(1/Math.max(dt,.001));
 previousMoveVelocity.copy(playerMoveVelocity);
 const wall=keys.KeyC?nearestClimbable():null;player.climbing=!!wall;
 if(player.climbing){
  playerMoveVelocity.set(0,0,0);
  player.vel.y=0;player.grounded=false;
  player.pos.y=Math.max(0,player.pos.y+((keys.KeyW?1:0)-(keys.KeyS?1:0))*2*dt);
  const slide=((keys.KeyD?1:0)-(keys.KeyA?1:0))*1.5*dt;
  player.pos.x=THREE.MathUtils.clamp(player.pos.x+r.x*slide,wall.box.min.x-.45,wall.box.max.x+.45);
  player.pos.z=THREE.MathUtils.clamp(player.pos.z+r.z*slide,wall.box.min.z-.45,wall.box.max.z+.45);
  const nx=wall.x-player.pos.x,nz=wall.z-player.pos.z;
  if(Math.hypot(nx,nz)>.01)player.yaw=Math.atan2(-nx,-nz);
  if(player.pos.y>=wall.box.max.y-.05){ // pull up onto the roof
   const len=Math.max(.001,Math.hypot(nx,nz));
   player.pos.x=wall.x+nx/len*.6;player.pos.z=wall.z+nz/len*.6;player.pos.y=wall.box.max.y+.3;
  }
  playerBody.setTranslation({x:player.pos.x,y:player.pos.y+.92,z:player.pos.z},true);
 }else{
  const desired=playerMoveVelocity.clone().multiplyScalar(dt);
  if(keys.Space&&player.grounded){player.vel.y=5.2;player.grounded=false}
  player.vel.y=Math.max(-22,player.vel.y-19*dt);
  desired.y=player.vel.y*dt;
  characterController.computeColliderMovement(playerCollider,desired);
  const corrected=characterController.computedMovement(),current=playerBody.translation();
  playerBody.setNextKinematicTranslation({x:THREE.MathUtils.clamp(current.x+corrected.x,activeStore?-320:-240,activeStore?320:240),y:current.y+corrected.y,z:THREE.MathUtils.clamp(current.z+corrected.z,activeStore?-320:-240,activeStore?320:240)});
  player.grounded=characterController.computedGrounded();
  if(player.grounded&&player.vel.y<0)player.vel.y=0;
 }
 physicsWorld.timestep=Math.max(1/120,Math.min(dt,1/30));
 physicsWorld.step(physicsEvents);
 if(!player.climbing){const a=playerBody.translation();player.pos.set(a.x,Math.max(0,a.y-.92),a.z);}
 syncPlayerCar(dt,0);
 playerAvatar.position.copy(player.pos);
 const actualSpeed=playerMoveVelocity.length(),running=actualSpeed>.12;
 const locomotion=actualSpeed>3.0?'run':running?'walk':'idle';
 const playerAction=player.dodgeTimer>0?'run_fast':player.crouching?(running?'walk_slow':'crouch_idle'):actualSpeed>3.0?'run_fast':actualSpeed>1.35?'walk_fast':running?'walk':'idle_breathe';
 const locomotionRate=running?THREE.MathUtils.clamp(actualSpeed/(playerAction==='run_fast'?5.15:playerAction==='walk_fast'?2.05:1.15),.78,1.28):1;
 if(running)locomotionPhase+=dt*locomotionRate*(locomotion==='run'?10.5:8.2);
 else locomotionPhase+=dt*1.4;
 if(player.aiming&&!player.climbing)playerAvatar.rotation.y=dampAngle(playerAvatar.rotation.y,player.yaw,dt,16);
 else if(running&&!player.climbing){
  const targetYaw=Math.atan2(-playerMoveVelocity.x,-playerMoveVelocity.z);
  playerAvatar.rotation.y=dampAngle(playerAvatar.rotation.y,targetYaw,dt,10.5);
 }
 else if(player.climbing||player.punchTimer>0)playerAvatar.rotation.y=player.yaw;
 const leanForward=THREE.MathUtils.clamp(-playerMoveAcceleration.dot(f)*.0018,-.095,.095);
 const leanSide=THREE.MathUtils.clamp(-playerMoveAcceleration.dot(r)*.0015-playerMoveVelocity.dot(r)*.018,-.11,.11);
 playerAvatar.rotation.x=THREE.MathUtils.damp(playerAvatar.rotation.x,leanForward,7,dt);
 playerAvatar.rotation.z=THREE.MathUtils.damp(playerAvatar.rotation.z,leanSide,7,dt);
 const gait=running?Math.sin(locomotionPhase*2):0;
 playerAvatar.position.y=player.pos.y+(running?Math.abs(gait)*.025:Math.sin(clock.elapsedTime*1.5)*.006);
 if(playerAvatar.userData.human){
  playPlayerAction(playerAvatar,playerAction,locomotionRate,dt);
  playerAvatar.userData.mixer.update(dt);
  if(!playerAvatar.userData.active)proceduralHumanPose(playerAvatar,locomotion,locomotionPhase);
  const forward=new THREE.Vector3(0,0,-1).applyQuaternion(playerAvatar.quaternion);
  if(player.punchTimer>0){
   const [upper,fore,hand]=armBones(playerAvatar,'R'),reach=Math.sin((1-player.punchTimer/.4)*Math.PI);
   aimBone(upper,fore,forward.clone().add(new THREE.Vector3(0,-.1,0)),reach);aimBone(fore,hand,forward,reach);
  }else updatePlayerWeaponPose(dt);
  if(player.climbing)for(const side of ['L','R']){
   const [upper,fore,hand]=armBones(playerAvatar,side),up=new THREE.Vector3(0,1,0).addScaledVector(forward,.35+Math.sin(player.pos.y*5+(side==='L'?0:Math.PI))*.2);
   aimBone(upper,fore,up);aimBone(fore,hand,up);
  }
 }else{
  const limbs=playerAvatar.userData.limbs,phase=locomotionPhase;
  if(limbs){limbs.legs[0].rotation.x=running?Math.sin(phase)*.58:0;limbs.legs[1].rotation.x=running?-Math.sin(phase)*.58:0;
   limbs.arms[0].rotation.x=player.punchTimer>0?-1.65:(running?-Math.sin(phase)*.42:0);limbs.arms[1].rotation.x=running?Math.sin(phase)*.42:0;}
 }
 player.punchTimer=Math.max(0,player.punchTimer-dt);
 // Over-the-shoulder camera, as in the reference picture.
 const target=player.pos.clone().add(new THREE.Vector3(r.x*(player.aiming?.82:.55),player.crouching?1.08:player.aiming?1.52:1.5,r.z*(player.aiming?.82:.55)));
 const pitch=player.pitch;
 const cameraDistance=player.aiming?2.55:3.5;
 followCamera(target,target.clone().add(new THREE.Vector3(Math.sin(player.yaw)*cameraDistance*Math.cos(pitch*.7),.9-pitch*2.2,Math.cos(player.yaw)*cameraDistance*Math.cos(pitch*.7))),dt);
 updateNPCs(dt);updatePolice(dt);
 drawMinimap(dt);
 marker.rotation.y+=dt*.7;ring.material.emissiveIntensity=1+Math.sin(clock.elapsedTime*3)*.5;
 if(!lomiteriaDone&&player.pos.distanceTo(marker.position)<3){toast('Llegaste a la lomitería. Ahora buscá a la chipera.');setStoryObjective();}
}
// Read-only hooks used by the automated check (tools/smoke-test.cjs).
window.__debug={player,playerAvatar,npcActors,trafficCars,parkedCars,buildingGroups,treeSectors,storeEntrances,renderer,scene,THREE,skinnedBounds,moveVelocity:playerMoveVelocity,get playerCar(){return playerCar;},get driving(){return driving;},get activeStore(){return activeStore;},get weaponAmmo(){return weaponDefs[equippedWeapon].mag;},get weaponName(){return equippedWeapon;},interact,shoot,dodge,enterVehicle,exitVehicle,setPlayerPos(x,z){player.pos.set(x,0,z);playerBody.setTranslation({x,y:.93,z},true);playerAvatar.position.copy(player.pos);}};
function animate(){
 requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05);update(dt);updateBuildingStreaming(dt);updateTreeStreaming(dt);
 frames++;const now=performance.now();if(now-last>1000){
 const currentFps=Math.round(frames*1000/(now-last));$('fps').textContent=currentFps;
 const cap=Math.min(devicePixelRatio,isMobile?.85:1.1);
 if(currentFps<32){
  adaptivePixelRatio=Math.max(.55,adaptivePixelRatio-.12);
  if(composer&&postFXEnabled){postFXEnabled=false;renderer.shadowMap.enabled=false;}
  if(riverFallback){river.visible=false;riverFallback.visible=true;}
 }else if(currentFps>42){
  adaptivePixelRatio=Math.min(cap,adaptivePixelRatio+.035);
  if(composer&&!postFXEnabled&&currentFps>48){postFXEnabled=true;renderer.shadowMap.enabled=highTier;}
  if(riverFallback&&currentFps>48){river.visible=true;riverFallback.visible=false;}
 }
 if(Math.abs(renderer.getPixelRatio()-adaptivePixelRatio)>.03){
  renderer.setPixelRatio(adaptivePixelRatio);renderer.setSize(innerWidth,innerHeight,false);
  if(composer){composer.setPixelRatio(adaptivePixelRatio);composer.setSize(innerWidth,innerHeight);}
 }
 frames=0;last=now;
}
 renderer.render(scene,camera);
}
animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(adaptivePixelRatio)});
