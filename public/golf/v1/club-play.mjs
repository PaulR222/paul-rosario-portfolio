// Full-swing carry multiplier and maximum sideways miss as a fraction of carry.
// Each combination replaces the base lie once. Risky clubs remain playable.
const normal={
  tee:{strength:1,spread:.012},
  fairway:{strength:1,spread:.015},
  firstCut:{strength:.95,spread:.020},
  rough:{strength:.88,spread:.025},
  tallRough:{strength:.82,spread:.033},
  sand:{strength:.70,spread:.040},
  green:{strength:1,spread:.012},
};
const recovery={
  rough:{
    '3W':{strength:.84,spread:.050,risky:true},
    Hybrids:{strength:.93,spread:.020},
  },
  tallRough:{
    Hybrids:{strength:.85,spread:.045,risky:true},
    longIron:{strength:.76,spread:.055,risky:true},
  },
  sand:{
    longIron:{strength:.60,spread:.065,risky:true},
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
