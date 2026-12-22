import {ground,greenProfile,metresPerUnit} from '../course-model.mjs'
const {sin,cos,abs}=Math

// Keep guest shots, server shots and rendered trees aligned to the same GLB geometry.
export function alpineTrees(hole,pines){
 const green=greenProfile(hole)
 const shapes=pines.map(pine=>{
   const attr=pine.getObjectByName('Canopy').geometry.attributes.position
   const heights=Array.from({length:attr.count},(_,i)=>attr.getY(i))
   const minY=Math.min(...heights),H=Math.max(...heights),step=(H-minY)/6
   const bands=Array.from({length:6},(_,i)=>{
     const y=minY+step*(i+.5)
     let pts=[]
     for(let j=0;j<attr.count;j++)if(abs(attr.getY(j)-y)<step*.64)pts.push([attr.getX(j),attr.getZ(j)])
     const center=pts.reduce((s,p)=>[s[0]+p[0]/pts.length,s[1]+p[1]/pts.length],[0,0])
     const radii=pts.map(p=>Math.hypot(p[0]-center[0],p[1]-center[1])).sort((a,b)=>a-b)
     return {x:center[0],z:center[1],y,r:radii[Math.floor(.93*radii.length)]}
   })
   return {H,step,bands}
 })
 return hole.trees.map(([x,z,scale],index)=>{
   const kind=(index*53%13)<6?0:(index*53%13)<10?1:2
   const spin=index*2.39996,sz=scale/metresPerUnit,y=ground(hole,x,z)-.006
   const shape=shapes[kind]
   const tree={x,y,z,index,scale,trunkRadius:sz*[.30,.35,.22][kind],trunkHeight:shape.H*sz*.78,
     crowns:shape.bands.map(b=>({
       x:x+sz*(b.x*cos(spin)+b.z*sin(spin)),y:y+sz*b.y,z:z+sz*(b.z*cos(spin)-b.x*sin(spin)),
       rx:b.r*sz,rz:b.r*sz,ry:shape.step*.78*sz
     }))}
   tree.overhangsGreen=tree.crowns.some(p=>p.x+p.rx>=green.left&&p.x-p.rx<=green.right&&p.z+p.rz>=green.north&&p.z-p.rz<=green.south)
   return {...tree,kind,spin,sz}
 })
}
