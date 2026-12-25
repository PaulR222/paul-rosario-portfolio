import * as T from '/golf/v1/vendor/three.module.min.js'
export function texture(w,h,draw){
  const c=document.createElement('canvas');c.width=w;c.height=h
  const ctx=c.getContext('2d'); draw(ctx,w,h)
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map
}
export function random(seed=7){
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
}
function grain(ctx,w,h,amount,rand){
  const pixels=ctx.getImageData(0,0,w,h),d=pixels.data
  for(let i=0;i<d.length;i+=4){const n=amount*(rand()-.5);d[i]+=n;d[i+1]+=n;d[i+2]+=n}
  ctx.putImageData(pixels,0,0)
}
export const fade=texture(128,128,c=>{
  const g=c.createRadialGradient(64,64,0,64,64,64)
  g.addColorStop(0,'white');g.addColorStop(.44,'#ffffff99');g.addColorStop(1,'#ffffff00')
  c.fillStyle=g;c.fillRect(0,0,128,128)
})
export function paper(color,noise=24){
  return texture(384,384,(c,w,h)=>{c.fillStyle=color;c.fillRect(0,0,w,h);grain(c,w,h,noise,random())})
}
export const modes=[
  {name:'Late afternoon',sky:['#417895','#ffdc9f','#ffbd7a'],far:'#aa836c',near:'#244543',light:'#ffe3ae',amb:'#fff5e8',glow:2.25},
  {name:'Rain',sky:['#375669','#98b8bd','#c7d0bf'],far:'#81969b',near:'#193641',light:'#b3d0e4',amb:'#b0ccd9',glow:.64},
  {name:'Moonlight',sky:['#0d1738','#334d77','#9eb6ce'],far:'#425b7c',near:'#0d172c',light:'#98b0fa',amb:'#90a7ea',glow:.35}
]
// A layered ink landscape. The ridgelines use the same seed as daylight changes.
export function landscape(mode,screen=false){
  const m=screen?{sky:['#e7cfaa','#ffdfad','#efaa6b'],far:'#bb6950',near:'#163e44'}:modes[mode]
  return texture(screen?1280:2048,screen?720:1024,(c,w,h)=>{
    const rand=random(screen?77:32)
    const gradient=c.createLinearGradient(0,0,0,h*.62)
    m.sky.forEach((color,i)=>gradient.addColorStop(i/2,color))
    c.fillStyle=gradient;c.fillRect(0,0,w,h)
    if(mode===2&&!screen){
      const star=random()
      for(let i=0;i<900;i++){c.fillStyle=i%3?'#ffffff80':'#fffbea';c.fillRect(star()*w,star()*h*.53,i%2+1,2)}
    }
    const sx=w*(screen?.66:.366),sy=h*(screen?.35:.34)
    c.fillStyle=screen?'#d54c29':mode===2?'#fff8d8':'#fff1cc'
    if(mode!==1||screen){
      c.shadowColor=c.fillStyle;c.shadowBlur=screen?0:44
      c.beginPath();c.arc(sx,sy,h*(screen?.168:.04),0,7);c.fill();c.shadowBlur=0
    }
    for(let i=0;i<90;i++){
      c.fillStyle=screen?'#fff4d759':'#f9f3e52d'
      c.beginPath();c.ellipse(rand()*w,(.12+rand()*.38)*h,rand()*140,rand()*3.6,0,0,7);c.fill()
    }
    const ink=(t)=>'#'+new T.Color(m.far).lerp(new T.Color(m.near),1-(1-t)**2).getHexString()
    const peak=screen?.35:.605
    c.fillStyle=ink(.1)
    c.beginPath();c.moveTo(w*(peak-.32),h*.59)
    for(let i=-160;i<=160;i++)c.lineTo((peak+i*.002)*w,(.24+.34*(Math.abs(i)/160)**.85)*h+rand()*4)
    c.lineTo((peak+.32)*w,h*.7);c.fill()
    c.fillStyle=screen?'#ffe2bc':'#eef6f5b0'
    for(let j=-44;j<44;j++){
      const y=(.24+.34*(Math.abs(j)/160)**.85)*h,x=(peak+j*.002)*w
      c.beginPath();c.moveTo(x-3,y);c.lineTo(x+3,y+1);c.lineTo(x+j*.88+rand()*10,y+(1-Math.abs(j)/44)*(12+rand()*75));c.fill()
    }
    function pine(x,y,s,color){
      c.fillStyle=color;c.fillRect(x-s*.011,y-s,s*.022,s)
      for(let i=0;i<8;i++){
        const z=y-s+s*.103*i,b=s*(.046+i*.021)
        c.beginPath();c.moveTo(x,z);c.lineTo(x-b,z+s*.23);c.lineTo(x+b,z+s*.216);c.fill()
      }
    }
    for(let k=0;k<7;k++){
      const color=ink(k/6)
      c.fillStyle=color;c.beginPath();c.moveTo(0,h)
      let jag=0
      for(let x=0;x<=w;x+=2){
        jag=jag*.88+(rand()-.5)*4
        const y=(.435+k*.06+.075*Math.sin(x/w*8+k*2.4)+.021*Math.cos(x/w*21+k))*h+jag
        c.lineTo(x,y)
      }
      c.lineTo(w,h);c.fill()
      if(k>=3){
        for(let x=0;x<w;x+=3){
          const y=(.435+k*.06+.075*Math.sin(x/w*8+k*2.4)+.021*Math.cos(x/w*21+k))*h
          pine(x,y+12,(rand()**3*7*k+14),color)
        }
      }
      if(k<6){
        const mist=c.createLinearGradient(0,h*(.405+k*.06),0,h*(.59+k*.06))
        mist.addColorStop(0,'#ffffff00');mist.addColorStop(1,screen?'#ffebbb70':mode===2?'#759fd05a':'#f0eddd77')
        c.fillStyle=mist;c.fillRect(0,0,w,h)
      }
    }
    for(let i=0;i<6;i++){
      const x=(screen?.81:.44)*w+rand()*w*.09,y=(.21+rand()*.12)*h
      c.strokeStyle=ink(1);c.lineWidth=2;c.beginPath();c.moveTo(x-10,y-4);c.quadraticCurveTo(x-4,y-5,x,y);c.quadraticCurveTo(x+5,y-5,x+10,y-3);c.stroke()
    }
    if(screen){
      c.fillStyle='#b5361c';c.fillRect(60,55,35,57)
      c.strokeStyle='#ffd8af';c.strokeRect(64,59,27,49)
      c.font='bold 20px serif';c.fillStyle='#ffeac1';c.fillText('P',71,80);c.fillText('R',71,101)
    }
    grain(c,w,h,screen?26:12,rand)
  })
}

// Long open grain, with darker streaks following each board's cathedral figure.
export function walnutGrain(){
  return texture(1536,768,(c,w,h)=>{
    const noise=random(431),image=c.createImageData(w,h)
    for(let y=0;y<h;y++){
      const board=Math.floor(y/192),offset=y%192-96
      const phase=board*9.3
      for(let x=0;x<w;x++){
        const u=x/w,v=offset+7*Math.sin(u*5+phase)+2*Math.cos(u*17+phase)
        const grain=v+Math.sin(v*.085+u*5)*3.2+Math.sin(u*42+v)*.32
        const rings=Math.hypot((u-.36+.2*Math.sin(phase))*146,v*.9-14)
        const shade=10*Math.cos(grain*.09+phase)+5*Math.cos(grain*.63)+3*Math.sin(grain*2)+
          6*Math.sin(rings*.95)-14*Math.max(0,Math.sin(grain*1.16))**7+
          4*Math.sin(rings*.21+phase)+6*Math.sin(phase)+12*(noise()-.5)
        const k=(y*w+x)*4
        image.data[k]=119+shade;image.data[k+1]=77+shade*.84
        image.data[k+2]=52+shade*.69;image.data[k+3]=255
      }
    }
    c.putImageData(image,0,0)
  })
}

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
