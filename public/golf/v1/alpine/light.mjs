import * as T from '../vendor/three.module.min.js'

// Both looks share geometry and physics. The sun vector aims through the pines
// on the right side of the tee. Course units are 14 yards.
export const golden={value:1}
const key=new T.DirectionalLight()
const bounce=new T.HemisphereLight()
let coverage=1;
export function installLight(scene,hole){
  coverage=hole?Math.max(1,hole.length/37.34,hole.width/15):1;
  key.castShadow=true
  key.shadow.mapSize.set(2048,2048)
  scene.add(key,bounce)
  setLight(scene,true)
  return key
}
export function setLight(scene,on){
  golden.value=+on
  key.position.set(...(on?[18,8.9,-17.45]:[-19,14,-7]))
  key.position.multiplyScalar(coverage)
  key.color.set(on?'#ffe6b0':'#ffedbc')
  key.intensity=on?5.6:2.28
  bounce.color.set(on?'#bfdcfd':'#e4effd')
  bounce.groundColor.set(on?'#a5a678':'#96a06b')
  bounce.intensity=on?1.04:1.39
  scene.fog.color.set(on?'#c4cbbf':'#a9bfb2')
  const w=on?19.2:22,h=on?9.2:25
  Object.assign(key.shadow.camera,{left:-w*coverage,right:w*coverage,top:h*coverage,bottom:-h*coverage,near:.1,far:66*coverage})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias=on?.002:.0035
  key.shadow.bias=on?-.000085:-.00018
  key.shadow.radius=on?1.55:1
}

// Apply aerial perspective after display conversion, at the same stage as Three's fog.
// The near forest is cool and clear. Lower slopes gather more light than the crowns.
export function air(shader,kind){
  shader.uniforms.uGold=golden
  shader.vertexShader='varying vec3 vValley;\n'+shader.vertexShader.replace('#include <fog_vertex>',`
    #include <fog_vertex>
    vValley=cameraPosition+mvPosition.xyz*mat3(viewMatrix);
  `)
  shader.fragmentShader='varying vec3 vValley;\nuniform float uGold;\n'+shader.fragmentShader
    .replace('#include <fog_fragment>',`
      #ifdef USE_FOG
      if(uGold<.5 || fogDensity<.005){
        #include <fog_fragment>
      }else{
        vec3 sight=vValley-cameraPosition;
        float dist=length(sight)*(fogDensity<.015?.45:1.);
        float lightFacing=smoothstep(.13,1.,dot(sight/max(.001,dist),vec3(.678,.335,-.657)));
        float low=1.-smoothstep(.45,3.85,vValley.y);
        float mist=1.-exp(-dist*(.012+dist*.00043)*(.78+.27*low+.18*lightFacing));
        vec3 tone=mix(vec3(.44,.57,.61),vec3(.79,.815,.74),low*.55+smoothstep(18.,53.,dist)*.38);
        tone=mix(tone,vec3(1.,.88,.626),lightFacing*low*.32);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,tone,mist*${kind==='turf'?'.59':kind==='forest'?'1.0':'.93'});
      }
      #endif
    `)
}

// A small second light projection follows only the golfer, so the forest shadow
// map can stay cached. It also follows the club as it moves.
const target=new T.WebGLRenderTarget(256,256)
const lens=new T.OrthographicCamera(-.24,.24,.24,-.24,.04,2)
const ink=new T.MeshBasicMaterial({color:0xffffff,fog:false,side:T.DoubleSide})
const black=new T.Color(0)
const pointer=new T.Vector3()
const sunMatrix={value:new T.Matrix4()}
const active={value:0}
let lastPose=''
export function initPlayer(root){
  lens.layers.set(2)
  root.traverse(o=>{
    // Keep the transparent contact disc and unlit trim out of the rim-light pass.
    if(!o.isMesh||!o.material.isMeshStandardMaterial)return
    o.layers.enable(2)
    o.receiveShadow=true
    o.material.onBeforeCompile=shader=>{
      shader.uniforms.uGold=golden
      shader.fragmentShader='uniform float uGold;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
        outgoingLight+=uGold*(diffuseColor.rgb*vec3(.18,.15,.115)+rim*vec3(.075,.058,.036));
        #include <opaque_fragment>
      `)
    }
  })
}
export function playerShadow(renderer,scene,root,pose){
  active.value=golden.value
  if(!golden.value||pose===lastPose)return
  lastPose=pose
  // The club head is attached lazily when a new club is equipped.
  root.traverse(o=>{if(o.isMesh&&!o.material.transparent)o.layers.enable(2)})
  pointer.copy(root.position)
  pointer.y+=.075
  lens.position.copy(key.position).normalize().add(pointer)
  lens.lookAt(pointer)
  lens.updateMatrixWorld()
  sunMatrix.value.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse)
  const bg=scene.background,override=scene.overrideMaterial,rt=renderer.getRenderTarget()
  scene.background=black
  scene.overrideMaterial=ink
  renderer.setRenderTarget(target)
  renderer.render(scene,lens)
  renderer.setRenderTarget(rt)
  scene.background=bg
  scene.overrideMaterial=override
}

// A fixed, soft patch of occlusion anchors each tree at its actual root.
function treeShade(hole){
  const w=512,h=1280,px=new Uint8Array(w*h).fill(255)
  for(const [x,z,size] of hole.trees){
    const u=(x/hole.width+.5)*w,v=(.5-z/hole.length)*h,r=size*18
    for(let i=Math.max(0,Math.floor(v-r));i<Math.min(v+r,h);i++)
      for(let j=Math.max(0,Math.floor(u-r));j<Math.min(u+r,w);j++){
        const d=((u-j-.5)**2+(v-i-.5)**2)/(r*r)
        px[i*w+j]*=1-.39*Math.exp(-4*d)-.44*Math.exp(-89*d)
      }
  }
  const t=new T.DataTexture(px,w,h,T.RedFormat)
  t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter
  t.generateMipmaps=true;t.needsUpdate=true
  return t
}
export function groundLight(shader,hole){
  air(shader,'turf')
  Object.assign(shader.uniforms,{sunMatrix,playerMask:{value:target.texture},shadeActive:active,forestShade:{value:treeShade(hole)}})
  shader.fragmentShader=`
    uniform mat4 sunMatrix;
    uniform sampler2D playerMask,forestShade;
    uniform float shadeActive;
  `+shader.fragmentShader.replace('if(contourOverlay){',`
    if(uGold>.5){
      vec2 shadowUV=(sunMatrix*vec4(groundPoint,1.)).xy*.5+.5;
      float shade=0.;
      if(shadeActive>.5&&all(lessThan(abs(shadowUV-.5),vec2(.49)))){
        vec2 t=vec2(.0027,0.);
        shade=.25*(texture2D(playerMask,shadowUV+t.xy).r+texture2D(playerMask,shadowUV-t.xy).r+
                   texture2D(playerMask,shadowUV+t.yx).r+texture2D(playerMask,shadowUV-t.yx).r);
      }
      vec3 direct=reflectedLight.directDiffuse+reflectedLight.directSpecular;
      vec3 indirect=outgoingLight-direct;
      float opening=lo.g+.48*lo.b+hi.b+.63*hi.g;
      float greenLight=mix(.99,1.45,opening);
      // Break up the broad pool of light with soft, world-anchored cloud shadows.
      vec2 p=groundPoint.xz;
      float sweep=sin(p.y*.95+p.x*.76+sin(p.x*1.85))+.46*cos(p.x*2.5-p.y*.82)+.3*sin(p.y*3.78+p.x*2.6);
      float clouds=1.-.24*smoothstep(.42,1.5,sweep)*(1.-.66*hi.b);
      float borderDist=max(extra.x,extra.y);
      float ambient=mix(texture2D(forestShade,vMapUv).r,1.,smoothstep(0.,.45,borderDist));
      ambient*=mix(1.,.46+.095*broad,smoothstep(0.,2.3,borderDist));
      vec3 fill=mix(vec3(.58,.85,1.33),vec3(.95,1.,1.),hi.a+hi.b*.62);
      outgoingLight=ambient*(indirect*fill+direct*greenLight*vec3(.99,1.055,1.02)*clouds*(1.-shade*.91));
    }
    if(contourOverlay){
  `)
}
