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
  return {number:frontNine.some(hole=>hole.number===number)?number:1,scores:null};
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
