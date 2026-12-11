/* Beat Circles — prebuilt maps.
 *
 * Each song is synthesized live with WebAudio from a seeded pattern, so the
 * backing track needs no audio files. Hit circles are placed deterministically
 * from the same seed, so every play of a map + difficulty is identical.
 *
 * Melody format per bar: "step:semitone:durationSteps" entries separated by
 * spaces, or "-" for a rest bar. Steps are 16th notes, semitones are relative
 * to the song root, duration defaults to 2 steps.
 */
(function () {
  "use strict";

  const STEP_COUNT = 16;

  const SONGS = [
    {
      id: "emerald-dawn",
      title: "Emerald Dawn",
      artist: "GameItAll Sound Unit",
      bpm: 100,
      root: 57, // A3
      scale: [0, 3, 5, 7, 10], // minor pentatonic
      leadWave: "triangle",
      bassWave: "sine",
      progression: [0, -4, 3, -2], // Am F C G
      melody: [
        "0:0 2:3 4:5 6:7 8:5 10:3 12:0:4",
        "0:7 2:10 4:12 6:10 8:7 10:5 12:3:4",
        "0:0 4:3 6:5 8:7 12:5:4",
        "0:10 2:7 4:5 6:3 8:0:4",
        "0:12 2:10 4:7 6:5 8:3 10:5 12:7:4",
        "0:5 2:3 4:0 6:3 8:5 10:7 12:10:4",
        "0:7 4:5 6:3 8:0 12:-2:4",
        "0:0 2:3 4:5 8:7 10:5 12:3:4",
        "0:12 2:10 4:7 6:5 8:7 10:10 12:12:4",
        "0:15 2:12 4:10 6:7 8:5 10:7 12:10:4",
        "0:12 4:10 6:7 8:5 12:3:4",
        "0:7 2:5 4:3 6:0 8:-2 10:0 12:3:4",
        "0:0 2:3 4:5 6:7 8:10 10:12 12:15:4",
        "0:12 2:10 4:7 6:5 8:3 10:5 12:7:4",
        "0:5 2:3 4:0 6:-2 8:0 10:3 12:5:4",
        "0:0:8 8:7:8",
      ],
      hats: [0, 4, 8, 12],
      kick: [0, 8],
      snare: [4, 12],
      difficulties: {
        easy: { label: "Easy", stars: 1, approachMs: 1600, circleScale: 1.3, windows: [90, 160, 230], density: 0.4, quarters: true },
        normal: { label: "Normal", stars: 3, approachMs: 1200, circleScale: 1.05, windows: [70, 130, 190], density: 0.68 },
        hard: { label: "Hard", stars: 5, approachMs: 850, circleScale: 0.85, windows: [55, 105, 160], density: 1, jumps: true, streams: true },
      },
    },
    {
      id: "neon-circuit",
      title: "Neon Circuit",
      artist: "GameItAll Sound Unit",
      bpm: 128,
      root: 52, // E3
      scale: [0, 2, 3, 5, 7, 8, 10], // natural minor
      leadWave: "square",
      bassWave: "sawtooth",
      progression: [0, -4, 3, -2], // Em C G D
      melody: [
        "0:0 2:0 4:3 6:0 8:5 10:3 12:7 14:5",
        "0:8 2:7 4:5 6:3 8:0 10:3 12:5:4",
        "0:0 2:3 4:5 6:7 8:10 10:7 12:5 14:3",
        "0:12 6:10 8:7 10:5 12:3 14:0",
        "0:0 2:0 4:3 6:5 8:7 10:7 12:10 14:12",
        "0:12 2:10 4:8 6:7 8:5 10:3 12:0:4",
        "0:3 2:5 4:7 6:8 8:7 10:5 12:3 14:2",
        "0:0 4:7 6:5 8:3 10:0 12:-2:4",
        "0:0 2:0 4:3 6:0 8:5 10:3 12:7 14:5",
        "0:8 2:7 4:5 6:3 8:0 10:3 12:5:4",
        "0:12 2:12 4:10 6:7 8:10 10:12 12:15 14:12",
        "0:12 6:10 8:7 10:5 12:3 14:0",
        "0:0 2:3 4:5 6:7 8:10 10:12 12:15:4",
        "0:15 2:12 4:10 6:8 8:7 10:5 12:3:4",
        "0:0 2:0 4:3 6:5 8:7 10:5 12:3 14:0",
        "0:0:6 8:7:6",
      ],
      hats: [0, 2, 4, 6, 8, 10, 12, 14],
      kick: [0, 4, 8, 12],
      snare: [4, 12],
      difficulties: {
        easy: { label: "Easy", stars: 2, approachMs: 1500, circleScale: 1.28, windows: [85, 150, 220], density: 0.42, quarters: true },
        normal: { label: "Normal", stars: 4, approachMs: 1100, circleScale: 1.0, windows: [65, 120, 180], density: 0.7 },
        hard: { label: "Hard", stars: 6, approachMs: 800, circleScale: 0.82, windows: [50, 95, 150], density: 1, jumps: true, streams: true },
      },
    },
    {
      id: "starlight-sprint",
      title: "Starlight Sprint",
      artist: "GameItAll Sound Unit",
      bpm: 150,
      root: 50, // D3
      scale: [0, 2, 4, 7, 9], // major pentatonic
      leadWave: "sawtooth",
      bassWave: "triangle",
      progression: [0, -3, 5, 7], // D Bm G A
      melody: [
        "0:0 2:2 4:4 6:7 8:9 10:7 12:4 14:2",
        "0:0 2:4 4:7 6:9 8:12 10:9 12:7 14:4",
        "0:9 2:7 4:4 6:2 8:0 10:2 12:4:4",
        "0:7 2:9 4:12 6:9 8:7 10:4 12:2 14:0",
        "0:12 2:12 4:9 6:7 8:4 10:7 12:9 14:12",
        "0:14 2:12 4:9 6:7 8:4 10:2 12:0:4",
        "0:0 2:2 4:4 6:2 8:0 10:-3 12:0:4",
        "0:4 2:7 4:9 6:12 8:9 10:7 12:4 14:2",
        "0:0 2:2 4:4 6:7 8:9 10:7 12:4 14:2",
        "0:12 2:9 4:7 6:4 8:7 10:9 12:12 14:14",
        "0:16 2:14 4:12 6:9 8:12 10:14 12:16:4",
        "0:14 2:12 4:9 6:7 8:4 10:2 12:0 14:2",
        "0:4 2:4 4:7 6:9 8:12 10:12 12:14 14:16",
        "0:16 2:14 4:12 6:9 8:7 10:4 12:2 14:0",
        "0:0 2:4 4:7 6:12 8:16 10:12 12:7 14:4",
        "0:0:8 8:12:8",
      ],
      hats: [0, 2, 4, 6, 8, 10, 12, 14],
      kick: [0, 4, 8, 10, 12],
      snare: [4, 12],
      difficulties: {
        easy: { label: "Easy", stars: 3, approachMs: 1400, circleScale: 1.25, windows: [80, 145, 210], density: 0.45, quarters: true },
        normal: { label: "Normal", stars: 5, approachMs: 1000, circleScale: 0.98, windows: [60, 115, 175], density: 0.72 },
        hard: { label: "Hard", stars: 7, approachMs: 750, circleScale: 0.8, windows: [45, 90, 140], density: 1, jumps: true, streams: true },
      },
    },
  ];

  /* ---------- deterministic randomness ---------- */

  function hashSeed(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- parsing ---------- */

  function parseMelody(bars) {
    const notes = [];
    bars.forEach((bar, barIndex) => {
      if (bar.trim() === "-") return;
      bar.trim().split(/\s+/).forEach((token) => {
        const parts = token.split(":").map(Number);
        notes.push({
          step: barIndex * STEP_COUNT + parts[0],
          degree: parts[1],
          dur: parts[2] || 2,
        });
      });
    });
    return notes.sort((a, b) => a.step - b.step);
  }

  function degreeToMidi(song, degree) {
    const scale = song.scale;
    const octave = Math.floor(degree / scale.length);
    const index = ((degree % scale.length) + scale.length) % scale.length;
    return song.root + octave * 12 + scale[index];
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  /* ---------- music events (for the synth scheduler) ---------- */

  function buildMusicEvents(song) {
    const stepSec = 60 / song.bpm / 4;
    const events = [];
    const totalSteps = song.melody.length * STEP_COUNT;

    parseMelody(song.melody).forEach((note) => {
      events.push({
        t: note.step * stepSec,
        type: "lead",
        freq: midiToFreq(degreeToMidi(song, note.degree)),
        dur: note.dur * stepSec * 0.92,
      });
    });

    for (let bar = 0; bar < song.melody.length; bar += 1) {
      const chordRoot = song.root - 12 + song.progression[bar % song.progression.length];
      song.kick.forEach((step) => {
        events.push({ t: (bar * STEP_COUNT + step) * stepSec, type: "kick" });
      });
      song.snare.forEach((step) => {
        events.push({ t: (bar * STEP_COUNT + step) * stepSec, type: "snare" });
      });
      song.hats.forEach((step) => {
        events.push({ t: (bar * STEP_COUNT + step) * stepSec, type: "hat", open: step % 4 === 2 });
      });
      [0, 8].forEach((step) => {
        events.push({
          t: (bar * STEP_COUNT + step) * stepSec,
          type: "bass",
          freq: midiToFreq(chordRoot + (step === 8 ? 7 : 0)),
          dur: stepSec * 6,
        });
      });
    }

    events.sort((a, b) => a.t - b.t);
    return { events, duration: totalSteps * stepSec, stepSec };
  }

  /* ---------- hit circles (per difficulty) ---------- */

  function buildCircles(song, diffKey) {
    const diff = song.difficulties[diffKey];
    const rng = mulberry32(hashSeed(`${song.id}:${diffKey}:v1`));
    const stepSec = 60 / song.bpm / 4;
    const notes = parseMelody(song.melody);
    const leadSteps = new Set(notes.map((n) => n.step));
    const totalSteps = song.melody.length * STEP_COUNT;

    // Candidate grid: quarter notes on Easy, every 8th on Normal/Hard.
    const grid = diff.quarters ? 4 : 2;
    const candidates = [];
    for (let step = 0; step < totalSteps - 8; step += grid) {
      candidates.push(step);
    }

    // Keep notes that land on the melody, then sprinkle rhythm filler.
    let steps = candidates.filter((step) => leadSteps.has(step));
    candidates.forEach((step) => {
      if (!leadSteps.has(step) && rng() < diff.density * 0.6) steps.push(step);
    });
    steps = Array.from(new Set(steps)).sort((a, b) => a - b);

    // Hard "streams": short runs on the off-beats between kept notes.
    if (diff.streams) {
      const extra = [];
      for (let i = 0; i < steps.length - 1; i += 1) {
        if (steps[i + 1] - steps[i] === 2 && rng() < 0.28) extra.push(steps[i] + 1);
      }
      steps = Array.from(new Set(steps.concat(extra))).sort((a, b) => a - b);
    }

    // Walk positions across the field with a smooth angle drift.
    const circles = [];
    let x = 0.5;
    let y = 0.5;
    let angle = rng() * Math.PI * 2;
    steps.forEach((step, index) => {
      const jump = diff.jumps ? 0.34 : 0.24;
      const dist = (0.55 + rng() * 0.45) * jump;
      angle += (rng() - 0.5) * (diff.jumps ? 2.6 : 1.7);
      x += Math.cos(angle) * dist;
      y += Math.sin(angle) * dist * 0.82;
      if (x < 0.07 || x > 0.93) {
        angle = Math.PI - angle;
        x = Math.min(0.93, Math.max(0.07, x));
      }
      if (y < 0.09 || y > 0.91) {
        angle = -angle;
        y = Math.min(0.91, Math.max(0.09, y));
      }
      circles.push({
        t: step * stepSec,
        x,
        y,
        number: (index % 8) + 1,
        tone: midiToFreq(degreeToMidi(song, noteNear(notes, step))),
      });
    });

    return circles;
  }

  function noteNear(notes, step) {
    let best = notes[0];
    for (let i = 0; i < notes.length; i += 1) {
      if (Math.abs(notes[i].step - step) < Math.abs(best.step - step)) best = notes[i];
    }
    return best.degree;
  }

  /* ---------- public surface ---------- */

  const library = SONGS.map((song) => {
    const music = buildMusicEvents(song);
    return {
      ...song,
      duration: music.duration,
      musicEvents: music.events,
      difficulties: Object.fromEntries(
        Object.entries(song.difficulties).map(([key, diff]) => {
          const circles = buildCircles(song, key);
          return [key, { ...diff, key, circles, count: circles.length }];
        })
      ),
    };
  });

  window.BEAT_MAPS = library;
})();