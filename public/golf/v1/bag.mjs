import {clubPlay} from './club-play.mjs';
import {clubs,hole,surface,onTee,isFringe,yardsToGreen,gap,yardsPerUnit,basePuttFeet,clubForDistance} from './course.mjs';

const $=id=>document.getElementById(id);
const range=(club,strength=1)=>club.flight?Math.round(club.carry*strength)+' yd':basePuttFeet(1)+' ft';
const groups=new Set(clubs.map(club=>club.group));

// Use the same rotated axes as the game's hole and green maps. Fit the part
// still in play, leaving space around both the ball and the flag.
export function planProjection(view,ball,pin,width,height,reach=0){
  const {upX,upZ}=view;
  const right=(x,z)=>-upZ*x+upX*z;
  const down=(x,z)=>-upX*x-upZ*z;
  const dx=pin[0]-ball.x,dz=pin[1]-ball.z;
  const px=right(dx,dz),py=down(dx,dz),distance=Math.hypot(px,py);
  // Frame the maximum reach from this lie, independently of the target.
  // Keep the original framing when the boundary fits beyond the flag.
  const factor=distance?Math.max(1,reach/distance):1;
  const farX=px*factor,farY=distance?py*factor:-reach;
  const padding=Math.max(1.18,height/Math.max(1,height-42));
  const depth=Math.max(view.depth*.24,Math.abs(farY)*padding,Math.abs(farX)*height/width*1.32);
  const scale=height/depth;
  const halfW=width/(2*scale*1.32),halfH=depth/(2*padding);
  const center=(pin,far,half)=>Math.sign(far)*Math.max(Math.abs(pin)/2,Math.abs(far)-half);
  const centerX=center(px,farX,halfW),centerY=center(py,farY,halfH);
  const cx=ball.x+right(centerX,-centerY),cz=ball.z+down(-centerX,centerY);
  return {
    scale,
    point:(x,z)=>[width/2+right(x-cx,z-cz)*scale,height/2+down(x-cx,z-cz)*scale],
    world:(x,y)=>[cx+right(x-width/2,height/2-y)/scale,cz+down(width/2-x,y-height/2)/scale],
  };
}

const clubReach=(club,strength=1)=>(club.flight?club.carry*strength:basePuttFeet(1)/3)/yardsPerUnit;

// Risky shots are still playable. Compare actual carry after lie penalties,
// since the longest available club by rated yardage can lose more distance.
export function longestPlay(plays){
  let index,reach=0;
  for(const [i,play] of plays.entries()){
    if(play.blocked)continue;
    const distance=clubReach(clubs[i],play.strength);
    if(distance>reach){index=i;reach=distance;}
  }
  return {index,reach};
}

// Use map coordinates so the forward half always faces the pin, including
// on a rotated green or after a shot has gone past the hole.
export function drawReach(ctx,x,y,px,py,radius){
  const forward=px===x&&py===y?-Math.PI/2:Math.atan2(py-y,px-x);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x,y,radius,forward-Math.PI/2,forward+Math.PI/2);
  ctx.lineCap='round';
  ctx.setLineDash([0,Math.min(8,Math.max(5,radius*.065))]);
  // A dark rim keeps the dots distinct over sand and pale grass.
  ctx.lineWidth=4.5;ctx.strokeStyle='#0b291fbb';ctx.stroke();
  ctx.lineWidth=2.75;ctx.strokeStyle='#d9ff89';ctx.stroke();
  ctx.restore();
  return forward;
}

// Keep the chosen bearing when dragging beyond the longest playable club.
export function limitTarget(ball,target,club,strength=1){
  const distance=gap(ball.x,ball.z,target),reach=clubReach(club,strength);
  if(distance<=reach)return target;
  const scale=reach/distance;
  return [ball.x+(target[0]-ball.x)*scale,ball.z+(target[1]-ball.z)*scale];
}

// Use the raw pointer distance, independent of the previous club. Only
// constrain the target once the best available club has been chosen.
export function planTarget(ball,point,plays,putting=false,maximum=longestPlay(plays)){
  const distance=gap(ball.x,ball.z,point);
  if(distance<.001)return null;
  const yards=distance*yardsPerUnit;
  const range=putting?yards:Math.round(yards);
  let index=clubForDistance(range,plays,putting);
  // Aiming beyond every safe club can require a higher-spread recovery shot.
  if(range>clubReach(clubs[index],plays[index].strength)*yardsPerUnit)index=maximum.index;
  return {index,target:limitTarget(ball,point,clubs[index],plays[index].strength)};
}

// Both distances use the same units. A putter on the fringe still reads in feet.
export function planDistances(ball,target,pin,feet){
  const format=distance=>Math.round(distance*yardsPerUnit*(feet?3:1))+(feet?' ft':' yd');
  return [format(gap(ball.x,ball.z,target)),format(gap(...target,pin))];
}

// Try either side of the anchor, then move vertically for short shots where
// the two labels, the flag and the target would otherwise cover one another.
export function tagPosition(x,y,width,height,w,h,obstacles){
  const left=Math.max(3,x-width-11),right=Math.min(w-width-3,x+11);
  const sides=x<w/2?[right,left]:[left,right];
  const clampY=v=>Math.max(3,Math.min(h-height-3,v));
  for(const dy of [0,height+5,-height-5,2*height+10,-2*height-10,3*height+15,-3*height-15]){
    const top=clampY(y-height/2+dy);
    for(const start of sides){
      if(start<3||start+width>w-3)continue;
      if(obstacles.every(([a,b,c,d])=>start+width+3<=a||start>=c+3||top+height+3<=b||top>=d+3))
        return [start,top,start+width,top+height];
    }
  }
  const top=clampY(y-height/2);
  return [sides[0],top,sides[0]+width,top+height];
}

function drawTag(ctx,x,y,text,pin,w,h,obstacles){
  const small=w<215,height=small?20:24;
  ctx.save();
  ctx.font='bold '+(small?11:13)+'px system-ui,sans-serif';
  const icon=pin?13:0;
  const width=Math.ceil(ctx.measureText(text).width)+icon+(small?12:16);
  const box=tagPosition(x,y,width,height,w,h,obstacles);
  obstacles.push(box);
  const [left,top]=box,mid=top+height/2;
  ctx.beginPath();ctx.roundRect(left,top,width,height,6);
  ctx.fillStyle=pin?'#102d25':'#ffcf6a';ctx.fill();
  ctx.shadowBlur=0;
  ctx.strokeStyle=pin?'#ffffffb0':'#fff1c2';ctx.lineWidth=1;ctx.stroke();
  ctx.fillStyle=pin?'white':'#172b21';
  if(pin){
    const pole=left+(small?7:9);
    ctx.fillRect(pole,mid-5,1,11);
    ctx.beginPath();ctx.moveTo(pole,mid-5);ctx.lineTo(pole+8,mid-2);ctx.lineTo(pole,mid+1);ctx.fill();
  }
  ctx.textBaseline='middle';ctx.textAlign='center';
  ctx.fillText(text,left+(width+icon)/2,mid);
  ctx.restore();
}

export function autoOpenBag(lie,distanceToGreen){
  return lie!=='green'&&!isFringe(lie,distanceToGreen);
}

export function createBag({state,choose,aim,focusCourse,lieLabel,lightweight,rattle}){
  const dialog=$('bag'),map=$('bag-map'),scene=$('bag-scene');
  const buttons=[];
  const inspect=$('bag-inspect'),resetAngle=$('bag-angle-reset'),panel=$('bag-view');
  const rackLabel=scene.getAttribute('aria-label');
  function inspectClub(open){
    panel.classList.toggle('inspecting',open);
    inspect.setAttribute('aria-pressed',String(open));
    inspect.setAttribute('aria-label',open?'Return to club rack':'Inspect club');
    inspect.title=open?'Return to club rack':'Inspect club';
    inspect.querySelector('span').textContent=open?'Bag':'Inspect';
    scene.setAttribute('aria-label',open?'Rotate club with arrow keys. Press Home to reset.':rackLabel);
    scene.tabIndex=open?0:-1;
    model?.expand(open);
  }
  inspect.onclick=()=>{
    const open=!panel.classList.contains('inspecting');
    inspectClub(open);
    if(open)scene.focus({preventScroll:true});
  };
  resetAngle.onclick=()=>model?.resetView();
  const expand=$('bag-expand'),rack=$('bag-clubs');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const zoom=$('bag-zoom');
  let plays,maximum,zoomed;
  function setZoom(closeUp){
    zoomed=closeUp;
    zoom.textContent=closeUp?'−':'+';
    zoom.title=closeUp?'Show full range':'Zoom in on the green';
    zoom.setAttribute('aria-label',zoom.title);
  }
  zoom.onclick=()=>{setZoom(!zoomed);draw();};
  let selected,preview,target,keyboardSpot,model,cartModule,projection,background,view,heading;
  let putting,lastPick,disposed=false;
  function updateMotion(){
    dialog.classList.toggle('still',reduced.matches);
    model?.setMotion(!reduced.matches);
  }
  reduced.addEventListener('change',updateMotion);
  updateMotion();

  function centerSelection(){
    if(!dialog.open||rack.scrollWidth<=rack.clientWidth)return;
    const tile=buttons[selected];
    rack.scrollLeft=tile.offsetLeft+(tile.offsetWidth-rack.clientWidth)/2;
  }
  function expandRack(all){
    dialog.classList.toggle('all-clubs',all);
    expand.setAttribute('aria-expanded',String(all));
    expand.textContent=all?'Show less':'All clubs';
    if(!all)centerSelection();
  }
  expand.onclick=()=>expandRack(!dialog.classList.contains('all-clubs'));

  function describe(index){
    const club=clubs[index];
    const {blocked,strength}=plays[index];
    $('bag-name').textContent=club.name;
    $('bag-range').textContent=blocked||(range(club,strength)+(club.flight?' carry':' max roll'));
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
    buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===selected)));
    hover(undefined);
    describe(index);
    model?.highlight(index);
    $('bag-spread').hidden=!plays[index].risky;
    $('bag-use').textContent='Use '+clubs[index].name;
    draw();
  }
  // The 3D rack and the list have identical click and touch behavior.
  function pick(index,event){
    if(plays[index].blocked){
      lastPick=undefined;
      hover(index);
      return;
    }
    const now=event.timeStamp;
    const twice=event.detail>0&&lastPick?.index===index&&lastPick.source===event.currentTarget&&
      (event.detail===2||now-lastPick.time<330);
    const changed=index!==selected;
    if(changed)select(index);
    if(twice){
      close(true);
      return;
    }
    lastPick=event.detail>0?{index,time:now,source:event.currentTarget}:undefined;
    if(changed)rattle();
    if(event.currentTarget===scene)centerSelection();
  }
  for(const type of groups){
    const group=document.createElement('div'),label=document.createElement('h3'),row=document.createElement('div');
    group.className='bag-group';
    label.className='label';
    label.textContent=type==='Driver and woods'?'Driver & woods':type;
    row.className='bag-row';
    clubs.forEach((club,i)=>{
      if(club.group!==type)return;
      const button=document.createElement('button');
      button.type='button';
      const yards=document.createElement('small');
      button.append(club.label,yards);
      button.onclick=event=>pick(i,event);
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
    const club=clubs[selected];
    const reach=clubReach(club,plays[selected].strength);
    projection=planProjection(view,state,hole.cup,w,h,zoomed?0:maximum.reach);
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
    const radius=maximum.reach*scale;
    const forward=drawReach(ctx,x,y,px,py,radius);
    function line(from,to,color,dash){
      ctx.beginPath();ctx.moveTo(...from);ctx.lineTo(...to);
      ctx.strokeStyle=color;ctx.lineWidth=2;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
    }
    function dot(a,b,r,fill,border){
      ctx.beginPath();ctx.arc(a,b,r,0,2*Math.PI);
      ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=border;ctx.lineWidth=2;ctx.stroke();
    }
    ctx.shadowColor='#102514aa';ctx.shadowBlur=3;
    const spot=target??[state.x+Math.cos(heading)*reach,state.z+Math.sin(heading)*reach];
    const [a,b]=point(...spot);
    const visible=a>=0&&a<=w&&b>=0&&b<=h&&surface(hole,...spot)!=='out';
    keyboardSpot=visible?spot:hole.cup;
    const clear=$('bag-clear'),measure=$('bag-measure');
    clear.hidden=!target;
    if(visible){
      line([x,y],[a,b],'#ffdf89',[6,4]);
      line([a,b],[px,py],'#ffffff',[3,4]);
      dot(a,b,6,'#ffbf51','#fff9dc');
    }
    ctx.fillStyle='white';ctx.fillRect(px-1,py-16,2,17);
    ctx.fillStyle='#ff8050';ctx.beginPath();ctx.moveTo(px,py-17);ctx.lineTo(px+13,py-13);ctx.lineTo(px,py-8);ctx.fill();
    dot(x,y,5,'#fff9ec','#143628');
    const feet=!club.flight||surface(hole,state.x,state.z)==='green';
    const [out,remaining]=planDistances(state,visible?spot:[state.x,state.z],hole.cup,feet);
    const obstacles=[[px-2,py-18,px+14,py+2],[x-6,y-6,x+6,y+6]];
    if(!zoom.hidden)obstacles.push([zoom.offsetLeft,0,w,zoom.offsetTop+zoom.offsetHeight]);
    if(target)obstacles.push([clear.offsetLeft,clear.offsetTop,w,h]);
    if(visible){
      obstacles.push([a-7,b-7,a+7,b+7]);
      drawTag(ctx,a,b,out,false,w,h,obstacles);
      drawTag(ctx,(a+px)/2,(b+py)/2,remaining,true,w,h,obstacles);
      const lie=lieLabel(surface(hole,...spot),...spot);
      measure.textContent=club.name+', '+out+' to '+(lie??'target')+', '+remaining+' to pin';
    }else{
      // A full club can reach beyond the map on short approaches.
      drawTag(ctx,px,py,remaining,true,w,h,obstacles);
      measure.textContent=remaining+' to pin';
    }
    // Label the fixed boundary separately when the yellow target is shorter.
    // The pin, target and their readouts always have priority on small maps.
    if(!zoomed&&(!visible||gap(state.x,state.z,spot)<maximum.reach-.05)){
      ctx.save();
      ctx.font='bold '+(w<215?10:11)+'px system-ui,sans-serif';
      const text=Math.round(maximum.reach*yardsPerUnit)+' yd max';
      const half=Math.ceil(ctx.measureText(text).width/2)+6;
      for(const offset of [0,-.36,.36,-.7,.7]){
        const cx=x+Math.cos(forward+offset)*radius,cy=y+Math.sin(forward+offset)*radius;
        if(cx<half+3||cx>w-half-3||cy<13||cy>h-13)continue;
        if(obstacles.some(([l,t,r,b])=>cx+half+3>l&&cx-half-3<r&&cy+13>t&&cy-13<b))continue;
        ctx.beginPath();ctx.roundRect(cx-half,cy-10,half*2,20,6);
        ctx.fillStyle='#102d25';ctx.fill();
        ctx.strokeStyle='#d9ff89';ctx.lineWidth=1;ctx.stroke();
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#d9ff89';
        ctx.fillText(text,cx,cy);
        break;
      }
      ctx.restore();
    }
  }
  function mark(x,y){
    if(!projection||x<0||x>map.clientWidth||y<0||y>map.clientHeight)return;
    const plan=planTarget(state,projection.world(x,y),plays,putting,maximum);
    if(!plan||surface(hole,...plan.target)==='out')return;
    target=plan.target;
    lastPick=undefined;
    if(plan.index===selected)draw();
    else{
      select(plan.index);
      centerSelection();
    }
  }
  // The map can still be scaling in when the player first touches it.
  // Convert viewport coordinates to the CSS pixels used by planProjection.
  function markPointer(event){
    const rect=map.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    mark((event.clientX-rect.left)*map.clientWidth/rect.width,
      (event.clientY-rect.top)*map.clientHeight/rect.height);
  }
  map.onpointerdown=event=>{
    if(event.button!==0||!event.isPrimary)return;
    try{map.setPointerCapture(event.pointerId);}catch{/* The tap already ended. */}
    markPointer(event);
  };
  map.onpointermove=map.onpointerup=event=>{
    if(event.isPrimary&&map.hasPointerCapture(event.pointerId))markPointer(event);
  };
  map.onkeydown=event=>{
    if(!projection)return;
    const step=event.shiftKey?10:2;
    const delta={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[event.key];
    if(delta){
      event.preventDefault();
      const [x,y]=projection.point(...keyboardSpot);
      mark(x+delta[0],y+delta[1]);
    }else if(['Backspace','Delete'].includes(event.key)){
      event.preventDefault();
      target=undefined;draw();
    }
  };
  $('bag-clear').onclick=()=>{target=undefined;draw();};
  const resize=new ResizeObserver(()=>{
    if(dialog.open){draw();centerSelection();model?.resize();}
  });
  resize.observe(map);resize.observe(scene);
  function close(apply){
    if(!dialog.open)return;
    hover(undefined);
    if(apply){
      choose(selected);
      if(target)aim(...target);
      if(!lastPick||performance.now()-lastPick.time>350)rattle();
    }
    dialog.close();
    model?.pause();
    inspectClub(false);
    target=undefined;
    focusCourse(apply&&!dialog.classList.contains('still'));
  }
  $('bag-close').onclick=()=>close(false);
  $('bag-use').onclick=()=>close(true);
  dialog.oncancel=event=>{event.preventDefault();close(false);};

  // Backdrop clicks target the dialog itself. A drag out of the map or
  // club rack should never discard the player's selection.
  function onBackdrop(event){
    if(event.target!==dialog)return false;
    const {left,right,top,bottom}=dialog.getBoundingClientRect();
    return event.clientX<left||event.clientX>=right||event.clientY<top||event.clientY>=bottom;
  }
  let pressedOutside=false;
  dialog.onpointerdown=event=>{pressedOutside=event.button===0&&onBackdrop(event);};
  dialog.onpointercancel=()=>{pressedOutside=false;};
  dialog.onclick=event=>{
    if(pressedOutside&&onBackdrop(event))close(false);
    pressedOutside=false;
  };

  function confirmKey(event){
    if(!dialog.open||event.key!=='Enter'||event.altKey||event.ctrlKey||event.metaKey||event.isComposing)return;
    // Keep native actions for the clear, disclosure and cancel controls.
    if(event.target.closest('#bag-close,#bag-clear,#bag-zoom,#bag-expand,#bag-inspect,#bag-angle-reset,#bag-preview'))return;
    event.preventDefault();
    if(event.repeat)return;
    const index=buttons.indexOf(event.target);
    if(index!==-1){
      if(plays[index].blocked){hover(index);return;}
      select(index);
    }
    close(true);
  }
  document.addEventListener('keydown',confirmKey);

  // Fetch the small cart module after the first course frame. Only allocate a
  // second graphics context when the player actually opens the bag.
  function preload(){
    return cartModule??=import('./cart.mjs?v=clubs-2').catch(error=>{
      console.warn('Cart unavailable, using club list.',error);
      scene.hidden=true;
    });
  }
  async function showCart(){
    if(!model){
      const cart=await preload();
      if(!cart||disposed||!dialog.open||model)return;
      try{model=cart.createCart(scene,clubs,pick,hover,lightweight(),()=>inspect.click());}
      catch(error){
        console.warn('Cart unavailable, using club list.',error);
        scene.hidden=true;
        return;
      }
    }
    model.show(selected,preview,!dialog.classList.contains('still'),plays);
    inspect.hidden=false;
  }

  return {
    preload,
    get open(){return dialog.open;},
    // Keep the draft club and target while the camera flies over the hole.
    preview(){
      if(!dialog.open)return;
      hover(undefined);
      dialog.close();
      model?.pause();
      return resume=>{
        if(!resume){target=undefined;return;}
        dialog.showModal();
        draw();
        centerSelection();
        showCart();
      };
    },
    automatic(){
      const {x,z}=state;
      return autoOpenBag(surface(hole,x,z),yardsToGreen(hole,x,z));
    },
    setMap(image,viewport){
      background=image;
      view={...viewport};
      draw();
    },
    show(index,angle,stroke){
      if(dialog.open)return;
      const lie=surface(hole,state.x,state.z);
      const atTee=onTee(hole,state.x,state.z);
      putting=!autoOpenBag(lie,yardsToGreen(hole,state.x,state.z));
      plays=clubs.map(club=>clubPlay(lie,club,atTee));
      maximum=longestPlay(plays);
      setZoom(false);
      zoom.hidden=gap(state.x,state.z,hole.cup)>=maximum.reach*.6;
      map.setAttribute('aria-description','Maximum carry is '+range(clubs[maximum.index],plays[maximum.index].strength)+' with '+clubs[maximum.index].name+'.');
      buttons.forEach((button,i)=>{
        const {blocked,risky,strength}=plays[i];
        const club=clubs[i];
        button.setAttribute('aria-disabled',String(Boolean(blocked)));
        button.classList.toggle('risky',Boolean(risky));
        button.querySelector('small').textContent=range(club,strength);
        button.title=club.name+' · '+(blocked||(range(club,strength)+(risky?' · Increased spread':'')));
        button.setAttribute('aria-label',button.title);
      });
      lastPick=undefined;
      heading=angle;
      $('bag-hole').textContent='Hole '+hole.number+'  ·  Par '+hole.par+'  ·  Shot '+stroke;
      $('bag-title').textContent=hole.name;
      dialog.showModal();
      dialog.querySelector('.bag-body').scrollTop=0;
      select(index);
      expandRack(false);
      showCart();
    },
    dispose(){
      disposed=true;
      document.removeEventListener('keydown',confirmKey);
      reduced.removeEventListener('change',updateMotion);
      resize.disconnect();
      model?.dispose();
    },
  };
}
