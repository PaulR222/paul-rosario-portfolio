import {courseScores,kuroshioHoles} from '../front-nine.mjs';
import {request,resumeHole,playUrl,preferences} from '../ranked.mjs?v=kuroshio-4';
import {guides} from './tips.mjs';

const $=id=>document.getElementById(id);
const number=n=>String(n).padStart(2,'0');
const course='kuroshio';
const holes=kuroshioHoles;
const views=new URL('./views/',import.meta.url);
const photograph=h=>new URL('hole-'+h.number+'.webp',views).href;
const filters=Array.from(document.querySelectorAll('.switch button'));
const menuLinks=document.querySelectorAll('a[href="/golf"]');
const gallery=$('gallery');
const arrow=$('start').querySelector('svg');
let shown=holes,selected,card={},roundId;
const nodes=holes.map(h=>{
  const el=$('hole-template').content.firstElementChild.cloneNode(true);
  const image=el.querySelector('img');
  image.src=photograph(h);
  const enlarge=el.querySelector('.photo');
  enlarge.setAttribute('aria-label','Enlarge '+h.name);
  enlarge.onclick=()=>show(h);
  el.querySelector('b').textContent='Hole '+number(h.number);
  el.querySelector('.par').textContent='Par '+h.par;
  el.querySelector('.yards').textContent=h.yards+' yd';
  el.querySelector('h3').textContent=h.name;
  el.querySelector('.tip').textContent=guides[h.number-1];
  el.querySelector('.openHole').append(arrow.cloneNode(true));
  $('holes').append(el);
  return el;
});
$('photo-play').append(arrow.cloneNode(true));

// Draw the entire guide without waiting for an account check. Reading this
// page never opens a round. The game checks the active round again on entry.
function link(element,h,start=false){
  const entry=card[h.number];
  const done=entry?.completed;
  const label=start?'Play course':done?'View hole':entry?.strokes?'Resume hole':'Play hole';
  const query=new URLSearchParams(playUrl(course,h.number,roundId));
  if(!entry?.strokes)query.set('flyover','1');
  query.set('guide','1');
  element.href='/golf?'+query;
  element.querySelector('span').textContent=label;
  element.setAttribute('aria-label',start?label:label+' '+h.number);
  // The server locks completed holes during a ranked round.
  element.hidden=Boolean(roundId&&done&&!start);
}

function update(player){
  $('ranked-invitation').hidden=!player||player.rankedAvailable===false||Boolean(player.username);
  let round=player?.courses?.[course]?.round;
  if(!player?.username){
    try{
      const key=courseScores(new URLSearchParams({course})).key;
      const saved=JSON.parse(localStorage.getItem(key));
      if(saved&&typeof saved==='object')round={card:saved};
    }catch{/* Local storage is optional. */}
  }
  roundId=player?.username?round?.id??'new':undefined;
  card=round?.card??{};
  const started=holes.some(h=>card[h.number]?.strokes);
  const finished=holes.every(h=>card[h.number]?.completed);
  const current=resumeHole(player?.username,course,round);
  const start=$('start');
  link(start,holes[current-1],true);
  if(started){
    const label=finished?'View scorecard':'Resume '+number(current);
    start.querySelector('span').textContent=label;
    start.setAttribute('aria-label',finished?label:'Resume hole '+current);
  }
  for(const [i,el] of nodes.entries()){
    const h=holes[i],record=card[h.number],n=record?.strokes;
    link(el.querySelector('.openHole'),h);
    el.querySelector('.saved').textContent=n?(record.completed?'Finished · ':'In play · ')+n+(n===1?' stroke':' strokes'):'';
  }
  if(gallery.open)link($('photo-play'),selected);
}

for(const [index,btn] of filters.entries())btn.onclick=()=>{
  for(const item of filters)item.setAttribute('aria-pressed',String(btn===item));
  shown=index===1?holes.slice(0,9):index===2?holes.slice(9):holes;
  nodes.forEach((el,j)=>el.hidden=!shown.includes(holes[j]));
  const yards=shown.reduce((n,h)=>n+h.yards,0);
  $('sectionLabel').textContent=shown.length+' holes · '+yards.toLocaleString('en-US')+' yards';
};

function show(h){
  selected=h;
  $('feature').src=photograph(h);
  $('feature').alt=h.name+' from above';
  $('photo-count').textContent='Hole '+number(h.number)+' · Par '+h.par+' · '+h.yards+' yd';
  $('photo-name').textContent=h.name;
  $('photo-guide').textContent=guides[h.number-1];
  link($('photo-play'),h);
  if(!gallery.open)gallery.showModal();
}
const move=step=>show(shown[(shown.indexOf(selected)+shown.length+step)%shown.length]);
$('forward').onclick=()=>move(1);
$('prev').onclick=()=>move(-1);
gallery.onkeydown=event=>{
  if(event.key==='ArrowRight')move(1);
  if(event.key==='ArrowLeft')move(-1);
};
$('instructions').onclick=$('footer-help').onclick=()=>$('info').showModal();
for(const dialog of document.querySelectorAll('dialog')){
  dialog.querySelector('.close').onclick=()=>dialog.close();
  dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
}
function refresh(){
  const search=preferences().toString();
  for(const a of menuLinks)a.search=search;
  return request().then(update,()=>update());
}
for(const [i,h] of holes.entries())link(nodes[i].querySelector('.openHole'),h);
link($('start'),holes[0],true);
refresh();
window.addEventListener('pageshow',event=>{if(event.persisted)refresh();});
