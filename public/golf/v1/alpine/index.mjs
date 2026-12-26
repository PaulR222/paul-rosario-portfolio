import {waterMask,waterLight} from './water.mjs';
export {waterTime} from './water.mjs';
import * as THREE from '../vendor/three.module.min.js';
import {ground,hole,metresPerUnit,greenProfile} from '../course.mjs';
import {elevationColors} from '../green-contours.mjs';
import {loadLandscape,turfMaps} from './landscape.mjs';
import {groundLight,initPlayer,installLight} from './light.mjs';
export {forest,surroundings} from './landscape.mjs';
export {golden,setLight,playerShadow} from './light.mjs';

export const playerContact={value:new THREE.Vector2(999,999)};
export function setup(scene,golfer,ballSurface){
  scene.fog=new THREE.FogExp2('#c4cbbf',.02);
  initPlayer(golfer.root);
  ballSurface.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float facingBall=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      outgoingLight=mix(vec3(.021,.034,.029),outgoingLight,smoothstep(.20,.66,facingBall));
      #include <opaque_fragment>
    `)
  };
  return installLight(scene,hole);
}

export async function makeGroundMaterial(contourOverlay,load=loadLandscape,decorate=null) {
  const greenTerrain=greenProfile(hole);
  await load()
  const [a,b,color,normal]=turfMaps()
  const shore=hole.water&&!decorate?waterMask(hole):null;
  const groundMaterial=new THREE.MeshStandardMaterial({roughness:.91,map:a})
  groundMaterial.onBeforeCompile=shader=>{
    shader.uniforms.playerContact=playerContact;
    shader.uniforms.lieB={value:b}
    shader.uniforms.pigment={value:color}
    shader.uniforms.coat={value:normal}
    shader.uniforms.contourOverlay=contourOverlay;
    shader.uniforms.contourInterval={value:.1524/metresPerUnit};
    shader.uniforms.contourBase={value:ground(hole,...hole.cup)};
    shader.uniforms.greenElevation={value:new THREE.Vector2(greenTerrain.low,1/Math.max(.001,greenTerrain.high-greenTerrain.low))};
    shader.uniforms.elevationPalette={value:elevationColors.map(color=>new THREE.Color(color))};
    shader.vertexShader='varying vec3 groundPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      groundPoint=position;
    `);
    shader.fragmentShader=`
      varying vec3 groundPoint;
      uniform vec2 playerContact;
      uniform sampler2D lieB;
      uniform highp sampler2DArray pigment;
      uniform highp sampler2DArray coat;
      void layer(inout vec3 rgb,inout vec3 relief,vec2 p,float layerNo,float weight,float size) {
        vec2 q=p/size;
        vec2 dx=dFdx(q),dy=dFdy(q);
        if(weight>.0001){
          vec3 uvw=vec3(q,layerNo);
          rgb+=textureGrad(pigment,uvw,dx,dy).rgb*weight;
          relief+=textureGrad(coat,uvw,dx,dy).rgb*weight;
        }
      }
      uniform bool contourOverlay;
      uniform float contourInterval;
      uniform float contourBase;
      uniform vec2 greenElevation;
      uniform vec3 elevationPalette[5];
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 lo=texture2D(map,vMapUv);
      vec4 hi=texture2D(lieB,vMapUv);
      lo=lo*lo;hi=hi*hi;
      float total=max(.0001,dot(lo+hi,vec4(1.)));
      lo/=total;hi/=total;
      vec2 extra=abs(groundPoint.xz)-vec2(${hole.width/2},${hole.length/2});
      float outside=smoothstep(0.,.28,max(extra.x,extra.y));
      lo*=1.-outside;hi=mix(hi,vec4(1.,0.,0.,0.),outside);
      vec4 masks=vec4(0.,hi.a,0.,hi.b);
      vec2 metres=groundPoint.xz*12.8016;
      vec3 pigmentRGB=vec3(0.);
      vec3 relief=vec3(0.);
      layer(pigmentRGB,relief,metres,0.,lo.r,4.);
      layer(pigmentRGB,relief,metres,1.,lo.g,6.);
      layer(pigmentRGB,relief,metres,2.,lo.b,3.);
      layer(pigmentRGB,relief,metres,3.,lo.a,2.5);
      layer(pigmentRGB,relief,metres,4.,hi.r,2.8);
      layer(pigmentRGB,relief,metres,5.,hi.g,2.);
      layer(pigmentRGB,relief,metres,6.,hi.b,3.);
      layer(pigmentRGB,relief,metres,7.,hi.a,2.6);
      float edgeBreak=sin(metres.x*.29+sin(metres.y*.34))+cos(metres.y*.58+metres.x*.44);
      float cut=tanh(sin((metres.y*.65+metres.x*.47)+.27*edgeBreak)*3.);
      float softCut=mix(.093,.074,uGold);
      diffuseColor.rgb=pigmentRGB*(1.+cut*lo.g*softCut+edgeBreak*(.022+.038*hi.r));
      float broad=sin(groundPoint.x*1.63+groundPoint.z*.73+cos(groundPoint.z*1.79));
      diffuseColor.rgb*=1.+uGold*(lo.a+hi.r)*(.15*broad+.092*sin(groundPoint.z*4.8+2.3*broad));
      vec2 contact=(groundPoint.xz-playerContact)*12.8016;
      vec2 shade=vec2(dot(contact,vec2(.94,.34)),dot(contact,vec2(-.34,.94)));
      diffuseColor.rgb*=1.-.29*exp(-dot(contact,contact)*12.)-(1.-uGold)*.22*exp(-pow(abs(shade.x-.65)*1.23,2.)-shade.y*shade.y*11.);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(relief.b,.42,1.);
    `).replace('#include <normal_fragment_maps>',`
      vec2 slopes=(relief.rg-.5)*1.48;
      normal=normalize(normal+mat3(viewMatrix)*vec3(slopes.x,0.,-slopes.y));
    `).replace('#include <opaque_fragment>',`
      if(contourOverlay){
        float green=smoothstep(.36,.66,masks.a);
        float outline=smoothstep(.24,.43,masks.a)*(1.-smoothstep(.53,.73,masks.a));
        float band=4.*clamp((groundPoint.y-greenElevation.x)*greenElevation.y,0.,1.);
        vec3 heat=band<1.?mix(elevationPalette[0],elevationPalette[1],band):
          band<2.?mix(elevationPalette[1],elevationPalette[2],band-1.):
          band<3.?mix(elevationPalette[2],elevationPalette[3],band-2.):mix(elevationPalette[3],elevationPalette[4],band-3.);
        vec2 grid=(groundPoint.xz+vec2(.075))/.15;
        vec2 gridWidth=max(vec2(.002),fwidth(grid));
        vec2 gridEdge=abs(fract(grid+.5)-.5);
        vec2 gridLines=(1.-smoothstep(gridWidth*.48,gridWidth*1.08,gridEdge))*(1.-smoothstep(vec2(.25),vec2(.65),gridWidth));
        float level=(groundPoint.y-contourBase)/contourInterval;
        float pixel=fwidth(level);
        float edge=abs(fract(level+.5)-.5);
        float width=max(.002,pixel);
        float line=(1.-smoothstep(width*.62,width*1.55,edge))*(1.-smoothstep(.25,.57,pixel));
        outgoingLight=mix(outgoingLight,heat,green*.82);
        outgoingLight=mix(outgoingLight,vec3(.84,.97,.92),green*(max(gridLines.x,gridLines.y)*.27+line*.16));
        outgoingLight=mix(outgoingLight,vec3(.84,.97,.92),outline*.33);
      }
      #include <opaque_fragment>
    `);
    groundLight(shader,hole);
    if(shore)waterLight(shader,shore);
    decorate?.(shader);
  };
  return groundMaterial;
}
