/* Beat Circles — an osu!-style rhythm game.
 * Click (or Z / X) hit circles when the approach ring closes in.
 * Maps and music come from maps.js; everything is prebuilt and offline.
 */
(function () {
  "use strict";

  const MAPS = window.BEAT_MAPS || [];
  const BEST_KEY = "gameitall-beat-circles-best";
  const COMBO_COLORS = ["#3ecf8e", "#4ade80", "#7dd8f7", "#f8e3a7", "#f7a8c4", "#c4b5fd"];

  const els = {
    menu: document.querySelector("[data-menu]"),
    songList: document.querySelector("[data-song-list]"),
    detailTitle: document.querySelector("[data-detail-title]"),
    detailMeta: document.querySelector("[data-detail-meta]"),
    diffList: document.querySelector("[data-diff-list]"),
    bestLine: document.querySelector("[data-best-line]"),
    start: document.querySelector("[data-start]"),
    stage: document.querySelector("[data-stage]"),
    canvas: document.querySelector("[data-canvas]"),
    hud: document.querySelector("[data-hud]"),
    hudSong: document.querySelector("[data-hud-song]"),
    hudScore: document.querySelector("[data-hud-score]"),
    hudAcc: document.querySelector("[data-hud-acc]"),
    hudCombo: document.querySelector("[data-hud-combo]"),
    progress: document.querySelector("[data-progress]"),
    pauseOverlay: document.querySelector("[data-pause-overlay]"),
    resume: document.querySelector("[data-resume]"),
    restart: document.querySelector("[data-restart]"),
    quit: document.querySelector("[data-quit]"),
    resultOverlay: document.querySelector("[data-result-overlay]"),
    resultGrade: document.querySelector("[data-result-grade]"),
    resultTitle: document.querySelector("[data-result-title]"),
    resultScore: document.querySelector("[data-result-score]"),
    resultAcc: document.querySelector("[data-result-acc]"),
    resultCombo: document.querySelector("[data-result-combo]"),
    resultCounts: document.querySelector("[data-result-counts]"),
    resultRecord: document.querySelector("[data-result-record]"),
    retry: document.querySelector("[data-retry]"),
    backToMenu: document.querySelector("[data-back-to-menu]"),
    mute: document.querySelector("[data-mute]"),
    status: document.querySelector("[data-status]"),
  };

  const ctx2d = els.canvas.getContext("2d");

  let state = "menu"; // menu | playing | paused | results
  let song = null;
  let diff = null;
  let circles = [];
  let resolved = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let counts = { 300: 0, 100: 0, 50: 0, miss: 0 };
  let hp = 1;
  let effects = [];
  let cursor = { x: 0.5, y: 0.5, pulse: 0 };
  let view = { w: 0, h: 0, dpr: 1, radius: 30, padX: 40, padY: 40 };
  let rafId = 0;
  let hudTimer = 0;
  let lastFrameTime = 0;

  /* ---------- persistence ---------- */

  function loadBests() {
    try {
      return JSON.parse(localStorage.getItem(BEST_KEY) || "{}");
    } catch {
      return {};
    }
  }

  function saveBest(songId, diffKey, record) {
    const bests = loadBests();
    const prev = bests[songId] && bests[songId][diffKey];
    if (!prev || record.score > prev.score) {
      bests[songId] = { ...(bests[songId] || {}), [diffKey]: record };
      try {
        localStorage.setItem(BEST_KEY, JSON.stringify(bests));
      } catch {
        /* storage unavailable */
      }
      return true;
    }
    return false;
  }

  /* ---------- audio ---------- */

  let audio = null;
  let masterGain = null;
  let musicGain = null;
  let sfxGain = null;
  let noiseBuffer = null;
  let muted = Boolean(window.GameSfx && window.GameSfx.muted);
  let startTime = 0;
  let eventIndex = 0;
  let schedulerId = 0;

  function ensureAudio() {
    if (audio) return;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    audio = new Ctor();
    const compressor = audio.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.ratio.value = 6;
    compressor.connect(audio.destination);
    masterGain = audio.createGain();
    masterGain.gain.value = muted ? 0 : 0.9;
    masterGain.connect(compressor);
    sfxGain = audio.createGain();
    sfxGain.gain.value = 0.9;
    sfxGain.connect(masterGain);
    freshMusicBus();
    noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  }

  function freshMusicBus() {
    if (musicGain) musicGain.disconnect();
    musicGain = audio.createGain();
    musicGain.gain.value = 0.8;
    musicGain.connect(masterGain);
  }

  function envelope(gainNode, t, peak, attack, decay) {
    gainNode.gain.setValueAtTime(0.0001, t);
    gainNode.gain.linearRampToValueAtTime(peak, t + attack);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  function playLead(ev, t) {
    const osc = audio.createOscillator();
    osc.type = song.leadWave;
    osc.frequency.value = ev.freq;
    const shimmer = audio.createOscillator();
    shimmer.type = song.leadWave;
    shimmer.frequency.value = ev.freq;
    shimmer.detune.value = 7;
    const filter = audio.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 3400;
    const gain = audio.createGain();
    envelope(gain, t, 0.16, 0.008, Math.max(0.12, ev.dur));
    const shimmerGain = audio.createGain();
    shimmerGain.gain.value = 0.4;
    osc.connect(filter);
    shimmer.connect(shimmerGain).connect(filter);
    filter.connect(gain).connect(musicGain);
    osc.start(t);
    shimmer.start(t);
    osc.stop(t + ev.dur + 0.3);
    shimmer.stop(t + ev.dur + 0.3);
  }

  function playBass(ev, t) {
    const osc = audio.createOscillator();
    osc.type = song.bassWave;
    osc.frequency.value = ev.freq;
    const filter = audio.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 480;
    const gain = audio.createGain();
    envelope(gain, t, 0.3, 0.01, ev.dur);
    osc.connect(filter).connect(gain).connect(musicGain);
    osc.start(t);
    osc.stop(t + ev.dur + 0.2);
  }

  function playKick(t) {
    const osc = audio.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(165, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    const gain = audio.createGain();
    envelope(gain, t, 0.85, 0.002, 0.19);
    osc.connect(gain).connect(musicGain);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  function playNoise(t, filterType, freq, peak, decay, bus) {
    const src = audio.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = audio.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    const gain = audio.createGain();
    envelope(gain, t, peak, 0.001, decay);
    src.connect(filter).connect(gain).connect(bus);
    src.start(t, Math.random() * 0.4, decay + 0.1);
  }

  function playSnare(t) {
    playNoise(t, "bandpass", 1900, 0.32, 0.13, musicGain);
    const osc = audio.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = 190;
    const gain = audio.createGain();
    envelope(gain, t, 0.2, 0.001, 0.06);
    osc.connect(gain).connect(musicGain);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  function playHat(ev, t) {
    playNoise(t, "highpass", 7200, ev.open ? 0.14 : 0.09, ev.open ? 0.12 : 0.035, musicGain);
  }

  function playTick(t, final) {
    const osc = audio.createOscillator();
    osc.type = "square";
    osc.frequency.value = final ? 1318 : 880;
    const gain = audio.createGain();
    envelope(gain, t, 0.12, 0.001, 0.06);
    osc.connect(gain).connect(sfxGain);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  function playHitSound(freq, judgement) {
    if (!audio) return;
    const t = audio.currentTime;
    const osc = audio.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq * 2;
    const gain = audio.createGain();
    envelope(gain, t, judgement === 300 ? 0.28 : 0.2, 0.001, 0.07);
    osc.connect(gain).connect(sfxGain);
    osc.start(t);
    osc.stop(t + 0.12);
    playNoise(t, "highpass", 5000, 0.1, 0.02, sfxGain);
  }

  function playMissSound() {
    if (!audio) return;
    const t = audio.currentTime;
    const osc = audio.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.12);
    const gain = audio.createGain();
    envelope(gain, t, 0.22, 0.002, 0.14);
    osc.connect(gain).connect(sfxGain);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  function scheduleMusic() {
    if (state !== "playing" || !audio) return;
    const horizon = audio.currentTime + 0.18;
    const events = song.musicEvents;
    while (eventIndex < events.length && startTime + events[eventIndex].t < horizon) {
      const ev = events[eventIndex];
      const t = Math.max(startTime + ev.t, audio.currentTime);
      if (ev.type === "lead") playLead(ev, t);
      else if (ev.type === "bass") playBass(ev, t);
      else if (ev.type === "kick") playKick(t);
      else if (ev.type === "snare") playSnare(t);
      else if (ev.type === "hat") playHat(ev, t);
      eventIndex += 1;
    }
  }

  function songTime() {
    return audio ? audio.currentTime - startTime : 0;
  }

  /* ---------- menu ---------- */

  let selectedSong = MAPS[0] || null;
  let selectedDiff = "normal";

  function stars(count) {
    return "★".repeat(count) + "☆".repeat(Math.max(0, 7 - count));
  }

  function formatTime(sec) {
    const s = Math.round(sec);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  function buildMenu() {
    els.songList.innerHTML = "";
    MAPS.forEach((map) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "bc-song-card";
      card.dataset.songId = map.id;
      card.setAttribute("aria-pressed", String(map === selectedSong));
      const hardCount = map.difficulties.hard.count;
      card.innerHTML = `
        <span class="bc-song-art" aria-hidden="true" data-art="${map.id}"><i></i><b></b><em></em></span>
        <span class="bc-song-info">
          <span class="bc-song-title">${map.title}</span>
          <span class="bc-song-meta">${map.bpm} BPM · ${formatTime(map.duration)} · up to ${hardCount} circles</span>
        </span>`;
      card.addEventListener("click", () => {
        selectedSong = map;
        refreshMenu();
      });
      els.songList.append(card);
    });
    refreshMenu();
  }

  function refreshMenu() {
    Array.from(els.songList.children).forEach((card) => {
      card.setAttribute("aria-pressed", String(card.dataset.songId === selectedSong.id));
    });
    els.detailTitle.textContent = selectedSong.title;
    els.detailMeta.textContent = `${selectedSong.artist} · ${selectedSong.bpm} BPM · ${formatTime(selectedSong.duration)}`;
    els.diffList.innerHTML = "";
    Object.values(selectedSong.difficulties).forEach((d) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bc-diff-button";
      btn.dataset.diff = d.key;
      btn.setAttribute("aria-pressed", String(d.key === selectedDiff));
      btn.innerHTML = `<strong>${d.label}</strong><span class="bc-diff-stars" aria-hidden="true">${stars(d.stars)}</span><span>${d.count} circles</span>`;
      btn.addEventListener("click", () => {
        selectedDiff = d.key;
        refreshMenu();
      });
      els.diffList.append(btn);
    });
    const best = (loadBests()[selectedSong.id] || {})[selectedDiff];
    els.bestLine.textContent = best
      ? `Best: ${best.score.toLocaleString()} · ${best.acc.toFixed(2)}% · grade ${best.grade}`
      : "No record yet — set the first one.";
  }

  /* ---------- game flow ---------- */

  function startGame() {
    ensureAudio();
    audio.resume();
    song = selectedSong;
    diff = song.difficulties[selectedDiff];
    circles = diff.circles.map((c) => ({ ...c, hit: false, judgement: 0 }));
    resolved = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    counts = { 300: 0, 100: 0, 50: 0, miss: 0 };
    hp = 1;
    effects = [];
    eventIndex = 0;
    freshMusicBus();

    const beat = 60 / song.bpm;
    const leadIn = Math.max(diff.approachMs / 1000, beat * 2) + 0.4;
    startTime = audio.currentTime + leadIn;
    playTick(startTime - beat * 2, false);
    playTick(startTime - beat, true);

    state = "playing";
    els.menu.hidden = true;
    els.stage.hidden = false;
    els.hud.hidden = false;
    els.pauseOverlay.hidden = true;
    els.resultOverlay.hidden = true;
    els.hudSong.textContent = `${song.title} [${diff.label}]`;
    els.status.textContent = `Playing ${song.title} on ${diff.label}.`;
    resizeCanvas();
    lastFrameTime = songTime();
    schedulerId = window.setInterval(scheduleMusic, 30);
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(frame);
    updateHud(true);
  }

  function stopScheduler() {
    window.clearInterval(schedulerId);
    schedulerId = 0;
  }

  function pauseGame() {
    if (state !== "playing") return;
    state = "paused";
    stopScheduler();
    if (audio) audio.suspend();
    els.pauseOverlay.hidden = false;
    els.resume.focus();
  }

  function resumeGame() {
    if (state !== "paused") return;
    state = "playing";
    els.pauseOverlay.hidden = true;
    if (audio) audio.resume();
    schedulerId = window.setInterval(scheduleMusic, 30);
    rafId = requestAnimationFrame(frame);
  }

  function quitToMenu() {
    state = "menu";
    stopScheduler();
    cancelAnimationFrame(rafId);
    if (audio) {
      freshMusicBus();
      audio.resume();
    }
    els.stage.hidden = true;
    els.hud.hidden = true;
    els.pauseOverlay.hidden = true;
    els.resultOverlay.hidden = true;
    els.menu.hidden = false;
    refreshMenu();
    els.start.focus();
  }

  function accuracy() {
    const total = counts[300] + counts[100] + counts[50] + counts.miss;
    if (total === 0) return 100;
    return ((counts[300] * 300 + counts[100] * 100 + counts[50] * 50) / (total * 300)) * 100;
  }

  function gradeFor(acc, failed) {
    if (failed) return "F";
    if (acc >= 100) return "SS";
    if (acc >= 93) return "S";
    if (acc >= 85) return "A";
    if (acc >= 75) return "B";
    if (acc >= 65) return "C";
    return "D";
  }

  function finishGame(failed) {
    state = "results";
    stopScheduler();
    if (audio) freshMusicBus();
    const acc = accuracy();
    const grade = gradeFor(acc, failed);
    const record = { score, acc: Math.round(acc * 100) / 100, grade };
    const isRecord = !failed && saveBest(song.id, diff.key, record);

    els.resultGrade.textContent = grade;
    els.resultGrade.dataset.grade = grade;
    els.resultTitle.textContent = failed ? "Track failed…" : `${song.title} [${diff.label}]`;
    els.resultScore.textContent = score.toLocaleString();
    els.resultAcc.textContent = `${acc.toFixed(2)}%`;
    els.resultCombo.textContent = `${maxCombo}x`;
    els.resultCounts.innerHTML = `
      <span class="bc-count c300">300 <b>${counts[300]}</b></span>
      <span class="bc-count c100">100 <b>${counts[100]}</b></span>
      <span class="bc-count c50">50 <b>${counts[50]}</b></span>
      <span class="bc-count cmiss">Miss <b>${counts.miss}</b></span>`;
    els.resultRecord.hidden = !isRecord;
    els.resultOverlay.hidden = false;
    els.status.textContent = failed
      ? "Failed. Try again or pick an easier difficulty."
      : `Finished with grade ${grade}, ${acc.toFixed(2)}% accuracy.`;
    els.retry.focus();
    updateHud(true);
  }

  /* ---------- judging ---------- */

  function judge(circle, dt) {
    const abs = Math.abs(dt);
    const [w300, w100, w50] = diff.windows;
    let value;
    if (abs <= w300 / 1000) value = 300;
    else if (abs <= w100 / 1000) value = 100;
    else value = 50;
    circle.hit = true;
    circle.judgement = value;
    resolved += 1;
    counts[value] += 1;
    combo += 1;
    maxCombo = Math.max(maxCombo, combo);
    score += Math.round(value * (1 + combo * 0.01));
    hp = Math.min(1, hp + (value === 300 ? 0.035 : value === 100 ? 0.02 : 0.008));
    effects.push({ kind: "hit", x: circle.x, y: circle.y, t0: songTime(), value, color: comboColor() });
    effects.push({ kind: "text", x: circle.x, y: circle.y, t0: songTime(), text: String(value), color: comboColor() });
    playHitSound(circle.tone, value);
  }

  function missCircle(circle) {
    circle.hit = true;
    circle.judgement = -1;
    resolved += 1;
    counts.miss += 1;
    combo = 0;
    hp = Math.max(0, hp - 0.09);
    effects.push({ kind: "text", x: circle.x, y: circle.y, t0: songTime(), text: "MISS", color: "#f87171" });
    playMissSound();
    if (hp <= 0) finishGame(true);
  }

  function comboColor() {
    return COMBO_COLORS[Math.floor(combo / 12) % COMBO_COLORS.length];
  }

  function attemptHit(px, py) {
    if (state !== "playing") return;
    const now = songTime();
    const reach = view.radius * 1.4;
    let bestCircle = null;
    let bestDt = Infinity;
    for (const circle of circles) {
      if (circle.hit) continue;
      const dt = now - circle.t;
      if (dt < -diff.windows[2] / 1000 || dt > diff.windows[2] / 1000) continue;
      const cx = view.padX + circle.x * (view.w - view.padX * 2);
      const cy = view.padY + circle.y * (view.h - view.padY * 2);
      const distPx = Math.hypot(px - cx, py - cy);
      if (distPx > reach) continue;
      if (Math.abs(dt) < Math.abs(bestDt)) {
        bestDt = dt;
        bestCircle = circle;
      }
    }
    cursor.pulse = 1;
    if (bestCircle) judge(bestCircle, bestDt);
  }

  /* ---------- rendering ---------- */

  function resizeCanvas() {
    const rect = els.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    els.canvas.width = Math.round(rect.width * dpr);
    els.canvas.height = Math.round(rect.height * dpr);
    view.w = rect.width;
    view.h = rect.height;
    view.dpr = dpr;
    view.radius = Math.max(18, Math.min(46, Math.min(rect.width, rect.height) * 0.062 * diff.circleScale));
    view.padX = view.radius + 14;
    view.padY = view.radius + 14;
  }

  function toPx(circle) {
    return {
      x: view.padX + circle.x * (view.w - view.padX * 2),
      y: view.padY + circle.y * (view.h - view.padY * 2),
    };
  }

  function frame() {
    if (state !== "playing" && state !== "results") return;
    const now = songTime();

    if (state === "playing") {
      for (const circle of circles) {
        if (!circle.hit && now > circle.t + diff.windows[2] / 1000) {
          missCircle(circle);
          if (state !== "playing") break;
        }
      }
      const dt = Math.min(0.1, Math.max(0, now - lastFrameTime));
      lastFrameTime = now;
      hp = Math.max(0, hp - 0.02 * dt);
      if (state === "playing" && resolved >= circles.length && now > circles[circles.length - 1].t + 0.7) {
        finishGame(false);
      }
    }

    draw(now);
    if (now - hudTimer > 0.1 || state === "results") {
      hudTimer = now;
      updateHud(false);
    }
    if (state === "playing") rafId = requestAnimationFrame(frame);
  }

  function draw(now) {
    const { w, h, dpr, radius } = view;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, w, h);

    // Playfield backdrop.
    const bg = ctx2d.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#161a18");
    bg.addColorStop(1, "#1c2420");
    ctx2d.fillStyle = bg;
    ctx2d.fillRect(0, 0, w, h);
    ctx2d.strokeStyle = "rgba(62, 207, 142, 0.07)";
    ctx2d.lineWidth = 1;
    const gridStep = 44;
    for (let gx = gridStep; gx < w; gx += gridStep) {
      ctx2d.beginPath();
      ctx2d.moveTo(gx, 0);
      ctx2d.lineTo(gx, h);
      ctx2d.stroke();
    }
    for (let gy = gridStep; gy < h; gy += gridStep) {
      ctx2d.beginPath();
      ctx2d.moveTo(0, gy);
      ctx2d.lineTo(w, gy);
      ctx2d.stroke();
    }

    const approachSec = diff.approachMs / 1000;
    const color = comboColor();

    // Active circles, oldest first so the next target sits on top.
    for (const circle of circles) {
      if (circle.hit) continue;
      const until = circle.t - now;
      if (until > approachSec || until < -diff.windows[2] / 1000) continue;
      const { x, y } = toPx(circle);
      const fadeIn = Math.min(1, (approachSec - until) / (approachSec * 0.3));

      // Approach ring.
      const ringScale = 1 + Math.max(0, until / approachSec) * 2.1;
      ctx2d.globalAlpha = fadeIn * 0.9;
      ctx2d.strokeStyle = color;
      ctx2d.lineWidth = 2.5;
      ctx2d.beginPath();
      ctx2d.arc(x, y, radius * ringScale, 0, Math.PI * 2);
      ctx2d.stroke();

      // Circle body.
      ctx2d.globalAlpha = fadeIn;
      ctx2d.fillStyle = "#101413";
      ctx2d.beginPath();
      ctx2d.arc(x, y, radius, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.strokeStyle = "#ffffff";
      ctx2d.lineWidth = 3;
      ctx2d.stroke();
      ctx2d.strokeStyle = color;
      ctx2d.lineWidth = 2;
      ctx2d.beginPath();
      ctx2d.arc(x, y, radius - 5, 0, Math.PI * 2);
      ctx2d.stroke();

      ctx2d.fillStyle = "#ffffff";
      ctx2d.font = `500 ${Math.round(radius * 0.9)}px Inter, 'Helvetica Neue', Arial, sans-serif`;
      ctx2d.textAlign = "center";
      ctx2d.textBaseline = "middle";
      ctx2d.fillText(String(circle.number), x, y + 1);
      ctx2d.globalAlpha = 1;
    }

    // Hit / miss effects.
    effects = effects.filter((fx) => now - fx.t0 < 0.45);
    for (const fx of effects) {
      const age = (now - fx.t0) / 0.45;
      const { x, y } = toPx(fx);
      if (fx.kind === "hit") {
        ctx2d.globalAlpha = (1 - age) * 0.8;
        ctx2d.strokeStyle = fx.color;
        ctx2d.lineWidth = 3 * (1 - age) + 1;
        ctx2d.beginPath();
        ctx2d.arc(x, y, radius * (1 + age * 1.4), 0, Math.PI * 2);
        ctx2d.stroke();
      } else {
        ctx2d.globalAlpha = 1 - age;
        ctx2d.fillStyle = fx.color;
        ctx2d.font = `500 ${fx.text === "MISS" ? 16 : 18}px Inter, 'Helvetica Neue', Arial, sans-serif`;
        ctx2d.textAlign = "center";
        ctx2d.textBaseline = "middle";
        ctx2d.fillText(fx.text, x, y - radius - 12 - age * 22);
      }
      ctx2d.globalAlpha = 1;
    }

    // Countdown during lead-in.
    if (now < 0) {
      const beat = 60 / song.bpm;
      const remaining = Math.ceil(-now / beat);
      ctx2d.fillStyle = "rgba(255,255,255,0.85)";
      ctx2d.font = "500 52px Inter, 'Helvetica Neue', Arial, sans-serif";
      ctx2d.textAlign = "center";
      ctx2d.textBaseline = "middle";
      ctx2d.fillText(remaining > 3 ? "Ready" : String(remaining), w / 2, h / 2);
    }

    // Cursor.
    const cx = view.padX + cursor.x * (w - view.padX * 2);
    const cy = view.padY + cursor.y * (h - view.padY * 2);
    cursor.pulse = Math.max(0, cursor.pulse - 0.08);
    ctx2d.strokeStyle = "#ffffff";
    ctx2d.lineWidth = 2;
    ctx2d.beginPath();
    ctx2d.arc(cx, cy, 9 + cursor.pulse * 6, 0, Math.PI * 2);
    ctx2d.stroke();
    ctx2d.fillStyle = color;
    ctx2d.beginPath();
    ctx2d.arc(cx, cy, 3.5, 0, Math.PI * 2);
    ctx2d.fill();

    // Big combo readout, bottom-left.
    if (combo > 1) {
      ctx2d.fillStyle = "rgba(255,255,255,0.9)";
      ctx2d.font = "500 34px Inter, 'Helvetica Neue', Arial, sans-serif";
      ctx2d.textAlign = "left";
      ctx2d.textBaseline = "alphabetic";
      ctx2d.fillText(`${combo}x`, 18, h - 18);
    }

    // HP bar, top edge.
    ctx2d.fillStyle = "rgba(255,255,255,0.12)";
    ctx2d.fillRect(0, 0, w, 5);
    ctx2d.fillStyle = hp > 0.3 ? "#3ecf8e" : "#f87171";
    ctx2d.fillRect(0, 0, w * hp, 5);
  }

  function updateHud(force) {
    els.hudScore.textContent = score.toLocaleString();
    els.hudAcc.textContent = `${accuracy().toFixed(2)}%`;
    els.hudCombo.textContent = `${combo}x`;
    const progress = Math.min(1, Math.max(0, songTime() / song.duration));
    els.progress.style.width = `${(progress * 100).toFixed(1)}%`;
    if (force) hudTimer = songTime();
  }

  /* ---------- input ---------- */

  function canvasPoint(event) {
    const rect = els.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  els.canvas.addEventListener("pointermove", (event) => {
    const rect = els.canvas.getBoundingClientRect();
    cursor.x = (event.clientX - rect.left - view.padX) / (rect.width - view.padX * 2);
    cursor.y = (event.clientY - rect.top - view.padY) / (rect.height - view.padY * 2);
  });

  els.canvas.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    const p = canvasPoint(event);
    cursor.x = (p.x - view.padX) / (view.w - view.padX * 2);
    cursor.y = (p.y - view.padY) / (view.h - view.padY * 2);
    attemptHit(p.x, p.y);
  });

  els.canvas.addEventListener("contextmenu", (event) => event.preventDefault());

  window.addEventListener("keydown", (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (state === "playing") {
      if (key === "z" || key === "x") {
        event.preventDefault();
        const px = view.padX + cursor.x * (view.w - view.padX * 2);
        const py = view.padY + cursor.y * (view.h - view.padY * 2);
        attemptHit(px, py);
      } else if (key === "escape" || key === "p") {
        event.preventDefault();
        pauseGame();
      }
    } else if (state === "paused") {
      if (key === "escape" || key === "p" || key === "enter") {
        event.preventDefault();
        resumeGame();
      }
    } else if (state === "results" && key === "enter") {
      event.preventDefault();
      startGame();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state === "playing") pauseGame();
  });

  window.addEventListener("blur", () => {
    if (state === "playing") pauseGame();
  });

  els.start.addEventListener("click", startGame);
  els.resume.addEventListener("click", resumeGame);
  els.restart.addEventListener("click", startGame);
  els.retry.addEventListener("click", startGame);
  els.quit.addEventListener("click", quitToMenu);
  els.backToMenu.addEventListener("click", quitToMenu);

  els.mute.addEventListener("click", () => {
    muted = !muted;
    els.mute.setAttribute("aria-pressed", String(muted));
    els.mute.textContent = muted ? "Unmute" : "Mute";
    if (masterGain) masterGain.gain.value = muted ? 0 : 0.9;
    /* Propagate to the site-wide shared mute preference. */
    if (window.GameSfx) window.GameSfx.setMuted(muted);
  });
  /* Reflect the shared site-wide mute preference on the button at load. */
  els.mute.setAttribute("aria-pressed", String(muted));
  els.mute.textContent = muted ? "Unmute" : "Mute";

  if (window.ResizeObserver) {
    new ResizeObserver(() => {
      if (state !== "menu" && diff) resizeCanvas();
    }).observe(els.canvas);
  } else {
    window.addEventListener("resize", () => {
      if (state !== "menu" && diff) resizeCanvas();
    });
  }

  buildMenu();
})();