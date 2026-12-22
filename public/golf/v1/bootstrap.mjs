import {courses,isAlpine,readRound,startsRound} from './front-nine.mjs';

import {loadRound,ranked,pauseRound,playUrl} from './ranked.mjs';

document.getElementById('golf-start').hidden=true;
const options=new URLSearchParams(location.search);
const alpine=isAlpine(options);
const course=courses[alpine?'alpine':'augusta'];
if(startsRound(options)){
  const preferences=new URLSearchParams();
  for(const key of ['quality','physics']){
    if(options.has(key))preferences.set(key,options.get(key));
  }
  document.getElementById('course-return').href=location.pathname+(preferences.size?'?'+preferences:'');
  document.getElementById('round').hidden=false;
  try{
    if(await loadRound(options)!==false)await startRound();
  }catch(error){pauseRound(error.message);}
}else{
  for(const [id,{holes}] of Object.entries(courses)){
    const par=holes.reduce((sum,h)=>sum+h.par,0);
    const yards=holes.reduce((sum,h)=>sum+h.yards,0);
    document.getElementById(id+'-stats').textContent=
      holes.length+(holes.length===1?' hole':' holes')+'  ·  Par '+par+'  ·  '+yards.toLocaleString('en-US')+' yd';
    document.getElementById(id).href=playUrl(id,1);
  }
  document.getElementById('courses').hidden=false;
  const {lobby}=await import('./lobby.mjs?v=nine-1');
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
    if(number)await import('./assets.mjs').then(m=>m.clearTerrain(number,alpine?'alpine':'augusta')).catch(()=>{});
    location.assign(next);
  }
  document.getElementById('graphics-retry').onclick=()=>retry(false);
  document.getElementById('graphics-reduced').onclick=()=>retry(true);
  const slow=setTimeout(()=>{
    if(!loading.hidden)document.getElementById('load-status').textContent='Still preparing the course…';
  },12000);
  const game='./game.mjs?v=nine-1';
  const modules=[game,'./vendor/three.module.min.js','./vendor/three.core.min.js'];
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
