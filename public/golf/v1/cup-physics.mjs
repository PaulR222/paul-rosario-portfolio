export function makeCup([cx,cz],opening,radius,depth,gravity) {
  let drop=0,fallSpeed=0,active=false;

  function reset() {
    drop=fallSpeed=0;
    active=false;
  }

  function enterFromAir(ball,{vx,vy,vz}) {
    if(vy>=0||Math.hypot(ball.x-cx,ball.z-cz)>opening-radius)return false;
    // The ball must have room to descend past the lip before its path reaches the far edge.
    const time=2*radius/(Math.sqrt(vy*vy+2*gravity*radius)-vy);
    if(Math.hypot(ball.x+vx*time-cx,ball.z+vz*time-cz)>opening-radius)return false;
    reset();
    fallSpeed=-vy;
    ball.vx=vx;
    ball.vz=vz;
    return true;
  }

  function rollAcross(ball,from,dt) {
    const dx=ball.x-from.x,dz=ball.z-from.z;
    const travel=Math.hypot(dx,dz);
    if(Math.hypot(from.x-cx,from.z-cz)>opening+travel){
      reset();
      return false;
    }

    // Sweep the lip in short increments so a fast ball cannot tunnel across the cup.
    const slices=Math.max(1,Math.ceil(travel/(radius*.24)),Math.ceil(dt*240));
    const slice=dt/slices;
    for(let i=1;i<=slices;i++){
      const x=from.x+dx*i/slices,z=from.z+dz*i/slices;
      const distance=Math.hypot(x-cx,z-cz);
      const inset=opening-distance;
      if(inset<=0){
        reset();
        continue;
      }
      active=inset>radius*.12;
      drop=Math.max(0,drop+(fallSpeed+gravity*slice/2)*slice);
      fallSpeed+=gravity*slice;

      if(inset<radius){
        // The ball's underside can rest on the circular lip as its center rolls past it.
        const support=Math.sqrt(radius*radius-inset*inset);
        const limit=radius-support;
        if(drop>=limit){
          drop=limit;
          const nx=(x-cx)/distance,nz=(z-cz)/distance;
          const slope=inset/support;
          const outward=ball.vx*nx+ball.vz*nz;
          // The lip takes momentum from the outward component and preserves the tangent.
          const impulse=Math.max(0,fallSpeed+slope*outward)/(1+slope*slope);
          fallSpeed-=impulse;
          ball.vx-=impulse*slope*nx;
          ball.vz-=impulse*slope*nz;
        }
      }else if(drop>=radius*.8&&fallSpeed>=0){
        ball.x=x;
        ball.z=z;
        return true;
      }
    }
    return false;
  }

  function fall(ball,dt) {
    const ticks=Math.max(1,Math.ceil(dt*240));
    const tick=dt/ticks;
    const wall=opening-radius;
    for(let i=0;i<ticks;i++){
      ball.x+=ball.vx*tick;
      ball.z+=ball.vz*tick;
      const dx=ball.x-cx,dz=ball.z-cz;
      const distance=Math.hypot(dx,dz);
      if(distance>wall){
        const nx=dx/distance,nz=dz/distance;
        ball.x=cx+nx*wall;
        ball.z=cz+nz*wall;
        const outward=Math.max(0,ball.vx*nx+ball.vz*nz);
        ball.vx-=1.28*outward*nx;
        ball.vz-=1.28*outward*nz;
      }
      drop+=(fallSpeed+gravity*tick/2)*tick;
      fallSpeed+=gravity*tick;
      if(drop>=depth){
        drop=depth;
        ball.vx=ball.vz=0;
        return true;
      }
    }
    return false;
  }

  return {reset,enterFromAir,rollAcross,fall,get drop(){return drop;},get active(){return active;}};
}
