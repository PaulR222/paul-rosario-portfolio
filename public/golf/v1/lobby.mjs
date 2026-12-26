import {setupGolferPicker} from './characters.mjs?v=roster-1';
import {courses,courseScores} from './front-nine.mjs';
import {request,playUrl,resumeHole,forgetPlayer} from './ranked.mjs?v=roster-1';

const $=id=>document.getElementById(id);
const dialog=$('clubhouse'),content=$('clubhouse-content');
const coursePar=id=>courses[id].holes.reduce((sum,h)=>sum+h.par,0);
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
function show(title,label='The Landing Spot'){
  $('clubhouse-label').textContent=label;
  view++;
  $('clubhouse-title').textContent=title;
  $('clubhouse-error').hidden=true;
  content.replaceChildren();
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  $('clubhouse-close').focus();
}
function guestRound(course){
  try{
    const options=new URLSearchParams({course});
    const card=JSON.parse(localStorage.getItem(courseScores(options).key));
    if(card&&courses[course].holes.some(h=>card[h.number]?.strokes))return {card};
  }catch{/* Local storage is optional. */}
}
function update(data){
  player=data;
  $('player-button').textContent=data.username||'Sign in';
  $('signup').hidden=Boolean(data.username);
  for(const [course,{holes,name}] of Object.entries(courses)){
    const link=$(course);
    const round=data.username?data.courses[course].round:guestRound(course);
    const continuing=round&&holes.some(h=>!round.card[h.number]?.completed);
    const hole=continuing?resumeHole(data.username,course,round):1;
    const label=continuing?'Continue':'Play';
    link.querySelector('span').textContent=label;
    link.setAttribute('aria-label',label+' '+name);
    link.href=playUrl(course,hole,data.username?(round?.id??'new'):null);
  }
}
function login(register,course){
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
      if(dialog.open&&course)await leaderboard(course);
      else dialog.close();
    }catch(error){showError(error);}
    finally{submit.disabled=false;}
  };
  content.append(node('p',register?'Your username and best scorecards will be public. Save your password. Recovery isn’t available yet.':'Save your rounds and resume on any device.'),
    form,action(register?'Already playing? Sign in':'Create an account',()=>login(!register,course),'quiet'));
  username.focus();
}
function profile(){
  if(!player.username)return login(false);
  show(player.username);
  for(const [id,{name,holes}] of Object.entries(courses)){
    const {round,best}=player.courses[id];
    const completed=Object.values(round?.card??{}).filter(h=>h.completed).length;
    content.append(node('h3',name),node('p',best?'Best round · '+best+(best===1?' stroke':' strokes'):'No completed rounds yet.'));
    if(round){
      content.append(action('Continue · '+completed+' of '+holes.length+' complete',()=>location.assign($(id).href)),
        action('Abandon round',()=>abandon(id),'quiet danger'));
    }
  }
  content.append(action('Sign out',async()=>{
    const {username}=player;
    update(await request({action:'logout'}));
    forgetPlayer(username);
    dialog.close();
  },'quiet'));
}
function abandon(course){
  const {round}=player.courses[course];
  show('Abandon this round?',courses[course].name);
  content.append(node('p','This clears your unfinished round on this course. Your previous scores stay saved.'),
    action('Keep playing',profile),action('Abandon round',async()=>{
      update(await request({action:'abandon',course,roundId:round.id,revision:round.revision}));
      dialog.close();
    },'quiet danger'));
}
function card(course,entry,back){
  const {name,holes}=courses[course];
  show(entry.username,name);
  content.append(node('p',entry.total+(entry.total===1?' stroke':' strokes')+' · '+(entry.total===coursePar(course)?'Even par':relative(entry.total-coursePar(course))+' to par')));
  for(let start=0;start<holes.length;start+=9){
    const table=node('table',null,'nine');
    table.setAttribute('aria-label',holes.length===1?'Scorecard':start?'Back nine':'Front nine');
    for(const [key,title] of [['number','Hole'],['par','Par'],['score','Score']]){
      const row=table.insertRow(),values=holes.slice(start,start+9).map(h=>key==='score'?entry.scores[h.number-1]:h[key]);
      row.append(node('th',title));
      for(const v of values)row.append(node(key==='number'?'th':'td',v));
      if(holes.length>1)row.append(node('th',key==='number'?(start?'In':'Out'):values.reduce((a,b)=>a+b,0)));
    }
    content.append(table);
  }
  content.append(action('Back to leaderboard',back));
}
async function leaderboard(course,offset=0){
  show('Leaderboard');
  const seq=view;
  const select=node('select');
  select.setAttribute('aria-label','Course');
  for(const [id,{name}] of Object.entries(courses))select.append(new Option(name,id));
  select.value=course;
  select.onchange=()=>leaderboard(select.value);
  const controls=node('div',null,'board-controls'),rows=node('div');
  controls.append(select);
  const count=courses[course].holes.length;
  content.append(controls,node('p','Lowest total strokes per player · '+count+(count===1?' hole':' holes')));
  if(!player.username){
    const prompt=node('p',null,'join');
    prompt.append('To save your scores, please ',action('create an account',()=>login(true,course)),
      ' or ',action('sign in',()=>login(false,course)),'.');
    content.append(prompt);
  }
  content.append(rows);
  rows.textContent='Loading scores…';
  try{
    const {leaders,more,mine}=await request(null,'?board=0&course='+course+'&offset='+offset);
    if(view!==seq)return;
    rows.replaceChildren();
    if(!leaders.length){rows.append(node('p','No scores yet. Finish this course to be the first.'));return;}
    const header=node('div',null,'board-row');
    for(const text of ['Rank','Player','To par','Strokes'])header.append(node('span',text));
    rows.append(header);
    if(mine&&!leaders.some(l=>l.username===mine.username))leaders.push(mine);
    const back=()=>leaderboard(course,offset);
    for(const entry of leaders){
      const button=action('',()=>card(course,entry,back),'board-row'+(entry.username===player.username?' mine':''));
      const vs=relative(entry.total-coursePar(course));
      for(const text of [entry.rank,entry.username,vs,entry.total])button.append(node('span',text));
      rows.append(button);
    }
    const pages=node('div',null,'board-controls');
    if(offset)pages.append(action('Previous',()=>leaderboard(course,offset-25),''));
    if(more)pages.append(action('More',()=>leaderboard(course,offset+25),''));
    if(pages.childElementCount)content.append(pages);
  }catch(error){if(view===seq){rows.replaceChildren();showError(error);}}
}
export async function lobby(options){
  $('clubhouse-close').onclick=()=>dialog.close();
  dialog.onclose=()=>{view++;content.replaceChildren();};
  $('player-button').onclick=profile;
  $('signup').onclick=()=>login(true);
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
  setupGolferPicker(options,()=>update(player));
  update({});
  try{
    const data=await request();
    if(data.rankedAvailable===false)return;
    update(data);
    document.querySelector('.account-bar').hidden=false;
    for(const board of document.querySelectorAll('[data-board]')){
      board.hidden=false;
      board.onclick=()=>leaderboard(board.dataset.board);
    }
    if(options.has('leaders')){
      const id=options.get('leaders');
      await leaderboard(Object.hasOwn(courses,id)?id:'augusta');
    }
  }catch(error){
    $('connection').textContent=error.message+' Guest scores stay on this device.';
    $('connection').hidden=false;
  }
}
