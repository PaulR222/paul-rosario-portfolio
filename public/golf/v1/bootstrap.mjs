import {isAlpine,courseHoles,readRound,roundUrl,startsRound} from './front-nine.mjs';

document.getElementById('golf-start').hidden=true;
const options=new URLSearchParams(location.search);
const alpine=isAlpine(options);
const ranked=options.has('ranked')&&!alpine;
if(startsRound(options)){
  const preferences=new URLSearchParams();
  for(const key of ['quality','physics']){
    if(options.has(key))preferences.set(key,options.get(key));
  }
  document.getElementById('course-return').href=location.pathname+(preferences.size?'?'+preferences:'');
  document.getElementById('round').hidden=false;
  if(ranked){
    const {loadRanked,pauseRound}=await import('./ranked.mjs');
    try{
      if(options.has('debug')||options.has('mode')||options.has('practice')||
         !courseHoles.some(h=>String(h.number)===options.get('hole')))throw new Error('Choose an open hole from the course menu.');
      if(await loadRanked(options))await startRound();
    }catch(error){pauseRound(error.message);}
  }else await startRound();
}else{
  const card=document.getElementById('augusta');
  const par=courseHoles.reduce((sum,hole)=>sum+hole.par,0);
  const yards=courseHoles.reduce((sum,hole)=>sum+hole.yards,0);
  card.querySelector('.course-stats').textContent=
    courseHoles.length+' holes  ·  Par '+par+'  ·  '+yards.toLocaleString('en-US')+' yd';
  card.href=roundUrl(options,{number:1});
  const practice=new URL(card.href);
  for(const key of ['leaders','resume','ranked'])practice.searchParams.delete(key);
  card.href=practice.href;
  const alpineOptions=new URLSearchParams(options);
  alpineOptions.set('course','alpine');
  document.getElementById('alpine').href=roundUrl(alpineOptions,{number:1});
  document.getElementById('courses').hidden=false;
  const {lobby}=await import('./lobby.mjs?v=controls-3');
  await lobby(options);
}

async function startRound(){
  const errorPanel=document.getElementById('graphics-error');
  const loading=document.getElementById('course-loading');
  const message=document.getElementById('graphics-message');
  let number;
  async function retry(reduced){
    const next=new URL(location.href);
    if(reduced)next.searchParams.set('quality','performance');
    if(number)await import('./assets.mjs').then(m=>m.clearTerrain(number)).catch(()=>{});
    location.assign(next);
  }
  document.getElementById('graphics-retry').onclick=()=>retry(false);
  document.getElementById('graphics-reduced').onclick=()=>retry(true);
  const slow=setTimeout(()=>{
    if(!loading.hidden)document.getElementById('load-status').textContent='Still preparing the course…';
  },12000);
  const game='./game.mjs?v=alpine-2';
  const modules=[game,'./vendor/three.module.min.js','./vendor/three.core.min.js'];
  if(!ranked&&options.get('physics')!=='classic')modules.push('./vendor/rapier-0.19.3.mjs');
  for(const file of modules){
    const link=document.createElement('link');
    link.rel='modulepreload';
    link.href=new URL(file,import.meta.url);
    document.head.append(link);
  }
  try{
    number=readRound(options).number;
    document.getElementById('load-hole').textContent=(alpine?'Alpine Golf · ':'')+'Hole '+number+' · '+courseHoles[number-1].name;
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
