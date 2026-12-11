/* Bullseye — stop the sweeping marker on the center line, ten shots. */
(function () {
  "use strict";
  const track = document.querySelector("[data-track]");
  const marker = document.querySelector("[data-marker]");
  const stopButton = document.querySelector("[data-stop]");
  const overlay = document.querySelector("[data-overlay]");
  const oTitle = document.querySelector("[data-overlay-title]");
  const oText = document.querySelector("[data-overlay-text]");
  const oStart = document.querySelector("[data-overlay-start]");
  const shotEl = document.querySelector("[data-shot]");
  const totalEl = document.querySelector("[data-total]");
  const bestEl = document.querySelector("[data-best]");
  const statusEl = document.querySelector("[data-status]");

  const SHOTS = 10;
  const BEST_KEY = "gameitall-bullseye-best";
  let best = 0;
  try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch {}
  bestEl.textContent = String(best);

  let state = "ready"; // ready | sweeping | paused | over
  let shot = 0, total = 0;
  let pos = 0, dir = 1, speed = 0.9; // pos 0..1, speed in tracks/sec
  let raf = null, last = 0;

  function setStatus(t, tone) {
    statusEl.textContent = t;
    statusEl.classList.toggle("is-good", tone === "good");
    statusEl.classList.toggle("is-alert", tone === "alert");
  }

  function renderMarker() {
    marker.style.left = (pos * 100).toFixed(2) + "%";
  }

  function beginShot() {
    shot += 1;
    shotEl.textContent = shot + "/" + SHOTS;
    speed = 0.55 + shot * 0.11;
    pos = dir > 0 ? 0 : 1;
    state = "sweeping";
    stopButton.disabled = false;
    setStatus("Shot " + shot + ": stop on the center!", "");
    last = performance.now();
    if (raf) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }

  function start() {
    shot = 0; total = 0; dir = 1;
    totalEl.textContent = "0";
    overlay.hidden = true;
    beginShot();
  }

  function stop() {
    if (state !== "sweeping") return;
    state = "paused";
    stopButton.disabled = true;
    const off = Math.abs(pos - 0.5); // 0 = dead center
    let points, label;
    if (off <= 0.008) { points = 100; label = "BULLSEYE!"; }
    else if (off <= 0.04) { points = 75; label = "Inner ring!"; }
    else if (off <= 0.1) { points = 50; label = "Middle ring"; }
    else if (off <= 0.2) { points = 25; label = "Outer ring"; }
    else { points = 5; label = "Edge hit"; }
    total += points;
    totalEl.textContent = String(total);
    window.GameSfx && GameSfx.play(points >= 75 ? "score" : points >= 25 ? "hit" : "tap");
    setStatus(label + " +" + points, points >= 50 ? "good" : "");
    marker.classList.add("is-stopped");
    dir = -dir;
    setTimeout(() => {
      marker.classList.remove("is-stopped");
      if (shot >= SHOTS) endRound();
      else beginShot();
    }, 850);
  }

  function endRound() {
    state = "over";
    const isBest = total > best;
    if (isBest) {
      best = total;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch {}
      bestEl.textContent = String(best);
      window.GameSfx && GameSfx.play("win");
      setStatus("New best: " + total + "!", "good");
    } else {
      window.GameSfx && GameSfx.play("lose");
      setStatus("Round total: " + total + ".", "");
    }
    oTitle.textContent = isBest ? "New best round!" : "Round complete";
    oText.textContent = "Ten shots for " + total + " points (" + (total / SHOTS).toFixed(1) + " avg). Perfect round is 1000. Best: " + best + ".";
    oStart.textContent = "Shoot again";
    overlay.hidden = false;
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (state === "sweeping") {
      pos += dir * speed * dt;
      if (pos >= 1) { pos = 1; dir = -1; }
      if (pos <= 0) { pos = 0; dir = 1; }
      renderMarker();
    }
    if (state === "sweeping" || state === "paused") raf = requestAnimationFrame(loop);
  }

  stopButton.addEventListener("click", stop);
  track.addEventListener("pointerdown", (e) => { e.preventDefault(); stop(); });
  document.addEventListener("keydown", (e) => {
    if (e.code === "Space" || e.code === "Enter") {
      if (document.activeElement && document.activeElement.tagName === "BUTTON" && e.code === "Enter") return;
      e.preventDefault();
      if (state === "sweeping") stop();
      else if (!overlay.hidden) start();
    }
  });
  oStart.addEventListener("click", start);
  document.querySelector("[data-restart]").addEventListener("click", () => { window.GameSfx && GameSfx.play("click"); start(); });
  window.GameSfx && GameSfx.bindButton(document.querySelector("[data-mute]"));
  stopButton.disabled = true;
  renderMarker();
})();