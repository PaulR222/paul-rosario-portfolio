import * as T from '../vendor/three.module.min.js';
import {Batch,TAU,tint} from './geometry.mjs';
import {particles} from './particles.mjs';
import {seedRandom} from './pines.mjs';

const {sin,cos}=Math;

// A continuous inner crater surrounds the two playable shelves. Color data
// encodes azimuth, ledge height and light, so the lava falls follow the rock.
export function caldera(scene,uniforms){
  const random=seedRandom(9896);
  const rock=new Batch();
  const n=320;
  const ledges=Array.from({length:n},(_,i)=>{
    const a=i*TAU/n;
    const fold=.29*sin(19*a)+.19*cos(a*57)+.12*sin(42*a+1.8)+.27*random();
    const rim=5.55+.9*cos(7*a)+.71*sin(4*a)+.43*sin(12*a)+fold*1.39;
    const bank=12.4+.97*sin(5*a+3.31)+.4*cos(a*18)+fold;
    return {a,rim,bank,fold};
  });
  const rings=[[-.08,-.13],[.015,0],[.08,.17],[.17,.87],[.18,1.05],[.27,1.34],
    [.38,1.57],[.46,1.62],[.52,1.85],[.53,2.23],[.6,2.38],[.81,2.64],[.82,2.8],
    [.84,3.23],[.92,3.6],[1,3.93],[1,5],[.38,7]];
  const slopes=rings.map(([t,offset],j)=>ledges.map(({a,bank,fold,rim})=>{
    const r=bank+offset+.25*sin(24*a+4*t)+fold*t+random()*.22;
    return [r*cos(a),rim*t+.26*random()+.15*sin(a*22+t*21)+.05*cos(6*a+j),r*sin(a)-.6];
  }));
  rock.bands(slopes,(j,i)=>new T.Color(ledges[i].a,rings[j][0],.6+random()*.8));
  scene.add(rock.build('Inner wall',new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,vertexColors:true,
    vertexShader:`
      varying vec3 stone,field;
      void main(){
        field=color;
        stone=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 stone,field;
      uniform float tide;
      uniform sampler2D noiseMap;
      float flow(float u,float v,float k,float width,float offset){
        float direction=k+.035*sin(v*7.+offset)+.024*sin(v*23.+1.);
        return 1.-smoothstep(0.,width,abs(u-direction));
      }
      void main(){
        float a=atan(stone.z+.6,stone.x)+3.141593;
        float h=max(stone.y,0.);
        float v=field.y;
        vec2 wall=vec2(a*2.1,h*.19);
        vec3 detail=texture2D(noiseMap,wall*3.7).rgb;
        vec3 rock=texture2D(noiseMap,wall+detail.rb*.053).rgb;
        vec3 plume=texture2D(noiseMap,wall*vec2(2.8,.36)+vec2(0.,tide*.12)).rgb;
        vec3 normal=normalize(cross(dFdx(stone),dFdy(stone)));
        float tilt=max(0.,dot(normal,normalize(vec3(.4,.86,-.41))));
        float light=tilt*.39+.19+.65*rock.g+.26*detail.r;
        vec3 ash=mix(vec3(.015,.008,.019),vec3(.123,.063,.067),.55*rock.r+.31*detail.g+.74*tilt);
        float fires=.36+.44*plume.r+.83*rock.g;
        vec3 col=ash*light*field.z+vec3(1.36,.129,.016)*fires*exp(-h*2.37);
        col+=vec3(.62,.057,.008)*exp(-h*.58)*rock.g*(1.-tilt);
        // Channels split and cool as they descend. Warm bounce catches the banks.
        float u=a+.016*(detail.g-.5)+.052*(rock.r-.5);
        float streams=flow(u,v,1.319,.031,1.)+flow(u,v,1.352,.023,1.61)
                     +flow(u,v,2.035,.041,0.)+flow(u,v,2.098,.012,2.)
                     +flow(u,v,.38,.025,0.)+flow(u,v,3.6,.033,0.)
                     +flow(u,v,4.67,.045,.61)+flow(u,v,5.43,.029,1.);
        float hot=smoothstep(.13,.48,streams+.43*plume.g-.17*rock.g-.13*detail.r);
        hot*=1.-smoothstep(.84,.91,v);
        col+=hot*vec3(1.64,.082,.002)*(.48+plume.r);
        col+=vec3(2.4,.98,.043)*hot*smoothstep(.36,1.04,streams*plume.r*1.72);
        float mist=smoothstep(.54,1.,v)*.48+smoothstep(14.,40.,length(cameraPosition-stone))*.21;
        col=mix(col,vec3(.4,.162,.177),mist);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })));
  const ridge=new Batch();
  for(const radius of [34,24]){
    const row=ledges.map(({a,fold,rim})=>{
      const h=1.34*rim+sin(4*a+radius)+2.6*cos(8*a+radius)+fold+3;
      return [radius*cos(a),h,radius*sin(a)];
    });
    const stone=radius===34?'#b1787a':'#7b5059';
    ridge.bands([row.map(([x,,z])=>[x,0,z]),row],(i,j)=>tint(stone,.67+.42*i+.19*ledges[j].fold));
  }
  scene.add(ridge.build('Crater rim',new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false})));
  const plumes=[[-5,.07,-8,.94,4.3,58],[7,.04,-9,1.1,5,71],[-7,.06,-1,.71,2.2,47],
    [5,.04,.4,.54,2.1,42],[.8,.12,-12,1.2,3.3,67]];
  particles(scene,uniforms,'smoke',plumes);
  particles(scene,uniforms,'ember',[...plumes,[-2.73,.03,2,.68,2.7,63],[2.32,.03,1.5,.83,2.43,53],
    [-1.7,.08,-3,.7,1.54,39],[3,.04,-5,.8,1.31,42]]);
}
