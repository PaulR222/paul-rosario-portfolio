import * as THREE from './vendor/three.module.min.js';
import {tiles} from './club-finishes.mjs?v=clubs-2';

// Cross sections are drawn in millimetres. Convert to metres once when
// uploading a casting. One indexed mesh per finish, including all its trim.
const color=new THREE.Color();
const tau=2*Math.PI;
export const circle=(count,fn)=>Array.from({length:count},(_,i)=>fn(tau*i/count,i));
const unit=a=>.018+.964*Math.min(1,Math.max(0,a));

export function casting(parent,material,name){
  const positions=[],indices=[],uvs=[],colors=[];
  // Each band has its own normals at its outer edges. Inside the band,
  // adjacent stations share vertices so curved highlights run continuously.
  function skin(rings,tint,{tile='white',uv,flip=false,open=false}={}){
    const [x,y,w,h]=tiles[tile];
    const first=positions.length/3,n=rings[0].length;
    const triangle=flip?(a,b,c)=>indices.push(a,c,b):(a,b,c)=>indices.push(a,b,c);
    if(typeof tint!=='function')color.set(tint);
    for(let row=0;row<rings.length;row++){
      const path=rings[row];
      for(let i=0;i<n;i++){
        const p=path[i];
        positions.push(p[0]*.001,p[1]*.001,p[2]*.001);
        if(typeof tint==='function')color.set(tint(row,i,p));
        colors.push(color.r,color.g,color.b);
        const [u,v]=uv?uv(p,i,row):[.5,.5];
        uvs.push((x+unit(u)*w)/1024,1-(y+unit(v)*h)/1024);
        if(!row||(open&&i===n-1))continue;
        const a=first+(row-1)*n+i,b=first+(row-1)*n+(i+1)%n;
        triangle(a,b,a+n);triangle(b,b+n,a+n);
      }
    }
  }
  function cap(loop,tint,opts={}){
    // Fan about the centre of a convex rim. Use one centre vertex to avoid
    // degenerate triangles and a pinwheel in the specular highlight.
    const start=positions.length/3;
    const centre=[0,0,0];
    for(const p of loop)for(let i=0;i<3;i++)centre[i]+=p[i]/loop.length;
    skin([[...loop,centre]],tint,opts);
    for(let i=0;i<loop.length;i++){
      const a=start+i,b=start+(i+1)%loop.length;
      indices.push(start+loop.length,opts.flip?b:a,opts.flip?a:b);
    }
  }
  // A turned part about +Y, e.g. a stepped steel shaft or a weight port.
  function lathe(x,z,profile,count,tint,opts){
    skin(profile.map(([y,r])=>circle(count,t=>[x+r*Math.cos(t),y,z-r*Math.sin(t)])),tint,opts);
  }
  function finish(){
    if(!positions.length)return;
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,material);
    mesh.name=name;
    parent.add(mesh);
    return mesh;
  }
  return {skin,cap,lathe,finish};
}

// Countersunk sole weight. Each concentric ring shares the casting's
// material. The socket can be fitted on any tangent plane of the sole.
export function weight(body,centre,radius,normal,trim,detail){
  const axis=new THREE.Vector3(...normal).normalize();
  const u=new THREE.Vector3(0,0,1).cross(axis).normalize();
  const v=axis.clone().cross(u);
  function loop(r,h,star=0){
    return circle(detail?36:12,t=>{
      const scale=r+star*Math.cos(6*t);
      return centre.map((a,i)=>a+radius*(
        scale*Math.cos(t)*u.getComponent(i)+scale*Math.sin(t)*v.getComponent(i)+h*axis.getComponent(i)));
    });
  }
  body.skin([loop(1.16,-.46),loop(1.09,-.02),loop(.99,.075),loop(.95,.09)],trim);
  body.skin([loop(.95,.09),loop(.92,.11),loop(.88,.056)],'#8a8d93');
  body.skin([loop(.88,.056),loop(.85,.018),loop(.78,.02)],'#0c0e12');
  body.skin([loop(.78,.02),loop(.76,.066),loop(.67,.105),loop(.62,.115)],'#6c6f74');
  body.skin([loop(.62,.115),loop(.56,.085),loop(.47,.07),loop(.40,.092)],'#2e3138');
  if(detail){
    body.skin([loop(.40,.092),loop(.297,.098,.048),loop(.24,.035,.044)],'#b6bdc3');
    body.cap(loop(.24,.035,.044),'#111217');
  }else body.cap(loop(.40,.092),'#1f2224');
}
// Interpolate neighbouring sections without flattening the rolled edges.
export function section(path,t){
  const i=Math.floor(t),f=t-i;
  const row=j=>path[Math.max(0,Math.min(path.length-1,j))];
  const a=row(i-1),b=row(i),c=row(i+1),d=row(i+2);
  return b.map((v,n)=>v+.5*f*(c[n]-a[n]+f*(2*a[n]-5*v+4*c[n]-d[n]+f*(3*(v-c[n])+d[n]-a[n]))));
}

export const steps=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n,i));
