/** Repeatable scenario inputs for the current hole. All state belongs to a benchmark page. */
import {makeShot,flightPoint} from '../course.mjs';
import {firstTreeHit} from '../tree-physics.mjs';

export function setupGameBenchmark(game) {
  const { monitor, hole, clubs, surface, ground, metresPerUnit, yardsPerUnit, state }=game;
  let watch;
  const clubIndex=label=>clubs.findIndex(club=>club.label===label);
  const radius=.04267/metresPerUnit;
  function greenStart(targetYards){
    const [x,z]=hole.cup;
    for(let distance=targetYards;distance>=.3;distance*=.83){
      for(let index=0;index<16;index++){
        const heading=index*Math.PI/8;
        const point=[x+Math.cos(heading)*distance/yardsPerUnit,z+Math.sin(heading)*distance/yardsPerUnit];
        if(surface(hole,...point)==='green')return point;
      }
    }
    throw new Error('No playable starting point on the green');
  }
  function findSand(){
    for(const polygon of hole.bunkers){
      const center=[0,1].map(axis=>polygon.reduce((sum,point)=>sum+point[axis],0)/polygon.length);
      if(surface(hole,...center)==='sand')return center;
    }
    throw new Error('No benchmark bunker point on this hole');
  }
  function chooseShot(kind){
    const putts={short:[2,.35],medium:[6,.55],long:[10,.8],cup:[.5,.22],'lip-out':[1.4,.65]};
    if(putts[kind]){
      const [distance,power]=putts[kind];
      const target=kind==='lip-out'?[hole.cup[0],hole.cup[1]+radius*2]:hole.cup;
      return {point:greenStart(distance),target,club:'PT',power};
    }
    if(kind==='iron')return {point:hole.tee,target:hole.cup,club:'7I',power:.76};
    if(kind==='water'){
      const dx=hole.width/hole.maskWidth,dz=hole.length/hole.maskHeight;
      for(let row=1;row<hole.maskHeight-1;row++){
        for(let col=1;col<hole.maskWidth-1;col++){
          const x=(col+.5)*dx-hole.width/2,z=(row+.5)*dz-hole.length/2;
          if(surface(hole,x,z)!=='water')continue;
          for(const [ox,oz] of [[dx,0],[-dx,0],[0,dz],[0,-dz]]){
            const point=[x+ox,z+oz];
            if(['rough','tallRough','fairway','firstCut'].includes(surface(hole,...point))){
              return {point,target:[x,z],club:'PT',power:.85};
            }
          }
        }
      }
      throw new Error('No reachable water boundary on this hole');
    }
    if(kind==='sand')return {point:findSand(),target:hole.cup,club:'SW',power:.6};
    if(kind==='canopy'){
      const trees=game.trees(),club=clubs[clubIndex('LW')],canopiesHit=new Set();
      for(const tree of trees.slice(0,30)){
        for(const distance of [3,4,5,2.5]){
          for(const side of [.27,-.27,.38,-.38]){
            const point=[tree.x+side*tree.scale,tree.z+distance];
            const target=[point[0],tree.z];
            if(Math.abs(point[0])>=hole.width/2||Math.abs(point[1])>=hole.length/2)continue;
            const shot=makeShot(hole,club,{x:point[0],z:point[1]},-Math.PI/2,.94);
            let previous={x:point[0],z:point[1],y:shot.startY+radius};
            for(let time=1/120;time<shot.duration;time+=1/120){
              const next=flightPoint(shot,time);
              next.y+=radius;
              if(next.y<ground(hole,next.x,next.z))break;
              const hit=firstTreeHit(trees,previous,next,radius,canopiesHit);
              if(hit?.type==='canopy')return {point,target,club:'LW',power:.94};
              if(hit)break;
              previous=next;
            }
          }
        }
      }
      throw new Error('No canopy trajectory found for this hole');
    }
    if(kind==='trunk'){
      const tree=game.trees().find(t=>Math.abs(t.x)<hole.width/2-2&&Math.abs(t.z)<hole.length/2-2);
      if(!tree)throw new Error('No benchmark tree on this hole');
      return {point:[tree.x,tree.z+.15],target:[tree.x,tree.z],club:'PT',power:.9};
    }
    return {point:hole.tee,target:hole.aimPoints.length>2?hole.aimPoints[1]:hole.cup,club:'DR',power:1};
  }
  function start(kind){
    game.restart(true);
    const input=chooseShot(kind);
    const [x,z]=input.point;
    const groundY=ground(hole,x,z);
    let maxHeight=0,maxPostImpactClearance=0,lastState,landing,rollDistance=0,postImpactPath=0,wasRolling=false;
    const contacts=new Set();
    const watcher={
      contact(type){contacts.add(type);},
      land(position,velocity,age){
        if(landing)return;
        const horizontal=velocity?Math.hypot(velocity.vx,velocity.vz):null;
        landing={
          carryYards:Math.hypot(position.x-x,position.z-z)*yardsPerUnit,
          flightSeconds:age,velocityMetresPerSecond:velocity?Math.hypot(horizontal,velocity.vy)*metresPerUnit:null,
          angleDegrees:velocity?Math.atan2(-velocity.vy,horizontal)*180/Math.PI:null,
          x:position.x,z:position.z,lie:surface(hole,position.x,position.z),
        };
      },
      sample(position,height,phase){
        maxHeight=Math.max(maxHeight,(height-groundY-radius/2)*metresPerUnit);
        if(landing&&phase!=='holed'&&phase!=='sinking'){
          maxPostImpactClearance=Math.max(maxPostImpactClearance,(height-ground(hole,position.x,position.z)-radius/2)*metresPerUnit);
        }
        if(lastState){
          const travel=Math.hypot(position.x-lastState.x,position.z-lastState.z)*yardsPerUnit;
          if(wasRolling)rollDistance+=travel;
          if(landing&&lastState.afterLanding)postImpactPath+=travel;
        }
        lastState={x:position.x,z:position.z,afterLanding:Boolean(landing)};
        wasRolling=phase==='rolling'||phase==='sinking';
      },
    };
    watch=()=>{
      const outcome=game.outcome();
      return {kind,input,contacts:[...contacts],maxHeightMetres:maxHeight,landing:landing??null,
        maxPostImpactClearanceMetres:maxPostImpactClearance,rollPathYards:rollDistance,postImpactPathYards:postImpactPath,
        final:{x:lastState?.x??x,z:lastState?.z??z},totalYards:Math.hypot(state.x-x,state.z-z)*yardsPerUnit,
        lipOut:/lipped out/i.test(outcome.message),...outcome};
    };
    game.watch(watcher);
    game.place(x,z,clubIndex(input.club),input.target,input.power);
    game.strike();
  }
  function prepare(key){
    game.setMotion(undefined);
    game.watch(undefined);
    game.setView('follow');
    game.setContours(false);
    game.restart(true);
    if(key==='camera'||key==='vegetation'){
      if(key==='vegetation'){
        const tree=game.trees().find(tree=>['rough','tallRough'].includes(surface(hole,tree.x,tree.z)));
        if(tree)game.place(tree.x,tree.z,clubIndex('DR'),hole.cup,0);
      }
      let startTime;
      game.setMotion(now=>{
        startTime??=now;
        const age=(now-startTime)/1000;
        game.moveCamera(age*Math.PI/6,1+.35*Math.sin(age));
      });
    }
    if(key==='overhead'||key==='putting'){
      const point=greenStart(4);
      game.place(...point,clubIndex('PT'),hole.cup,0);
      game.setView('green-overhead');
      game.setContours(true);
    }
  }
  async function loadHole(number,signal){
    const frame=document.createElement('iframe');
    frame.width='960';
    frame.height='720';
    frame.style.cssText='position:absolute;top:0;left:-10000px';
    frame.setAttribute('aria-hidden','true');
    const params=new URLSearchParams({hole:String(number),debug:'performance',benchmark:'1',lab:'1'});
    if(game.options.has('quality'))params.set('quality',game.options.get('quality'));
    if(game.options.get('physics')==='classic')params.set('physics','classic');
    frame.src='?'+params;
    const start=performance.now();
    document.body.append(frame);
    try{
      for(let i=0;i<300;i++){
        signal.throwIfAborted();
        const child=frame.contentWindow?.landingSpotBenchmark;
        if(child){
          child.renderInitial();
          const report=child.snapshot();
          const shaderWarning=report.counters.errors||report.counters.contextLost;
          const readyMs=performance.now()-start;
          const shot=child.regression('driver',[1000/60]);
          // A report stored by the parent must not retain the child window's objects.
          return JSON.parse(JSON.stringify({hole:number,ok:report.game.hole===number&&!shaderWarning&&shot.settled,
            readyMs,loading:report.timeline,game:report.game,shot}));
        }
        if(frame.contentDocument?.querySelector('#graphics-error:not([hidden])'))return {hole:number,ok:false,error:'Graphics initialization failed'};
        await new Promise(resolve=>setTimeout(resolve,100));
      }
      return {hole:number,ok:false,error:'Timed out'};
    }finally{frame.remove();}
  }
  const hooks={
    prepare,start,loadHole,pauseCourseView:game.pauseCourseView,restart:game.restart,
    settled:game.settled,outcome:()=>watch?.()??game.outcome(),
    overheadStep(step){
      game.setView(step===0?'overhead':'green-overhead');
      game.setContours(step%2===1);
      game.setTarget(step===1?greenStart(3):step===2?hole.cup:null);
    },
    finish(){game.watch(undefined);game.setMotion(undefined);game.setView('follow');game.moveCamera(0,1);game.setContours(false);game.restart(true);},
  };
  const controls=monitor.configureBenchmark(hooks);
  return {
    ...controls,snapshot:monitor.snapshot,reset:monitor.reset,start,
    renderInitial(){if(game.labMode)game.renderInitial();},
    prepareCapture(scene){
      if(!game.labMode)throw new Error('Capture setup requires lab mode');
      prepare(scene);
      game.setMotion(undefined);
      game.moveCamera(0,1);
    },
    regression(kind,cadence){
      if(!game.labMode)throw new Error('Physics backtests require lab mode');
      game.resetClock();
      start(kind);
      let time=0;
      for(let frame=0;time<45000&&!game.settled();frame++){
        time+=cadence[frame%cadence.length];
        game.stepFrame(time);
      }
      return {simulatedMs:time,settled:game.settled(),...watch()};
    },
  };
}
