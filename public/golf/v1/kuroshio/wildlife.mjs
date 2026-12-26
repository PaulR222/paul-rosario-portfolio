import * as T from '../vendor/three.module.min.js';
import {hole,ground} from '../course.mjs';
import {Batch,tint,TAU} from './geometry.mjs';

function gull(crane){
  const g=new Batch();
  const pearl=tint('#fff8e1'),slate=tint('#313440'),pale=tint('#afb4b8');
  // Local +X is the flight direction. Wing bones hinge at the shoulder
  // and fold back at the elbow on the upstroke.
  g.pole([-.057,0,0],[.034,.002,0],.003,.012,pearl,5);
  g.pole([.034,.002,0],[crane?.099:.052,.008,0],.011,.004,pearl,5);
  g.pole([crane?.092:.046,.008,0],[crane?.122:.068,.003,0],.004,.0004,tint('#b47931'),4);
  g.tri([-.067,.007,-.016],[-.014,0,0],[-.067,.007,.016],pale);
  for(const side of [-1,1]){
    const p=(x,y,z)=>[x,y,z*side];
    g.quad(p(-.023,0,.005),p(.024,0,.003),p(.029,.028,.057),p(-.013,.024,.068),pearl,pale);
    g.quad(p(-.013,.024,.068),p(.029,.028,.057),p(.008,.027,.095),p(-.024,.023,.092),pale,crane?slate:pearl);
    g.tri(p(-.024,.023,.092),p(.008,.027,.095),p(-.057,.007,.137),slate);
  }
  return g;
}

export function glide(scene,uniforms,random){
  if(hole.feature==='caldera'||hole.feature==='ash')return;
  const crane=['lake','terraces','falls'].includes(hole.feature);
  const formation=new Batch();
  const bird=gull(crane),count=crane?2:3+Math.floor(3*random());
  for(let i=0;i<count;i++){
    const side=i%2?-1:1,k=Math.ceil(i*.5);
    formation.append(bird,[-k*.44,.14*random(),.47*side*k],(crane?1.26:.94)*(.79+.26*random()),0);
  }
  const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.tide=uniforms.tide;
    shader.vertexShader='uniform float tide;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float bird=floor(position.z/.47+.5);
      float span=abs(position.z-.47*bird);
      float flap=sin(tide*5.8+bird*1.26);
      float stroke=smoothstep(.36,.8,sin(.96*tide+bird));
      transformed.y+=span*((flap*.72-.16)*stroke+.15*sin(tide+bird))-.09*stroke*max(span-.06,0.);
    `);
  };
  const flock=formation.build(crane?'Cranes':'Black-tailed gulls',mat);
  flock.frustumCulled=false;
  scene.add(flock);
  const phase=(hole.seed%2?-.23:.23);
  const height=hole.par===3?Math.max(1.38,ground(hole,...hole.tee))+1.32:4.79;
  return (t,camera)=>{
    flock.visible=camera.isPerspectiveCamera;
    const a=phase+t*TAU/(crane?103:79);
    const down=hole.length*.215;
    flock.position.set(13*Math.sin(a),height+.21*Math.cos(2*a)+.18*Math.sin(t*.37),
      -down+.12*hole.length*(1-Math.cos(a)));
    flock.rotation.set(Math.cos(a*4)*.11,-Math.atan2(.12*hole.length*Math.sin(a),13*Math.cos(a)),.04*Math.sin(t*.58));
  };
}
