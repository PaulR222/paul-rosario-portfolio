import * as T from '../vendor/three.module.min.js';
import {fairwayX,ground,gap} from '../course-model.mjs';
import {mix,sat,vector} from './geometry.mjs';
import {guides} from './tips.mjs';

// Route in ground coordinates. Eye and look targets follow separate splines
// to ease through doglegs and finish on an oblique view of each green.
export function flyover(hole){
  const [tx,tz]=hole.tee,[cx,cz]=hole.cup;
  const side=[-1,1,1,-1,1,-1,-1,-1,1,1,-1,-1,1,-1,1,1,1,-1][hole.number-1];
  const lake=hole.feature==='lake';
  const duration=7.4+hole.yards*.0137+(lake?2.1:0);
  const length=tz-cz,tee=ground(hole,tx,tz),pin=ground(hole,cx,cz);
  const island=hole.par===3;
  const landmark=[3,7,17,18].includes(hole.number);
  const rise=hole.feature==='fork'||hole.feature==='causeway'?6.28:island?2.62:4.67;
  const track=[],look=[];
  const along=z=>hole.feature==='fork'?mix(tx,cx,sat((tz-z)/length)):fairwayX(hole,z);
  for(let j=0;j<=9;j++){
    const t=j/9,z=mix(tz+3.12,cz+5.36,t);
    const p=sat((tz-z)/length);
    const end=sat((t-.64)/.36);
    const d=side*(island?.84:1.31)*Math.sin(t*Math.PI*1.7+.19);
    const x=mix(along(z)+d,cx+side*.43,end*end);
    const lift=mix(rise,2.64,end);
    const base=mix(tee,pin,p);
    let y=Math.max(ground(hole,x,z)+1.81,base+lift);
    for(const [u,v,s] of hole.trees){
      if(gap(x,z,[u,v])<1.37)y=Math.max(y,ground(hole,u,v)+s*1.5+.69);
    }
    track.push(vector(x,y,z));
    const far=Math.max(cz,z-mix(island?6.7:10.4,5.36,end));
    // Open on the skyline, then tilt toward the putting surface as the
    // camera enters its final orbit. Leave headroom for Fuji and the beacon.
    const skyline=landmark?(island?.61+.29*t:1.01)*(1-.35*end):
      island||rise>6?.14:1.29*(1-sat((t-.37)/.49))+.14;
    look.push(vector(mix(along(far),cx,end),
      mix(base+.14,pin+.09,t)+skyline+(landmark?end*.66:0),far));
  }
  const sweep=hole.number===3?1.74:island?1.11:.98;
  for(let j=1;j<=4;j++){
    const p=j/4,a=mix(.08,sweep,p),radius=mix(5.36,4.37,p);
    const x=cx+side*radius*Math.sin(a),z=cz+radius*Math.cos(a);
    let y=Math.max(pin+mix(2.61,1.61,p),ground(hole,x,z)+.87);
    for(const [u,v,s] of hole.trees){
      if(gap(x,z,[u,v])<2.12)y=Math.max(y,ground(hole,u,v)+s*1.61+.26);
    }
    track.push(vector(x,y,z));
    const height=landmark?.82+(1-p)**3*.54:.23;
    look.push(vector(cx+(hole.number===18?.73:0)*p,pin+height,cz+(hole.number===3?.9:0)*p));
  }
  const route=new T.CatmullRomCurve3(track);
  const focus=new T.CatmullRomCurve3(look);
  const to=vector(),bank=vector(),down=vector(.165,-.646,-.744).normalize();
  const ease=t=>t*t*(3-2*t);
  return {
    duration,guide:guides[hole.number-1],
    render(camera,aspect,progress){
      const u=sat(progress);
      const t=u<.73?.69231*(u/.73):.69231+.30769*(1-(1-u)**1.35/.27**1.35);
      route.getPoint(t,camera.position);
      focus.getPoint(t,to);
      if(lake&&u<.34){
        // Start with the lilies and rise to reveal the island. Interpolate
        // unit view directions so the distant flag doesn't pull the eye up
        // abruptly when the target changes from water to skyline.
        const rise=ease(sat((u-.067)/.273)),tilt=ease(sat((u-.055)/.208));
        to.sub(camera.position).normalize().lerp(down,1-tilt);
        camera.position.lerp(bank.set(-.879+.33*u,.468+.184*u,1.94-.276*u),1-rise);
        camera.position.y+=.36*Math.sin(Math.PI*rise); // Clear the raised bank on the way back.
        to.add(camera.position);
      }
      camera.up.set(0,1,0);
      camera.lookAt(to);
      const wide=landmark?59:island||rise>6?51:57;
      camera.fov=Math.max(wide,Math.min(75,Math.atan(.362/aspect)*360/Math.PI));
      camera.aspect=aspect;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    },
  };
}
