# Meteor Dodge → Touhou-Style Bullet Hell ("Meteor Shower Danmaku")

## Context
`games/meteor/` is currently a 185-line horizontal-only dodging game (green ship, falling rocky meteors, endless survival). The user wants it transformed into a genuine Touhou-inspired vertical danmaku: dense beautiful bullet patterns, focus mode + tiny hitbox, bombs/lives/graze, multi-phase spell-card bosses, 4 difficulties — while keeping the game's identity (space setting, green ship, meteor enemies, starfield, GameItAll page shell). User confirmed: **scripted stage + boss structure** (~3–4 min, victory screen), **480×600 playfield**, **keyboard + touch controls**.

## Architecture (follows repo conventions)
Same pattern as `games/aurora/`: pure-logic core + DOM/render shell + node test file. No dependencies, no build step.

### New: `games/meteor/meteor-core.js` (~900 lines, UMD like `aurora-core.js`)
All simulation logic, zero DOM. Exports `MeteorCore` + `module.exports` for tests. Seeded RNG (`createRandom`, same LCG as aurora).

- **Object pools**: preallocated bullet pool (~2000, struct-of-fields objects reused via active flag + swap-remove index list), particle pool (~400), player-shot pool (~80). No per-frame allocation in hot paths.
- **Bullet model**: x, y, vx, vy, accel, turn rate, speed cap, radius, sprite id (color+shape), age/lifetime, grazed flag. Types: orb, rice/shard (oriented along velocity), ring, big orb, kunai, star.
- **Modular pattern system**: `emitPattern(state, spec)` where spec = `{ shape, color, count, spread, angle|aimAtPlayer, speed, speedVar, accel, turn, interval, bursts, rotationStep, rings, lifetime }`. Composable primitives: `ring`, `fan`, `spiral` (rotating emitter), `aimed`, `wave` (sinusoidal drift), `randomRain`. Enemy/boss attacks are data-driven arrays of these specs with difficulty multipliers applied centrally (`DIFFICULTIES = {easy, normal, hard, lunatic}` scaling speed ×0.75–1.35, density ×0.6–1.5, fire-rate).
- **Player**: 8-dir movement (normal ~260 px/s, focus ~110), hitbox r=2.5 vs sprite ~14, continuous fire (2 streams; power levels 1–4 widen shots), graze detection (bullet within 24px once each → +score +spark), 3 lives / 3 bombs, deathbomb window (~8 frames), 2.5s post-hit invulnerability blink, bomb = expanding ring that clears bullets (converts to score stars) + damages enemies + brief i-frames. Power drops from enemies; on death lose 1 power, respawn at bottom.
- **Enemies**: small fairy-drones (enter, pause, fire aimed/fan, exit), mid-tier weavers (spiral/ring), plus **meteor hazards** reusing the original rocky-meteor look as destructible drifting obstacles in early waves (identity preserved).
- **Stage script**: timeline array of wave events → ~70s waves → **mid-boss** (2 phases) → ~60s waves → **final boss "Shower Core"** (4 phases: non-spell → spell 1 "Sign「Falling Star Ring」" → spell 2 "Storm「Spiral Meteor Rain」" → final spell "Finale「Lunatic Shower」"). Each phase: HP bar segment, timer, pattern set intensifying per phase, phase transition clears bullets + burst effect + bonus. Spell capture bonus if no death/bomb during spell. Boss HP-based pattern switching within phases.
- **Scoring**: kills, graze (×500), spell bonuses, clear bonus; continues (up to 3, resets score contribution flag) then game over; victory state on final boss defeat.
- **Collision**: player-vs-bullets simple loop over active bullets (cheap squared-distance, ~2000 max fine at 60fps); player shots vs enemies loop over ≤20 enemies. Spatial partition unnecessary at this scale but bullets iterate a compact active array.
- **Fixed-timestep accumulator** (1/120s substeps, capped) inside `updateGame(state, dt, input)` for deterministic tests.

### Rewrite: `games/meteor/meteor.js` (~600 lines, render + DOM shell)
Keeps IIFE style, existing element hooks (`data-board`, `data-overlay*`, `data-restart`, `data-mute`, `data-status`).
- Canvas 480×600; DPR-aware crisp rendering capped at 2×.
- **Pre-rendered bullet sprites**: offscreen canvases per shape×color with radial-gradient glow baked once (no per-frame gradients/shadowBlur — key perf win). Rice bullets drawn rotated via cached sprite. Additive-ish trails via short fading position history only for large bullets; small bullets get baked glow halo.
- Scrolling starfield (reuse existing star code, 2 parallax layers) + subtle nebula gradient; keep `#070b18` bg and green ship polygon from original draw code.
- Effects: hit explosion particles, bomb shockwave ring, screen shake (translate offset, decaying), boss entrance slide-in + name banner, spell-card announcement (canvas text sweep + darkened vignette), phase-break flash, graze sparks, danger telegraph (boss flashes before big attack).
- In-canvas HUD strip (Touhou-style right side panel drawn on canvas): lives ★, bombs ★, power, graze, point value; boss HP arc/bar top with phase pips + spell timer. DOM `.g-hud` keeps Score / HiScore / Stage / Time using existing `.g-stat` markup.
- Difficulty selector in start overlay (Easy/Normal/Hard/Lunatic buttons, default Normal) — pattern precedent: beat-circles overlay. Per-difficulty hi-scores in localStorage `gameitall-meteor-best-{diff}` (migrate old key).
- Controls: Arrows/WASD move, Shift focus (shows hitbox dot), Z/Space shoot (hold; auto-fire toggleable), X bomb, Esc/P pause. Touch: drag moves ship (relative delta), auto-fire on, two-finger tap or on-screen bomb button for bomb; on-screen focus toggle for mobile.
- Sounds: reuse `GameSfx.play` — hit/pop/whoosh/score/win/lose/tick mapped to shots (throttled), grazes, deaths, bombs, spell capture.

### Edit: `games/meteor/index.html`
Title stays "Meteor Dodge" with subtitle "Danmaku"; update description/hint text, HUD stats (Score/HiScore/Stage/Time), canvas 480×600, difficulty buttons + controls legend in overlay, mobile bomb/focus buttons. Load `meteor-core.js` before `meteor.js`.

### Edit: `games/meteor/meteor.css`
Canvas width `min(480px, 100%)`; styles for difficulty buttons, mobile action buttons; reuse site vars.

### Edit: `games/index.html` (line ~92–94)
Update meteor card meta description to mention bullet hell / spell cards. Keep title "Meteor Dodge".

### New: `games/meteor/meteor-core.test.js`
Node assert tests (aurora pattern, run `node meteor-core.test.js`): pool recycling & cap, pattern emission counts/angles (ring/fan/spiral/aimed), difficulty scaling, graze once-per-bullet, hitbox collision + i-frames, deathbomb, bomb clearing, boss phase transitions on HP depletion & timeout, stage progression to victory, continue/game-over flow, seeded determinism.

## Verification
1. `node games/meteor/meteor-core.test.js` — all logic tests pass.
2. Serve repo root with a static server; open `/games/meteor/` via browser automation: start on each difficulty, verify movement/focus/hitbox display, shooting kills enemies, bombs clear bullets, graze counter increments, boss phases advance with announcements, death → lives decrement → continue/game-over, and a full stage clear (use a temporary debug fast-forward hook via console to reach boss quickly, removed/not shipped or guarded behind query param).
3. Perf check: force lunatic final-spell density (~1500+ bullets) and confirm stable frame timing via rAF delta logging; screenshot mid-spell to verify readability.
4. Check mobile viewport layout + touch drag.

## Deliverable
Summary of modifications, new mechanics, changed files, remaining issues at the end.