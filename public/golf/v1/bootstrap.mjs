const errorPanel=document.getElementById('graphics-error');
document.getElementById('graphics-retry').onclick=()=>location.reload();
document.getElementById('graphics-reduced').onclick=()=>{
  const next=new URL(location.href);
  next.searchParams.set('quality','performance');
  location.assign(next);
};
import('./game.mjs').catch(error=>{
  console.error(error);
  document.getElementById('graphics-message').textContent='The course couldn’t load. Retry to load the terrain and graphics again.';
  errorPanel.hidden=false;
});
