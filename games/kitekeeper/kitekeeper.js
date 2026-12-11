(() => {
  const canvas = document.querySelector('[data-canvas]');
  const ctx = canvas.getContext('2d');
  const $ = (s) => document.querySelector(s);
  const ui = { score: $('[data-score]'), rings: $('[data-rings]'), best: $('[data-best]'), wind: $('[data-wind]'), message: $('[data-message]'), overlay: $('[data-overlay]'), kicker: $('[data-overlay-kicker]'), title: $('[data-overlay-title]'), copy: $('[data-overlay-copy]'), play: $('[data-play]'), pause: $('[data-pause]'), restart: $('[data-restart]') };
  const key = new Set();
  let raf = 0, last = 0, state, best = Number(localStorage.getItem('kitekeeper-best') || 0);

  function fresh() { return { active: false, paused: false, score: 0, rings: 0, wind: 100, x: 480, target: 480, speed: 0, ring: null, gust: null, clouds: Array.from({ length: 7 }, (_, i) => ({ x: (i * 173) % 1050 - 40, y: 60 + (i * 83) % 360, s: .55 + (i % 3) * .22 })), particles: [] }; }
  function ringAt(y = -72) { const r = 50 + Math.random() * 20; return { x: 130 + Math.random() * 700, y, r, hit: false, hue: Math.random() > .5 ? '#ff6d89' : '#7d7aff' }; }
  function gustAt(y = -40) { return { x: 100 + Math.random() * 760, y, phase: Math.random() * Math.PI * 2 }; }
  function show(kicker, title, copy, label) { ui.kicker.textContent = kicker; ui.title.textContent = title; ui.copy.textContent = copy; ui.play.textContent = label; ui.overlay.hidden = false; }
  function begin() { state = fresh(); state.active = true; state.ring = ringAt(210); state.gust = gustAt(-120); ui.overlay.hidden = true; canvas.focus(); update(); }
  function update() { ui.score.textContent = state.score; ui.rings.textContent = state.rings; ui.best.textContent = best; ui.wind.style.width = `${Math.max(0, state.wind)}%`; ui.pause.textContent = state.paused ? 'Resume' : 'Pause'; ui.message.textContent = state.paused ? 'Flight paused.' : `Thread the rings. ${Math.ceil(state.wind)}% wind remains.`; }
  function cloud(c) { ctx.save(); ctx.translate(c.x, c.y); ctx.scale(c.s, c.s); ctx.fillStyle = 'rgba(255,255,255,.65)'; [[0, 10, 38],[33,-2,46],[70,9,34],[20,25,70]].forEach(([x,y,r])=>{ctx.beginPath();ctx.arc(x,y,r/2,0,Math.PI*2);ctx.fill();});ctx.restore(); }
  function kite() { const x=state.x,y=440, lean=Math.max(-.35,Math.min(.35,state.speed*.035)); ctx.save();ctx.translate(x,y);ctx.rotate(lean);ctx.strokeStyle='#45627d';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,18);ctx.quadraticCurveTo(-12,70,16,107);ctx.stroke();ctx.fillStyle='#ff6d89';ctx.beginPath();ctx.moveTo(0,-35);ctx.lineTo(31,0);ctx.lineTo(0,35);ctx.lineTo(-31,0);ctx.closePath();ctx.fill();ctx.strokeStyle='#fff2f5';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-22,0);ctx.lineTo(22,0);ctx.moveTo(0,-25);ctx.lineTo(0,25);ctx.stroke();ctx.fillStyle='#ffd15c';ctx.beginPath();ctx.arc(0,0,5,0,Math.PI*2);ctx.fill();ctx.restore(); }
  function burst(x,y,color) { for(let i=0;i<16;i++) state.particles.push({x,y,vx:(Math.random()-.5)*170,vy:(Math.random()-.5)*170,life:.7,color}); }
  function draw() { const grad=ctx.createLinearGradient(0,0,0,580);grad.addColorStop(0,'#8ddcf8');grad.addColorStop(.65,'#d8f5ff');grad.addColorStop(1,'#fff0c8');ctx.fillStyle=grad;ctx.fillRect(0,0,960,580); state.clouds.forEach(cloud); const r=state.ring; ctx.save();ctx.translate(r.x,r.y);ctx.strokeStyle=r.hue;ctx.lineWidth=10;ctx.shadowColor=r.hue;ctx.shadowBlur=14;ctx.beginPath();ctx.arc(0,0,r.r,0,Math.PI*2);ctx.stroke();ctx.restore(); const g=state.gust;ctx.save();ctx.translate(g.x,g.y);ctx.strokeStyle='#e8a92d';ctx.lineWidth=4;ctx.lineCap='round';for(let i=0;i<3;i++){ctx.beginPath();ctx.arc(i*12,Math.sin(g.phase+i)*9,14,-.7,2.4);ctx.stroke();}ctx.restore(); state.particles.forEach(p=>{ctx.globalAlpha=Math.max(0,p.life/.7);ctx.fillStyle=p.color;ctx.fillRect(p.x-2,p.y-2,4,4);});ctx.globalAlpha=1;kite(); }
  function tick(now) { raf=requestAnimationFrame(tick); if(!state || !state.active || state.paused) { draw(); return; } const dt=Math.min(.04,(now-last)/1000||0);last=now; const input=(key.has('ArrowLeft')||key.has('a')||key.has('A')?-1:0)+(key.has('ArrowRight')||key.has('d')||key.has('D')?1:0); state.target=Math.max(45,Math.min(915,state.target+input*480*dt)); state.speed+=(state.target-state.x)*10*dt;state.speed*=.82;state.x=Math.max(32,Math.min(928,state.x+state.speed*dt)); state.wind-=3.2*dt;state.ring.y+=118*dt;state.gust.y+=96*dt;state.gust.phase+=dt*5;state.clouds.forEach(c=>{c.x-=16*c.s*dt;if(c.x<-130)c.x=1030;}); state.particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;});state.particles=state.particles.filter(p=>p.life>0);
    const r=state.ring; if(!r.hit && Math.abs(r.y-440)<42 && Math.abs(r.x-state.x)<r.r-8) { r.hit=true;state.score+=100+Math.floor(state.wind);state.rings++;state.wind=Math.min(100,state.wind+7);burst(r.x,r.y,r.hue); } if(r.y>660){state.ring=ringAt();} const g=state.gust; if(Math.hypot(g.x-state.x,g.y-440)<40){state.wind=Math.min(100,state.wind+24);state.score+=25;burst(g.x,g.y,'#ffd15c');state.gust=gustAt(-80);}else if(g.y>640)state.gust=gustAt(); if(state.wind<=0){state.active=false;best=Math.max(best,state.score);localStorage.setItem('kitekeeper-best',best);update();show('Flight complete','The wind settled',`You crossed ${state.rings} ring${state.rings===1?'':'s'} and scored ${state.score}.`,'Fly again');} update();draw(); }
  document.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight',' ','a','A','d','D'].includes(e.key))e.preventDefault();if(e.key===' '&&state?.active){state.paused=!state.paused;update();}key.add(e.key);});document.addEventListener('keyup',e=>key.delete(e.key));canvas.addEventListener('pointerdown',e=>{const rect=canvas.getBoundingClientRect();state.target=(e.clientX-rect.left)*960/rect.width;canvas.setPointerCapture?.(e.pointerId);});canvas.addEventListener('pointermove',e=>{if(e.buttons){const rect=canvas.getBoundingClientRect();state.target=(e.clientX-rect.left)*960/rect.width;}});ui.play.addEventListener('click',begin);ui.restart.addEventListener('click',begin);ui.pause.addEventListener('click',()=>{if(state?.active){state.paused=!state.paused;update();}});state=fresh();state.ring=ringAt(210);state.gust=gustAt(-120);update();draw();raf=requestAnimationFrame(tick);
})();

/* GameItAll shared-sfx bridge — appended, non-invasive; never touches game internals. */
(function () {
  try {
    var sfx = window.GameSfx;
    if (!sfx) return;
    var muteBtn = document.querySelector('[data-mute]');
    if (muteBtn) sfx.bindButton(muteBtn);

    /* End of run: wind runs out and the overlay reappears with the
       "Flight complete" kicker ("The wind settled") — a lose. The initial
       "Ready to fly" overlay is already visible at load, so it never fires. */
    var overlay = document.querySelector('[data-overlay]');
    var kicker = document.querySelector('[data-overlay-kicker]');
    if (overlay && window.MutationObserver) {
      var wasHidden = overlay.hidden;
      new MutationObserver(function () {
        try {
          var hiddenNow = overlay.hidden;
          if (wasHidden && !hiddenNow && kicker && /flight complete/i.test(kicker.textContent || '')) sfx.play('lose');
          wasHidden = hiddenNow;
        } catch (e) { /* never break the game */ }
      }).observe(overlay, { attributes: true, attributeFilter: ['hidden'] });
    }

    /* Score watcher: poll ~4x/sec; play on increase, max 1 sound per 150ms. */
    var scoreEl = document.querySelector('[data-score]');
    if (scoreEl) {
      var readScore = function () { return parseInt((scoreEl.textContent || '').replace(/[^\d]/g, ''), 10) || 0; };
      var prev = readScore();
      var lastSound = 0;
      setInterval(function () {
        try {
          var now = readScore();
          if (now > prev && Date.now() - lastSound >= 150) { sfx.play('score'); lastSound = Date.now(); }
          prev = now;
        } catch (e) { /* never break the game */ }
      }, 250);
    }
  } catch (e) { /* sound bridge must never break gameplay */ }
})();
