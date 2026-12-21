export const frontNine = [
  {number:1,name:'Tea Olive',par:4,yards:445},
  {number:2,name:'Pink Dogwood',par:5,yards:585},
  {number:3,name:'Flowering Peach',par:4,yards:350},
  {number:4,name:'Flowering Crab Apple',par:3,yards:240},
  {number:5,name:'Magnolia',par:4,yards:495},
  {number:6,name:'Juniper',par:3,yards:180},
  {number:7,name:'Pampas',par:4,yards:450},
  {number:8,name:'Yellow Jasmine',par:5,yards:570},
  {number:9,name:'Carolina Cherry',par:4,yards:460},
];

export const backNine = [
  {number:10,name:'Camellia',par:4,yards:495},
  {number:11,name:'White Dogwood',par:4,yards:520},
  {number:12,name:'Golden Bell',par:3,yards:155},
  {number:13,name:'Azalea',par:5,yards:545},
  {number:14,name:'Chinese Fir',par:4,yards:440},
  {number:15,name:'Firethorn',par:5,yards:550},
  {number:16,name:'Redbud',par:3,yards:170},
  {number:17,name:'Nandina',par:4,yards:440},
  {number:18,name:'Holly',par:4,yards:465},
];

export const courseHoles = [...frontNine,...backNine];

// A direct hole, match, putting session or performance run has already
// chosen Augusta. A normal visit, including quality preferences, has not.
export function startsRound(options) {
  return courseHoles.some(hole=>hole.number===Number(options.get('hole')))||
    options.get('mode')==='match'||options.get('practice')==='putting'||
    options.get('debug')==='performance';
}

export function readRound(options) {
  if(options.get('mode')==='match'&&options.get('practice')!=='putting'){
    const recorded=(options.get('scores')??'').split(',').filter(Boolean).map(Number);
    const scores=[];
    for(const strokes of recorded.slice(0,frontNine.length-1)){
      if(!Number.isSafeInteger(strokes)||strokes<1)break;
      scores.push(strokes);
    }
    return {number:scores.length+1,scores};
  }
  const number=Number(options.get('hole'));
  return {number:courseHoles.some(hole=>hole.number===number)?number:1,scores:null};
}

export function roundUrl(options,{number,scores}) {
  const next=new URLSearchParams(options);
  next.delete('practice');
  if(scores){
    next.set('mode','match');
    next.delete('hole');
    if(scores.length)next.set('scores',scores.join(','));
    else next.delete('scores');
  }else{
    next.delete('mode');
    next.delete('scores');
    next.set('hole',String(number));
  }
  return '?'+next.toString();
}

export function matchSummary(scores) {
  let balance=0;
  for(const [index,strokes] of scores.entries()){
    balance+=Math.sign(frontNine[index].par-strokes);
  }
  if(scores.length===frontNine.length){
    return balance===0?'Match tied':balance>0?'You win by '+balance:'Par wins by '+Math.abs(balance);
  }
  return balance===0?'All square':balance>0?balance+' up':Math.abs(balance)+' down';
}
