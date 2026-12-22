import {courseHoles} from './front-nine.mjs';
import {request,rankedUrl,remember,lastPlayed} from './ranked.mjs';

const $=id=>document.getElementById(id);
const dialog=$('clubhouse'),content=$('clubhouse-content');
const par=courseHoles.reduce((sum,h)=>sum+h.par,0);
const relative=diff=>diff===0?'E':diff>0?'+'+diff:String(diff).replace('-','−');
let player={},view=0;
function node(tag,text,cls){
  const el=document.createElement(tag);
  if(text!=null)el.textContent=text;
  if(cls)el.className=cls;
  return el;
}
function showError(error){
  $('clubhouse-error').textContent=error.message;
  $('clubhouse-error').hidden=false;
}
function action(text,run,style='primary'){
  const button=node('button',text,style);
  button.type='button';
  button.onclick=async()=>{
    button.disabled=true;
    try{await run();}catch(error){showError(error);}
    finally{button.disabled=false;}
  };
  return button;
}
function show(title){
  view++;
  $('clubhouse-title').textContent=title;
  $('clubhouse-error').hidden=true;
  content.replaceChildren();
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  $('clubhouse-close').focus();
}
function update(data){
  player=data;
  remember(player);
  $('player-button').textContent=data.username||'Sign in';
  $('ranked-play').textContent=data.round?'Continue round':'Play ranked';
  const count=Object.values(data.round?.card??{}).filter(e=>e.completed).length;
  $('round-title').textContent=data.round?'Ranked · '+count+' of 18 complete':'Ranked round';
  $('round-description').textContent=data.best?'Personal best · '+data.best+' strokes ('+relative(data.best-par)+')':
    data.round?'Progress saved. Pick any unfinished hole.':'Play all 18 in any order. Every shot saves automatically.';
  $('connection').hidden=true;
}
function login(register,play){
  show(register?'Create an account':'Sign in');
  const form=node('form');
  const field=(name,title,type,min,max,autocomplete)=>{
    const label=node('label',title),input=node('input');
    Object.assign(input,{name,type,required:true,minLength:min,maxLength:max,autocomplete});
    label.append(input);
    form.append(label);
    return input;
  };
  const username=field('username',register?'Public username · 3–20 letters, numbers or underscores':'Username','text',3,20,'username');
  username.pattern='[a-zA-Z0-9_]{3,20}';
  username.autocapitalize='none';
  const password=field('password',register?'Password · at least 12 characters':'Password','password',12,128,register?'new-password':'current-password');
  const submit=node('button',register?'Create account':'Sign in','primary');
  form.append(submit);
  form.onsubmit=async e=>{
    e.preventDefault();
    if(submit.disabled)return;
    submit.disabled=true;
    try{
      update(await request({action:register?'register':'login',username:username.value,password:password.value}));
      form.reset();
      if(dialog.open&&play)roundMenu();
      else dialog.close();
    }catch(error){showError(error);}
    finally{submit.disabled=false;}
  };
  content.append(node('p',register?'Your username and best scorecards will be public. Save your password. Recovery isn’t available yet.':'Resume your ranked round on any device.'),
    form,action(register?'Already playing? Sign in':'Create an account',()=>login(!register,play),'quiet'));
  username.focus();
}
function profile(){
  if(!player.username)return login(false,false);
  show(player.username);
  content.append(node('p',player.best?'Best round · '+player.best+' strokes ('+relative(player.best-par)+')':'Finish all 18 holes to post a score.'),
    action(player.round?'Continue round':'Play ranked',roundMenu),
    action('Sign out',async()=>{
      const {username}=player;
      update(await request({action:'logout'}));
      remember({username});
      dialog.close();
    },'quiet'));
}
function abandon(){
  show('Abandon this round?');
  content.append(node('p','You’ll lose all progress in this round. Your finished rounds and practice scores will stay saved.'),
    action('Keep playing',roundMenu),action('Abandon round',async()=>{
      update(await request({action:'abandon',roundId:player.round.id,revision:player.round.revision}));
      dialog.close();
    },'quiet danger'));
}
function roundMenu(){
  if(!player.username)return login(true,true);
  const {round}=player;
  if(!round){
    show('Ranked round');
    content.append(node('p','Play all 18 holes in any order. Every shot counts and saves online. You can leave and return anytime, but you can’t restart individual holes.'),
      node('p','Only your best complete round counts toward the leaderboard.'),
      action('Start round',async()=>{update(await request({action:'start'}));roundMenu();}));
    return;
  }
  show('Choose a hole');
  const grid=node('div',null,'hole-grid');
  let count=0,score=0;
  for(const h of courseHoles){
    const entry=round.card[h.number];
    const button=action(h.number,()=>location.assign(rankedUrl(round.id,h.number)),entry?'playing':'');
    button.title=h.name+' · Par '+h.par;
    if(entry?.completed){
      button.disabled=true;
      button.className='';
      count++;
      score+=entry.strokes-h.par;
    }
    const caption=entry?.completed?'✓ '+entry.strokes:entry?'Resume':'Par '+h.par;
    button.setAttribute('aria-label','Hole '+h.number+' · '+h.name+' · '+caption);
    button.append(node('small',caption));
    grid.append(button);
  }
  const stats=node('div',null,'player-stats');
  stats.append(node('span',count+' / 18 completed'),node('strong',count?relative(score)+' through '+count:'Par '+par));
  const recent=lastPlayed(player);
  content.append(stats);
  if(recent)content.append(action('Resume Hole '+recent+' · '+courseHoles[recent-1].name,()=>location.assign(rankedUrl(round.id,recent))));
  content.append(grid,node('p','Choose any open hole. Progress saves after each shot.'),action('Abandon round',abandon,'quiet danger'));
}
function card(entry,back){
  show(entry.username);
  content.append(node('p',entry.total+' strokes · '+relative(entry.total-par)+' · Augusta National'));
  for(const start of [0,9]){
    const table=node('table',null,'nine');
    table.setAttribute('aria-label',start?'Back nine':'Front nine');
    for(const [key,title] of [['number','Hole'],['par','Par'],['score','Score']]){
      const row=table.insertRow(),values=courseHoles.slice(start,start+9).map(h=>key==='score'?entry.scores[h.number-1]:h[key]);
      row.append(node('th',title));
      for(const v of values)row.append(node(key==='number'?'th':'td',v));
      row.append(node('th',key==='number'?(start?'In':'Out'):values.reduce((a,b)=>a+b,0)));
    }
    content.append(table);
  }
  content.append(action('Back to leaderboard',back));
}
async function leaderboard(hole=0,offset=0){
  show('Leaderboard');
  const seq=view;
  const select=node('select');
  select.setAttribute('aria-label','Leaderboard by round or hole');
  select.append(new Option('Best round · All 18 holes',0));
  for(const h of courseHoles)select.append(new Option('Hole '+h.number+' · '+h.name,h.number));
  select.value=String(hole);
  select.onchange=()=>leaderboard(Number(select.value));
  const controls=node('div',null,'board-controls'),rows=node('div');
  controls.append(select);
  content.append(controls,node('p','Best scores from completed 18-hole rounds. Select a player to view their scorecard.'),rows);
  rows.textContent='Loading scores…';
  try{
    const {leaders,more,mine}=await request(null,'?board='+hole+'&offset='+offset);
    if(view!==seq)return;
    rows.replaceChildren();
    if(!leaders.length){rows.append(node('p','No scores yet. Finish a ranked round to be the first.'));return;}
    const header=node('div',null,'board-row');
    for(const text of ['Rank','Player','Score','Total'])header.append(node('span',text));
    rows.append(header);
    if(mine&&!leaders.some(l=>l.username===mine.username))leaders.push(mine);
    const back=()=>leaderboard(hole,offset);
    for(const entry of leaders){
      const button=action('',()=>card(entry,back),'board-row'+(entry.username===player.username?' mine':''));
      const vs=relative(entry.score-(hole?courseHoles[hole-1].par:par));
      for(const text of [entry.rank,entry.username,vs,entry.score])button.append(node('span',text));
      rows.append(button);
    }
    const pages=node('div',null,'board-controls');
    if(offset)pages.append(action('Previous',()=>leaderboard(hole,offset-25),''));
    if(more)pages.append(action('More',()=>leaderboard(hole,offset+25),''));
    if(pages.childElementCount)content.append(pages);
  }catch(error){if(view===seq){rows.replaceChildren();showError(error);}}
}
export async function lobby(options){
  $('player-button').disabled=$('ranked-play').disabled=true;
  $('clubhouse-close').onclick=()=>dialog.close();
  dialog.onclose=()=>{view++;content.replaceChildren();};
  $('leaders').onclick=()=>leaderboard();
  $('player-button').onclick=profile;
  $('ranked-play').onclick=roundMenu;
  try{
    const data=await request();
    if(data.rankedAvailable===false)return;
    update(data);
    $('player-button').hidden=$('ranked-actions').hidden=false;
    if(options.has('leaders'))await leaderboard();
    else if(options.has('resume'))roundMenu();
  }catch(error){
    $('connection').textContent=error.message+' Practice saves on this device.';
    $('connection').hidden=false;
  }
  $('player-button').disabled=$('ranked-play').disabled=false;
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
}
