export const releaseWindowMs=350;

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
  // Use the lowest point before the upswing. On a flat turn, use the last
  // position so sideways motion during the pull cannot leak into the hit.
  let point;
  for(const sample of samples){
    if(!point||sample.y>=point.y)point=sample;
  }
  if(point){
    const threshold=point.y-drag.y<45?6:9;
    if(point.y-y>=threshold)return {...point,time};
  }
  return null;
}

export function swipeShot(drag,x,y,airborne){
  const {strike,angle}=drag;
  if(!strike)return null;
  // A solid line already represents a qualified hit. Allow release jitter.
  const forward=strike.y-y;
  if(forward<=0)return null;
  const dx=x-strike.x;
  if(!airborne){
    const offset=Math.max(-.28,Math.min(.28,Math.atan2(dx,forward)*.35));
    return {direction:angle+offset,curve:0};
  }
  // Measure only the solid line against screen vertical. Normalize to the
  // calibrated 150px swipe so short and long strokes at the same angle agree.
  const tilt=Math.atan2(dx,forward);
  const lateral=Math.max(0,150*Math.tan(Math.abs(tilt)/1.30)-1);
  const strength=Math.min(1,lateral*.035)**.78;
  return {direction:angle,curve:strength===0?0:Math.sign(tilt)*strength};
}

// Maximum sideways miss as a fraction of carry, before wind and ground contact.
const spread={tee:.012,fairway:.015,firstCut:.020,rough:.025,tallRough:.033,sand:.040,green:.012};

export function launchHeading(aim,lie,airborne,random=Math.random){
  if(!airborne)return aim;
  // Sample once per swing. A triangular distribution favors the intended line
  // equally on either side. Rotate the launch direction without changing spin.
  const miss=(random()-random())*(spread[lie]??spread.fairway);
  return aim+Math.asin(miss);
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
