export const releaseWindowMs=500;

// Measure once at pointer-down so the scale stays fixed during the swing.
// Reserve room below the distance label when starting near the bottom.
export function fullPullPixels(height,spaceBelow){
  return Math.max(61,Math.min(height*.44,480,spaceBelow-24));
}

export function aimStep(fine) {
  return fine ? .0055 : .031;
}

// Use a short history rather than requiring a minimum speed on every
// pointer event. Keep the power from the reversal, even on tiny putts.
export function beginStrike(drag,y,time,power){
  const samples=drag.samples??=[];
  if(y>drag.lastY+2)samples.length=0;
  const cutoff=time-55;
  while(samples.length&&samples[0].time<cutoff)samples.shift();
  // A pause at the bottom should not count against swipe speed.
  if(power>0&&drag.lastY-drag.y>=7){
    samples.push({x:drag.lastX,y:drag.lastY,time:Math.max(cutoff,drag.lastTime),power});
  }
  if(y>=drag.lastY)return null;
  for(const point of samples){
    const threshold=point.y-drag.y<45?6:9;
    if(point.y-y>=threshold)return {...point,time};
  }
  return null;
}

function tilt(dx,dy){
  // Widen each airborne swing angle by 62.5% before applying the existing response.
  const angle=Math.atan2(Math.abs(dx),dy)/1.625;
  const lateral=dy*Math.tan(angle)-1;
  if(lateral<=0)return 0;
  return Math.sign(dx)*Math.min(1,lateral/Math.max(20,dy*.6));
}

export function swipeShot(drag,x,y,airborne){
  const {strike,angle}=drag;
  if(!strike)return null;
  // A solid line already represents a qualified hit. Allow release jitter.
  const forward=strike.y-y;
  if(forward<=0)return null;
  const pull=strike.y-drag.y;
  const dx=x-strike.x;
  if(!airborne){
    const offset=Math.max(-.28,Math.min(.28,Math.atan2(dx,forward)*.35));
    return {direction:angle+offset,curve:0};
  }
  // The backswing sets the shape. The follow-through can reinforce or
  // moderate it, without turning the launch away from the player's aim.
  const shape=.65*tilt(strike.x-drag.x,pull)+.35*tilt(dx,forward);
  // Amplify after mixing so either part of the swipe can reach full curve.
  const strength=Math.min(1,Math.abs(shape)*9)**.78;
  return {direction:angle,curve:Math.sign(shape)*strength};
}

// Describe the input at release, before wind, terrain or collisions.
export function shotLabel({curve,direction},aim,airborne){
  if(!airborne){
    if(Math.abs(direction-aim)<.01)return 'Straight putt';
    return direction<aim?'Putt left':'Putt right';
  }
  const strength=Math.abs(curve);
  if(strength<.025)return 'Straight';
  const level=strength<1/3?'Low':strength<2/3?'Medium':'Heavy';
  return level+(curve<0?' draw':' slice');
}
