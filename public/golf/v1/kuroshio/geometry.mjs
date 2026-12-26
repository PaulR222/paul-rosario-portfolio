// Batch scenery with per-vertex colors to avoid a draw call per branch or boulder.
import * as T from '../vendor/three.module.min.js';
const {sin,cos,PI}=Math;
export const TAU=PI*2;
export const sat=t=>Math.max(0,Math.min(1,t));
export const mix=(a,b,t)=>a+(b-a)*t;
export const vector=(...args)=>new T.Vector3(...args);
export const tint=(color,value=1)=>new T.Color(color).multiplyScalar(value);

export class Batch{
  vertices=[];
  colors=[];
  indices=[];
  vertex(p,color){
    this.vertices.push(...p);
    this.colors.push(color.r,color.g,color.b);
  }
  tri(a,b,c,col){
    const j=this.vertices.length/3;
    this.vertex(a,col);this.vertex(b,col);this.vertex(c,col);this.indices.push(j,j+1,j+2);
  }
  quad(a,b,c,d,lo,hi=lo){
    const j=this.vertices.length/3;
    this.vertex(a,lo);this.vertex(b,lo);this.vertex(c,hi);this.vertex(d,hi);
    this.indices.push(j,j+1,j+2,j,j+2,j+3);
  }
  // Rings must be clockwise looking down the vertical axis.
  bands(rows,colors,caps=false){
    const base=this.vertices.length/3,n=rows[0].length;
    for(let r=0;r<rows.length;r++){
      for(let i=0;i<n;i++){
        this.vertex(rows[r][i],typeof colors==='function'?colors(r,i):colors);
        if(!r)continue;
        const p=base+(r-1)*n+i,q=base+(r-1)*n+(i+1)%n;
        this.indices.push(p,p+n,q,q,p+n,q+n);
      }
    }
    if(caps){
      const top=base+n*(rows.length-1);
      for(let i=1;i<n-1;i++)this.indices.push(base,base+i,base+i+1,top,top+i+1,top+i);
    }
  }
  pole(from,to,base,tip,col,n=7){
    const p=vector(...from),q=vector(...to),axis=q.clone().sub(p).normalize();
    const u=vector(0,0,1);
    if(Math.abs(axis.z)>.94)u.set(1,0,0);
    const right=axis.clone().cross(u).normalize(),ahead=right.clone().cross(axis);
    const circle=(v,r)=>Array.from({length:n},(_,i)=>v.clone().addScaledVector(right,cos(TAU*i/n)*r).addScaledVector(ahead,sin(TAU*i/n)*r).toArray());
    this.bands([circle(p,base),circle(q,tip)],col,true);
  }
  box([x,y,z],[w,h,d],col,yaw=0){
    this.bands([-1,1].map(side=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[
      x+(i*w*cos(yaw)+j*d*sin(yaw))/2,y+side*h/2,z+(j*d*cos(yaw)-i*w*sin(yaw))/2,
    ])),col,true);
  }
  append(part,[x,y,z],scale=1,yaw=0){
    const base=this.vertices.length/3;
    const u=scale*cos(yaw),v=scale*sin(yaw);
    for(let i=0;i<part.vertices.length;i+=3){
      const dx=part.vertices[i],dz=part.vertices[i+2];
      this.vertices.push(x+u*dx+v*dz,y+part.vertices[i+1]*scale,z-v*dx+u*dz);
      this.colors.push(part.colors[i],part.colors[i+1],part.colors[i+2]);
    }
    for(const i of part.indices)this.indices.push(i+base);
  }
  build(name,material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true})){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
    g.setIndex(this.indices);
    g.computeVertexNormals();g.computeBoundingSphere();
    const mesh=new T.Mesh(g,material);
    mesh.name=name;
    return mesh;
  }
}
