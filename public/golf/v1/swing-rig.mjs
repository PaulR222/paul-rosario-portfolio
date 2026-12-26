/**
 * Shared swing, stance and club fitting for articulated golfers.
 * Model coordinates are metres, +Y up, +Z facing the ball, +X downrange.
 * Each body supplies its joints and measurements. The game supplies the
 * swing angle, club, lie and ball height for the current frame.
 */
import * as T from './vendor/three.module.min.js';
import {clubParts,makeClubHead} from './club-models.mjs?v=clubs-2';

const {PI,sin,cos,abs,sqrt,max,min}=Math;
const V=(...v)=>new T.Vector3(...v),Q=()=>new T.Quaternion(),E=(...a)=>new T.Euler(...a);
const v=a=>a.isVector3?a.clone():V(...a);
const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
const sat=a=>max(0,min(a,1)),mix=(x,y,t)=>x+(y-x)*t,smooth=t=>(t=sat(t),t*t*(3-2*t));
const clamp=(t,a,b)=>min(b,max(a,t));
const size=1.83/1.35;
const lengths={DR:45.5,'3W':43.25,'5W':42.5,'7W':42,'9W':41.5,'3H':40.5,'4H':40,'5H':39.5,
 '1I':40,'2I':39.5,'3I':39,'4I':38.5,'5I':38,'6I':37.5,'7I':37,'8I':36.5,'9I':36,PW:35.75,GW:35.5,SW:35.25,LW:35,PT:34};
const headScale=1.6;
const turn=Q().setFromAxisAngle(Y,-PI/2);
const group=(p,name)=>{const g=new T.Group();g.name=name;p.add(g);return g};
// Rotation and two-bone helpers work in unscaled character space. The
// elbow/knee pole is projected into the plane normal to the endpoint ray.
const axis=(v,a)=>Q().setFromAxisAngle(v,a);
const spin=(x,y,z,order='ZXY')=>Q().setFromEuler(E(x,y,z,order));
const world=(pt,o,q)=>v(pt).applyQuaternion(q).add(o);
const inv=q=>q.clone().invert();
function setWorld(child,p,q,po,pq,scaleY=1){
  const undo=inv(pq);
  child.position.copy(p).sub(po).applyQuaternion(undo);
  child.quaternion.copy(undo).multiply(q).normalize();
  child.scale.y=scaleY;
}
function twoBone(p,a,pole,l1,l2,bend=.012){
  const line=a.clone().sub(p),d=max(.0001,line.length());
  line.divideScalar(d);
  const along=clamp((l1*l1-l2*l2+d*d)/(2*d),.15*d,.85*d);
  const side=pole.clone().addScaledVector(line,-pole.dot(line)).normalize();
  const height=sqrt(max(0,l1*l1-along*along));
  return p.clone().addScaledVector(line,along).addScaledVector(side,max(bend,height));
}
function limbFrame(start,end,forward){
  const y=start.clone().sub(end).normalize();
  let x=y.clone().cross(forward);
  if(x.lengthSq()<.0001)x=y.clone().cross(X);
  x.normalize(); const z=x.clone().cross(y).normalize();
  return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
}
function spline(pts,u){
  let m=pts.length-1,a=min(m-1,Math.floor(u*m)),f=u*m-a,g=f*f,h=g*f;
  return V(...pts[a].map((x,i)=>{
    let b=pts[a+1][i],q=pts[min(a+2,m)][i],p=pts[max(a-1,0)][i];
    return (2*g*f-3*g+1)*x+(h-2*g+f)*(b-p)*.5+(-2*h+3*g)*b+(h-g)*(q-x)*.5;
  }));
}
// Fit the club's real striking surface to the displayed ball. The cast
// head includes a crown, bevels and an angled face. Its bounding box alone
// can leave a visible gap. Solve once per casting at the game's ball size.
function fitHead(head,radius){
  head.updateWorldMatrix(true,true);
  const undo=head.matrixWorld.clone().invert();
  const center=V(),closest=V(),tris=[];
  let low=Infinity,front=0;
  head.traverseVisible(o=>{
    if(!o.isMesh)return;
    const local=undo.clone().multiply(o.matrixWorld);
    const {index,attributes}=o.geometry,po=attributes.position,pts=[];
    for(let i=0;i<po.count;i++){
      const p=V().fromBufferAttribute(po,i).applyMatrix4(local).multiplyScalar(headScale);
      low=min(low,p.y);front=max(front,-p.z);pts.push(p);
    }
    const pt=i=>pts[index?index.getX(i):i];
    for(let j=0;j<(index?index.count:po.count);j+=3){
      const a=pt(j),b=pt(j+1),c=pt(j+2);
      if(min(a.x,b.x,c.x)>radius||max(a.x,b.x,c.x)<-radius||min(a.z,b.z,c.z)>0)continue;
      const tri=new T.Triangle(a,b,c);
      if(tri.getArea()>1e-11)tris.push(tri);
    }
  });
  center.y=radius+low;
  let a=front,b=front+radius+.002;
  for(let i=0;i<16;i++){
    const m=(a+b)*.5;center.z=-m;
    if(tris.some(t=>t.closestPointToPoint(center,closest).distanceToSquared(center)<radius*radius))a=m;
    else b=m;
  }
  return {height:-low,face:b-radius};
}

export function makeSwingRig(metresPerUnit,body,fit={}){
  const {model,hips,chest,head,limbs,grip,shaft,moveCloth}=body;
  const {hipHeight=.818,thighLength=.394,shinLength=.355,ankleHeight=.088,toeDepth=.187,
    neckPivot=[0,.682,.022],shoulderX=.212,shoulderY=.407,armLength=.32,foreLength=.346,
    headTilt=0,stanceExtra=0,handRise=0,handDepth=0,wristSet=0,extension=0,addressLean=0}=fit;
  const root=new T.Group();root.name=model.name+' golfer';
  root.scale.setScalar(size/metresPerUnit);
  const actor=group(root,'Alignment');actor.rotation.y=PI/2;actor.scale.setScalar(1/size);
  actor.add(model);
  const casting=group(model,'Club head');casting.scale.setScalar(headScale);
  const heads=new Map(),contacts=new Map(),parts=clubParts(),positions=new Map();
  // The game uses the same stance for the terrain height and the shadow.
  function stance(club){
    if(!positions.has(club.label)){
      const standard=(lengths[club.label]??37)*.0254-.143;
      const putt=club.label==='PT',reach=clamp((standard-.72)/.29,0,1);
      const span=standard+extension*(putt?.24:1-reach);
      const bx=putt?.093:.12+.085*reach,bz=putt?.741:.823+.312*reach;
      positions.set(club.label,{span,putt,reach,bx,bz,lateral:bz/size,behind:bx/size});
    }
    return positions.get(club.label);
  }
  let previousSweep,previousBall,previousRadius,previousClub,previousShow;
  let current,heel,dy,dz,span,shaftLength,reach,putt,guideData={};
  function equip(club,radius){
    if(current===club.label&&contacts.get(current)?.radius===radius)return;
    if(current)heads.get(current).visible=false;
    current=club.label;
    if(!heads.has(current)){
      const clubMesh=makeClubHead(club,'swing',parts);
      clubMesh.name='Head · '+club.label;
      clubMesh.traverse(o=>{if(o.isMesh){o.receiveShadow=true}});
      heads.set(current,clubMesh);casting.add(clubMesh);
    }
    heads.get(current).visible=true;
    ({span,putt,reach}=stance(club));
    // Use the live bag’s socket, including its fore-aft offset on woods and the putter.
    heel=heads.get(current).userData.socket.position.clone().multiplyScalar(headScale).applyQuaternion(turn);
    if(contacts.get(current)?.radius!==radius){
      contacts.set(current,{...fitHead(heads.get(current),radius),radius});
    }
    const contact=contacts.get(current);
    dy=contact.height;dz=contact.face;
    shaftLength=span-.012;shaft.scale.y=shaftLength;
  }
  function pose({x=0,y=0,z=0,direction=0,ballHeight,ballRadius,sweep=0,club,showcase=false}){
    root.position.set(x,y,z);root.rotation.y=-direction-PI/2;
    if(previousSweep===sweep&&previousBall===ballHeight&&previousRadius===ballRadius&&previousClub===club.label&&previousShow===showcase)return;
    previousSweep=sweep;previousBall=ballHeight;previousRadius=ballRadius;previousClub=club.label;previousShow=showcase;
    equip(club,ballRadius*size);
    // The support plane and contact point use the very same scale as game.mjs.
    const radius=ballRadius*size,ground=(ballHeight-ballRadius)*size;
    // The host begins at a small negative sweep even at zero power.
    // Leave a short waggle there and keep the exact contact pose at zero.
    const low=putt?.085:.15;
    if(sweep<0){
      const top=putt?.495:1.76;
      sweep=-sweep<=low?sweep*.282:-(low*.282+(top-low*.282)*sat((-sweep-low)/(top-low)));
    }
    const u=showcase?0:sat(abs(sweep)/(putt?(sweep<0?.495:.67):(sweep<0?1.76:1.88)));
    const sign=sweep<0?-1:1,back=sign<0,amount=sign*u;
    const push=back?0:smooth((u-.12)/.88)*(putt?.064:1),coil=back?smooth(u)*(putt?.01:1):0;
    const {bx,bz,lateral,behind}=stance(club);
    actor.position.set(-lateral,0,behind);
    const ankleWidth=(showcase?.248:putt?.192:.216+.044*reach)+stanceExtra;
    let pelvis,torso,headRotation,hipYaw,bend;
    if(showcase){
      pelvis=V(.025,hipHeight+.009,-.031);hipYaw=-.105;
      torso=spin(.008,-.185,-.038);headRotation=spin(.055,-.07,-.058);
    }else{
      hipYaw=putt?amount*.016:-.565*coil+1.12*push;
      bend=putt?.512:mix(.445,.356,reach)-.05*coil-.292*push+extension*(1-reach)*(1-push);
      pelvis=V(putt?0:-.047*coil+.103*push,hipHeight-.031*(1-reach)-.009*coil+.031*push,-.118+.061*push-.010*coil);
      const yaw=putt?.168*amount:back?-1.28*(u+.14*sin(PI*u)):1.825*(u+.16*sin(PI*u));
      const lean=addressLean*(putt?.55:1-smooth(u*1.58));
      torso=spin(bend,yaw,lean+(putt?amount*.067:back?-.032*coil:.048*push));
      headRotation=spin((putt?.564:.491)+.018*coil-.445*push+headTilt*(1-push),-.032-.061*coil+1.449*push,putt?0:.035*amount);
    }
    const hipQ=spin(.012,hipYaw,showcase?.033:.032*amount);
    hips.position.copy(pelvis);hips.quaternion.copy(hipQ);
    const origin=world([0,.041,0],pelvis,hipQ);
    setWorld(chest,origin,torso,pelvis,hipQ);
    const neck=world(neckPivot,origin,torso);
    setWorld(head,neck,headRotation,origin,torso);
    moveCloth?.(u,sign,putt,showcase);
    for(const {s,thigh,plates,shin,foot,supportHeight} of limbs){
      const hip=world([s*.117,-.014,0],pelvis,hipQ);
      const lift=!putt&&s<0?push:0;
      const footQ=spin(.70*lift,.77*lift+s*(showcase?.235:.142)+(s>0?.124:.0),-.12*lift,'YXZ');
      const support=V(s*ankleWidth,0,showcase?s*.044:0);
      const toe=V(0,.001-ankleHeight,toeDepth);
      const ankle=support.add(V(0,ankleHeight,0)).add(toe).sub(toe.applyQuaternion(footQ));
      // Keep the outside edge of the spiked toe planted during the pivot.
      if(lift&&supportHeight)ankle.y=supportHeight(footQ);
      else ankle.y-=.003*lift;
      const knee=twoBone(hip,ankle,V(s*.26+.45*hipYaw,.05,1),thighLength,shinLength,.05);
      const q1=limbFrame(hip,knee,V(.35*hipYaw+s*.16,0,1));
      const q2=limbFrame(knee,ankle,V(.36*hipYaw+s*.13,0,1));
      const r1=hip.distanceTo(knee)/thighLength,r2=knee.distanceTo(ankle)/shinLength;
      setWorld(thigh,hip,q1,pelvis,hipQ);thigh.children[0].scale.y=r1;
      shin.position.set(0,-thighLength*r1,0);shin.quaternion.copy(inv(q1)).multiply(q2);shin.children[0].scale.y=r2;
      foot.position.set(0,-shinLength*r2,0);foot.quaternion.copy(inv(q2)).multiply(footQ);
      if(plates)setWorld(plates,hip.clone().add(V(0,.029,0)),hipQ.clone().slerp(q1,.73),pelvis,hipQ);
    }

    // The head is square to the target at address. A full swing arcs in
    // a tilted plane with wrist hinge. The putter rocks on a short pendulum.
    const start=V(bx-radius-dz,ground+dy,bz).add(heel);
    const tilt=putt?.368:mix(.506,.724,reach);
    const gripX=(putt?.033:.041)-addressLean*(putt?.35:.52);
    const sideOffset=gripX-start.x;
    const rise=sqrt(max(.001,span*span-sideOffset*sideOffset));
    const idle=V(gripX,start.y+rise*cos(tilt),start.z-rise*sin(tilt));
    let held,axisUp,headQ;
    const up0=idle.clone().sub(start).normalize();
    if(showcase){
      held=V(-.481-reach*.049,0,.23+reach*.089);
      axisUp=V(.137,sqrt(1-.137**2-.069**2),-.069);
      held.y=span*axisUp.y+dy;
      headQ=spin(0,-.78,0);
    }else if(putt){
      const angle=sweep*.66;headQ=axis(Z,angle);
      const pivot=idle.clone().add(V(0,.333,-.174));
      held=idle.clone().sub(pivot).applyQuaternion(headQ).add(pivot);
      axisUp=up0.clone().applyQuaternion(headQ);
    }else{
      const points=back?[
        idle.toArray(),[-.217,idle.y+.07,idle.z+.005],[-.46,1.047,.352],[-.539,1.301,.215],[-.468,1.536,.118]
      ]:[
        idle.toArray(),[.267,idle.y+.07,idle.z+.005],[.515,1.082,.342],[.586,1.387,.09],[.426,1.574,-.214]
      ];
      held=spline(points,u);
      // Retarget the top of the arc to the shoulders. Leave the first
      // part of the takeaway and the strike point exactly on the club path.
      const high=smooth((u-.10)/.90);
      held.y+=handRise*high;
      if(back)held.z-=handDepth*smooth((u-.57)/.43);
      const theta=amount*(back?3.468+wristSet*smooth((u-.48)/.52):4.038)*(.715+.285*smooth(u*1.65));
      headQ=axis(X,-tilt).multiply(axis(Z,theta)).multiply(axis(X,tilt));
      axisUp=up0.clone().applyQuaternion(headQ);
    }
    const socket=held.clone().addScaledVector(axisUp,-span);
    const gripQ=headQ.clone().multiply(Q().setFromUnitVectors(Y,showcase?axisUp.clone().applyQuaternion(inv(headQ)):up0));
    grip.position.copy(held);grip.quaternion.copy(gripQ);
    // Reorient the actual socket in the shared head model, leaving the bag intact.
    casting.position.copy(socket).sub(heel.clone().applyQuaternion(headQ));
    casting.quaternion.copy(headQ).multiply(turn);
    const ferrule=heads.get(current).getObjectByName('hosel');
    if(ferrule)ferrule.quaternion.setFromUnitVectors(Y,axisUp.clone().applyQuaternion(inv(casting.quaternion)));

    for(const {s,upper,fore,hand,guard} of limbs){
      const shoulder=world([s*shoulderX,shoulderY,.006],origin,torso);
      const free=showcase&&s>0;
      const palm=free?V(.328,.867,.136):held.clone().addScaledVector(axisUp,showcase?.013:s*.052);
      const handQ=free?spin(.3,-1.08,-.32):gripQ.clone().multiply(axis(Y,showcase?.28:s*.24));
      const wrist=world([s*.039,.002,-.025],palm,handQ);
      const pole=showcase?V(s*.86,-.51,-.95):V(s*.74-.30*amount,-.34-.55*u,-.54).applyQuaternion(axis(Y,hipYaw*.46));
      const elbow=twoBone(shoulder,wrist,pole,armLength,foreLength,.035);
      const q1=limbFrame(shoulder,elbow,V(0,.18,1).applyQuaternion(axis(Y,hipYaw)));
      const q2=limbFrame(elbow,wrist,V(0,1,.245));
      const r1=elbow.distanceTo(shoulder)/.309,r2=wrist.distanceTo(elbow)/.327;
      setWorld(upper,shoulder,q1,origin,torso);upper.children[0].scale.y=r1;
      fore.position.set(0,-.309*r1,0);fore.quaternion.copy(inv(q1)).multiply(q2);fore.children[0].scale.y=r2;
      setWorld(hand,palm,handQ,elbow,q2);
      if(!guard)continue;
      const relative=elbow.clone().sub(shoulder).normalize().applyQuaternion(inv(torso));
      const roll=clamp(s*relative.x,.032,.88);
      const shield=torso.clone().multiply(spin(-relative.z*.39,s*1.32,s*(.14+roll*.99)));
      setWorld(guard,world([s*.009,.009,.002],shoulder,torso),shield,origin,torso);
    }
    guideData={ball:[bx,ground+radius,bz],radius,origin:pelvis.toArray(),grip:held.toArray(),socket:socket.toArray(),length:span};
  }
  return {root,pose,model,stance,guide:()=>guideData};
}
