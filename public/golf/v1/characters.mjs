// Cosmetic preferences stay out of account, scorecard and shot data.
const storageKey='landing-spot-golfer-v1';
const choices=['original','samurai','powell','powell-blue'];
export function readGolfer(options){
  let id=options.get('golfer');
  if(id===null){
    try{id=localStorage.getItem(storageKey);}catch{/* Storage is optional. */}
  }
  return choices.includes(id)?id:'original';
}

export function golferFile(id){
  if(id==='samurai')return './samurai.mjs?v=roster-1';
  if(id==='powell'||id==='powell-blue')return './powell.mjs?v=roster-1';
  return './golfer.mjs?v=clubs-2';
}

export async function loadGolfer(id,metresPerUnit){
  const model=await import(golferFile(id));
  return model.makeGolfer(metresPerUnit,id);
}

export function setupGolferPicker(options,refresh){
  const radios=document.querySelectorAll('.roster input[name="golfer"]');
  const outfits=document.querySelectorAll('.jerseys [data-uniform]');
  const portrait=document.getElementById('powell-portrait');
  const initial=readGolfer(options);
  let uniform=initial==='powell-blue'?'blue':'white';
  function select(id,save){
    const player=id==='powell-blue'?'powell':id;
    for(const radio of radios)radio.checked=radio.value===player;
    for(const button of outfits)button.setAttribute('aria-pressed',String(button.dataset.uniform===uniform));
    const outfit=uniform==='blue'?'powell-blue':'powell';
    const src='/golf/v1/portraits/'+outfit+'.webp';
    if(portrait.getAttribute('src')!==src)portrait.src=src;
    if(!save)return;
    const value=player==='powell'?outfit:player;
    try{localStorage.setItem(storageKey,value);}catch{/* Links preserve the selection too. */}
    const url=new URL(location.href);
    url.searchParams.set('golfer',value);
    history.replaceState(history.state,'',url);
    refresh();
  }
  for(const radio of radios)radio.addEventListener('change',()=>select(radio.value,true));
  for(const button of outfits)button.addEventListener('click',()=>{
    uniform=button.dataset.uniform;
    select('powell',true);
  });
  select(initial,false);
}
