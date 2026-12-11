(() => {
  const canvas = document.querySelector('[data-canvas]');
  const ctx = canvas.getContext('2d');
  const ui = Object.fromEntries(['time','score','combo','best','status','overlay','overlayKicker','overlayTitle','overlayText','overlayButton','pause','restart'].map((name) => [name, document.querySelector(`[data-${name.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}]`)]));
  const W = canvas.width, H = canvas.height, lanes = [150, 300, 450, 600, 750];
  let state, last = 0, raf;
  const bestKey = 'gameitall-comet-conservatory-best';
  const colors = ['#6ee7f5', '#f7d067', '#b9a7ff'];
  const start = () => { state = { x: 2, score: 0, combo: 0, time: 60, drops: [], stars: Array.from({length:80}, (_,i) => ({x:(i*79+23)%W,y:(i*47+19)%H,r:i%5?1:2})), spawn: .6, paused: false, ended: false, best: Number(localStorage.getItem(bestKey) || 0) }; ui.overlay.hidden = true; ui.status.textContent = 'Gather the gentle comets. Let flares pass.'; canvas.focus(); update(); cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop); };
  const update = () => { ui.time.textContent = Math.max(0, Math.ceil(state.time)); ui.score.textContent = state.score.toLocaleString(); ui.combo.textContent = `×${Math.max(1, state.combo)}`; ui.best.textContent = Math.max(state.best, state.score).toLocaleString(); };
  const addDrop = () => { const flare = Math.random() < .16; state.drops.push({ lane: Math.floor(Math.random()*lanes.length), y: -28, speed: 115 + Math.random()*68 + (60-state.time)*1.5, flare, color: colors[Math.floor(Math.random()*colors.length)], tail: 26 + Math.random()*26 }); };
  const move = (dir) => { if (!state || state.paused || state.ended) return; state.x = Math.max(0, Math.min(lanes.length-1, state.x + dir)); };
  const end = (title, text) => { state.ended = true; state.best = Math.max(state.best, state.score); localStorage.setItem(bestKey, state.best); ui.overlayKicker.textContent = 'Conservatory report'; ui.overlayTitle.textContent = title; ui.overlayText.textContent = text; ui.overlayButton.textContent = 'Grow another garden'; ui.overlay.hidden = false; update(); };
  const tick = (dt) => { if(state.paused || state.ended) return; state.time -= dt; state.spawn -= dt; if(state.spawn <= 0){ addDrop(); state.spawn = Math.max(.3, .8 - (60-state.time)*.006); } state.drops.forEach(d => d.y += d.speed*dt); const threshold = H-95; state.drops = state.drops.filter(d => { if(d.y >= threshold && d.y <= threshold+38 && d.lane === state.x){ if(d.flare){ state.score = Math.max(0,state.score-120); state.combo=0; ui.status.textContent='Solar flare! The glasshouse scorched.'; } else { state.combo++; state.score += 25 + Math.min(175, state.combo*8); ui.status.textContent = state.combo >= 8 ? 'Starlight bloom! Your garden is thriving.' : 'Comet collected. Keep the canopy aligned.'; } return false; } if(d.y>H+50){ if(!d.flare){ state.combo=0; ui.status.textContent='A comet drifted past. Start a new bloom.'; } return false; } return true; }); if(state.time<=0) end('Dawn in the glasshouse', `You cultivated ${state.score.toLocaleString()} points and a best combo of ×${Math.max(1,state.combo)}.`); update(); };
  const draw = () => { const g=ctx.createLinearGradient(0,0,W,H);g.addColorStop(0,'#102f3d');g.addColorStop(.55,'#173c48');g.addColorStop(1,'#081a27');ctx.fillStyle=g;ctx.fillRect(0,0,W,H); ctx.fillStyle='rgba(221,247,255,.7)';state.stars.forEach(s=>{ctx.globalAlpha=.25+(Math.sin(performance.now()/700+s.x)*.18);ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,Math.PI*2);ctx.fill();});ctx.globalAlpha=1; for(let i=0;i<lanes.length;i++){ctx.strokeStyle='rgba(186,236,239,.12)';ctx.setLineDash([5,9]);ctx.beginPath();ctx.moveTo(lanes[i],0);ctx.lineTo(lanes[i],H);ctx.stroke();}ctx.setLineDash([]); state.drops.forEach(d=>{const x=lanes[d.lane];ctx.save();ctx.strokeStyle=d.flare?'#fa6573':d.color;ctx.lineWidth=d.flare?6:4;ctx.shadowColor=ctx.strokeStyle;ctx.shadowBlur=18;ctx.beginPath();ctx.moveTo(x-d.tail*.18,d.y-d.tail);ctx.lineTo(x,d.y);ctx.stroke();ctx.fillStyle=ctx.strokeStyle;ctx.beginPath();ctx.arc(x,d.y,d.flare?12:9,0,Math.PI*2);ctx.fill();ctx.restore();}); const x=lanes[state.x], y=H-66;ctx.save();ctx.translate(x,y);ctx.fillStyle='rgba(104,236,203,.15)';ctx.beginPath();ctx.ellipse(0,17,64,15,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#a7f4dc';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-45,18);ctx.lineTo(-31,-18);ctx.lineTo(31,-18);ctx.lineTo(45,18);ctx.closePath();ctx.stroke();ctx.fillStyle='rgba(96,218,191,.25)';ctx.fill();ctx.strokeStyle='#d8fff2';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-24,-18);ctx.lineTo(0,-43);ctx.lineTo(24,-18);ctx.stroke();ctx.restore(); };
  const loop = (now) => { const dt=Math.min(.05,(now-last)/1000);last=now;tick(dt);draw();raf=requestAnimationFrame(loop); };
  document.addEventListener('keydown',(e)=>{if(['ArrowLeft','a','A'].includes(e.key)){e.preventDefault();move(-1)}if(['ArrowRight','d','D'].includes(e.key)){e.preventDefault();move(1)}if(e.key===' '){e.preventDefault();togglePause()}});document.querySelectorAll('[data-move]').forEach(b=>b.addEventListener('click',()=>move(b.dataset.move==='left'?-1:1)));canvas.addEventListener('pointerdown',(e)=>{const box=canvas.getBoundingClientRect();move((e.clientX-box.left)<box.width/2?-1:1)});const togglePause=()=>{if(state.ended)return;state.paused=!state.paused;ui.status.textContent=state.paused?'Paused. Press space to resume.':'The glasshouse is open.';ui.pause.textContent=state.paused?'▶':'Ⅱ'};ui.pause.addEventListener('click',togglePause);ui.restart.addEventListener('click',start);ui.overlayButton.addEventListener('click',start);start();
})();

/* GameItAll shared-sfx bridge — appended, non-invasive; never touches game internals. */
(function () {
  try {
    var sfx = window.GameSfx;
    if (!sfx) return;
    var muteBtn = document.querySelector('[data-mute]');
    if (muteBtn) sfx.bindButton(muteBtn);

    /* End of run: the 60s run finishes with the overlay showing the
       "Conservatory report" kicker ("Dawn in the glasshouse") — a win. */
    var overlay = document.querySelector('[data-overlay]');
    var kicker = document.querySelector('[data-overlay-kicker]');
    if (overlay && window.MutationObserver) {
      var wasHidden = overlay.hidden;
      new MutationObserver(function () {
        try {
          var hiddenNow = overlay.hidden;
          if (wasHidden && !hiddenNow && kicker && /report/i.test(kicker.textContent || '')) sfx.play('win');
          wasHidden = hiddenNow;
        } catch (e) { /* never break the game */ }
      }).observe(overlay, { attributes: true, attributeFilter: ['hidden'] });
    }

    /* Solar-flare hits are announced in the toolbar status line. */
    var status = document.querySelector('[data-status]');
    if (status && window.MutationObserver) {
      var lastStatus = status.textContent || '';
      new MutationObserver(function () {
        try {
          var text = status.textContent || '';
          if (text !== lastStatus && /solar flare/i.test(text)) sfx.play('error');
          lastStatus = text;
        } catch (e) { /* never break the game */ }
      }).observe(status, { childList: true, characterData: true, subtree: true });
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
