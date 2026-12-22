import * as T from '../vendor/three.module.min.js';

export const waterTime={value:0};

// The shoreline comes from exactly the cells used by the penalty solver.
// Flip the rows once, like the turf masks, so the same shader works overhead.
export function waterMask(hole){
  const {maskWidth:w,maskHeight:h,lies}=hole;
  const cells=new Uint8Array(w*h);
  for(let i=0;i<lies.length;i++){
    if(lies[i]===7)cells[(h-1-Math.floor(i/w))*w+i%w]=255;
  }
  const texture=new T.DataTexture(cells,w,h,T.RedFormat);
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.magFilter=T.LinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

export function waterLight(shader,mask){
  shader.uniforms.waterTime=waterTime;
  shader.uniforms.shoreMask={value:mask};
  shader.fragmentShader='uniform sampler2D shoreMask; uniform float waterTime;\n'+
    shader.fragmentShader.replace('#include <opaque_fragment>',`
      float water=texture2D(shoreMask,vMapUv).r*(1.-outside);
      // Fade sub-pixel waves on the minimap and in long views.
      float ripples=1.-smoothstep(.08,.56,length(fwidth(metres)));
      if(water>.02){
        vec2 p=metres;
        float wave=sin(p.x*2.1+p.y*5.6-waterTime*1.7+sin(p.x*1.5+p.y*.4));
        float chop=sin(p.y*12.3-p.x*1.7+waterTime*1.35+wave*1.8);
        vec3 sight=normalize(cameraPosition-groundPoint);
        float sky=pow(1.-clamp(sight.y,0.,1.),3.);
        vec3 deep=mix(vec3(.014,.165,.205),vec3(.012,.12,.156),uGold);
        vec3 reflection=mix(vec3(.33,.62,.78),vec3(.68,.72,.56),uGold);
        vec3 pool=mix(deep,reflection,.6*sky+ripples*(.045*wave+.025*chop));
        float sparkle=smoothstep(.81,1.,wave*.42+chop*.58);
        pool+=vec3(.86,.87,.73)*sparkle*ripples*(.07+sky*.25);
        pool=mix(vec3(.24,.59,.55),pool,smoothstep(.42,1.,water));
        outgoingLight=mix(outgoingLight,pool,smoothstep(.3,.67,water));
      }
      #include <opaque_fragment>
    `);
}
