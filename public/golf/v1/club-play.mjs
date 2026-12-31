// Full-swing carry multipliers. Club-specific values replace the base lie once.
const normal={
  tee:{strength:1},
  fairway:{strength:1},
  firstCut:{strength:.95},
  rough:{strength:.88},
  tallRough:{strength:.82},
  sand:{strength:.70},
  green:{strength:1},
};
const recovery={
  rough:{
    '3W':{strength:.84},
    Hybrids:{strength:.93},
  },
  tallRough:{
    Hybrids:{strength:.85},
    longIron:{strength:.76},
  },
  sand:{
    longIron:{strength:.60},
  },
};

export function clubPlay(lie,club,atTee=false){
  const {label,group}=club;
  if(label==='DR'&&!atTee)return {blocked:'Tee shots only'};
  if(lie==='sand'&&(group==='Driver and woods'||group==='Hybrids')){
    return {blocked:'Unavailable in sand'};
  }
  if(lie==='tallRough'&&group==='Driver and woods'){
    return {blocked:'Unavailable in tall rough'};
  }
  return clubConditions(lie,club);
}

export function clubConditions(lie,{label,group}){
  const type=label==='4I'||label==='5I'?'longIron':group;
  const options=recovery[lie];
  return options?.[label]??options?.[type]??normal[lie]??normal.fairway;
}
