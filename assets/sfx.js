/* GameItAll shared sound effects.
 * Tiny procedural WebAudio synth — no audio files, no dependencies.
 * Usage: GameSfx.play("hit") after any user gesture. Mute state is shared
 * across all games via localStorage. Safe no-op if WebAudio is unavailable.
 */
(function () {
  "use strict";

  const MUTE_KEY = "gameitall-sfx-muted";
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let muted = false;
  try {
    muted = localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    /* storage unavailable */
  }

  function ensure() {
    if (ctx) return true;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return false;
    try {
      ctx = new Ctor();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.ratio.value = 8;
      compressor.connect(ctx.destination);
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(compressor);
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function tone(opts) {
    const t = ctx.currentTime + (opts.delay || 0);
    const osc = ctx.createOscillator();
    osc.type = opts.wave || "sine";
    osc.frequency.setValueAtTime(opts.freq, t);
    if (opts.slide) osc.frequency.exponentialRampToValueAtTime(opts.slide, t + opts.dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(opts.peak, t + (opts.attack || 0.004));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + opts.dur + 0.05);
  }

  function noise(opts) {
    const t = ctx.currentTime + (opts.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.filter || "bandpass";
    filter.frequency.value = opts.freq || 2000;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(opts.peak, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
    src.connect(filter).connect(gain).connect(master);
    src.start(t, Math.random() * 0.2, opts.dur + 0.05);
  }

  const recipes = {
    click() {
      tone({ freq: 620, wave: "triangle", dur: 0.05, peak: 0.18 });
    },
    tap() {
      tone({ freq: 480, wave: "triangle", dur: 0.045, peak: 0.2 });
      noise({ freq: 3200, dur: 0.02, peak: 0.06 });
    },
    move() {
      tone({ freq: 300, wave: "sine", dur: 0.04, peak: 0.14 });
    },
    hit() {
      tone({ freq: 880, dur: 0.07, peak: 0.24 });
      noise({ freq: 4200, filter: "highpass", dur: 0.025, peak: 0.08 });
    },
    score() {
      tone({ freq: 660, dur: 0.07, peak: 0.2 });
      tone({ freq: 990, dur: 0.1, peak: 0.2, delay: 0.07 });
    },
    flip() {
      tone({ freq: 460, slide: 720, wave: "triangle", dur: 0.06, peak: 0.16 });
    },
    match() {
      tone({ freq: 523, dur: 0.14, peak: 0.16 });
      tone({ freq: 659, dur: 0.14, peak: 0.16, delay: 0.02 });
      tone({ freq: 784, dur: 0.18, peak: 0.16, delay: 0.04 });
    },
    error() {
      tone({ freq: 160, wave: "square", dur: 0.13, peak: 0.12 });
      tone({ freq: 120, wave: "square", dur: 0.15, peak: 0.1, delay: 0.09 });
    },
    win() {
      [523, 659, 784, 1047].forEach((freq, i) => {
        tone({ freq, wave: "triangle", dur: 0.16, peak: 0.18, delay: i * 0.09 });
      });
    },
    lose() {
      tone({ freq: 392, wave: "triangle", dur: 0.16, peak: 0.18 });
      tone({ freq: 262, wave: "triangle", dur: 0.3, peak: 0.18, delay: 0.14 });
    },
    tick() {
      tone({ freq: 1000, wave: "square", dur: 0.025, peak: 0.08 });
    },
    pop() {
      tone({ freq: 700, slide: 180, dur: 0.08, peak: 0.22 });
    },
    whoosh() {
      noise({ freq: 1200, dur: 0.16, peak: 0.12 });
    },
  };

  function play(name) {
    if (muted || !ensure()) return;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const recipe = recipes[name];
    if (!recipe) return;
    try {
      recipe();
    } catch {
      /* never let audio break gameplay */
    }
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (master) master.gain.value = muted ? 0 : 0.5;
    try {
      localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
  }

  /* Wire a mute toggle button: keeps label + aria-pressed in sync. */
  function bindButton(button) {
    if (!button) return;
    const render = () => {
      button.textContent = muted ? "Unmute" : "Mute";
      button.setAttribute("aria-pressed", String(muted));
      button.setAttribute("aria-label", muted ? "Unmute sound effects" : "Mute sound effects");
    };
    button.addEventListener("click", () => {
      setMuted(!muted);
      render();
      if (!muted) play("click");
    });
    render();
  }

  window.GameSfx = {
    play,
    bindButton,
    setMuted,
    get muted() {
      return muted;
    },
  };
})();