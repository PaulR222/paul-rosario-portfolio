export async function request(body,query=''){
  const response=await fetch('/api/golf'+query,{
    method:body?'POST':'GET',cache:'no-store',signal:AbortSignal.timeout(30000),
    headers:body?{'Content-Type':'application/json','X-Golf':'1'}:{},
    body:body?JSON.stringify(body):undefined,
  }).catch(()=>null);
  const result=await response?.json().catch(()=>null);
  if(!result)throw new Error('Connection lost. Reconnect and reload to check your saved round.');
  if(!response.ok)throw new Error(result.error||'Please reload to continue.');
  return result;
}

const key=username=>'landing-spot-ranked-v1:'+username;
// A per-player device snapshot lets the player find their most recent
// unfinished hole. Never send positions or stroke counts back as results.
export function lastPlayed({username,round}){
  try{
    const local=JSON.parse(localStorage.getItem(key(username)));
    if(local?.id===round?.id&&round?.card[local.last]&&!round.card[local.last].completed)return local.last;
  }catch{/* Optional on shared or storage-restricted devices. */}
}
export function remember({username,round},last=lastPlayed({username,round})){
  if(!username)return;
  try{
    if(round)localStorage.setItem(key(username),JSON.stringify({...round,last}));
    else localStorage.removeItem(key(username));
  }catch{/* The server copy is authoritative, even with browser storage off. */}
}

export function rankedUrl(id,hole){
  const query=new URLSearchParams({ranked:id,hole});
  const quality=new URLSearchParams(location.search).get('quality');
  if(quality)query.set('quality',quality);
  return '?'+query;
}

export function pauseRound(message){
  const dialog=document.getElementById('sync-error');
  document.getElementById('sync-message').textContent=message;
  document.getElementById('sync-reload').onclick=()=>location.reload();
  dialog.oncancel=event=>event.preventDefault();
  dialog.showModal();
}

export let ranked;
export async function loadRanked(options){
  const id=options.get('ranked');
  const player=await request();
  if(!player.username)throw new Error('Sign in on the course menu to resume your round.');
  const {round,username}=player;
  if(!round||round.id!==id||round.card[options.get('hole')]?.completed){
    location.replace(round?'?resume=1':'?leaders=1');
    return false;
  }
  remember(player);
  const status=document.getElementById('sync-status');
  document.getElementById('ranked-hud').hidden=false;
  document.getElementById('ranked-player').textContent=username;
  const saved=()=>{status.textContent=Object.values(round.card).filter(e=>e.completed).length+'/18 · Saved';};
  saved();
  ranked={
    round,
    async strike(input){
      status.textContent='Saving shot…';
      const result=await request({action:'shot',roundId:id,revision:round.revision,...input});
      Object.assign(round,result.round);
      remember(player,input.hole);
      return result.animation;
    },
    saved,
  };
  return true;
}
