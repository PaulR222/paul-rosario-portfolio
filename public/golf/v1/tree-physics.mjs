function circleInterval(x,z,dx,dz,radius) {
  const a=dx*dx+dz*dz;
  const b=x*dx+z*dz;
  const c=x*x+z*z-radius*radius;
  if(a<1e-10)return c<=0?[-Infinity,Infinity]:null;
  const discriminant=b*b-a*c;
  if(discriminant<0)return null;
  const root=Math.sqrt(discriminant);
  return [(-b-root)/a,(-b+root)/a];
}

function trunkHit(tree,start,end,padding) {
  const dx=end.x-start.x,dy=end.y-start.y,dz=end.z-start.z;
  const x=start.x-tree.x,z=start.z-tree.z;
  const radius=(tree.trunkRadius??(.038*tree.scale))+padding;
  const interval=circleInterval(x,z,dx,dz,radius);
  if(!interval)return null;
  const low=tree.y-padding,high=tree.y+(tree.trunkHeight??(.99*tree.scale))+padding;
  if(Math.abs(dy)<1e-8&&(start.y<low||start.y>high))return null;
  const y0=Math.abs(dy)<1e-8?-Infinity:(low-start.y)/dy;
  const y1=Math.abs(dy)<1e-8?Infinity:(high-start.y)/dy;
  const enter=Math.max(0,interval[0],Math.min(y0,y1));
  const exit=Math.min(1,interval[1],Math.max(y0,y1));
  if(enter>exit)return null;
  const hitX=x+dx*enter,hitZ=z+dz*enter;
  const length=Math.hypot(hitX,hitZ);
  const distance=Math.hypot(dx,dz)||1;
  const nx=length>1e-7?hitX/length:-dx/distance;
  const nz=length>1e-7?hitZ/length:-dz/distance;
  return {type:'trunk',t:enter,nx,nz};
}

function canopyHit(crown,start,end,padding) {
  const ax=(start.x-crown.x)/(crown.rx+padding);
  const ay=(start.y-crown.y)/(crown.ry+padding);
  const az=(start.z-crown.z)/(crown.rz+padding);
  const dx=(end.x-start.x)/(crown.rx+padding);
  const dy=(end.y-start.y)/(crown.ry+padding);
  const dz=(end.z-start.z)/(crown.rz+padding);
  const a=dx*dx+dy*dy+dz*dz;
  const b=ax*dx+ay*dy+az*dz;
  const c=ax*ax+ay*ay+az*az-1;
  if(c<=0)return 0;
  const discriminant=b*b-a*c;
  if(a<1e-10||discriminant<0)return null;
  const entry=(-b-Math.sqrt(discriminant))/a;
  return entry>=0&&entry<=1?entry:null;
}

export function intersectTree(tree,start,end,padding,checkCanopy=true,checkTrunk=true) {
  const extent=.66*tree.scale+padding;
  if(Math.min(start.x,end.x)>tree.x+extent||Math.max(start.x,end.x)<tree.x-extent||
    Math.min(start.z,end.z)>tree.z+extent||Math.max(start.z,end.z)<tree.z-extent||
    Math.min(start.y,end.y)>tree.y+2.0*tree.scale+padding||
    Math.max(start.y,end.y)<tree.y-padding)return null;

  let hit=checkTrunk?trunkHit(tree,start,end,padding):null;
  if(checkCanopy){
    for(const crown of tree.crowns){
      const t=canopyHit(crown,start,end,padding);
      if(t!==null&&(!hit||t<hit.t))hit={type:'canopy',t};
    }
  }
  return hit;
}

export function firstTreeHit(trees,start,end,padding,canopiesHit,checkTrunk=true) {
  let closest=null;
  for(const tree of trees){
    const hit=intersectTree(tree,start,end,padding,!canopiesHit.has(tree.index),checkTrunk);
    if(!hit||(closest&&hit.t>=closest.t))continue;
    if(hit.type==='trunk'&&hit.t<1e-5&&
      (end.x-start.x)*hit.nx+(end.z-start.z)*hit.nz>=0)continue;
    closest={...hit,tree};
  }
  return closest;
}

export function treeVelocity(hit,vx,vy,vz) {
  if(hit.type==='canopy')return {vx:vx*.55,vy:vy*.65,vz:vz*.55};
  const dot=vx*hit.nx+vz*hit.nz;
  return {
    vx:(vx-2*dot*hit.nx)*.57,
    vy:vy*.75,
    vz:(vz-2*dot*hit.nz)*.57,
  };
}
