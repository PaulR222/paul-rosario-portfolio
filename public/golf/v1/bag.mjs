import {clubs,hole,surface,gap,yardsPerUnit,basePuttFeet} from './course.mjs';

const $=id=>document.getElementById(id);
const range=club=>club.flight?club.carry+' yd':basePuttFeet(1)+' ft';
const preference='landing-spot-auto-bag';
const groups=[
  ['Driver & woods','Driver and woods'],['Hybrids','Hybrids'],
  ['Irons','Irons'],['Wedges & putter','Wedges','Putter'],
];

// Use the same rotated axes as the game's hole and green maps. Fit the part
// still in play, leaving space around both the ball and the flag.
export function planProjection(view,ball,pin,width,height){
  const {upX,upZ}=view;
  const right=(x,z)=>-upZ*x+upX*z;
  const down=(x,z)=>-upX*x-upZ*z;
  const dx=pin[0]-ball.x,dz=pin[1]-ball.z;
  const cx=ball.x+dx/2,cz=ball.z+dz/2;
  const padding=Math.max(1.18,height/Math.max(1,height-42));
  const depth=Math.max(view.depth*.24,Math.abs(down(dx,dz))*padding,Math.abs(right(dx,dz))*height/width*1.32);
  const scale=height/depth;
  return {
    scale,
    point:(x,z)=>[width/2+right(x-cx,z-cz)*scale,height/2+down(x-cx,z-cz)*scale],
    world:(x,y)=>[cx+right(x-width/2,height/2-y)/scale,cz+down(width/2-x,y-height/2)/scale],
  };
}

export function createBag({state,teeControl,choose,aim,focusCourse,lieLabel}){
  const dialog=$('bag'),auto=$('auto-bag'),map=$('bag-map'),scene=$('bag-scene');
  const teeHome=teeControl.parentElement,teeAfter=teeControl.nextElementSibling;
  const buttons=[];
  let selected,preview,target,model,modelLoading,projection,background,view,heading;
  try{auto.checked=localStorage.getItem(preference)!=='off';}catch{/* Storage is optional. */}
  auto.onchange=()=>{
    try{localStorage.setItem(preference,auto.checked?'on':'off');}catch{/* Use the in-memory choice. */}
  };

  function describe(index){
    const club=clubs[index];
    $('bag-caption-label').textContent=index===selected?'Selected club':'Preview';
    $('bag-name').textContent=club.name;
    $('bag-range').textContent=range(club)+(club.flight?' carry':' max roll');
  }
  function hover(index){
    if(preview===index)return;
    buttons[preview]?.classList.remove('preview');
    preview=index;
    buttons[index]?.classList.add('preview');
    describe(index??selected);
    model?.highlight(selected,index);
  }
  function select(index){
    selected=index;
    choose(index);
    buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===selected)));
    hover(undefined);
    describe(index);
    model?.highlight(index);
    $('bag-use').textContent='Use '+clubs[index].name;
    draw();
  }
  for(const [title,...types] of groups){
    const group=document.createElement('div'),label=document.createElement('h3'),row=document.createElement('div');
    group.className='bag-group';
    label.className='label';
    label.textContent=title;
    row.className='bag-row';
    clubs.forEach((club,i)=>{
      if(!types.includes(club.group))return;
      const button=document.createElement('button');
      button.type='button';
      button.title=club.name+' · '+range(club);
      button.setAttribute('aria-label',button.title);
      const yards=document.createElement('small');
      yards.textContent=range(club);
      button.append(club.label,yards);
      button.onclick=()=>select(i);
      button.onpointerenter=e=>{if(e.pointerType==='mouse')hover(i);};
      button.onpointerleave=()=>hover(undefined);
      button.onfocus=()=>{if(button.matches(':focus-visible'))hover(i);};
      button.onblur=()=>hover(undefined);
      row.append(button);
      buttons[i]=button;
    });
    group.append(label,row);
    $('bag-clubs').append(group);
  }

  function draw(){
    if(!dialog.open||!view)return;
    const w=map.clientWidth,h=map.clientHeight;
    if(!w||!h)return;
    const dpr=Math.min(2,window.devicePixelRatio);
    const ctx=map.getContext('2d');
    if(map.width!==Math.round(w*dpr))map.width=Math.round(w*dpr);
    if(map.height!==Math.round(h*dpr))map.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.shadowBlur=0;
    projection=planProjection(view,state,hole.cup,w,h);
    const {scale,point}=projection;
    const [mx,my]=point(view.x,view.z);
    const [x,y]=point(state.x,state.z),[px,py]=point(...hole.cup);
    ctx.fillStyle='#223f30';
    ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#ffffff0c';ctx.lineWidth=1;
    ctx.beginPath();
    for(let i=-h;i<w;i+=10){ctx.moveTo(i,0);ctx.lineTo(i+h,h);}
    ctx.stroke();
    // Exclude the sky surrounding the playable mesh on tall holes.
    ctx.save();
    ctx.beginPath();
    for(const [sx,sz] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      ctx.lineTo(...point(sx*hole.width/2,sz*hole.length/2));
    }
    ctx.clip();
    ctx.drawImage(background,mx-view.width*scale/2,my-view.depth*scale/2,view.width*scale,view.depth*scale);
    ctx.restore();
    const club=clubs[selected];
    const format=yards=>club.flight?Math.round(yards)+' yd':Math.round(yards*3)+' ft';
    const distance=gap(state.x,state.z,hole.cup)*yardsPerUnit;
    $('bag-pin').textContent=format(distance)+' to pin';
    const direction=target?Math.atan2(target[1]-state.z,target[0]-state.x):heading;
    const reach=(club.flight?club.carry:basePuttFeet(1)/3)/yardsPerUnit;
    const end=point(state.x+Math.cos(direction)*reach,state.z+Math.sin(direction)*reach);
    function line(a,b,color,dash){
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);
      ctx.strokeStyle=color;ctx.lineWidth=2;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
    }
    function dot(a,b,r,fill,border){
      ctx.beginPath();ctx.arc(a,b,r,0,2*Math.PI);
      ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=border;ctx.lineWidth=2;ctx.stroke();
    }
    ctx.shadowColor='#102514aa';ctx.shadowBlur=3;
    line(...end,'#ffffffdf',[2,5]);
    dot(...end,4,'#193528','#d9efac');
    ctx.fillStyle='white';ctx.fillRect(px-1,py-16,2,17);
    ctx.fillStyle='#ff8050';ctx.beginPath();ctx.moveTo(px,py-17);ctx.lineTo(px+13,py-13);ctx.lineTo(px,py-8);ctx.fill();
    const measure=$('bag-measure'),title=document.createElement('strong');
    $('bag-clear').hidden=!target;
    if(target){
      const [a,b]=point(...target);
      line(a,b,'#ffdf89',[6,4]);
      dot(a,b,7,'#ffbf51','#fff9dc');
      const lie=surface(hole,...target);
      title.textContent=format(gap(state.x,state.z,target)*yardsPerUnit)+' · '+(lieLabel(lie,...target)??'Target');
      measure.replaceChildren(title,format(gap(...target,hole.cup)*yardsPerUnit)+' left to pin');
    }else{
      title.textContent='Tap map to aim';
      measure.replaceChildren(title,'Dotted line shows max range');
    }
    dot(x,y,5,'#fff9ec','#143628');
  }
  function mark(x,y){
    if(!projection||x<0||x>map.clientWidth||y<0||y>map.clientHeight)return;
    const next=projection.world(x,y);
    if(surface(hole,...next)==='out'||gap(state.x,state.z,next)<.001)return;
    target=next;
    draw();
  }
  map.onpointerdown=event=>{
    if(event.button!==0)return;
    map.setPointerCapture(event.pointerId);
    mark(event.offsetX,event.offsetY);
  };
  map.onpointermove=event=>{
    if(map.hasPointerCapture(event.pointerId))mark(event.offsetX,event.offsetY);
  };
  map.onkeydown=event=>{
    if(!projection)return;
    const step=event.shiftKey?10:2;
    const delta={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[event.key];
    if(delta){
      event.preventDefault();
      const [x,y]=projection.point(...(target??hole.cup));
      mark(x+delta[0],y+delta[1]);
    }else if(['Backspace','Delete'].includes(event.key)){
      event.preventDefault();
      target=undefined;draw();
    }
  };
  $('bag-clear').onclick=()=>{target=undefined;draw();};
  const resize=new ResizeObserver(()=>{if(dialog.open){draw();model?.resize();}});
  resize.observe(map);resize.observe(scene);
  function close(apply){
    hover(undefined);
    if(apply&&target)aim(...target);
    dialog.close();
    teeHome.insertBefore(teeControl,teeAfter);
    model?.pause();
    target=undefined;
    focusCourse();
  }
  $('bag-close').onclick=()=>close(false);
  $('bag-use').onclick=()=>close(true);
  dialog.oncancel=event=>{event.preventDefault();close(false);};

  return {
    get open(){return dialog.open;},
    get automatic(){return auto.checked;},
    setMap(image,viewport){
      background=image;
      view={...viewport};
      draw();
    },
    show(index,angle,stroke,lie,penalty){
      if(dialog.open)return;
      heading=angle;
      $('bag-hole').textContent='Hole '+hole.number+'  ·  Par '+hole.par+'  ·  Shot '+stroke;
      $('bag-title').textContent=hole.name;
      const pin=document.createElement('strong');pin.id='bag-pin';
      $('bag-situation').replaceChildren(pin,lie+(penalty?' · '+penalty:''));
      $('bag-tee').append(teeControl);
      dialog.showModal();
      dialog.querySelector('.bag-body').scrollTop=0;
      select(index);
      if(model){
        model.resize();
      }else if(!modelLoading){
        modelLoading=true;
        import('./cart.mjs').then(({createCart})=>{
          model=createCart(scene,clubs,select,hover);
          if(dialog.open){model.resize();model.highlight(selected,preview);}
        }).catch(error=>{
          console.warn('Cart unavailable, using club list.',error);
          scene.hidden=true;
        });
      }
    },
    dispose(){resize.disconnect();model?.dispose();},
  };
}
