import {lightingFor,chooseLighting} from './lighting.mjs';
import {readGolfer,golferFile,setupGolferPicker} from './characters.mjs?v=courses-2';
import {courses,selectedCourse,readRound,startsRound,localRound} from './front-nine.mjs';

import {resumeHole,playUrl,preferences} from './ranked.mjs?v=courses-2';

document.getElementById('golf-start').hidden=true;
const options=new URLSearchParams(location.search);
const courseId=selectedCourse(options);
const course=courses[courseId];
if(startsRound(options)){
  const settings=preferences();
  const query=settings.size?'?'+settings:'';
  const back=document.getElementById('course-return');
  back.href=location.pathname+query;
  if(courseId==='kuroshio'&&options.get('guide')==='1'){
    settings.set('light',lightingFor(courseId,options));
    back.href='/golf/kuroshio.html?'+settings+'#guide';
    back.setAttribute('aria-label','Back to hole guide');
    back.title='Back to hole guide';
    back.querySelector('span').textContent='Guide';
    document.getElementById('card-courses').textContent='Guide';
  }
  document.getElementById('load-hole').textContent=course.name;
  setupMobileView();
  document.getElementById('round').hidden=false;
  await startRound();
}else{
  const guide=document.getElementById('kuroshio-guide');
  function refreshLinks(){
    const address=new URL(guide.href);
    address.search=preferences().toString();
    address.searchParams.set('light',lightingFor('kuroshio'));
    guide.href=address;
    for(const [id,{name,holes}] of Object.entries(courses)){
      const link=document.getElementById(id);
      const round=localRound(id);
      const continuing=round&&holes.some(h=>!round.card[h.number]?.completed);
      const label=continuing?'Continue':'Play';
      link.querySelector('span').textContent=label;
      link.setAttribute('aria-label',label+' '+name);
      link.href=playUrl(id,continuing?resumeHole(null,id,round):1);
    }
  }
  for(const [id,{holes}] of Object.entries(courses)){
    const par=holes.reduce((sum,h)=>sum+h.par,0);
    document.getElementById(id+'-stats').textContent=
      holes.length+(holes.length===1?' hole':' holes')+'  ·  Par '+par;
  }
  for(const button of document.querySelectorAll('.course-light')){
    const course=button.dataset.light;
    button.setAttribute('aria-checked',String(lightingFor(course)==='golden'));
    button.onclick=()=>{
      const golden=button.getAttribute('aria-checked')!=='true';
      chooseLighting(course,golden?'golden':'daylight');
      button.setAttribute('aria-checked',String(golden));
      refreshLinks();
    };
  }
  setupGolferPicker(options,refreshLinks);
  refreshLinks();
  document.getElementById('courses').hidden=false;
  window.addEventListener('pageshow',event=>{if(event.persisted)refreshLinks();});
}

function setupMobileView(){
  const mobile=matchMedia('(max-width: 720px), (pointer: coarse) and (max-width: 1024px)');
  const round=document.getElementById('round');
  const toggle=document.getElementById('mobile-view');
  const label=toggle.querySelector('span');
  // Some mobile browsers still rubber-band the page during a pullback.
  // Limit the fallback to the stage so the bag and scorecard can scroll.
  round.querySelector('.stage').addEventListener('touchmove',event=>{
    if(event.cancelable&&event.touches.length===1)event.preventDefault();
  },{passive:false});
  function setView(full){
    round.classList.toggle('course-only',full);
    toggle.setAttribute('aria-expanded',String(!full));
    label.textContent=full?'Controls':'Full screen';
    toggle.setAttribute('aria-label',label.textContent);
  }
  function syncLayout(){
    round.classList.toggle('mobile-layout',mobile.matches);
    toggle.hidden=!mobile.matches;
    setView(mobile.matches);
  }
  syncLayout();
  mobile.addEventListener('change',syncLayout);
  toggle.addEventListener('click',()=>{
    setView(!round.classList.contains('course-only'));
    window.scrollTo(0,0);
  });
}

async function startRound(){
  const errorPanel=document.getElementById('graphics-error');
  const loading=document.getElementById('course-loading');
  const message=document.getElementById('graphics-message');
  let number;
  async function retry(reduced){
    const next=new URL(location.href);
    if(reduced)next.searchParams.set('quality','performance');
    if(number)await import('./assets.mjs').then(m=>m.clearTerrain(number,courseId)).catch(()=>{});
    location.assign(next);
  }
  document.getElementById('graphics-retry').onclick=()=>retry(false);
  document.getElementById('graphics-reduced').onclick=()=>retry(true);
  const slow=setTimeout(()=>{
    if(!loading.hidden)document.getElementById('load-status').textContent='Still preparing the course…';
  },12000);
  const game='./game.mjs?v=courses-2';
  const modules=[game,golferFile(readGolfer(options)),'./vendor/three.module.min.js','./vendor/three.core.min.js'];
  if(options.get('physics')!=='classic')modules.push('./vendor/rapier-0.19.3.mjs');
  for(const file of modules){
    const link=document.createElement('link');
    link.rel='modulepreload';
    link.href=new URL(file,import.meta.url);
    document.head.append(link);
  }
  try{
    number=readRound(new URLSearchParams(location.search)).number;
    document.getElementById('load-hole').textContent=course.name+' · Hole '+number+' · '+course.holes[number-1].name;
    await Promise.all([import('./course.mjs'),import(game)]);
  }catch(error){
    console.error(error);
    message.textContent='The course couldn’t load. Check your connection and retry.';
    errorPanel.hidden=false;
  }finally{
    clearTimeout(slow);
    if(!errorPanel.hidden)loading.hidden=true;
  }
}
