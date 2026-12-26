import {golden,air} from './light.mjs'
import * as T from '../vendor/three.module.min.js'
import {hole,ground,yardsToGreen,isFringe,surface} from '../course.mjs'
import {alpineTrees} from './collisions.mjs'
import {loadAlpineTree,pineNames} from './trees.mjs'
const file=key=>new URL(key,import.meta.url).href
let pines,ridge,paints,relief,distant
const {sin,cos,PI,abs,max,min}=Math
export async function loadTurf(){
  const loader=new T.TextureLoader()
  ;[paints,relief]=await Promise.all(['grass','relief'].map(key=>loader.loadAsync(file('assets/'+key+'.webp'))))
}
export async function loadLandscape(){
  const loader=new T.TextureLoader()
  const texture=(key,format='webp')=>loader.loadAsync(file('assets/'+key+'.'+format))
  ;[pines,ridge,distant]=await Promise.all([
    Promise.all(pineNames.map(n=>loadAlpineTree(T,n,{far:true}))),texture('ridge'),Promise.all([0,1,2].map(i=>texture('pine-'+i,'png'))),loadTurf()])
  ridge.colorSpace=T.SRGBColorSpace
  ridge.wrapS=T.MirroredRepeatWrapping
  for(const pine of pines)for(const child of pine.children){
    child.material=new T.MeshLambertMaterial({vertexColors:true})
    child.material.onBeforeCompile=shader=>{
      air(shader,'forest')
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        if(uGold>.5){
          float needles=smoothstep(.15,2.2,vValley.y);
          vec3 light=reflectedLight.directDiffuse;
          vec3 cool=reflectedLight.indirectDiffuse*vec3(.82,1.08,1.17);
          outgoingLight=cool+light*mix(.63,.92,needles);
          outgoingLight+=vec3(.19,.16,.048)*smoothstep(.18,.48,light.g)*needles;
        }
        #include <opaque_fragment>
      `)
    }
  }
}
function layers(texture,color){
  const sheet=document.createElement('canvas')
  sheet.width=256;sheet.height=2048
  const ctx=sheet.getContext('2d')
  ctx.drawImage(texture.image,0,0)
  const px=ctx.getImageData(0,0,256,2048)
  const t=new T.DataArrayTexture(new Uint8Array(px.data.buffer),256,256,8)
  if(color)t.colorSpace=T.SRGBColorSpace
  t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter
  t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true
  return t
}
export function turfMaps(){
 const W=hole.maskWidth,H=hole.maskHeight
 const weights=[new Uint8Array(W*H*4),new Uint8Array(W*H*4)]
 const classes=['tee','fairway','firstCut','rough','tallRough','fringe','green','sand']
 for(let r=0;r<H;r++)for(let c=0;c<W;c++){
   let x=((c+.5)/W-.5)*hole.width,z=((r+.5)/H-.5)*hole.length
   let lie=surface(hole,x,z)
   if((lie==='fairway'||lie==='firstCut')&&Math.abs(z-hole.cup[1])<2.8&&isFringe(lie,yardsToGreen(hole,x,z)))lie='fringe'
   let index=classes.indexOf(lie)
   if(index<0)index=4
   weights[index>>2][((H-1-r)*W+c)*4+index%4]=255
 }
 function mask(data){
   // Filter only the visual layer edges. Physics keeps the original lie grid.
   const tmp=new Uint8Array(data.length),smooth=new Uint8Array(data.length)
   for(let j=0;j<H;j++)for(let x=0;x<W;x++)for(let c=0;c<4;c++){
     const p=(j*W+x)*4+c
     tmp[p]=Math.round((data[p]*2+data[x?p-4:p]+data[x<W-1?p+4:p])/4)
   }
   for(let p=0;p<data.length;p++){
     smooth[p]=Math.round((tmp[p]*2+tmp[p>=W*4?p-W*4:p]+tmp[p<data.length-W*4?p+W*4:p])/4)
   }
   const t=new T.DataTexture(smooth,W,H)
   t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true
   return t
 }
 return [mask(weights[0]),mask(weights[1]),layers(paints,true),layers(relief,false)]
}
// Both rendering and collision use each model's root, scale and rotation.
export function forest(parent){
 const trunks=new T.Group(),crown=new T.Group(),refs=[],bins=new Map()
 parent.add(trunks,crown)
 const collisionTrees=alpineTrees(hole,pines)
 collisionTrees.forEach(({x,y,z,sz,kind,spin,index})=>{
   const key=kind+':'+Math.floor(z/6)+':'+Math.sign(x)
   if(!bins.has(key))bins.set(key,[])
   bins.get(key).push({x,y,z,sz,kind,spin,index})
 })
 for(const batch of bins.values()){
   const model=pines[batch[0].kind]
   for(let part=0;part<2;part++){
     const child=model.getObjectByName(part?'Canopy':'Trunk')
     const obj=new T.InstancedMesh(child.geometry,child.material,batch.length)
     obj.castShadow=obj.receiveShadow=true
     const tr=new T.Object3D()
     batch.forEach(({x,y,z,spin,sz,index},j)=>{
       tr.position.set(x,y,z);tr.rotation.y=spin;tr.scale.setScalar(sz);tr.updateMatrix()
       obj.setMatrixAt(j,tr.matrix)
       obj.setColorAt(j,new T.Color().setScalar(.83+.28*(.5+.5*cos(index*19))))
       refs[index]??=[]
       refs[index][part]={obj,j,matrix:tr.matrix.clone()}
     })
     obj.computeBoundingSphere()
     ;(part?crown:trunks).add(obj)
   }
 }
 const hiddenTrunks=refs.map(()=>false),hiddenCrowns=refs.map(()=>false)
 const zero=new T.Matrix4().makeScale(0,0,0)
 function hide(index,trunk,canopy){
   for(let p=0;p<2;p++){
     const h=p?hiddenCrowns:hiddenTrunks,want=p?canopy:trunk
     if(h[index]===want)continue
     h[index]=want
     const {obj,j,matrix}=refs[index][p]
     obj.setMatrixAt(j,want?zero:matrix);obj.instanceMatrix.needsUpdate=true
   }
 }
 return {trunks,bands:[crown],hiddenTrunks,hiddenCrowns,collisionTrees,visibility:hide,
   // Instanced batches use static bounds. The renderer culls them automatically.
   update(){}
 }
}
export function surroundings(scene,groundMaterial){
 // A 4 mph wind completes a drift cycle in 30 seconds. Scale the
 // rate, keeping the displacement bounded above the painted ridgeline.
 const travel=new T.Vector2(...hole.wind)
 const cyclesPerSecond=travel.length()/30
 travel.setLength(.27)
 const phase={value:0}
 const sky=new T.Mesh(new T.SphereGeometry(104,56,32),new T.ShaderMaterial({
   side:T.BackSide,depthWrite:false,toneMapped:false,
   uniforms:{art:{value:ridge},uGold:golden,windTravel:{value:travel},phase},
   vertexShader:`varying vec3 dir;varying vec2 drift;uniform vec2 windTravel;
   void main(){
     dir=position;
     vec3 ray=normalize(position);
     float horizontal=max(length(ray.xz),.01);
     vec2 forward=ray.xz/horizontal;
     // Project horizontal wind onto the panorama's azimuth and elevation.
     float across=dot(windTravel,vec2(-forward.y,forward.x));
     float along=dot(windTravel,forward);
     drift=vec2(.6366197724*across*ray.y/horizontal,-2.26*along*ray.y*ray.y);
     gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
   }`,
   fragmentShader:`varying vec3 dir;varying vec2 drift;
   uniform sampler2D art;uniform float uGold;uniform float phase;
   void main(){
     vec3 n=normalize(dir);
     float u=.52+atan(n.x,-n.z)*.6366197724;
     float v=.076+asin(clamp(n.y,-1.,1.))*2.26;
     // Clouds and mountains share the ridge texture. Follow the mirrored skyline
     // and ease in motion only above the peaks, fading out near the zenith.
     float acrossRidge=1.-abs(mod(u,2.)-1.);
     float crest=.58-.29*smoothstep(-.10,.65,acrossRidge);
     float mask=smoothstep(crest,crest+.16,v)*(1.-smoothstep(.88,1.12,v));
     vec2 uv=vec2(u,clamp(v,.004,.996));
     vec2 flow=drift*mask;
     // Crossfade two passes over the same art so the drift never snaps back.
     vec3 col=texture2D(art,uv-flow*phase).rgb;
     if(mask>0. && phase>0.){
       vec3 next=texture2D(art,uv+flow*(1.-phase)).rgb;
       col=mix(col,next,smoothstep(0.,1.,phase));
     }
     col=mix(col,vec3(.48,.62,.66),smoothstep(.85,1.42,v));
     if(uGold>.5){
       float ridgeLine=1.-smoothstep(.075,.265,n.y);
       float glint=max(0.,dot(n,vec3(.678,.335,-.657)));
       float luma=dot(col,vec3(.22,.69,.09));
       col=mix(col,vec3(luma)*vec3(.78,.96,1.08),.23*ridgeLine);
       col=mix(col,vec3(.51,.625,.64),.16*ridgeLine);
       col+=vec3(.32,.21,.074)*pow(glint,7.)*(.25+smoothstep(.19,.64,luma));
       col+=vec3(.075,.051,.015)*smoothstep(.34,.79,luma);
       col=mix(col,vec3(.49,.65,.71),smoothstep(.4,.92,n.y));
     }
     gl_FragColor=vec4(col,1.);
     #include <colorspace_fragment>
   }`
 }))
 const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
 let lastPaint
 sky.onBeforeRender=()=>{
   const now=performance.now()
   // Skip time spent in the bag or a background tab.
   const elapsed=Math.min(now-(lastPaint??now),250)
   lastPaint=now
   if(!reducedMotion.matches)phase.value=(phase.value+elapsed*cyclesPerSecond/1000)%1
 }
 sky.frustumCulled=false;sky.renderOrder=-100;scene.add(sky)
 // Continuous foothills beyond the existing out-of-bounds line.
 const W=hole.width*.5,L=hole.length*.5
 function hill(x,z){
   const d=Math.hypot(max(0,abs(x)-W),max(0,abs(z)-L))
   const profile=.51+.28*sin(x*.36+z*.22)+.24*cos(z*.83-x*.31)+.17*sin(x*1.24+z*.51)
   const base=ground(hole,x,z)
   const rimX=max(-W,min(W,x)),rimZ=max(-L,min(L,z))
   const pitch=d>0?(base-ground(hole,rimX-.08*(x-rimX)/d,rimZ-.08*(z-rimZ)/d))/.08:0
   const blend=Math.min(1,d*.72)
   return base+pitch*d*(1-blend)**2+blend*(Math.min(1,d*.22)*profile+.024*d)
 }
 // Stitch the forest floor to each border vertex, including its lie weights.
 const verts=[],uv=[],ids=[]
 for(const [axis,s,extent,len] of [[0,1,W,L],[0,-1,W,L],[1,1,L,W],[1,-1,L,W]]){
   const n=(axis?hole.elevationWidth:hole.elevationHeight)-1,base=verts.length/3
   for(let row=0;row<=65;row++)for(let j=0;j<=n;j++){
     const d=.095*row+.008*row*row,p=(2*j/n-1)*(len+d)
     const x=axis?p:s*(extent+d),z=axis?s*(extent+d):p
     verts.push(x,hill(x,z),z)
     uv.push(x/(2*W)+.5,.5-z/(2*L))
     const id=base+row*(n+1)+j
     if(row&&j){
       if((axis?-s:s)>0)ids.push(id,id-1,id-n-2,id,id-n-2,id-n-1)
       else ids.push(id,id-n-2,id-1,id,id-n-1,id-n-2)
     }
   }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(ids);g.computeVertexNormals()
 const apron=new T.Mesh(g,groundMaterial)
 apron.receiveShadow=true
 scene.add(apron)
 let seed=96453
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 // Camera-facing studies rendered from the three actual pine meshes.
 const batches=[[],[],[]]
 for(let i=0;i<8900;i++){
   const x=(rand()-.5)*(2*W+64),z=(rand()-.5)*(2*L+58)
   const d=Math.hypot(max(0,abs(x)-W),max(0,abs(z)-L))
   if(d<.36+1.26*(.5+.5*sin(x*1.2+z*.93))||d>26+2.4*sin(z*.58+x*.47))continue
   const kind=rand()<.55?0:rand()<.52?1:2
   const h=(kind===2?.76:1)*(.87+rand()**1.15*1.52)
   batches[kind].push({x,y:hill(x,z)+h*.46,z,h})
 }
 for(const [i,arr] of batches.entries()){
   // The vertical tree cards have no area from overhead. Give the top-down
   // camera three tiers of uneven, shaded boughs for each distant tree.
   const verts=[],cols=[]
   for(let k=0;k<3;k++){
     const r=[.31,.245,.17][k]
     for(let j=0;j<12;j++){
       const a=j*PI/6+k*.77,b=a+PI/6
       const R=j%2?r:r*.75,S=j%2?r*.75:r
       const y=-.26+k*.235
       verts.push(0,y+.39,0,cos(b)*S,y,sin(b)*S,cos(a)*R,y,sin(a)*R)
       const tone=.65+.36*cos(a+.8)+k*.1
       for(const h of [1.32,.71,.86])cols.push(...new T.Color('#385339').multiplyScalar(tone*h).toArray())
     }
   }
   const crownG=new T.BufferGeometry()
   crownG.setAttribute('position',new T.Float32BufferAttribute(verts,3))
   crownG.setAttribute('color',new T.Float32BufferAttribute(cols,3))
   const crowns=new T.InstancedMesh(crownG,new T.MeshBasicMaterial({vertexColors:true}),arr.length)
   crowns.layers.set(3)
   scene.add(crowns)
   const map=distant[i];map.colorSpace=T.SRGBColorSpace
   const mat=new T.MeshBasicMaterial({map,alphaTest:.35,side:T.DoubleSide})
   mat.onBeforeCompile=shader=>{
     air(shader,"forest")
     shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
       vec4 mvPosition=modelViewMatrix*instanceMatrix[3];
       float scaleX=instanceMatrix[0].x;
       float scaleY=instanceMatrix[1].y;
       vec3 along=vec3(0.,scaleY,0.);
       mvPosition.xyz+=vec3(position.x*scaleX,0.,0.)+mat3(viewMatrix)*along*position.y;
       gl_Position=projectionMatrix*mvPosition;
     `)
   }
   const set=new T.InstancedMesh(new T.PlaneGeometry(1,1),mat,arr.length)
   const tr=new T.Object3D()
   arr.forEach(({x,y,z,h},j)=>{
     tr.position.set(x,y,z);tr.scale.set(h*(.65+.21*rand()),h,1);tr.updateMatrix()
     crowns.setMatrixAt(j,tr.matrix)
     crowns.setColorAt(j,new T.Color().setScalar(.66+.52*(.5+.5*sin(43*j))))
     set.setMatrixAt(j,tr.matrix);set.setColorAt(j,new T.Color().setScalar(.83+rand()*.45))
   })
   set.frustumCulled=false;scene.add(set)
 }
}
