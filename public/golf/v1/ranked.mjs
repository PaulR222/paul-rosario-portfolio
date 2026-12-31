import {lightingFor} from './lighting.mjs';
import {readGolfer} from './characters.mjs?v=courses-2';
import {courses,selectedCourse} from './front-nine.mjs';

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

const key=(username,course)=>'landing-spot-ranked-v1:'+username+(course==='augusta'?'':':'+course);
// Store a resume hint only. Shot results always come from the server.
export function resumeHole(username,course,round){
  const card=round?.card??{};
  const open=courses[course].holes.filter(h=>!card[h.number]?.completed);
  try{
    const local=JSON.parse(localStorage.getItem(key(username,course)));
    if(round&&local?.id===round.id&&open.some(h=>h.number===local.last))return local.last;
  }catch{/* Browser storage is optional. */}
  return (open.find(h=>card[h.number])??open[0])?.number??1;
}

export function forgetPlayer(username){
  try{for(const id of Object.keys(courses))localStorage.removeItem(key(username,id));}catch{/* Optional. */}
}

export function playUrl(course,hole,roundId){
  const query=preferences();
  const options=new URLSearchParams(location.search);
  if(course!=='augusta'){
    const fromGuide=course==='kuroshio'&&location.pathname.endsWith('/kuroshio.html');
    query.set('course',course);
    query.set('light',lightingFor(course,fromGuide||selectedCourse(options)===course?options:null));
    if(course==='kuroshio'&&options.get('guide')==='1')query.set('guide','1');
  }
  query.set('hole',hole);
  if(roundId)query.set('round',roundId);
  return '?'+query;
}

export function boardUrl(course){
  const query=preferences();
  query.set('leaders',course);
  return '?'+query;
}

export function preferences(){
  const query=new URLSearchParams();
  const options=new URLSearchParams(location.search);
  for(const key of ['quality','physics'])if(options.has(key))query.set(key,options.get(key));
  const id=readGolfer(options);
  if(id!=='original'||options.has('golfer'))query.set('golfer',id);
  return query;
}

export function pauseRound(message){
  const dialog=document.getElementById('sync-error');
  document.getElementById('sync-message').textContent=message;
  document.getElementById('sync-reload').onclick=()=>location.reload();
  dialog.oncancel=event=>event.preventDefault();
  dialog.showModal();
}

export let ranked;
export async function loadRound(options){
  const course=selectedCourse(options);
  const expected=options.get('round')||options.get('ranked');
  // Standalone drills and performance measurements don't represent course rounds.
  if(!expected&&(options.get('debug')==='performance'||options.get('practice')==='putting'))return;
  let account;
  try{account=await request();}
  catch(error){
    if(expected)throw error;
    document.getElementById('ranked-hud').hidden=false;
    document.getElementById('sync-status').textContent='Offline · Saving on this device';
    return;
  }
  if(!account.username){
    if(expected)throw new Error('Sign in on the course menu to resume your round.');
    return;
  }
  const {username}=account;
  let round=account.courses[course].round;
  if(expected&&expected!=='new'&&round?.id!==expected){
    location.replace(boardUrl(course));
    return false;
  }
  if(!round)round=(await request({action:'start',course})).round;
  const holes=courses[course].holes;
  const selected=Number(options.get('hole'));
  const number=holes.some(h=>h.number===selected)&&!round.card[selected]?.completed?
    selected:resumeHole(username,course,round);
  // Normalize direct links before the terrain and game modules read the URL.
  let address=playUrl(course,number,round.id);
  if(course==='kuroshio'&&options.get('flyover')==='1'&&(!selected||selected===number))address+='&flyover=1';
  history.replaceState(null,'',address);
  const status=document.getElementById('sync-status');
  document.getElementById('ranked-hud').hidden=false;
  document.getElementById('ranked-player').textContent=username;
  const saved=()=>{
    const count=Object.values(round.card).filter(e=>e.completed).length;
    status.textContent=count+'/'+holes.length+' · '+(round.revision?'Saved':'Autosave on');
  };
  saved();
  ranked={
    round,
    async strike(input){
      status.textContent='Saving shot…';
      const result=await request({action:'shot',course,roundId:round.id,revision:round.revision,...input});
      Object.assign(round,result.round);
      try{
        localStorage.setItem(key(username,course),JSON.stringify({...round,last:input.hole}));
      }catch{/* Server save succeeded. */}
      return result.animation;
    },
    saved,
  };
}
