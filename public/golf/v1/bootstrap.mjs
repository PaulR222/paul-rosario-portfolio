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
const options=new URLSearchParams(location.search);
if(options.get('physics')!=='classic'){
  const link=document.createElement('link');
  link.rel='modulepreload';
  link.href=new URL('./vendor/rapier-0.19.3.mjs',import.meta.url);
  document.head.append(link);
}
try{
  const {readRound,courseHoles}=await import('./front-nine.mjs');
  number=readRound(options).number;
  document.getElementById('load-hole').textContent='Hole '+number+' · '+courseHoles[number-1].name;
  await Promise.all([import('./course.mjs'),import('./game.mjs')]);
}catch(error){
  console.error(error);
  message.textContent='The course couldn’t load. Check your connection and retry.';
  errorPanel.hidden=false;
}finally{
  clearTimeout(slow);
  if(!errorPanel.hidden)loading.hidden=true;
}
