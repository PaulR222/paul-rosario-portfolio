import * as T from '/golf/v1/vendor/three.module.min.js'
export function texture(w,h,draw){
  const c=document.createElement('canvas');c.width=w;c.height=h
  const ctx=c.getContext('2d'); draw(ctx,w,h)
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map
}
export function random(seed=7){
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
}
export const fade=texture(128,128,c=>{
  const g=c.createRadialGradient(64,64,0,64,64,64)
  g.addColorStop(0,'white');g.addColorStop(.44,'#ffffff99');g.addColorStop(1,'#ffffff00')
  c.fillStyle=g;c.fillRect(0,0,128,128)
})

// Layered mineral mottling, fine aggregate, air pockets and formwork staining.
export function concrete(){
  return texture(1024,1024,(c,w,h)=>{
    const rnd=random(919)
    c.fillStyle='#a6a6a3';c.fillRect(0,0,w,h)
    for(const size of [6,14,29,87,237,512,1024]){
      const sheet=document.createElement('canvas')
      sheet.width=sheet.height=size
      const ctx=sheet.getContext('2d')
      const image=ctx.createImageData(size,size)
      for(let k=0;k<image.data.length;k+=4){
        image.data[k]=image.data[k+1]=image.data[k+2]=rnd()*255
        image.data[k+3]=255
      }
      ctx.putImageData(image,0,0)
      c.globalAlpha=size===1024?.18:.08;c.drawImage(sheet,0,0,w,h)
    }
    c.globalAlpha=1
    for(let i=0;i<110;i++){
      const x=rnd()*w,y=rnd()*h
      c.fillStyle='rgba(33,34,33,.042)';c.fillRect(x,y,rnd()*5,150+rnd()*530)
    }
    for(let i=0;i<3200;i++){
      const x=rnd()*w,y=rnd()*h,r=.4+2.6*rnd()**7
      for(const [off,color] of [[.85,'#ffffff47'],[0,'#28242760']]){
        c.fillStyle=color;c.beginPath();c.arc(x,y+off,r,0,7);c.fill()
      }
    }
  })
}
