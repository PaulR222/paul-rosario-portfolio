import {readGolfer,golferFile,setupGolferPicker} from './characters.mjs?v=swing-1';
import {courses,selectedCourse,readRound,startsRound} from './front-nine.mjs';

import {loadRound,ranked,pauseRound,playUrl,preferences} from './ranked.mjs?v=swing-1';

document.getElementById('golf-start').hidden=true;
const options=new URLSearchParams(location.search);
const courseId=selectedCourse(options);
const course=courses[courseId];
if(startsRound(options)){
  const settings=preferences();
  const query=settings.size?'?'+settings:'';
  const back=document.getElementById('course-return');
  back.href=location.pathname+query;
  document.querySelector('#sync-error a').href=back.href;
  if(courseId==='kuroshio'&&options.get('guide')==='1'){
    back.href='/golf/kuroshio.html'+query+'#guide';
    back.setAttribute('aria-label','Back to hole guide');
    back.title='Back to hole guide';
    back.querySelector('span').textContent='Guide';
    document.getElementById('card-courses').textContent='Guide';
  }
  // A signed-in player may resume a different hole after the account check.
  // Show only the selected course until the final hole number is known.
  document.getElementById('load-hole').textContent=course.name;
  setupMobileView();
  document.getElementById('round').hidden=false;
  try{
    if(await loadRound(options)!==false)await startRound();
  }catch(error){pauseRound(error.message);}
}else{
  const guide=document.getElementById('kuroshio-guide');
  function refreshGuide(){
    const address=new URL(guide.href);
    address.search=preferences().toString();
    guide.href=address;
  }
  refreshGuide();
  for(const [id,{holes}] of Object.entries(courses)){
    const par=holes.reduce((sum,h)=>sum+h.par,0);
    const yards=holes.reduce((sum,h)=>sum+h.yards,0);
    document.getElementById(id+'-stats').textContent=
      holes.length+(holes.length===1?' hole':' holes')+'  ·  Par '+par+'  ·  '+yards.toLocaleString('en-US')+' yd';
    document.getElementById(id).href=playUrl(id,1);
  }
  // Make the saved selection and all course links usable on first paint,
  // even if account and leaderboard code is still on its way.
  setupGolferPicker(options,()=>{
    refreshGuide();
    for(const course of Object.keys(courses)){
      const link=document.getElementById(course);
      const current=new URL(link.href).searchParams;
      link.href=playUrl(course,current.get('hole'),current.get('round'));
    }
  });
  document.getElementById('courses').hidden=false;
  const {lobby}=await import('./lobby.mjs?v=swing-1');
  await lobby(options);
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
    // Keep contours available on the course while the toolbar is collapsed.
    const contours=document.getElementById('green-contours');
    if(full)round.querySelector('.stage-controls').prepend(contours);
    else document.getElementById('open-bag').before(contours);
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
  const game='./game.mjs?v=toolbar-1';
  const modules=[game,golferFile(readGolfer(options)),'./vendor/three.module.min.js','./vendor/three.core.min.js'];
  if(!ranked&&options.get('physics')!=='classic')modules.push('./vendor/rapier-0.19.3.mjs');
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
