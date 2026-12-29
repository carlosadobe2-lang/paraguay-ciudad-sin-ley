import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/utils/SkeletonUtils.js';
import { RGBELoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/RGBELoader.js';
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
const highTier=!isMobile&&(navigator.hardwareConcurrency||4)>=8&&(navigator.deviceMemory||8)>=8;
let adaptivePixelRatio=Math.min(devicePixelRatio,isMobile?.85:1.25);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa8c0c8);
scene.fog = new THREE.FogExp2(0xa8c0c8, 0.00165);
const camera = new THREE.PerspectiveCamera(66, innerWidth/innerHeight, .1, 1200);
const cameraRaycaster=new THREE.Raycaster();
const renderer = new THREE.WebGLRenderer({antialias:!isMobile, powerPreference:'high-performance',stencil:false});
renderer.setSize(innerWidth,innerHeight);
renderer.setPixelRatio(adaptivePixelRatio);
renderer.shadowMap.enabled = highTier;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.useLegacyLights = false;
document.body.appendChild(renderer.domElement);
// CC0 outdoor HDRI drives physically based reflections and natural ambient illumination.
const pmremGenerator=new THREE.PMREMGenerator(renderer);
pmremGenerator.compileEquirectangularShader();
new RGBELoader().load('./assets/hdri/kloppenheim_06_puresky_1k.hdr',hdr=>{
 const envMap=pmremGenerator.fromEquirectangular(hdr).texture;
 scene.environment=envMap;
 hdr.dispose();pmremGenerator.dispose();
},undefined,error=>console.warn('HDRI opcional no disponible; se mantiene iluminación local.',error));

$('quality').textContent = 'ADAPTIVE';
const maxAniso = Math.min(4,renderer.capabilities.getMaxAnisotropy());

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
// Photogrammetry-derived CC0 PBR surfaces from ambientCG, bundled locally by CI.
const pbrTextureLoader=new THREE.TextureLoader();
function applyPBRSet(material,base,repeatU,repeatV){
 const load=(suffix,configure)=>pbrTextureLoader.load(base+suffix,t=>{
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeatU,repeatV);t.anisotropy=maxAniso;configure?.(t);
 });
 load('_Color.jpg',t=>{t.colorSpace=THREE.SRGBColorSpace;material.map=t;material.needsUpdate=true;});
 load('_NormalGL.jpg',t=>{material.normalMap=t;material.normalScale.set(.8,.8);material.needsUpdate=true;});
 load('_Roughness.jpg',t=>{material.roughnessMap=t;material.roughness=1;material.needsUpdate=true;});
}
applyPBRSet(mats.asphalt,'./assets/textures/asphalt/Asphalt033_1K-JPG',9,2);
applyPBRSet(mats.sidewalk,'./assets/textures/concrete/Concrete046_1K-JPG',5,5);
applyPBRSet(mats.concrete,'./assets/textures/concrete/Concrete046_1K-JPG',3,3);

scene.add(new THREE.HemisphereLight(0xdceeff,0x63503b,1.75));
const sun=new THREE.DirectionalLight(0xffd6a0,3.2);
sun.position.set(-95,125,70);sun.castShadow=highTier;
sun.shadow.mapSize.set(1024,1024);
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
// CC0 plaster and photographed brick PBR maps add real surface response to the facades.
// Reutiliza dos juegos de mapas PBR en lugar de descargar 24 texturas duplicadas.
const facadeTextureSets=new Map();
facadeMats.forEach((material,i)=>{
 const key=i%4===0?'brick':'plaster';
 const base=key==='brick'?'./assets/textures/bricks/Bricks097_1K-JPG':'./assets/textures/plaster/Plaster001_1K-JPG';
 if(!facadeTextureSets.has(key)){
  const repeat=key==='brick'?1.4:2.5;
  const make=(suffix,color=false)=>{const t=pbrTextureLoader.load(base+suffix);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeat,repeat);t.anisotropy=maxAniso;if(color)t.colorSpace=THREE.SRGBColorSpace;return t;};
  facadeTextureSets.set(key,{map:make('_Color.jpg',true),normalMap:make('_NormalGL.jpg'),roughnessMap:make('_Roughness.jpg')});
 }
 Object.assign(material,facadeTextureSets.get(key));material.needsUpdate=true;
});
const windowMat=mats.glass;
const balconyMat=new THREE.MeshStandardMaterial({color:0x343b39,metalness:.65,roughness:.6});
const buildingGroups=[];
function makeBuilding(x,z,seed){
 const group=new THREE.Group();group.position.set(x,0,z);world.add(group);
 const w=10+Math.random()*7,d=11+Math.random()*8,h=7+Math.random()*12;
 group.userData.dimensions={w,h,d};buildingGroups.push(group);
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
// Las fachadas principales se generan desde las huellas reales OSM.
// El blockout aleatorio queda reservado únicamente como respaldo si falla la descarga.

// Merge facade meshes by material to reduce thousands of draw calls while retaining
// individual invisible building proxies for collision, climbing and camera obstruction.
function optimizeBuildingMeshes(){
 world.updateMatrixWorld(true);
 const batches=new Map();
 for(const building of buildingGroups){
  if(!building.userData.dimensions)continue;
  for(const child of [...building.children]){
   if(!child.isMesh||!child.geometry||!child.material)continue;
   const key=child.material.uuid+'_'+(child.castShadow?1:0)+'_'+(child.receiveShadow?1:0);
   if(!batches.has(key))batches.set(key,{material:child.material,cast:child.castShadow,receive:child.receiveShadow,geometries:[]});
   const geometry=child.geometry.clone();
   child.updateMatrixWorld(true);geometry.applyMatrix4(child.matrixWorld);
   batches.get(key).geometries.push(geometry);
  }
 }
 const mergedMeshes=[];let mergeFailed=false;
 for(const batch of batches.values()){
  try{
   const merged=mergeGeometries(batch.geometries,false);
   if(!merged)throw new Error('BufferGeometryUtils no pudo combinar las fachadas');
   merged.computeBoundingSphere();
   const mesh=new THREE.Mesh(merged,batch.material);
   mesh.castShadow=batch.cast;mesh.receiveShadow=batch.receive;
   mergedMeshes.push(mesh);
  }catch(error){mergeFailed=true;console.warn('No se pudo combinar un grupo de fachadas; se conserva el render original.',error);}
  batch.geometries.forEach(geometry=>geometry.dispose());
 }
 if(mergeFailed){mergedMeshes.forEach(mesh=>mesh.geometry.dispose());return;}
 mergedMeshes.forEach(mesh=>world.add(mesh));
 const proxyGeometry=new THREE.BoxGeometry(1,1,1);
 const proxyMaterial=new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:THREE.DoubleSide});
 for(const building of buildingGroups){
  const dims=building.userData.dimensions;if(!dims)continue;
  for(const child of [...building.children])building.remove(child);
  const proxy=new THREE.Mesh(proxyGeometry,proxyMaterial);
  proxy.position.y=dims.h/2;proxy.scale.set(dims.w,dims.h,dims.d);
  building.add(proxy);
 }
 console.info('Fachadas optimizadas por material:',batches.size,'lotes de geometría.');
}
optimizeBuildingMeshes();

// Rapier physics: solid ground and static building collision bodies.
const groundBody=physicsWorld.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,-.35,0));
physicsWorld.createCollider(RAPIER.ColliderDesc.cuboid(325,.22,325),groundBody);
const staticBuildingBodies=[];
for(const building of buildingGroups){
 const {w,h,d}=building.userData.dimensions;
 const body=physicsWorld.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(building.position.x,h/2,building.position.z));
 physicsWorld.createCollider(RAPIER.ColliderDesc.cuboid(w/2,h/2,d/2),body);staticBuildingBodies.push(body);
}

// Real OpenStreetMap building footprints replace the temporary procedural blockout when available.
async function loadAsuncionFootprints(){
 try{
  const response=await fetch('./data/asuncion-center.geojson',{cache:'force-cache'});
  if(!response.ok)throw new Error('OSM district data not published yet');
  const data=await response.json();if(!Array.isArray(data.features)||data.features.length<20)throw new Error('OSM district data is incomplete');
  // Construcción arquitectónica real a partir de los polígonos OSM: escala métrica,
  // altura/plantas, fachadas PBR, huecos de ventanas, balcones y azoteas.
  const facadeBatches=new Map();
  const windowInstances=[],frameInstances=[],balconyInstances=[],tankInstances=[];
  const palette=facadeMats;
  let count=0,validFootprints=0,processedPolygons=0;
  const project=(coord)=>({
   x:(coord[0]+57.6359)*111320*Math.cos(-25.2867*Math.PI/180),
   z:-(coord[1]+25.2867)*111320
  });
  const dummy=new THREE.Object3D();
  const addInstance=(list,x,y,z,sx,sy,sz,rotation=0)=>{
   dummy.position.set(x,y,z);dummy.rotation.set(0,rotation,0);dummy.scale.set(sx,sy,sz);dummy.updateMatrix();list.push(dummy.matrix.clone());
  };
  for(const feature of data.features){
   const geom=feature.geometry;
   const polys=geom.type==='Polygon'?[geom.coordinates]:geom.type==='MultiPolygon'?geom.coordinates:[];
   for(const poly of polys){
    if(!poly[0]||poly[0].length<4)continue;
    let points=poly[0].slice(0,-1).map(project);
    // Simplifica anillos densos de OSM para no crear miles de vértices inútiles.
    if(points.length>18){const stride=Math.ceil(points.length/18);points=points.filter((p,i)=>i%stride===0);}
    if(points.length<3)continue;
    const xs=points.map(p=>p.x),zs=points.map(p=>p.z);
    const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
    const width=maxX-minX,depth=maxZ-minZ;
    const area=Math.abs(points.reduce((sum,p,i)=>sum+p.x*points[(i+1)%points.length].z-points[(i+1)%points.length].x*p.z,0))/2;
    if(width<2.2||depth<2.2||area<12||area>18000)continue;
    const props=feature.properties||{};
    const levels=THREE.MathUtils.clamp(Number(props.levels)||Math.round((Number(props.height)||6.2)/3.1),1,14);
    const height=THREE.MathUtils.clamp(Number(props.height)||levels*3.1,3.1,44);
    const shape=new THREE.Shape();
    shape.moveTo(points[0].x,-points[0].z);
    for(let i=1;i<points.length;i++)shape.lineTo(points[i].x,-points[i].z);
    shape.closePath();
    const geo=new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false,curveSegments:1,steps:1});
    geo.rotateX(-Math.PI/2);geo.computeVertexNormals();
    const matIndex=(count*7+Math.round(area))%palette.length;
    if(!facadeBatches.has(matIndex))facadeBatches.set(matIndex,[]);
    facadeBatches.get(matIndex).push(geo);
    const cx=(minX+maxX)/2,cz=(minZ+maxZ)/2;
    const body=physicsWorld.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(cx,height/2,cz));
    physicsWorld.createCollider(RAPIER.ColliderDesc.cuboid(width/2,height/2,depth/2),body);
    const climbProxy=new THREE.Mesh(boxGeo,new THREE.MeshBasicMaterial({visible:false}));
    climbProxy.position.set(cx,height/2,cz);climbProxy.scale.set(width,height,depth);climbProxy.visible=false;
    world.add(climbProxy);buildingGroups.push(climbProxy);
    // Window placement follows each measured exterior wall, rather than a generic box facade.
    const signedArea=points.reduce((sum,p,i)=>sum+p.x*points[(i+1)%points.length].z-points[(i+1)%points.length].x*p.z,0);
    const floors=Math.max(1,Math.min(levels,4,Math.floor((height-1.4)/2.85)));
    for(let i=0;i<points.length;i++){
     const a=points[i],b=points[(i+1)%points.length],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
     if(len<3.4)continue;
     const angle=-Math.atan2(dz,dx),outward=signedArea>=0?-1:1;
     const n=Math.min(5,Math.max(1,Math.floor((len-1.2)/4.0)));
     for(let col=0;col<n;col++){
      const t=(col+.5)/n,mx=a.x+dx*t,mz=a.z+dz*t;
      for(let floor=0;floor<floors;floor++){
       const wy=1.55+floor*2.85;
       if(wy+1.05>height-.25)continue;
       const ox=Math.sin(angle)*.13*outward,oz=Math.cos(angle)*.13*outward;
       addInstance(windowInstances,mx+ox,wy,mz+oz,1.12,1.42,.12,angle);
       // Thin concrete lintel/sill and occasional balcony give the elevations depth.
       addInstance(frameInstances,mx+ox,wy+.77,mz+oz,1.3,.12,.2,angle);
       addInstance(frameInstances,mx+ox,wy-.77,mz+oz,1.3,.12,.2,angle);
       if(floor>0&&((col+floor+count)%7===0)){
        addInstance(balconyInstances,mx+ox*2,wy-.95,mz+oz*2,1.55,.13,.72,angle);
       }
      }
     }
    }
    // Paraguayan rooftops: parapet, water tanks and small service equipment.
    if(count%4===0){
     const tx=cx+Math.min(width*.22,2.2),tz=cz-Math.min(depth*.18,1.8);
     addInstance(tankInstances,tx,height+.75,tz,1.05,1.5,1.05,0);
    }
    count++;validFootprints++;processedPolygons++;
    // Construcción por tandas: evita congelar el navegador mientras se crea la ciudad.
    if(processedPolygons%18===0)await new Promise(resolve=>requestAnimationFrame(resolve));
    if(validFootprints>=360)break;
   }
   if(validFootprints>=360)break;
  }
  // Merge the architecture by PBR material: few draw calls.
  for(const [index,geometries] of facadeBatches){
   const merged=mergeGeometries(geometries,false);
   geometries.forEach(g=>g.dispose());
   if(merged){merged.computeVertexNormals();const mesh=new THREE.Mesh(merged,palette[index]);mesh.castShadow=highTier;mesh.receiveShadow=false;world.add(mesh);}
  }
  const createInstanced=(geometry,material,matrices,cast=true)=>{
   if(!matrices.length)return;
   const mesh=new THREE.InstancedMesh(geometry,material,matrices.length);
   matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
   mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=highTier&&cast;mesh.receiveShadow=false;world.add(mesh);
  };
  createInstanced(new THREE.BoxGeometry(1,1,1),windowMat,windowInstances,false);
  createInstanced(new THREE.BoxGeometry(1,1,1),mats.white,frameInstances,true);
  createInstanced(new THREE.BoxGeometry(1,1,1),balconyMat,balconyInstances,true);
  createInstanced(new THREE.CylinderGeometry(.5,.5,1,12),mats.dark,tankInstances,true);
  if(validFootprints<20)throw new Error('No se encontraron huellas válidas para construir fachadas');
  console.info('Arquitectura OSM renderizada:',validFootprints,'edificios; ventanas:',windowInstances.length);
  $('toast').textContent='Asunción real: '+count+' edificios OSM cargados';$('toast').classList.add('show');setTimeout(()=>$('toast').classList.remove('show'),3000);
 }catch(error){
  console.warn('No se pudieron cargar edificios OSM; se activa el blockout de respaldo:',error);
  let fallbackSeed=0;
  for(let gx=-4;gx<=4;gx++)for(let gz=-4;gz<=4;gz++){
   const bx=gx*44,bz=gz*44;if(Math.abs(bx)<24&&Math.abs(bz)<24)continue;
   const count=2+(fallbackSeed%3);
   for(let k=0;k<count;k++)makeBuilding(bx+(k-(count-1)/2)*9.5,bz+(Math.random()-.5)*14,fallbackSeed++);
  }
  optimizeBuildingMeshes();
  for(const building of buildingGroups){
   const dims=building.userData.dimensions;if(!dims)continue;
   const body=physicsWorld.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(building.position.x,dims.h/2,building.position.z));
   physicsWorld.createCollider(RAPIER.ColliderDesc.cuboid(dims.w/2,dims.h/2,dims.d/2),body);
  }
 }
}
loadAsuncionFootprints();

// External building placeholder removed: keep the authored local facades until a verified
// compatible architecture pack is bundled. Avoid loading unrelated/unknown remote GLBs.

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
 trunks.count=crowns.count=used;trunks.castShadow=highTier;crowns.castShadow=false;world.add(trunks,crowns);
}
instancedTrees(isMobile?48:100);

// Utility poles, transformers, and overhead cable bundles.
const poleMat=new THREE.MeshStandardMaterial({color:0x665a48,roughness:1});
const wireMat=new THREE.LineBasicMaterial({color:0x242b2d,transparent:true,opacity:.72});
// Utility poles are instanced: one draw call per component instead of hundreds.
const polePositions=[];
for(let i=-3;i<=3;i++){
 const z=i*44+11;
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
  const x=i*44,z=side*9.4;
  cylinder(world,x,3.1,z,.085,.11,6.2,lampMetal,8);
  const arm=cube(world,x+1.0,6.05,z,.12,.12,.95,lampMetal);arm.rotation.z=-.12;
  const lamp=cube(world,x+1.38,5.94,z,.42,.15,.3,lampGlow,false);
  if(highTier){const light=new THREE.PointLight(0xffc77b,0,18,2);light.position.set(x+1.38,5.7,z);world.add(light);streetLampLights.push(light);}
 }
}

// Blue corner street-name plates inspired by Asuncion signage.
const streetNames=['PALMA','ESTRELLA','OLIVA','INDEPENDENCIA NACIONAL','CHILE','ALBERDI','14 DE MAYO','15 DE AGOSTO','N.S. DE LA ASUNCIÓN','PARAGUAYO INDEPENDIENTE','COLÓN','AYOLAS','CERRO CORÁ','AZARA','ANTEQUERA','TACUARY'];
function streetPlate(label){const c=document.createElement('canvas');c.width=512;c.height=112;const g=c.getContext('2d');g.fillStyle='#164d78';g.fillRect(0,0,512,112);g.strokeStyle='#e7edf0';g.lineWidth=7;g.strokeRect(4,4,504,104);g.fillStyle='#fff';g.font='bold 38px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(label,256,57,475);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return new THREE.MeshStandardMaterial({map:t,roughness:.7,metalness:.12,side:THREE.DoubleSide});}
function cornerStreetSign(x,z,a,b){const g=new THREE.Group();g.position.set(x,0,z);world.add(g);cylinder(g,0,2.15,0,.075,.095,4.3,poleMat,8);cube(g,0,4.23,0,.12,.12,.12,mats.rust);const one=new THREE.Mesh(new THREE.PlaneGeometry(2.8,.62),streetPlate(a));one.position.set(1.42,3.83,0);one.rotation.y=Math.PI/2;g.add(one);const two=new THREE.Mesh(new THREE.PlaneGeometry(2.8,.62),streetPlate(b));two.position.set(0,3.25,1.42);g.add(two);}
// Menos carteles, materiales compartidos: mantiene identidad local sin cientos de draw calls.
const streetPlateMaterials=new Map();
const createStreetPlateMaterial=streetPlate;
streetPlate=(label)=>{
 if(!streetPlateMaterials.has(label))streetPlateMaterials.set(label,createStreetPlateMaterial(label));
 return streetPlateMaterials.get(label);
};
for(let ix=-1;ix<=1;ix++)for(let iz=-1;iz<=1;iz++){const n=(ix+1)*3+(iz+1);cornerStreetSign(ix*44+9,iz*44+9,streetNames[(n*2)%streetNames.length],streetNames[(n*2+1)%streetNames.length]);}

// A few parked compact cars with colored bodywork and glass.
function car(x,z,color,rot=0){
 const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=rot;world.add(g);
 const body=new THREE.MeshStandardMaterial({color,metalness:.35,roughness:.38});
 cube(g,0,.75,0,4.1,1.05,1.9,body);
 cube(g,0,1.48,-.05,2.35,.85,1.65,windowMat);
 const tire=new THREE.MeshStandardMaterial({color:0x151719,roughness:1});
 for(const xx of [-1.25,1.25])for(const zz of [-1.02,1.02])cylinder(g,xx,.48,zz,.42,.42,.2,tire,12).rotation.z=Math.PI/2;
 cube(g,0,.28,1.02,1.1,.12,.04,mats.white,false);
 const half=rot/2;
 const staticBody=physicsWorld.createRigidBody(RAPIER.RigidBodyDesc.fixed()
  .setTranslation(x,.72,z).setRotation({x:0,y:Math.sin(half),z:0,w:Math.cos(half)}));
 physicsWorld.createCollider(RAPIER.ColliderDesc.cuboid(2.02,.62,.91).setFriction(.85),staticBody);
}
for(let i=0;i<8;i++)car(-19+(i%4)*2.5,-115+Math.floor(i/4)*55,[0x9e3930,0xaaa99d,0x345b78,0x6b795b][i%4],i%2?Math.PI/2:0);

// Living street traffic: lightweight animated vehicles on the main avenue.
const trafficCars=[];
function createTrafficCar(x,z,direction,color,speed){
 const root=new THREE.Group();root.position.set(x,.02,z);root.rotation.y=direction>0?0:Math.PI;world.add(root);
 const paint=new THREE.MeshStandardMaterial({color,metalness:.42,roughness:.34});
 const glass=new THREE.MeshPhysicalMaterial({color:0x172a31,metalness:.15,roughness:.16,clearcoat:.8});
 const rubber=new THREE.MeshStandardMaterial({color:0x111315,roughness:.95});
 cube(root,0,.72,0,4.15,.82,1.9,paint);
 cube(root,0,1.28,-.08,2.3,.66,1.58,glass);
 cube(root,0,1.28,.78,.12,.42,.08,mats.white,false);
 cube(root,-1.95,.72,-.58,.08,.23,.42,mats.yellow,false);
 cube(root,1.95,.72,-.58,.08,.23,.42,mats.yellow,false);
 const wheels=[];
 for(const wx of [-1.28,1.28])for(const wz of [-.94,.94]){
  const wheel=new THREE.Group();wheel.position.set(wx,.38,wz);root.add(wheel);
  const tire=new THREE.Mesh(new THREE.CylinderGeometry(.37,.37,.22,14),rubber);tire.rotation.z=Math.PI/2;wheel.add(tire);wheels.push(tire);
 }
 trafficCars.push({root,wheels,direction,speed,z,phase:Math.random()*6});
}
for(let i=0;i<(isMobile?3:5);i++){
 const dir=i%2?1:-1;
 const lane=dir>0?-3.8:3.8;
 createTrafficCar((i*71-230),lane,dir,[0x9e3930,0xc1c1b8,0x345b78,0x6b795b,0x252a2d,0xb38b43][i%6],7.5+(i%4)*1.8);
}
// Replace distant traffic silhouettes with a CC0 textured sedan when the asset is available.
new GLTFLoader().load('./assets/vehicles/black-car.glb',gltf=>{
 const template=gltf.scene;
 const bounds=new THREE.Box3().setFromObject(template);
 const size=bounds.getSize(new THREE.Vector3());
 const scale=4.15/Math.max(size.x,size.z);
 for(const car of trafficCars){
  const model=template.clone(true);
  model.scale.setScalar(scale);
  model.rotation.y=Math.PI/2;
  const fitted=new THREE.Box3().setFromObject(model);
  model.position.y-=fitted.min.y;
  car.root.clear();car.root.add(model);car.wheels=[];
 }
 // Use the same realistic sedan as the player's drivable vehicle, with independently
 // rotating and steering wheel meshes over the embedded static wheel surfaces.
 const driveableModel=template.clone(true);
 driveableModel.scale.setScalar(scale);
 driveableModel.rotation.y=Math.PI/2;
 const driveBounds=new THREE.Box3().setFromObject(driveableModel);
 driveableModel.position.y-=driveBounds.min.y;
 playerCar.root.clear();playerCar.root.add(driveableModel);playerCar.wheels=[];
 const tireMaterial=new THREE.MeshStandardMaterial({color:0x101214,roughness:.94});
 const hubMaterial=new THREE.MeshStandardMaterial({color:0x9ea5a4,metalness:.82,roughness:.24});
 for(const xw of [-1.28,1.28])for(const zw of [-.78,.78]){
  const wheel=new THREE.Group();wheel.position.set(xw,.35,zw);playerCar.root.add(wheel);
  const tire=new THREE.Mesh(new THREE.CylinderGeometry(.36,.36,.22,18),tireMaterial);tire.rotation.z=Math.PI/2;wheel.add(tire);
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(.17,.17,.235,16),hubMaterial);hub.rotation.z=Math.PI/2;wheel.add(hub);
  playerCar.wheels.push(wheel);
 }
 console.info('Sedán CC0 realista cargado para tráfico y conducción.');

},undefined,error=>console.info('Se mantiene el tráfico local:',error));
function updateTraffic(dt){
 for(const car of trafficCars){
  car.root.position.x+=car.direction*car.speed*dt;
  if(car.root.position.x>310)car.root.position.x=-310;
  if(car.root.position.x< -310)car.root.position.x=310;
  for(const wheel of car.wheels)wheel.rotation.x+=car.speed*dt/.37;
 }
}

 
// One fully drivable vehicle using a dynamic Rapier rigid body.
function createDriveableCar(x,z){
 const root=new THREE.Group();root.position.set(x,.05,z);world.add(root);
 const paint=new THREE.MeshStandardMaterial({color:0x596b73,metalness:.62,roughness:.28});
 const glass=new THREE.MeshPhysicalMaterial({color:0x172a31,metalness:.25,roughness:.12,clearcoat:1,clearcoatRoughness:.08});
 const rubber=new THREE.MeshStandardMaterial({color:0x111315,roughness:.96});
 const alloy=new THREE.MeshStandardMaterial({color:0x9ea5a4,metalness:.82,roughness:.24});
 cube(root,0,.67,0,4.05,.78,1.86,paint);
 cube(root,0,1.27,-.12,2.35,.68,1.62,glass);
 cube(root,0,1.61,-.12,1.72,.09,1.5,paint);
 for(const side of [-1,1]){
  cube(root,side*1.99,.66,-.48,.08,.27,.42,mats.white,false);
  cube(root,side*1.99,.66,.48,.08,.27,.42,mats.red,false);
 }
 const wheels=[];
 for(const xw of [-1.28,1.28])for(const zw of [-.91,.91]){
  const wheel=new THREE.Group();wheel.position.set(xw,.34,zw);root.add(wheel);
  const tire=new THREE.Mesh(new THREE.CylinderGeometry(.39,.39,.24,20),rubber);tire.rotation.z=Math.PI/2;wheel.add(tire);
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(.19,.19,.255,16),alloy);hub.rotation.z=Math.PI/2;wheel.add(hub);
  wheels.push(wheel);
 }
 const body=physicsWorld.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
  .setTranslation(x,.48,z).setLinearDamping(.16).setAngularDamping(2.2)
  .enabledRotations(false,true,false).setCanSleep(false));
 const collider=physicsWorld.createCollider(RAPIER.ColliderDesc.cuboid(1.92,.48,.86)
  .setMass(1120).setFriction(.9).setRestitution(.08),body);
 return {root,body,collider,wheels,steer:0};
}
const playerCar=createDriveableCar(4.8,49);

// Vehicle stays on its locally authored fallback mesh until a verified car asset is bundled.
let driving=false;
function nearestVehicle(){const p=playerCar.body.translation();return Math.hypot(p.x-player.pos.x,p.z-player.pos.z);}
function enterVehicle(){
 driving=true;playerAvatar.visible=false;$('vehicle-hud').style.display='block';toast('Subiste al vehículo. WASD conducir · ESPACIO frenar · E bajar.');
}
function exitVehicle(){
 const p=playerCar.body.translation(),q=playerCar.body.rotation();
 const forward=new THREE.Vector3(1,0,0).applyQuaternion(new THREE.Quaternion(q.x,q.y,q.z,q.w));
 const x=p.x+forward.x*2.8,z=p.z+forward.z*2.8;
 player.pos.set(x,0,z);player.yaw=Math.atan2(-forward.x,-forward.z);
 playerBody.setTranslation({x,y:.92,z},true);playerBody.setLinvel({x:0,y:0,z:0},true);
 playerAvatar.visible=true;driving=false;$('vehicle-hud').style.display='none';toast('Bajaste del vehículo.');
}
function updateVehicle(dt){
 const body=playerCar.body;
 vehicleImpactCooldown=Math.max(0,vehicleImpactCooldown-dt);
 let velocity=body.linvel(),rotation=body.rotation();
 const preImpactSpeed=Math.hypot(velocity.x,velocity.z);
 const q=new THREE.Quaternion(rotation.x,rotation.y,rotation.z,rotation.w);
 const forward=new THREE.Vector3(1,0,0).applyQuaternion(q);
 const speed=Math.hypot(velocity.x,velocity.z);$('vehicle-speed').textContent=Math.round(speed*3.6);
 const throttle=(keys.KeyW?1:0)-(keys.KeyS?1:0);
 const steer=(keys.KeyA?1:0)-(keys.KeyD?1:0);
 const acceleration=throttle>0?27:throttle<0?15:0;
 if(acceleration)body.applyImpulse({x:forward.x*1120*acceleration*dt,y:0,z:forward.z*1120*acceleration*dt},true);
 if(keys.Space){
  const factor=Math.max(0,1-10*dt);
  body.setLinvel({x:velocity.x*factor,y:velocity.y,z:velocity.z*factor},true);
 }
 const steerStrength=Math.min(speed/5,1)*steer*dt*(throttle<0?-1:1)*2.7;
 if(Math.abs(steerStrength)>.0001)body.applyTorqueImpulse({x:0,y:steerStrength*1800,z:0},true);
 const maxSpeed=keys.ShiftLeft||keys.ShiftRight?31:22;
 velocity=body.linvel();const planar=Math.hypot(velocity.x,velocity.z);
 if(planar>maxSpeed){const k=maxSpeed/planar;body.setLinvel({x:velocity.x*k,y:velocity.y,z:velocity.z*k},true);}
 physicsWorld.timestep=Math.max(1/120,Math.min(dt,1/30));
 physicsWorld.step(physicsEvents);
 const postImpactVelocity=body.linvel(),impactLoss=preImpactSpeed-Math.hypot(postImpactVelocity.x,postImpactVelocity.z);
 if(!keys.Space&&preImpactSpeed>12&&impactLoss>8&&vehicleImpactCooldown<=0){playerHealth=Math.max(0,playerHealth-Math.min(35,Math.round(impactLoss*1.4)));vehicleImpactCooldown=1.4;toast('Choque fuerte: el vehículo sufrió un impacto.');updatePlayerHUD();}
 const p=body.translation(),r=body.rotation();
 const yaw=Math.atan2(2*(r.w*r.y+r.x*r.z),1-2*(r.y*r.y+r.z*r.z));
 playerCar.root.position.set(p.x,p.y-.28,p.z);playerCar.root.rotation.y=yaw;
 const v=body.linvel(),signedSpeed=v.x*forward.x+v.z*forward.z;
 for(let i=0;i<playerCar.wheels.length;i++){const wheel=playerCar.wheels[i];wheel.rotation.y=i>=2?steer*.24:0;wheel.children[0].rotation.x+=signedSpeed*dt*2.5;wheel.children[1].rotation.x=wheel.children[0].rotation.x;}
 player.pos.set(p.x,Math.max(0,p.y-.43),p.z);player.yaw=yaw;
 const camOffset=forward.clone().multiplyScalar(-8).add(new THREE.Vector3(0,4.1,0));
 const camTarget=new THREE.Vector3(p.x,p.y+.9,p.z),camDesired=new THREE.Vector3(p.x+camOffset.x,p.y+camOffset.y,p.z+camOffset.z);
 const camDir=camDesired.clone().sub(camTarget),camLen=camDir.length();camDir.normalize();
 camera.position.copy(camDesired);cameraRaycaster.set(camTarget,camDir);
 const camHits=cameraRaycaster.intersectObjects(buildingGroups.filter(b=>b.visible!==false&&b.position.distanceToSquared(camTarget)<1600),true);
 if(camHits.length&&camHits[0].distance<camLen)camera.position.copy(camTarget).addScaledVector(camDir,Math.max(1,camHits[0].distance-.45));
 camera.lookAt(camTarget);
 playerCar.root.visible=true;
}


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
 const p=new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w*.8,12),.8),signMaterial(label,'#303a37'));p.position.set(0,2.7,d/2+.25);g.add(p);return g;
}
heritageLandmark('PALACIO DE LÓPEZ',-42,-34,27,13,12,mats.white,'palace');
heritageLandmark('PANTEÓN NACIONAL',29,-28,18,11,13,heritageMat,'pantheon');
heritageLandmark('EL CABILDO',35,39,22,9,12,terracottaMat);
heritageLandmark('ANTIGUA ESTACIÓN',-36,48,25,8,13,heritageMat);
// Wide Paraguay River horizon and Costanera promenade, lamps, benches and palms.
const river=new THREE.Mesh(new THREE.PlaneGeometry(650,110),riverMat);river.rotation.x=-Math.PI/2;river.position.set(0,-.18,-270);world.add(river);
cube(world,0,.08,-211,650,.22,15,mats.sidewalk,false,true);
for(let x=-300;x<=300;x+=18){
 cube(world,x,.32,-217,3.4,.13,.55,heritageMat,false);
 if(x%36===0){cylinder(world,x,3,-224,.1,.1,5.6,poleMat,8);const lamp=new THREE.Mesh(new THREE.SphereGeometry(.2,12,8),new THREE.MeshBasicMaterial({color:0xffdda0}));lamp.position.set(x,5.9,-224);world.add(lamp);}
}
for(let x=-270;x<=270;x+=45){cube(world,x,.42,-194,3.4,.7,.55,mats.rust);
 const palm=cylinder(world,x+12,3,-224,.22,.28,6,mats.trunk,9);
 for(let a=0;a<6;a++){const leaf=new THREE.Mesh(new THREE.ConeGeometry(.38,3.5,7),mats.leaf);leaf.position.set(x+12+Math.cos(a)*1.2,6,-224+Math.sin(a)*1.2);leaf.rotation.z=Math.cos(a)*.5;leaf.rotation.x=Math.sin(a)*.5;world.add(leaf);}
}
scene.background=new THREE.Color(0x9bb7c4);scene.fog=new THREE.FogExp2(0x9bb7c4,isMobile?.0042:.0031);
sun.color.setHex(0xffd9b0);sun.intensity=isMobile?2.6:3.1;renderer.toneMappingExposure=1.12;
// Mission marker at the central plaza
const marker=new THREE.Group();marker.position.set(15,0,27);world.add(marker);
const ring=new THREE.Mesh(new THREE.TorusGeometry(1.8,.13,10,36),new THREE.MeshStandardMaterial({color:0xffc52e,emissive:0x805000}));
ring.rotation.x=Math.PI/2;ring.position.y=.22;marker.add(ring);
const beam=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,7,8),new THREE.MeshBasicMaterial({color:0xffd04c,transparent:true,opacity:.38}));
beam.position.y=3.5;marker.add(beam);

// Human characters: smooth anatomical forms, procedural textile/skin maps and layered clothing.
function fabricTexture(base,seed=1){
 const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');
 x.fillStyle=base;x.fillRect(0,0,128,128);
 let s=seed;const rand=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296};
 for(let i=0;i<10000;i++){const v=rand();x.fillStyle=v>.5?'#ffffff18':'#00000018';x.fillRect(rand()*128,rand()*128,1+rand()*2,1);}
 for(let i=0;i<512;i+=8){x.fillStyle='#ffffff0a';x.fillRect(0,i,128,1)}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=maxAniso;return t;
}
function cloth(hex,seed){return new THREE.MeshStandardMaterial({map:fabricTexture('#'+hex,seed),roughness:.94})}
function skinMaterial(tone){
 const c=document.createElement('canvas');c.width=512;c.height=512;const x=c.getContext('2d');
 x.fillStyle=tone;x.fillRect(0,0,128,128);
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
 const m=new THREE.Mesh(geo,material);m.position.set(...pos);m.scale.set(...scale);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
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
  const skirt=new THREE.Mesh(new THREE.CylinderGeometry(.22,.42,.62,18),bottom);skirt.position.y=.75;skirt.castShadow=true;root.add(skirt);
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
const npcGroup=new THREE.Group();world.add(npcGroup);const npcActors=[];
function makeNPC(data,x,z,index){
 const type=citizenTypes[index%citizenTypes.length];
 const actor=createPerson({...type,...data});
 actor.position.set(x,0,z);actor.rotation.y=Math.random()*Math.PI*2;
 const npcBody=physicsWorld.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x,1.0,z));
 const npcCollider=physicsWorld.createCollider(RAPIER.ColliderDesc.capsule(.62,.28).setFriction(.1),npcBody);
 actor.userData.physicsBody=npcBody;actor.userData.physicsCollider=npcCollider;
 actor.userData.origin=new THREE.Vector3(x,0,z);
 actor.userData.target=new THREE.Vector3(x+(Math.random()-.5)*8,0,z+(Math.random()-.5)*8);
 actor.userData.speed=.35+Math.random()*.42;
 npcGroup.add(actor);actor.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false}});npcActors.push(actor);return actor;
}
for(let i=0;i<(isMobile?7:12);i++){
 let x,z,tries=0;
 do{x=(Math.random()-.5)*118;z=18+(Math.random()-.5)*118;tries++}
 while(tries<30&&(Math.abs(x%44)<9||Math.abs(z%44)<9||Math.hypot(x,z-52)<11));
 makeNPC({},x,z,i);
}
 // Personajes clave ubicados para que la cadena narrativa sea realmente jugable.
 const placeStoryNPC=(index,x,z)=>{
  const a=npcActors[index];if(!a)return;
  a.position.set(x,0,z);a.userData.origin.set(x,0,z);a.userData.target.set(x+2,0,z+1);
 };
 placeStoryNPC(0,0,-188);   // vendedor de tereré en el paseo ribereño
 placeStoryNPC(1,14,16);    // chipera cerca del centro
 placeStoryNPC(5,-12,18);   // músico de la plaza
 placeStoryNPC(6,18,40);    // artesana en el entorno histórico

// Historical encounters are respectful, clearly labelled artistic reconstructions, not photoreal likeness claims.
const flores=makeNPC({name:'José Asunción Flores',role:'Compositor · creador de la guarania',shirt:'292f36',pants:'24272b',hair:1,hat:false,historic:true,prop:'guitar'},-5,23,5);
const mangore=makeNPC({name:'Agustín Pío Barrios “Mangoré”',role:'Guitarrista y compositor',shirt:'6b4b36',pants:'282b31',hair:2,historic:true,prop:'guitar'},5,23,5);
function namePlate(actor){
 const c=document.createElement('canvas');c.width=512;c.height=96;const ctx=c.getContext('2d');
 ctx.fillStyle=actor.userData.historic?'#6b4b20dd':'#14201ddd';ctx.fillRect(0,0,512,96);
 ctx.fillStyle='#f5e8cb';ctx.font='bold 29px Arial';ctx.textAlign='center';ctx.fillText(actor.userData.name,256,39);
 ctx.fillStyle='#e3bb69';ctx.font='20px Arial';ctx.fillText(actor.userData.role,256,70);
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
 const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));
 s.position.set(0,2.65,0);s.scale.set(3.5,.66,1);actor.add(s);return s;
}
npcActors.forEach(namePlate);
const playerAvatar=createPerson({name:'Protagonista',role:'Jugador',shirt:'273d4b',pants:'292e35',hair:1});
world.add(playerAvatar);

// CC0 realistic human GLBs (textures embedded). Static crowd models are used as
// real human silhouettes while the player prefers a rigged Blender/GLB pack.
const humanAssetLoader = new GLTFLoader();
const HUMAN_ASSETS = {
  casual: './assets/characters/realistic-person.glb',
  woman: './assets/characters/realistic-woman.glb'
};
const humanTemplates = [];
function attachRealHuman(actor, template, animated=false, clips=[]) {
  const label=actor.children.find(o=>o.isSprite)||null;
  for(const child of [...actor.children]) {
    if(child!==label) actor.remove(child);
  }
  const model=cloneSkinned(template);
  model.traverse(o=>{
    if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}
  });
  const bounds=new THREE.Box3().setFromObject(model);
  const height=Math.max(bounds.max.y-bounds.min.y,.001);
  model.scale.setScalar(2.12/height);
  const fitted=new THREE.Box3().setFromObject(model);
  model.position.y-=fitted.min.y;
  model.rotation.y=0;
  actor.add(model);
  actor.userData.realisticModel=true;
  actor.userData.referenceModel=true;
  actor.userData.referenceRoot=model;
  if(label)label.position.y=2.7;
  if(animated && clips.length) {
    actor.userData.mixer=new THREE.AnimationMixer(model);
    const walkClip=clips.find(c=>/walk/i.test(c.name))||clips.find(c=>/run|jog/i.test(c.name))||clips[0];
    const idleClip=clips.find(c=>/idle|stand|breath/i.test(c.name))||walkClip;
    const runClip=clips.find(c=>/run|sprint/i.test(c.name))||walkClip;
    actor.userData.actions={idle:actor.userData.mixer.clipAction(idleClip),walk:actor.userData.mixer.clipAction(walkClip),run:actor.userData.mixer.clipAction(runClip)};
    actor.userData.activeAction=actor.userData.actions.idle;
    actor.userData.activeAction.play();
  }
}
function loadHumanTemplate(url) {
  return new Promise((resolve,reject)=>humanAssetLoader.load(url,g=>resolve(g.scene),undefined,reject));
}
Promise.allSettled([loadHumanTemplate(HUMAN_ASSETS.casual),loadHumanTemplate(HUMAN_ASSETS.woman)]).then(results=>{
  results.forEach((r,i)=>{if(r.status==='fulfilled')humanTemplates[i]=r.value;else console.warn('Modelo humano CC0 no disponible',r.reason)});
  if(!humanTemplates.some(Boolean)) return;
  npcActors.forEach((actor,i)=>{
    const isFemale=['chipera','artesana','vecina'].some(role=>(actor.userData.role||'').toLowerCase().includes(role));
    const template=humanTemplates[isFemale?1:0]||humanTemplates.find(Boolean);
    if(template){attachRealHuman(actor,template);actor.userData.staticPose=true;}
  });
  // Player uses the realistic male asset until the supplied Blender rig pack is exported.
  if(humanTemplates[0]){attachRealHuman(playerAvatar,humanTemplates[0]);playerAvatar.userData.staticPose=true;}
  // Prefer a rigged, animated 1.8 m protagonist when the optional CC0 pack is available.
  humanAssetLoader.load('./assets/characters/player-rigged.glb',gltf=>{
    const clips=gltf.animations||[];
    attachRealHuman(playerAvatar,gltf.scene,true,clips);playerAvatar.userData.staticPose=false;
    // Reuse the same properly rigged pedestrian model for male crowd actors.
    npcActors.forEach(actor=>{
      const role=(actor.userData.role||'').toLowerCase();
      const female=['chipera','artesana','vecina'].some(word=>role.includes(word));
      if(!female){actor.userData.staticPose=false;attachRealHuman(actor,gltf.scene,true,clips);}
      else actor.userData.staticPose=true;
    });
    console.info('Animaciones humanas:',clips.map(c=>c.name));
  },undefined,err=>console.info('Se usa el personaje humano CC0 estático de respaldo:',err));
  $('toast').textContent='Personajes humanos realistas cargados';
  $('toast').classList.add('show');setTimeout(()=>$('toast').classList.remove('show'),2600);
}).catch(err=>console.warn('Se conserva el personaje local:',err));

// Optional Blender reference pack. The browser keeps the procedural citizens as a
// safe fallback until blender/paraguay_reference_pack.glb has actually been exported.
let referenceTemplate=null;
const referenceLoader=new GLTFLoader();
function replaceWithReferenceModel(actor){
 if(!referenceTemplate||actor.userData.referenceModel)return;
 const label=actor.children.find(o=>o.isSprite)||null;
 for(const child of [...actor.children]){
  if(child!==label){actor.remove(child);child.traverse?.(o=>{if(o.geometry)o.geometry.dispose?.()});}
 }
 const model=cloneSkinned(referenceTemplate);
 model.traverse(o=>{
  if(o.isMesh){o.castShadow=true;o.receiveShadow=true;
   if(Array.isArray(o.material))o.material=o.material.map(m=>m.clone());
   else if(o.material)o.material=o.material.clone();
  }
 });
 const bounds=new THREE.Box3().setFromObject(model);
 const size=bounds.getSize(new THREE.Vector3());
 const height=Math.max(size.y,.001);
 model.scale.setScalar(2.18/height);
 const scaledBounds=new THREE.Box3().setFromObject(model);
 model.position.y-=scaledBounds.min.y;
 // Source models commonly face either +Z or -Z; this pack's convention is -Z.
 model.rotation.y=0;
 actor.add(model);
 actor.userData.referenceModel=true;
 actor.userData.referenceRoot=model;
 if(label)label.position.y=2.72;
}
referenceLoader.load('./blender/paraguay_reference_pack.glb',gltf=>{
 referenceTemplate=gltf.scene;
 referenceTemplate.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
 npcActors.forEach(replaceWithReferenceModel);
 replaceWithReferenceModel(playerAvatar);
 $('toast').textContent='Modelo de personaje Blender cargado';
 $('toast').classList.add('show');setTimeout(()=>$('toast').classList.remove('show'),2200);
},undefined,err=>{
 console.info('Pack Blender no disponible; se mantienen los personajes procedurales.',err);
});

let nearbyNPC=null;
function updateNPCs(dt){
 for(const actor of npcActors){
  const p=actor.position,t=actor.userData.target;
  if(actor.userData.staticPose){actor.rotation.y+=Math.sin(clock.elapsedTime*.35+actor.id)*dt*.035;continue;}
  if(actor.userData.historic){actor.userData.walkPhase+=dt*1.2;continue}
  const dx=t.x-p.x,dz=t.z-p.z,dist=Math.hypot(dx,dz);
  let moving=false;
  if(dist<.65||dist>14){actor.userData.target.set(actor.userData.origin.x+(Math.random()-.5)*9,0,actor.userData.origin.z+(Math.random()-.5)*9);}
  else {p.x+=dx/dist*actor.userData.speed*dt;p.z+=dz/dist*actor.userData.speed*dt;actor.rotation.y=Math.atan2(-dx,-dz);moving=true;}
  actor.userData.physicsBody?.setNextKinematicTranslation({x:p.x,y:1.0,z:p.z});
  const phase=actor.userData.walkPhase+=dt*(moving?7:1.5);
  if(actor.userData.mixer){
   const targetAction=actor.userData.actions?.[moving?'walk':'idle']||actor.userData.activeAction;
   if(targetAction&&targetAction!==actor.userData.activeAction){actor.userData.activeAction?.crossFadeTo(targetAction,.22,false);targetAction.reset().play();actor.userData.activeAction=targetAction;}
   if(actor.userData.actions?.idle===actor.userData.actions?.walk)actor.userData.mixer.timeScale=moving?1:.06;else actor.userData.mixer.timeScale=1;
   actor.userData.mixer.update(dt);
  }
  const limbs=actor.userData.limbs;
  if(actor.userData.referenceModel&&!actor.userData.mixer&&actor.userData.referenceRoot){actor.position.y=Math.sin(phase)*.025;actor.userData.referenceRoot.rotation.z=moving?Math.sin(phase)*.022:0;}
  if(!actor.userData.referenceModel){
   limbs.legs[0].rotation.x=moving?Math.sin(phase)*.48:0;limbs.legs[1].rotation.x=moving?-Math.sin(phase)*.48:0;
   limbs.arms[0].rotation.x=moving?-Math.sin(phase)*.35:Math.sin(phase)*.035;
   limbs.arms[1].rotation.x=moving?Math.sin(phase)*.35:-Math.sin(phase)*.035;
  }
 }
 let best=5;nearbyNPC=null;
 for(const actor of npcActors){const d=player.pos.distanceTo(new THREE.Vector3(actor.position.x,1.5,actor.position.z));if(d<best){best=d;nearbyNPC=actor}}
 if(nearbyNPC&&!missionDone && storyStage===0)$('mission').innerHTML='<strong>'+nearbyNPC.userData.name+'</strong><br>'+nearbyNPC.userData.role+' · E para conversar';
}
let storyStage=0;
let playerHealth=100,playerCash=250000,wantedLevel=0,wantedTimer=0,policeOfficer=null,policeHitCooldown=0,respawnTimer=0,hudRefresh=0,missionDone=false,vehicleImpactCooldown=0;
function updatePlayerHUD(){
 $('health').textContent=Math.max(0,Math.round(playerHealth))+'%';
 $('cash').textContent='₲ '+Math.round(playerCash).toLocaleString('es-PY');
 const stars='★'.repeat(wantedLevel)+'☆'.repeat(3-wantedLevel);
 const wantedEl=$('wanted-level');if(wantedEl)wantedEl.textContent=stars;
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
   player.pos.set(0,0,52);playerBody.setTranslation({x:0,y:.92,z:52},true);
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
  policeOfficer.position.copy(player.pos).add(new THREE.Vector3(18,0,14));
  world.add(policeOfficer);
 }
 const dx=player.pos.x-policeOfficer.position.x,dz=player.pos.z-policeOfficer.position.z,dist=Math.hypot(dx,dz);
 if(dist>1.65){
  const step=Math.min(dist-1.55,(2.5+wantedLevel*.45)*dt);
  policeOfficer.position.x+=dx/Math.max(dist,.001)*step;
  policeOfficer.position.z+=dz/Math.max(dist,.001)*step;
  policeOfficer.rotation.y=Math.atan2(-dx,-dz);
  const phase=clock.elapsedTime*8;
  const limbs=policeOfficer.userData.limbs;
  if(limbs){limbs.legs[0].rotation.x=Math.sin(phase)*.5;limbs.legs[1].rotation.x=-Math.sin(phase)*.5;limbs.arms[0].rotation.x=-Math.sin(phase)*.3;limbs.arms[1].rotation.x=Math.sin(phase)*.3;}
 } else if(policeHitCooldown<=0){
  playerHealth=Math.max(0,playerHealth-(7+wantedLevel*2));policeHitCooldown=1.25;
  toast('La policía te alcanzó. Alejate para escapar.');
  updatePlayerHUD();
 }
 policeHitCooldown=Math.max(0,policeHitCooldown-dt);
 wantedTimer-=dt;
 if(wantedTimer<=0){wantedLevel=0;wantedTimer=0;updatePlayerHUD();toast('La búsqueda policial terminó.');}
}

const storyObjectives=[
 'Buscá a la chipera del centro y preguntale por el encargo.',
 'Encontrá a la artesana: conoce las historias de las calles.',
 'Hablá con el músico sobre la guarania y la memoria del barrio.',
 'Llevá el mensaje hasta el vendedor de tereré en la Costanera.',
 'Capítulo completado. Explorá Asunción y conocé a sus habitantes.'
];
function setStoryObjective(){
 missionDone=storyStage>=4;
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
const player={pos:new THREE.Vector3(0,0,52),yaw:0,pitch:0,vel:new THREE.Vector3(),grounded:true};
playerAvatar.position.copy(player.pos);
const playerBody=physicsWorld.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(player.pos.x,.92,player.pos.z));
const playerCollider=physicsWorld.createCollider(RAPIER.ColliderDesc.capsule(.54,.36).setFriction(.0).setRestitution(0),playerBody);

// Local autosave: mission chapter and last safe district position survive reloads.
let saveTimer=0;
function saveGameNow(){
 try{
  const p=driving?playerCar.body.translation():player.pos;
  localStorage.setItem('pcls-save',JSON.stringify({v:1,storyStage,playerCash,playerHealth,x:p.x,y:0,z:p.z,updated:Date.now()}));
 }catch(error){console.info('Guardado local no disponible en este navegador.',error);}
}
try{
 const saved=JSON.parse(localStorage.getItem('pcls-save')||'null');
 if(saved?.v===1){
  storyStage=THREE.MathUtils.clamp(Number(saved.storyStage)||0,0,4);
  playerCash=THREE.MathUtils.clamp(Number(saved.playerCash)||250000,0,999999999);
  playerHealth=THREE.MathUtils.clamp(Number(saved.playerHealth)||100,1,100);
  if(Number.isFinite(saved.x)&&Number.isFinite(saved.z)){
   player.pos.set(THREE.MathUtils.clamp(saved.x,-290,290),0,THREE.MathUtils.clamp(saved.z,-290,290));
   playerBody.setTranslation({x:player.pos.x,y:.92,z:player.pos.z},true);
   playerAvatar.position.copy(player.pos);
  }
  setStoryObjective();updatePlayerHUD();
 }
}catch(error){console.info('No se pudo recuperar la partida guardada.',error);}
addEventListener('pagehide',saveGameNow);

const characterController=physicsWorld.createCharacterController(.08);
characterController.setSlideEnabled(true);
characterController.setMaxSlopeClimbAngle(Math.PI/4);
characterController.setMinSlopeSlideAngle(Math.PI/3);
characterController.setApplyImpulsesToDynamicBodies(true);
characterController.enableAutostep(.35,.2,true);
characterController.enableSnapToGround(.18);
camera.position.set(0,3.6,60);camera.lookAt(0,1.4,52);
const keys={};let locked=false;player.climbing=false;player.punchTimer=0;
addEventListener('keydown',e=>{if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();keys[e.code]=true;if(e.code==='KeyE')interact();if(e.code==='KeyF')punch()});
document.querySelectorAll('#touch-controls [data-code]').forEach(button=>{
 const code=button.dataset.code;
 const release=()=>{keys[code]=false;button.classList.remove('pressed')};
 button.addEventListener('pointerdown',e=>{e.preventDefault();keys[code]=true;button.classList.add('pressed');button.setPointerCapture?.(e.pointerId)});
 ['pointerup','pointercancel','lostpointercapture'].forEach(name=>button.addEventListener(name,release));
});
document.querySelectorAll('#touch-controls [data-action]').forEach(button=>{
 button.addEventListener('pointerdown',e=>{e.preventDefault();if(button.dataset.action==='interact')interact();else punch();});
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
document.addEventListener('pointerlockchange',()=>locked=document.pointerLockElement===renderer.domElement);
document.addEventListener('mousemove',e=>{if(locked){player.yaw-=e.movementX*.0022;player.pitch=THREE.MathUtils.clamp(player.pitch-e.movementY*.002,-1.35,1.35)}});
function toast(t){$('toast').textContent=t;$('toast').classList.add('show');setTimeout(()=>$('toast').classList.remove('show'),2500)}
function interact(){
 if(driving){exitVehicle();return;}
 if(nearestVehicle()<6.2){enterVehicle();return;}
 talkToNPC();
}
function punch(){player.punchTimer=.32;const hit=npcActors.map(a=>({a,d:Math.hypot(a.position.x-player.pos.x,a.position.z-player.pos.z)})).filter(x=>x.d<2.7).sort((a,b)=>a.d-b.d)[0];if(hit){const dx=hit.a.position.x-player.pos.x,dz=hit.a.position.z-player.pos.z,len=Math.max(.001,Math.hypot(dx,dz));hit.a.position.x+=dx/len*2.2;hit.a.position.z+=dz/len*2.2;raiseWanted(Math.min(3,wantedLevel+1));toast('Golpe: '+hit.a.userData.name+' retrocede. La policía fue alertada.')}else if(policeOfficer&&Math.hypot(policeOfficer.position.x-player.pos.x,policeOfficer.position.z-player.pos.z)<2.7){wantedTimer=48;toast('Golpeaste a un agente. La búsqueda continúa.')}else toast('Puñetazo al aire.')}
function nearestClimbable(){let best=null,bestD=2.25;for(const b of buildingGroups){const box=new THREE.Box3().setFromObject(b);const x=THREE.MathUtils.clamp(player.pos.x,box.min.x,box.max.x),z=THREE.MathUtils.clamp(player.pos.z,box.min.z,box.max.z),d=Math.hypot(player.pos.x-x,player.pos.z-z);if(d<bestD&&player.pos.y<box.max.y+.2){best={box,d};bestD=d}}return best}
$('play').onclick=()=>{$('start').style.display='none';if(!isMobile)renderer.domElement.requestPointerLock();toast('Distrito Centro cargado. ¡Bienvenido!')};

const clock=new THREE.Clock();let frames=0,last=performance.now();

// Slow daylight cycle: warm Paraguayan afternoon gradually transitions to evening.
let dayClock=.33;
const skyDay=new THREE.Color(0xa8c0c8),skyDusk=new THREE.Color(0x8b7180),skyNight=new THREE.Color(0x101b2c),skyScratch=new THREE.Color();
const hemi=scene.children.find(o=>o.isHemisphereLight);
function updateEnvironment(dt){
 dayClock=(dayClock+dt/540)%1;
 const sunAngle=dayClock*Math.PI*2-Math.PI/2;
 const daylight=THREE.MathUtils.clamp((Math.sin(sunAngle)+.12)/.72,0,1);
 const dusk=1-Math.min(1,Math.abs(daylight-.45)*2.2);
 const sky=skyScratch.copy(skyNight).lerp(skyDusk,dusk*.55).lerp(skyDay,daylight);
 scene.background.copy(sky);scene.fog.color.copy(sky);
 sun.position.set(Math.cos(sunAngle)*120,Math.max(8,Math.sin(sunAngle)*150),70);
 sun.intensity=.18+daylight*3.0;
 hemi.intensity=.38+daylight*1.45;
 scene.environmentIntensity=.18+daylight*.82;
 if(scene.fog)scene.fog.density=isMobile?.0024:.0017;
 renderer.toneMappingExposure=.78+daylight*.34;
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
}

function update(dt){
 saveTimer+=dt;if(saveTimer>=8){saveTimer=0;saveGameNow();}
 updateEnvironment(dt);updateTraffic(dt);
 hudRefresh+=dt;if(hudRefresh>.2){hudRefresh=0;updatePlayerHUD();}
 if(driving){updateVehicle(dt);updateNPCs(dt);updatePolice(dt);drawMinimap(dt);return;}
 const f=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw));
 const r=new THREE.Vector3(Math.cos(player.yaw),0,-Math.sin(player.yaw));
 const move=new THREE.Vector3();
 if(keys.KeyW)move.add(f);if(keys.KeyS)move.sub(f);if(keys.KeyD)move.add(r);if(keys.KeyA)move.sub(r);
 if(move.lengthSq())move.normalize();
 const wall=keys.KeyC?nearestClimbable():null;player.climbing=!!wall;
 if(player.climbing){
  player.vel.y=0;player.grounded=false;
  player.pos.y=THREE.MathUtils.clamp(player.pos.y+((keys.KeyW?1:0)-(keys.KeyS?1:0))*3.2*dt,0,wall.box.max.y+.3);
  player.pos.addScaledVector(r,((keys.KeyD?1:0)-(keys.KeyA?1:0))*3.2*dt);
 } else {
  const speed=(keys.ShiftLeft||keys.ShiftRight?7.2:4.1);
  const desired=move.clone().multiplyScalar(speed*dt);
  if(keys.Space&&player.grounded){player.vel.y=5.2;player.grounded=false}
  player.vel.y=Math.max(-22,player.vel.y-19*dt);
  desired.y=player.vel.y*dt;
  characterController.computeColliderMovement(playerCollider,{x:desired.x,y:desired.y,z:desired.z});
  const corrected=characterController.computedMovement();
  const current=playerBody.translation();
  const next={x:THREE.MathUtils.clamp(current.x+corrected.x,-300,300),y:Math.max(.92,current.y+corrected.y),z:THREE.MathUtils.clamp(current.z+corrected.z,-300,300)};
  playerBody.setNextKinematicTranslation(next);
  physicsWorld.timestep=Math.max(1/120,Math.min(dt,1/30));
  physicsWorld.step(physicsEvents);
  const actual=playerBody.translation();player.pos.set(actual.x,Math.max(0,actual.y-.92),actual.z);
  player.grounded=characterController.computedGrounded();
  if(player.grounded&&player.vel.y<0)player.vel.y=0;
 }
 if(player.climbing){playerBody.setNextKinematicTranslation({x:player.pos.x,y:player.pos.y+.92,z:player.pos.z});physicsWorld.timestep=Math.max(1/120,Math.min(dt,1/30));physicsWorld.step(physicsEvents);}
 playerAvatar.position.copy(player.pos);playerAvatar.rotation.y=player.yaw;
 const running=move.lengthSq()>0,phase=clock.elapsedTime*(keys.ShiftLeft||keys.ShiftRight?12:8);
 const limbs=playerAvatar.userData.limbs;if(playerAvatar.userData.mixer){const moving=move.lengthSq()>0,fast=keys.ShiftLeft||keys.ShiftRight;const actionKey=!moving?'idle':(fast?'run':'walk');const targetAction=playerAvatar.userData.actions?.[actionKey]||playerAvatar.userData.activeAction;if(targetAction&&targetAction!==playerAvatar.userData.activeAction){playerAvatar.userData.activeAction?.crossFadeTo(targetAction,.18,false);targetAction.reset().play();playerAvatar.userData.activeAction=targetAction;}if(playerAvatar.userData.actions?.idle===playerAvatar.userData.actions?.walk)playerAvatar.userData.mixer.timeScale=moving?(fast?1.12:1):.06;else playerAvatar.userData.mixer.timeScale=fast?1.12:1;playerAvatar.userData.mixer.update(dt);}if(!playerAvatar.userData.referenceModel&&limbs){limbs.legs[0].rotation.x=player.climbing?-.25:(running?Math.sin(phase)*.58:0);limbs.legs[1].rotation.x=player.climbing ? .25 :(running?-Math.sin(phase)*.58:0);limbs.arms[0].rotation.x=player.punchTimer>0?-1.65:(player.climbing?-1.15:(running?-Math.sin(phase)*.42:0));limbs.arms[1].rotation.x=player.climbing?-1.15:(running?Math.sin(phase)*.42:0);}player.punchTimer=Math.max(0,player.punchTimer-dt);
 const camOffset=new THREE.Vector3(Math.sin(player.yaw)*6.4,player.climbing?2.7:3.0+player.pitch*1.8,Math.cos(player.yaw)*6.4);
 const camTarget=player.pos.clone().add(new THREE.Vector3(0,1.45,0)),camDesired=player.pos.clone().add(camOffset);
 const camDir=camDesired.clone().sub(camTarget),camLen=camDir.length();camDir.normalize();
 camera.position.copy(camDesired);cameraRaycaster.set(camTarget,camDir);
 const camHits=cameraRaycaster.intersectObjects(buildingGroups.filter(b=>b.visible!==false),true);
 if(camHits.length&&camHits[0].distance<camLen)camera.position.copy(camTarget).addScaledVector(camDir,Math.max(1,camHits[0].distance-.4));
 camera.lookAt(camTarget);
 updateNPCs(dt);updatePolice(dt);
 drawMinimap(dt);
 marker.rotation.y+=dt*.7;ring.material.emissiveIntensity=1+Math.sin(clock.elapsedTime*3)*.5;
 if(!nearbyNPC&&player.pos.distanceTo(marker.position)<6&&!missionDone)$('mission').innerHTML='<strong>INTERACTUAR</strong><br>Presioná E para revisar el punto.';
}
function animate(){
 requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05);update(dt);
 frames++;const now=performance.now();if(now-last>1000){
 const currentFps=Math.round(frames*1000/(now-last));$('fps').textContent=currentFps;
 const cap=Math.min(devicePixelRatio,isMobile?1.0:1.5);
 if(currentFps<40)adaptivePixelRatio=Math.max(.65,adaptivePixelRatio-.15);
 else if(currentFps>58)adaptivePixelRatio=Math.min(cap,adaptivePixelRatio+.04);
 if(Math.abs(renderer.getPixelRatio()-adaptivePixelRatio)>.03){renderer.setPixelRatio(adaptivePixelRatio);renderer.setSize(innerWidth,innerHeight,false);}
 frames=0;last=now;
}
 renderer.render(scene,camera);
}
animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,isMobile?1.0:1.5))});
