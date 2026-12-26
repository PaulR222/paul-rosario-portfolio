import * as T from '../vendor/three.module.min.js';
import {seedRandom} from './pines.mjs';
import {mix,sat} from './geometry.mjs';

function field(data,w,h,repeat=false){
  const texture=new T.DataTexture(data,w,h);
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  if(repeat)texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

// Tileable noise. R stores rolling swells, G cloud detail, B wind chop,
// and A the edges of cooling plates in the caldera.
export function turbulence(){
  const n=256,random=seedRandom(312726);
  const px=new Uint8Array(n*n*4);
  function lattice(size){
    const points=Float32Array.from({length:size*size},random);
    const at=(x,y)=>points[(y%size)*size+x%size];
    const s=t=>t*t*(3-2*t);
    return (u,v)=>{
      const x=Math.floor(u*size),y=Math.floor(v*size);
      const a=s(u*size-x),b=s(v*size-y);
      return mix(mix(at(x,y),at(x+1,y),a),mix(at(x,y+1),at(x+1,y+1),a),b);
    };
  }
  const noise=[4,8,16,32,64,128].map(lattice);
  const sites=Array.from({length:144},()=>[random(),random()]);
  function crack(x,y){
    const u=x*12,v=y*12,col=Math.floor(u),row=Math.floor(v);
    let a=8,b=8;
    for(let j=row-1;j<=row+1;j++)for(let i=col-1;i<=col+1;i++){
      const p=sites[(j+12)%12*12+(i+12)%12];
      const d=(i+p[0]-u)**2+(j+p[1]-v)**2;
      if(d<a){b=a;a=d;}else if(d<b)b=d;
    }
    return sat(2*(Math.sqrt(b)-Math.sqrt(a)));
  }
  for(let i=0;i<n*n;i++){
    const u=(i%n)/n,v=Math.floor(i/n)/n;
    const [a,b,c,d,e,f]=noise.map(layer=>layer(u,v));
    px[4*i]=255*(a*.64+b*.36);
    px[4*i+1]=255*(a*.43+b*.25+c*.15+d*.09+e*.05+f*.03);
    px[4*i+2]=255*(c*.40+d*.29+e*.21+f*.10);
    px[4*i+3]=255*crack(u,v);
  }
  return field(px,n,n,true);
}

// Compute a two-sided distance field from the exact scoring mask, once per
// hole. Each pixel knows its distance from shore in yards, on land and at sea.
// The blue channel includes rocks, so surf curls around offshore stacks too.
export function shoreField(hole,rocks=[]){
  const {maskWidth:w,maskHeight:h,lies,width,length}=hole;
  const dx=14*width/w,dz=14*length/h,diag=Math.hypot(dx,dz);
  const px=new Uint8Array(h*w*4);
  const land=Float32Array.from(lies,v=>v===7?32:0);
  const sea=Float32Array.from(lies,v=>v===7?0:32);
  const reefs=land.slice();
  for(const [x,z,r] of rocks){
    const cx=w*(.5+x/width),cy=h*(.5+z/length),rr=r*14;
    for(let y=Math.max(0,Math.floor(cy-rr/dz));y<Math.min(h,cy+rr/dz);y++)
      for(let u=Math.max(0,Math.floor(cx-rr/dx));u<Math.min(w,cx+rr/dx);u++)
        if(((y-cy)*dz)**2+((u-cx)*dx)**2<rr**2)reefs[y*w+u]=0;
  }
  for(const d of [land,sea,reefs]){
    for(const sign of [1,-1]){
      for(let y=sign===1?0:h-1;y>=0&&y<h;y+=sign){
        for(let x=sign===1?0:w-1;x>=0&&x<w;x+=sign){
          const k=y*w+x;
          if(!d[k])continue;
          if(x-sign>=0&&x-sign<w)d[k]=Math.min(d[k],d[k-sign]+dx);
          if(y-sign>=0&&y-sign<h){
            const j=k-sign*w;
            d[k]=Math.min(d[k],d[j]+dz,x?d[j-1]+diag:32,x+1<w?d[j+1]+diag:32);
          }
        }
      }
    }
  }
  for(let i=0;i<lies.length;i++){
    const k=((h-1-Math.floor(i/w))*w+i%w)*4;
    px[k]=land[i]*255/32;
    px[k+1]=sea[i]*255/32;
    px[k+2]=reefs[i]*255/32;
    px[k+3]=lies[i]===7?255:0;
  }
  return field(px,w,h);
}

// Give the shot planner a usable background immediately. The detailed 3D
// map replaces this raster once its asynchronous GPU readback completes.
export function plan(hole,coast){
  const {elevationWidth:w,elevationHeight:h,maskWidth,maskHeight,terrainVertices,lies}=hole;
  const lava=hole.feature==='caldera';
  const palette=[[172,191,102],[126,165,75],[97,143,66],[76,117,60],[56,92,55],
    [188,210,106],[241,220,171],lava?[174,49,24]:[21,86,112]];
  const edge=lava?[255,176,39]:[76,194,190];
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d');
  const image=ctx.createImageData(w,h);
  for(let y=0;y<h;y++){
    const row=Math.floor((y+.5)*maskHeight/h);
    for(let x=0;x<w;x++){
      const col=Math.floor((x+.5)*maskWidth/w);
      const code=lies[row*maskWidth+col],k=y*w+x,c=palette[code];
      const drop=terrainVertices[k]-terrainVertices[y?k-w:k];
      const light=1-Math.min(.49,Math.max(-.2,drop*3));
      const shore=code===7?1-sat(coast.image.data[4*((maskHeight-1-row)*maskWidth+col)]/108):0;
      for(let i=0;i<3;i++)image.data[k*4+i]=mix(c[i]*light,edge[i],shore);
      image.data[k*4+3]=255;
    }
  }
  ctx.putImageData(image,0,0);
  ctx.fillStyle='#143f29bc';
  for(const [x,z,s] of hole.trees){
    ctx.beginPath();
    ctx.arc(w*(x/hole.width+.5),h*(z/hole.length+.5),w*.31*s/hole.width,0,Math.PI*2);
    ctx.fill();
  }
  return canvas;
}
