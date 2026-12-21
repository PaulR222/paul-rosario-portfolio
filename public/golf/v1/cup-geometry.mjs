import * as THREE from './vendor/three.module.min.js';

export function cutCup(terrain,[cx,cz],radius,depth,sampleHeight) {
  const {width,height,widthSegments,heightSegments}=terrain.parameters;
  const points=terrain.getAttribute('position');
  const uv=terrain.getAttribute('uv');
  const firstCol=Math.floor(((cx-radius)/width+.5)*widthSegments);
  const lastCol=Math.ceil(((cx+radius)/width+.5)*widthSegments);
  const firstRow=Math.floor(((cz-radius)/height+.5)*heightSegments);
  const lastRow=Math.ceil(((cz+radius)/height+.5)*heightSegments);
  const stride=widthSegments+1;
  const outline=[],outlineIndices=[];
  function addCorner(col,row) {
    const i=row*stride+col;
    outline.push(new THREE.Vector2(points.getX(i),points.getZ(i)));
    outlineIndices.push(i);
  }
  for(let col=firstCol;col<lastCol;col++)addCorner(col,firstRow);
  for(let row=firstRow;row<lastRow;row++)addCorner(lastCol,row);
  for(let col=lastCol;col>firstCol;col--)addCorner(col,lastRow);
  for(let row=lastRow;row>firstRow;row--)addCorner(firstCol,row);

  const segments=48;
  const ring=Array.from({length:segments},(_,i)=>{
    const angle=i*2*Math.PI/segments;
    return new THREE.Vector2(cx+radius*Math.cos(angle),cz+radius*Math.sin(angle));
  });
  const positions=new Float32Array((points.count+segments)*3);
  const uvs=new Float32Array((points.count+segments)*2);
  positions.set(points.array);
  uvs.set(uv.array);
  const rimHeights=[];
  for(let i=0;i<segments;i++){
    const {x,y:z}=ring[i];
    const rimY=sampleHeight(x,z),index=points.count+i;
    positions.set([x,rimY,z],index*3);
    uvs.set([x/width+.5,.5-z/height],index*2);
    rimHeights.push(rimY);
  }

  // Copy contiguous rows, skipping only the cells replaced by the cup rim.
  const grid=terrain.index.array;
  const resolve=i=>i<outline.length?outlineIndices[i]:points.count+i-outline.length;
  const rim=THREE.ShapeUtils.triangulateShape(outline,[ring]);
  const baseCount=grid.length-6*(lastRow-firstRow)*(lastCol-firstCol);
  const indices=new Uint32Array(baseCount+rim.length*3);
  let read=0,write=0;
  for(let row=firstRow;row<lastRow;row++){
    const start=(row*widthSegments+firstCol)*6;
    indices.set(grid.subarray(read,start),write);
    write+=start-read;
    read=(row*widthSegments+lastCol)*6;
  }
  indices.set(grid.subarray(read),write);
  write=baseCount;
  for(const [a,b,c] of rim){
    indices[write++]=resolve(a);
    indices[write++]=resolve(c);
    indices[write++]=resolve(b);
  }
  terrain.userData.cup={firstCol,lastCol,firstRow,lastRow,baseCount};
  terrain.setAttribute('position',new THREE.BufferAttribute(positions,3));
  terrain.setAttribute('uv',new THREE.BufferAttribute(uvs,2));
  terrain.deleteAttribute('normal');
  terrain.setIndex(new THREE.BufferAttribute(indices,1));
  terrain.computeVertexNormals();

  const lipY=sampleHeight(cx,cz),floorY=lipY-depth;
  const bands=[
    {color:'#51422d',height:i=>rimHeights[i]},
    {color:'#2f2822',height:()=>lipY-depth*.25},
    {color:'#686a54',height:()=>lipY-depth*.29},
    {color:'#282c24',height:()=>floorY},
  ];
  const linerPositions=[],linerColors=[],linerIndices=[];
  for(const [band,{color,height:bandHeight}] of bands.entries()){
    const tint=new THREE.Color(color);
    for(let i=0;i<segments;i++){
      linerPositions.push(ring[i].x,bandHeight(i),ring[i].y);
      linerColors.push(tint.r,tint.g,tint.b);
      if(band===bands.length-1)continue;
      const a=band*segments+i,b=band*segments+(i+1)%segments;
      linerIndices.push(a,b,a+segments,b,b+segments,a+segments);
    }
  }
  const liner=new THREE.BufferGeometry();
  liner.setAttribute('position',new THREE.Float32BufferAttribute(linerPositions,3));
  liner.setAttribute('color',new THREE.Float32BufferAttribute(linerColors,3));
  liner.setIndex(linerIndices);
  return {liner,floorY,segments};
}
