import * as THREE from './vendor/three.module.min.js';

// Keep every vertex along tile borders so different sampling rates meet exactly.
// The full-resolution geometry stays untouched for Rapier.
export function terrainDetail(source,hole){
  const {width,height,widthSegments:w,heightSegments:h}=source.parameters;
  const stride=w+1, block=16, tiles=[];
  const [cx,cz]=hole.cup;
  const {firstCol:x0,lastCol:x1,firstRow:z0,lastRow:z1,baseCount}=source.userData.cup;
  const rim=source.index.array.subarray(baseCount);
  const geometry=new THREE.BufferGeometry();
  for(const [key,attribute] of Object.entries(source.attributes))geometry.setAttribute(key,attribute);
  const buffer=new Uint32Array(source.index.count);
  geometry.setIndex(new THREE.BufferAttribute(buffer,1).setUsage(THREE.DynamicDrawUsage));
  for(let z=0;z<h;z+=block)for(let x=0;x<w;x+=block){
    const endX=Math.min(w,x+block),endZ=Math.min(h,z+block);
    const centerX=(x+endX)*.5*width/w-width/2,centerZ=(z+endZ)*.5*height/h-height/2;
    // Preserve the steep Izu waterline at every camera distance. Coarse
    // triangles would bridge coves and leave rocks suspended above the surf.
    let shore=false;
    if(hole.course==='kuroshio'&&hole.water){
      let wet=false,dry=false;
      for(let j=z;j<=endZ&&!shore;j++)for(let i=x;i<=endX;i++){
        if(hole.terrainVertices[j*stride+i]<.001)wet=true;else dry=true;
        if(wet&&dry){shore=true;break;}
      }
    }
    tiles.push({x,z,endX,endZ,centerX,centerZ,levels:[],
      fixed:shore||endX-x<block||endZ-z<block||Math.hypot(centerX-cx,centerZ-cz)<3.6});
  }
  function indices(tile,step){
    if(tile.levels[step])return tile.levels[step];
    const {x,z,endX,endZ}=tile;
    const output=[];
    for(let row=z;row<endZ;row+=step)for(let col=x;col<endX;col+=step){
      if(col>=x0&&col<x1&&row>=z0&&row<z1)continue;
      const a=row*stride+col,b=a+step*stride,c=b+step,d=a+step;
      if(step===1||(row>z&&col>x&&row+step<endZ&&col+step<endX)){
        output.push(a,b,d,b,c,d);
        continue;
      }
      const center=a+step/2*(stride+1);
      function edge(start,delta,border){
        if(!border){output.push(start,start+delta*step,center);return;}
        for(let n=0;n<step;n++)output.push(start+n*delta,start+(n+1)*delta,center);
      }
      edge(a,stride,col===x);
      edge(b,1,row+step===endZ);
      edge(c,-stride,col+step===endX);
      edge(d,-1,row===z);
    }
    return tile.levels[step]=Uint32Array.from(output);
  }
  let lastX=Infinity,lastZ=Infinity;
  function update(x,z){
    if((lastX-x)**2+(lastZ-z)**2<.25)return;
    lastX=x;lastZ=z;
    let changed=false;
    for(const tile of tiles){
      const distance=(tile.centerX-x)**2+(tile.centerZ-z)**2;
      const step=tile.fixed||distance<12?1:distance<70?2:4;
      if(step!==tile.step){changed=true;tile.step=step;}
    }
    if(!changed)return;
    let offset=0;
    for(const tile of tiles){
      const data=indices(tile,tile.step);
      buffer.set(data,offset);
      offset+=data.length;
    }
    buffer.set(rim,offset);
    offset+=rim.length;
    geometry.setDrawRange(0,offset);
    geometry.index.clearUpdateRanges();
    geometry.index.addUpdateRange(0,offset);
    geometry.index.needsUpdate=true;
  }
  return {geometry,update};
}
