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
  if(id==='samurai')return './samurai.mjs?v=swing-1';
  if(id==='powell'||id==='powell-blue')return './powell.mjs?v=swing-1';
  return './golfer.mjs?v=clubs-2';
}

export async function loadGolfer(id,metresPerUnit){
  const model=await import(golferFile(id));
  return model.makeGolfer(metresPerUnit,id);
}

export function setupGolferPicker(options,refresh){
  const picker=document.getElementById('golfer-picker');
  const menu=document.getElementById('golfer-options');
  const players=menu.querySelectorAll('[data-golfer]');
  const jerseys=document.getElementById('powell-uniform');
  const outfits=jerseys.querySelectorAll('[data-uniform]');
  const initial=readGolfer(options);
  let uniform=initial==='powell-blue'?'blue':'white';
  function select(id,save){
    const player=id==='powell-blue'?'powell':id;
    const revealUniforms=player==='powell'&&jerseys.hidden;
    jerseys.hidden=player!=='powell';
    const outfit=uniform==='blue'?'powell-blue':'powell';
    const value=player==='powell'?outfit:player;
    const name=menu.querySelector('[data-golfer="'+player+'"]').textContent.trim();
    picker.querySelector('span').textContent=name;
    picker.querySelector('img').src='/golf/v1/portraits/'+value+'.webp';
    picker.setAttribute('aria-label','Golfer, '+name+(player==='powell'?', '+uniform+' uniform':''));
    document.getElementById('powell-portrait').src='/golf/v1/portraits/'+outfit+'.webp';
    for(const button of players)button.setAttribute('aria-pressed',String(button.dataset.golfer===player));
    for(const button of outfits)button.setAttribute('aria-pressed',String(button.dataset.uniform===uniform));
    if(!save)return;
    if(!revealUniforms){
      menu.hidePopover();
      picker.focus({preventScroll:true});
    }
    try{localStorage.setItem(storageKey,value);}catch{/* Links preserve the selection too. */}
    const url=new URL(location.href);
    url.searchParams.set('golfer',value);
    history.replaceState(history.state,'',url);
    refresh();
  }
  for(const button of players)button.onclick=()=>select(button.dataset.golfer,true);
  for(const button of outfits)button.onclick=()=>{
    uniform=button.dataset.uniform;
    select('powell',true);
  };
  select(initial,false);
}
