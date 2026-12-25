import * as T from '/golf/v1/vendor/three.module.min.js'
import {modes, landscape, fade, random, concrete} from './textures.mjs'
import {collection} from './interests.mjs'
import * as M from './models.mjs'
const {box,group,plane,paint,flat,shadow,dark}=M
const $=id=>document.getElementById(id),canvas=$('scene')
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const PI=Math.PI,rand=random(),clamp=T.MathUtils.clamp
const say=value=>{$('status').textContent=value}
const gl=canvas.getContext('webgl2',{antialias:true,alpha:false})
if(!gl){canvas.hidden=true;$('status').className='';say('Enable WebGL 2 to visit the desk.')}
else startDesk()

function startDesk(){
const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
renderer.shadowMap.autoUpdate=false
const room=new T.Scene(), eye=new T.PerspectiveCamera(38,1,.05,80)
const study=new T.Scene(), lens=new T.PerspectiveCamera(34,1,.02,50)
const hemi=new T.HemisphereLight(0xffefd6,0xc48d68,1.52)
const sun=new T.DirectionalLight(0xffe4b4,2)
sun.position.set(-4.5,5.1,-6.8);sun.castShadow=true
const texSize=innerWidth<620?1024:2048
sun.shadow.mapSize.set(texSize,texSize)
Object.assign(sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:.3,far:23})
sun.shadow.bias=-.00028;sun.shadow.normalBias=.009;sun.shadow.radius=3
const bulb=new T.PointLight(0xffa24c,3,5.5,1.6)
const fill=new T.DirectionalLight(0xffe8c5,.72);fill.position.set(3,4,6)
room.add(hemi,sun,fill,bulb)
const stone=concrete()
const concreteMat=paint(0xf6f4f0,{map:stone,bumpMap:stone,bumpScale:.021,roughness:.95})
const reveal=paint(0x989790,{map:stone,roughness:.92})
const joint=0x414341,aluminium=0x222426
const floorY=M.floorY
const desktop=group(room)
const setLegs=M.table(room,desktop)
for(let j=-4;j<=4;j++)for(let k=0;k<4;k++)
  box(room,reveal,j*3.6,floorY-.115,-2.1+k*3.6,3.586,.23,3.586)
box(room,joint,0,floorY-.2,0,35,.18,23)
// Deep window reveal in a poured concrete wall, with visible formwork ties.
function slab(x,y,w,h,front=-2.86){
  box(room,concreteMat,x,y,front-.46,w-.013,h-.013,.92,.009)
  for(const i of [-1,1])for(const j of [-1,1]){
    const a=x+i*(w*.5-.36),b=y+j*(h*.5-.375)
    M.cyl(room,0x686965,a,b,front,.052,.009,.052,16).rotation.x=PI/2
    M.cyl(room,0x484947,a,b+.006,front+.005,.033,.004,.033,16).rotation.x=PI/2
  }
}
for(const side of [-1,1]){
  box(room,reveal,side*7.12,4,0,.66,22,16)
  box(room,joint,side*5.25,4.6,-3.5,4,22,.44)
  for(let row=-2;row<=5;row++){
    const y=.32+(row+.5)*3.01
    slab(side*4.66,y,2.18,3.01)
    slab(side*6.84,y,2.18,3.01)
  }
  // Structural fins
  box(room,concreteMat,side*5.86,4,-2.51,.54,20,.8,.018)
  for(let i=0;i<9;i++)box(room,reveal,side*6.75,4,-1.85+i*.358,.37,20,.148,.013)
  box(room,aluminium,side*3.507,2.085,-3.58,.09,3.98,.21)
}
for(let k=-2;k<4;k++){
  if(k===0)continue
  for(const side of [-1,1])slab(side*1.79,(k<0?.32:1.29)+(k+.5)*3.01,3.58,3.01)
}
box(room,concreteMat,0,.234,-3.055,7.22,.205,1.455,.021)
box(room,aluminium,0,.342,-3.551,7.12,.094,.2)
box(room,aluminium,0,4.255,-3.551,7.12,.094,.2)
box(room,reveal,0,4.372,-2.86,13.41,.28,1.89,.016)
for(const x of [-2.228,2.228])box(room,aluminium,x,2.298,-3.608,.046,3.93,.09)
// The clock on the lintel uses the visitor's local time.
const clock=group(room,.28,5.86,-2.51)
for(const [radius,z,tint] of [[.606,0,dark],[.555,.052,0xffebc4]]){
  M.cyl(clock,tint,0,0,z,radius,.08,radius,60).rotation.x=PI/2
}
for(let i=0;i<12;i++){
  const tick=group(clock);tick.rotation.z=i*PI/6
  box(tick,dark,0,.462,.096,.018,.074,.008)
}
const hr=group(clock),min=group(clock)
box(hr,dark,0,.128,.11,.041,.316,.021)
box(min,dark,0,.185,.13,.023,.432,.02)
M.ball(clock,0xa24c20,0,0,.158,.046)
function clockTime(){
  const date=new Date()
  hr.rotation.z=-(date.getHours()+date.getMinutes()/60)*PI/6
  min.rotation.z=-date.getMinutes()*PI/30
}
clockTime()
// Use the window and wall clock for the two scene controls.
const windowPane=plane(room,new T.MeshBasicMaterial({visible:false}),0,2.29,-3.55,6.96,3.86)
const skies=[]
const outside=plane(room,flat(0xffffff),0,.205,-6.8,26,11.5)
room.background=new T.Color(0x97826c)
const rainCount=480,rainPos=new Float32Array(rainCount*6)
const rainGeo=new T.BufferGeometry()
for(let i=0;i<rainCount;i++){
  const a=i*6
  rainPos[a]=rand()*10-5;rainPos[a+1]=rand()*6;rainPos[a+2]=-3.85-rand()*2.6
  rainPos[a+3]=rainPos[a]-.021;rainPos[a+4]=rainPos[a+1]-.14;rainPos[a+5]=rainPos[a+2]
}
rainGeo.setAttribute('position',new T.BufferAttribute(rainPos,3))
const rain=new T.LineSegments(rainGeo,new T.LineBasicMaterial({color:0xd6f1ff,opacity:.49,transparent:true}))
rain.frustumCulled=false;room.add(rain)
const samples={
  camera:{label:'Film camera',weights:[0,.94,0,.72]},
  photos:{label:'Riverfront and apartment building prints',weights:[0,.7,0,.92]},
  cup:{label:'Coffee',weights:[1,.85,.93,0]},
  golf:{label:'Titleist Pro V1',weights:[0,.61,.94,0]},
  vinyl:{label:'Record',weights:[0,0,.86,0]},
}
// Only approved object keys can be instantiated. This prototype has no data connection.
const objects=[],hits=[]
function place(type,label,x,y,z,angle,w,d,entry=samples[type]){
  // Only locally defined builders can add objects.
  const root=group(type==='chair'?room:desktop,x,y,z), model=group(root)
  const detail=(entry?.build ?? M[type])(model)
  if(w)shadow(root,0,.04,w,d)
  root.rotation.y=angle
  const item={type,label,root,model,entry,detail,x,z,angle}
  const btn=document.createElement('button')
  btn.ariaLabel=label
  $('objects').append(btn);item.btn=btn
  btn.addEventListener('click',()=>select(item))
  btn.addEventListener('focus',()=>say(btn.ariaLabel))
  model.traverse(o=>{if(o.isMesh){o.userData.item=objects.length;hits.push(o)}})
  objects.push(item);return item
}
const chair=place('chair','Herman Miller Aeron',-1.48,floorY,2.62,-.51,4.5,3.9)
const control=place('controller','Adjust desk height',2.924,-.278,1.837,0,0,0)
let standing=true,drop=0,targetDrop=0,liftStart=0,priorDrop=0
control.detail(true)
function height(){
  priorDrop=drop;liftStart=performance.now()
  standing=!standing
  targetDrop=standing?0:1.7
  control.detail(standing)
  control.btn.ariaLabel=standing?'Lower desk':'Raise desk'
  say(standing?'Standing · 108 cm':'Seated · 74 cm')
  invalidate()
}
function lift(now){
  const t=reduced?1:T.MathUtils.smoothstep(now-liftStart,0,940)
  drop=t===1?targetDrop:T.MathUtils.lerp(priorDrop,targetDrop,t)
  desktop.position.y=-drop
  setLegs(drop)
  chair.root.position.x=-1.48-drop*.26
  chair.root.rotation.y=-.51-drop*.087
  renderer.shadowMap.needsUpdate=true
  positionCamera()
}
place('display','Monitor',0,0,-1.171,0,4.14,1.56)
place('keyboard','Vortex Pok3r · Black 60%',-.26,0,.975,0,3.05,1.28)
place('mouse','Logitech MX Master 3S',1.43,0,.921,.13,.74,1.06)
const halo=place('lamp','Halo lamp • switch light',3.13,0,-1.03,-.21,1.26,1.13)
place('bonsai','Bonsai',-3.02,0,-1.108,.31,1.64,1.1)
const journal=place('notebook','LEUCHTTURM1917 · Black A5',2.967,0,.856,-.18,1.54,1.88)
const pen=place('pen','Pilot G-2 07',2.868,.218,.874,-.36,0,0)
place('camera',samples.camera.label,-2.99,0,.822,.36,1.72,1)
place('photos',samples.photos.label,-2.29,0,.365,-.10,1.39,1.41)
const coffee=place('cup','Hasami Porcelain mug',2.081,0,-.354,-.24,1.05,1)
place('golf',samples.golf.label,-1.79,0,-.303,.09,.48,.45)
place('vinyl',samples.vinyl.label,-3,0,.4,.11,2.33,2)
// Reserve a footprint for each miniature. Leave the keyboard and mouse clear.
const slots={
  bull:[-.95,0,-.158,.09,1.32,.74],
  gpu:[.077,0,-.137,-.12,1.08,1.08],
  crt:[-3.42,0,.25,.32,1.48,1.19],
  matcha:[-2.18,0,.201,.09,1.31,.97],
  tee:[.893,0,-.165,.06,.52,.48],
  denim:[3.574,0,.046,-.066,1.52,1.32],
  tablet:[-2.201,0,1.303,.087,1.66,1.22],
  shoe:[-3.509,0,1.4,-.19,1.48,.79],
  knight:[1.468,0,-.216,-.12,.55,.55],
  boots:[3.547,0,1.303,-.49,1,1],
}
for(const entry of collection){
  place(entry.id,entry.label,...slots[entry.id],entry)
}
const steam=[]
for(let i=0;i<7;i++){
  const puff=plane(coffee.root,new T.MeshBasicMaterial({map:fade,color:0xfff5e5,transparent:true,opacity:.22,depthWrite:false}),0,.6,.03,.13,.26)
  steam.push(puff)
}
const glow=new T.Sprite(new T.SpriteMaterial({map:fade,color:0xffbc5e,transparent:true,opacity:.21,blending:T.AdditiveBlending,depthWrite:false}))
glow.scale.set(2.85,2.74,1);glow.position.set(3.03,1.49,-.74);desktop.add(glow,bulb)
bulb.position.set(2.867,1.362,-.68)
let lit=true,mode=0,week=0,selected=null
function light(){
  bulb.intensity=lit?(mode===0?2.7:5.3):0;glow.visible=lit
  halo.detail.diffuser.emissiveIntensity=lit?1.75:0
  halo.detail.indicator.emissiveIntensity=lit?.98:0
  halo.detail.diffuser.color.set(lit?0xffebc9:0x75767a)
  halo.btn.setAttribute('aria-pressed',String(lit))
}
let useLocalTime=false
function localMode(){
  const hour=new Date().getHours()
  return hour<6||hour>=19?2:0
}
setInterval(()=>{
  clockTime()
  if(useLocalTime&&localMode()!==mode)weather(localMode())
  invalidate()
},60000)
function weather(n){
  mode=n;const m=modes[n]
  outside.material.map=skies[n]??=landscape(mode)
  outside.material.needsUpdate=true
  sun.color.set(m.light);sun.intensity=m.glow
  hemi.color.set(m.amb);hemi.intensity=[1.67,1.44,1.05][n]
  hemi.groundColor.set([0xc4906c,0x9f918b,0x73554c][n])
  fill.intensity=[.8,.52,.4][n];fill.color.set(m.amb)
  concreteMat.emissive.set(m.amb).multiplyScalar([.031,.024,.017][n])
  rain.visible=n===1
  light()
  invalidate()
}
function arrange(){
  arrangedWeek=week
  journal.root.position.x=week===0?2.377:journal.x
  pen.root.position.x=week===0?2.278:pen.x
  for(const o of objects){
    if(!o.entry)continue
    o.size=o.entry.size??1
    o.root.scale.setScalar(o.size)
    o.root.visible=o.entry.weights ? o.entry.weights[week]>.2 : week===0
    o.btn.hidden=!o.root.visible
    o.root.position.x=o.x;o.root.position.z=o.z;o.root.rotation.y=o.angle
    if(o.type==='golf'&&week===2)o.root.position.set(-2.22,0,1.36)
    if(o.type==='photos'&&week===3)o.root.position.set(2.09,0,-.466)
    if(o.type==='camera'&&week===3){o.root.position.set(-2.918,0,.38);o.root.rotation.y=.06}
  }
  renderer.shadowMap.needsUpdate=true
}
const key=new T.DirectionalLight(0xffefcf,2.3);key.position.set(-3,4,3)
const rim=new T.DirectionalLight(0xffdebb,1.9);rim.position.set(2,1,-3)
study.add(new T.HemisphereLight(0xfff6e5,0xca9f80,1.81),key,rim)
const pivot=group(study)
const backdrop=new T.Scene(),screenCam=new T.OrthographicCamera(-1,1,1,-1,0,2)
let capture
const glass=new T.ShaderMaterial({
  uniforms:{sceneMap:{value:null}},
  vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`uniform sampler2D sceneMap; varying vec2 vUv;
  void main(){
    vec3 sum=vec3(0.);
    for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++)sum+=texture2D(sceneMap,vUv+vec2(float(x),float(y))*.004).rgb;
    gl_FragColor=vec4(sum*.009,1.);
    #include <colorspace_fragment>
  }`
})
backdrop.add(new T.Mesh(new T.PlaneGeometry(2,2),glass))
const portrait=()=>innerWidth/innerHeight<.8
let pending=false,lastTime=0,dirty=true,scale=1.09,azimuth=.101,elevation=portrait()?.65:.53,inspectZoom=1,transitionStart=-1
let arrangedWeek=0,slowFrames=0
const project=new T.Vector3(),pointer=new T.Vector2(),ray=new T.Raycaster()
function invalidate(){dirty=true;if(!pending&&!document.hidden){pending=true;requestAnimationFrame(render)}}
function frame(){
  const aspect=innerWidth/innerHeight
  renderer.setSize(innerWidth,innerHeight,false)
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65,Math.sqrt(3000000/(innerWidth*innerHeight))))
  eye.aspect=lens.aspect=aspect
  eye.fov=2*Math.atan(Math.max(.399,(portrait()?.511:.556)/aspect))*180/PI
  eye.updateProjectionMatrix();lens.updateProjectionMatrix()
  invalidate()
}
function positionCamera(){
  const a=azimuth,h=elevation,r=10.8/scale
  const target=(portrait()?.26:-.235)-drop*.68
  eye.position.set(Math.sin(a)*Math.cos(h)*r,target+Math.sin(h)*r,Math.cos(a)*Math.cos(h)*r)
  eye.lookAt(0,target,0);eye.updateMatrixWorld()
  for(const o of objects){
    const up={chair:4.02,controller:0,keyboard:.18,mouse:.22,display:1.62,lamp:1.44,pen:.025,notebook:.16,photos:.04,golf:.153,tee:.42,tablet:.05,gpu:.115,denim:.235,crt:.49,boots:.29,bull:.308}
    project.copy(o.root.position)
    project.y+=(up[o.type]??.26)+o.root.parent.position.y
    if(o===chair)project.addScaledVector(new T.Vector3(0,0,1).applyQuaternion(o.root.quaternion),1.14)
    if(o===control)project.z+=.15
    project.project(eye)
    o.btn.style.left=(project.x+1)*50+'%';o.btn.style.top=(1-project.y)*50+'%'
  }
}
function select(item){
  if(selected||!item||transitionStart>=0||drop!==targetDrop)return
  if(item===control){height();return}
  if(item===halo){lit=!lit;light();invalidate();return}
  selected=item
  item.root.visible=false
  renderer.shadowMap.needsUpdate=true
  capture=new T.WebGLRenderTarget(320,Math.max(80,Math.round(320/eye.aspect)))
  renderer.setRenderTarget(capture);renderer.render(room,eye);renderer.setRenderTarget(null)
  glass.uniforms.sceneMap.value=capture.texture
  item.root.visible=true
  const copy=item.model.clone()
  // Separate only the inspection copies so both photographs are unobstructed.
  if(item.type==='photos'){
    copy.children.forEach((print,i)=>{
      const side=i===0?-1:1
      print.position.set(portrait()?0:side*.45,0,portrait()?side*.343:0)
      print.rotation.y=-side*.06
    })
  }
  const bounds=new T.Box3().setFromObject(copy,true)
  copy.position.sub(bounds.getCenter(new T.Vector3()))
  pivot.add(copy)
  if(item===chair)pivot.rotation.set(-.28,2.48,0,'YXZ')
  else if(item===pen)pivot.rotation.set(1.31,portrait()?.46:1.19,0,'XYZ')
  else if(item.type==='mouse')pivot.rotation.set(1.06,.47,0,'YXZ')
  else if(item.type==='display')pivot.rotation.set(.1,0,0,'YXZ')
  else if(item.type==='keyboard')pivot.rotation.set(1.26,-.08,0,'YXZ')
  else if(item.entry?.build){
    const [pitch,yaw]={
      gpu:[1.08,-.04],tablet:[1.35,0],denim:[1.02,-.15],
      boots:[.26,-.58],tee:[.23,0],bull:[.21,-.21],
      knight:[.19,-.3],matcha:[.63,-.22],shoe:[.34,-.33],crt:[.19,.32],
    }[item.type]
    pivot.rotation.set(pitch,yaw,0,'YXZ')
  }
  else if(item.type==='photos')pivot.rotation.set(1.46,0,0,'YXZ')
  else pivot.rotation.set(['notebook','vinyl'].includes(item.type)?1.13:.35,-.24,0,'YXZ')
  inspectZoom=({golf:1.35,gpu:1.23,tablet:1.18,bull:1.18,matcha:1.16,photos:portrait()?1.57:1.32,mouse:1.16,keyboard:portrait()?1.07:1.28,display:portrait()?1.17:1.32})[item.type]??1
  pivot.scale.setScalar(1/bounds.getBoundingSphere(new T.Sphere()).radius)
  $('objects').hidden=true
  canvas.focus({preventScroll:true})
  say(item.label+'. Drag to rotate. Tap outside or press Escape to return.')
  invalidate()
}
function exit(){
  if(!selected)return
  pivot.clear();capture.dispose();glass.uniforms.sceneMap.value=null
  $('objects').hidden=false
  selected=null;canvas.focus({preventScroll:true})
  say('Back at the desk')
  renderer.shadowMap.needsUpdate=true;invalidate()
}
function pick(e){
  if(dirty&&!selected)positionCamera()
  pointer.set(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight)
  ray.setFromCamera(pointer,selected?lens:eye)
  if(selected)return ray.intersectObjects(pivot.children,true).length>0
  if(e.pointerType==='touch'){
    const button=control.btn.getBoundingClientRect()
    if(Math.abs(button.x-e.clientX)<24&&Math.abs(button.y-e.clientY)<14)return control
    const clip=pen.btn.getBoundingClientRect()
    if(Math.hypot(clip.x-e.clientX,clip.y-e.clientY)<9)return pen
  }
  for(const hit of ray.intersectObjects(hits,false)){
    const item=objects[hit.object.userData.item]
    if(item.root.visible)return item
  }
  // A tiny ball or the edge of a print should still be tappable on phones.
  if(e.pointerType==='touch'){
    let nearest,limit=23
    for(const item of objects){
      if(!item.root.visible)continue
      const b=item.btn.getBoundingClientRect()
      const delta=Math.hypot(b.x+b.width/2-e.clientX,b.y+b.height/2-e.clientY)
      if(delta<limit){nearest=item;limit=delta}
    }
    if(nearest)return nearest
  }
  if(ray.intersectObject(clock,true).length)return clock
  if(ray.intersectObject(windowPane).length)return windowPane
}
function move(dx,dy){
  if(selected){pivot.rotation.y+=dx*.012;pivot.rotation.x+=dy*.012}
  else{
    azimuth=clamp(azimuth-dx*.004,-.53,.53)
    elevation=clamp(elevation+dy*.004,.215,.975)
  }
  invalidate()
}
function zoom(factor){
  if(selected)inspectZoom=clamp(inspectZoom*factor,.64,2.4)
  else scale=clamp(scale*factor,.84,2.15)
  invalidate()
}
const fingers=new Map()
let origin,moved=false,lastEmptyTap=-Infinity
const span=()=>{const [a,b]=[...fingers.values()];return Math.hypot(a.x-b.x,a.y-b.y)}
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId)
  origin={x:e.clientX,y:e.clientY};fingers.set(e.pointerId,origin)
  moved=fingers.size>1;canvas.style.cursor='grabbing'
}
canvas.onpointermove=e=>{
  if(!fingers.has(e.pointerId)){
    if(e.pointerType==='mouse')canvas.style.cursor=pick(e)?'pointer':'grab'
    return
  }
  const old=fingers.get(e.pointerId),before=fingers.size===2?span():0
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
  if(before>0){zoom(span()/before);return}
  if(Math.hypot(origin.x-e.clientX,origin.y-e.clientY)>5)moved=true
  if(moved)move(e.clientX-old.x,e.clientY-old.y)
}
canvas.onpointercancel=e=>{fingers.delete(e.pointerId);moved=true}
canvas.onpointerup=e=>{
  fingers.delete(e.pointerId);canvas.style.cursor='grab'
  if(moved||fingers.size)return
  const hit=pick(e)
  if(selected){if(!hit)exit();return}
  if(hit===clock)nextWeek()
  else if(hit===windowPane)nextWeather()
  else if(hit)select(hit)
  else {
    if(e.timeStamp-lastEmptyTap<320)reset()
    lastEmptyTap=e.timeStamp
  }
}
canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.001))};canvas.oncontextmenu=e=>e.preventDefault()
function reset(){scale=1.09;azimuth=.101;elevation=portrait()?.65:.53;invalidate()}
function nextWeather(){
  const next=useLocalTime?0:mode+1
  useLocalTime=next===3
  weather(useLocalTime?localMode():next)
  say(useLocalTime?'Day and night follow your clock':modes[mode].name)
}
function nextWeek(){
  if(transitionStart>=0||selected)return
  week=(week+1)%4
  if(reduced){arrange();positionCamera()}
  else transitionStart=performance.now()
  invalidate()
  say(['Studio','Photography','Music','Travel'][week])
}
window.onkeydown=e=>{
  const delta={ArrowLeft:[34,0],ArrowRight:[-34,0],ArrowUp:[0,34],ArrowDown:[0,-34]}[e.key]
  if(delta){e.preventDefault();move(...delta)}
  if(e.key==='Escape'){if(selected)exit();else reset()}
  if(!selected&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
    const key=e.key.toLowerCase()
    if(key==='h')height()
    if(key==='w')nextWeather()
    if(key==='n')nextWeek()
  }
  if(e.key==='+'||e.key==='=')zoom(1.17)
  if(e.key==='-')zoom(.85)
}
function render(now){
  pending=false
  if(document.hidden)return
  if(!dirty&&drop===targetDrop&&transitionStart<0&&now-lastTime<(rain.visible?40:66)){pending=true;requestAnimationFrame(render);return}
  // Avoid continuously redrawing the room for steam on software renderers.
  if(!dirty&&transitionStart<0&&now-lastTime>180)slowFrames++
  const dt=Math.min(.07,(now-lastTime)/1000)
  lastTime=now
  if(drop!==targetDrop)lift(now)
  else if(dirty)positionCamera()
  dirty=false
  if(selected){
    lens.position.z=3.95/Math.min(1,lens.aspect)/inspectZoom
    renderer.autoClear=false
    renderer.clear();renderer.render(backdrop,screenCam);renderer.clearDepth();renderer.render(study,lens)
    renderer.autoClear=true
    return
  }
  if(transitionStart>=0){
    const t=clamp((now-transitionStart)/600,0,1)
    if(t>=.5&&week!==arrangedWeek){arrange();positionCamera()}
    for(const o of objects)if(o.entry)o.root.scale.setScalar((o.size??1)*Math.max(.001,Math.abs(Math.cos(PI*t))))
    renderer.shadowMap.needsUpdate=true
    if(t===1)transitionStart=-1
  }
  if(rain.visible&&!reduced){
    for(let i=0;i<rainPos.length;i+=6){
      rainPos[i+1]-=dt*5.6;rainPos[i]-=dt*.84
      if(rainPos[i+1]<0){rainPos[i+1]=6;rainPos[i]=rand()*10-5}
      rainPos[i+4]=rainPos[i+1]-.14;rainPos[i+3]=rainPos[i]-.021
    }
    rainGeo.attributes.position.needsUpdate=true
  }
  for(let i=0;i<steam.length;i++){
    const puff=steam[i],f=(now*.00052+i/steam.length)%1
    puff.position.set(Math.sin(7*f+now*.001)*.052,.49+f*.68,.02)
    puff.material.opacity=reduced?0:Math.sin(f*PI)*.115
    puff.scale.x=1+f
  }
  renderer.render(room,eye)
  if(drop!==targetDrop||transitionStart>=0||(!reduced&&slowFrames<3&&(rain.visible||coffee.root.visible))){
    pending=true;requestAnimationFrame(render)
  }
}
window.onresize=()=>{frame();reset()}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)invalidate()})
T.DefaultLoadingManager.onLoad=invalidate
frame();arrange();weather(0)
}
