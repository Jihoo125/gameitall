(() => {
  const $ = (s) => document.querySelector(s);
  const stage = $('[data-stage]'), orb = $('[data-orb]'), scoreEl = $('[data-score]'), streakEl = $('[data-streak]'), bestEl = $('[data-best]'), timeEl = $('[data-time]'), status = $('[data-status]'), instructions = $('[data-instructions]'), overlay = $('[data-overlay]');
  const colors = ['#71f1da','#ff83bd','#ffe27d','#9eb9ff']; let active = false, score = 0, streak = 0, time = 45, best = Number(localStorage.getItem('signalBloomBest') || 0), born = 0, life = 1200, raf;
  bestEl.textContent = best;
  const sound = (type) => window.GameSfx && window.GameSfx.play(type);
  function hud(){ scoreEl.textContent=score; streakEl.textContent=streak; timeEl.textContent=time.toFixed(1); }
  function place(){ if(!active)return; const rect=stage.getBoundingClientRect(), pad=62; life=Math.max(520,1200-streak*22); born=performance.now(); orb.style.setProperty('--life',`${life}ms`); orb.style.setProperty('--orb',colors[Math.floor(Math.random()*colors.length)]); orb.style.left=`${pad+Math.random()*(rect.width-pad*2)}px`; orb.style.top=`${pad+Math.random()*(rect.height-pad*2)}px`; orb.hidden=false; orb.style.animation='none'; void orb.offsetWidth; orb.style.animation=''; }
  function miss(){ if(!active)return; if(performance.now()-born>life){ streak=0; status.textContent='The bloom faded — build a new streak.'; place(); hud(); } }
  function end(){ active=false; cancelAnimationFrame(raf); orb.hidden=true; if(score>best){ best=score; localStorage.setItem('signalBloomBest',best); bestEl.textContent=best; } $('[data-result-title]').textContent=score>=250?'The garden answered.':'A quiet signal.'; $('[data-result-copy]').textContent=`You caught ${score} light with a best streak of ${streak}. ${score>=best?'New best!':''}`; overlay.hidden=false; status.textContent='Run complete.'; }
  function tick(now){ if(!active)return; time-=.016; if(time<=0){time=0;hud();end();return;} miss();hud();raf=requestAnimationFrame(tick); }
  function start(){ active=true; score=0;streak=0;time=45;instructions.hidden=true;overlay.hidden=true;status.textContent='Follow the glow.'; hud(); place(); cancelAnimationFrame(raf);raf=requestAnimationFrame(tick);stage.focus({preventScroll:true}); }
  orb.addEventListener('click',()=>{ if(!active)return; streak++; score+=10+Math.min(streak,20)*2; time=Math.min(55,time+.35); status.textContent=streak>=10?'Signal chorus! Keep going.':'Bloom caught.'; sound('success'); place();hud(); });
  $('[data-start]').addEventListener('click',start); $('[data-play]').addEventListener('click',start); $('[data-replay]').addEventListener('click',start);
  document.addEventListener('keydown',(e)=>{if(e.key==='Enter'&&!active)start();});
  const mute=$('[data-mute]'); if(window.GameSfx) window.GameSfx.bindButton(mute);
})();
