// Colors and grain are kept tied to the validated lie mask used by the ball physics.
export const turfStyles={
  tee:{color:[98,132,72],blend:.84,grain:.32},
  fairway:{color:[108,144,72],blend:.86,grain:.42},
  firstCut:{color:[82,115,58],blend:.79,grain:.53},
  rough:{color:[69,101,51],blend:.70,grain:.65},
  tallRough:{color:[58,84,45],blend:.60,grain:.78},
  green:{color:[129,157,89],blend:.92,grain:.25},
  sand:{color:[225,210,182],blend:.94,grain:.62},
  water:{color:[51,91,94],blend:.82,grain:.08},
  out:{color:[65,91,49],blend:0,grain:.30},
};

function mottling(x,z) {
  return .55*Math.sin(x*7.6-z*3.8)*Math.sin(z*4.4+x*2.1)
    +.28*Math.sin(x*19.3+z*11.1)
    +.17*Math.cos(z*37.1-x*17.2);
}

export function paintTurf(lie,x,z,r,g,b,sandLip=0) {
  const style=turfStyles[lie]??turfStyles.out;
  const luma=(.28*r+.60*g+.12*b)/157;
  const light=Math.max(.38,Math.min(1.16,luma));
  let shade=.22+.78*light;
  if(lie==='fairway'){
    // Slight diagonal changes in nap indicate the direction of the mower.
    shade+=.055*Math.tanh(Math.sin((z+x*.17)*Math.PI/.59)*4.6)+.049*mottling(x,z);
  }else if(lie==='green'||lie==='tee'){
    shade+=.022*Math.sin((x*.8+z)*Math.PI/.28)+.027*mottling(x,z);
  }else if(lie==='sand'){
    shade=.70+.30*light-.14*sandLip+.026*mottling(x,z);
  }else{
    shade+=.13*mottling(x,z);
    if(lie==='tallRough')shade+=.055*Math.sin(x*3.4+z*1.2)*Math.cos(z*4.1);
  }
  const mix=(base,i)=>base*(1-style.blend)+style.color[i]*shade*style.blend;
  return [mix(r,0),mix(g,1),mix(b,2),style.grain];
}
