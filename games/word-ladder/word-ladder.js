const BEST_KEY = "gameitall-word-ladder-best";
const WORD_LENGTH = 4;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

// Curated common four-letter words (uppercase A-Z only).
const WORDS = new Set(`
ABLE ACID ALSO AREA ARMY AWAY BABY BACK BAKE BALL BAND BANK BARE BARK BARN BASE
BATH BEAD BEAK BEAM BEAN BEAR BEAT BELL BELT BEND BEST BIKE BILL BIND BIRD BITE
BLOW BLUE BOAT BODY BOIL BOLD BOLT BOMB BOND BONE BOOK BOOM BOOT BORE BORN BOSS
BOTH BOWL BULK BULL BUMP BURN BUSH BUSY CAGE CAKE CALL CALM CAME CAMP CANE CARD
CARE CART CASE CASH CAST CATS CAVE CELL CHAT CHEF CHIN CHIP CHOP CITY CLAP CLAW
CLAY CLIP CLUB CLUE COAL COAT CODE COIL COIN COLD COMB COME COOK COOL COPY CORD
CORE CORN COST COOT COZY CRAB CREW CROP CROW CUBE CURE CURL CUTE DARE DARK DART
DASH DATA DATE DAWN DEAD DEAL DEAN DEAR DEBT DECK DEED DEEP DEER DESK DIAL DICE
DIET DIRT DISH DIVE DOCK DOGS DOLL DOME DONE DOOR DOSE DOTS DOVE DOWN DRAG DRAW
DROP DRUM DUCK DUST DUTY EACH EARN EASE EAST EASY EDGE ELSE EVEN EVER EXAM EXIT
FACE FACT FADE FAIL FAIR FAKE FALL FAME FARM FAST FATE FEAR FEAT FEED FEEL FEET
FELL FELT FILE FILL FILM FIND FINE FIRE FIRM FISH FIST FIVE FLAG FLAP FLAT FLAW
FLEA FLEE FLEW FLIP FLOW FOAM FOIL FOLD FOLK FOND FOOD FOOL FOOT FORK FORM FORT
FOUL FOUR FREE FROG FROM FUEL FULL FUND FUSE GAIN GALE GAME GANG GAPE GATE GAVE
GAZE GEAR GIFT GIRL GIVE GLAD GLOW GLUE GOAL GOAT GOES GOLD GOLF GONE GOOD GORE
GRAB GRAY GREW GRID GRIM GRIN GRIP GRIT GROW GULF GULL GUST HACK HAIL HAIR HALF
HALL HALT HAND HANG HARD HARE HARM HARP HATE HAUL HAVE HAZE HEAD HEAL HEAP HEAR
HEAT HEEL HELD HELP HERB HERD HERE HERO HIDE HIGH HIKE HILL HINT HIRE HIVE HOLD
HOLE HOLY HOME HOOD HOOF HOOK HOPE HORN HOSE HOST HOUR HUGE HUNG HUNT HURL HURT
IDEA IDLE INCH INTO IRON ISLE ITEM JACK JAIL JAZZ JOIN JOKE JUMP JURY JUST KEEN
KEEP KEPT KICK KILL KIND KING KISS KITE KNEE KNEW KNIT KNOB KNOT KNOW LACE LACK
LADY LAID LAIR LAKE LAMB LAME LAMP LAND LANE LAST LATE LAVE LAWN LAZY LEAD LEAF
LEAK LEAN LEAP LEFT LEND LENS LESS LIAR LICE LICK LIFE LIFT LIKE LILY LIMB LIME
LIMP LINE LINK LION LIST LIVE LOAD LOAF LOAN LOCK LOFT LOGO LONE LONG LOOK LOOM
LOOP LORD LOSE LOSS LOST LOUD LOVE LUCK LUMP LUNG LURE LURK LUSH MADE MAID MAIL
MAIN MAKE MALE MALL MALT MANE MANY MAPS MARE MARK MARS MASH MASK MASS MAST MATE
MATH MAZE MEAL MEAN MEAT MEEK MEET MELT MEMO MEND MENU MERE MESH MESS MICE MILD
MILE MILK MILL MIME MIND MINE MINT MISS MIST MOAN MOCK MODE MOLD MOLE MONK MOOD
MOON MOOR MORE MOSS MOST MOTH MOVE MUCH MUST MUTE NAIL NAME NAVY NEAR NEAT NECK
NEED NEST NEWS NEXT NICE NINE NODE NONE NOON NOSE NOTE NOUN NUMB OBEY OKAY ONCE
ONLY OPEN ORAL OVAL OVEN OVER PACE PACK PAGE PAID PAIL PAIN PAIR PALE PALM PARK
PART PASS PAST PATH PAVE PEAK PEAR PECK PEEL PEER PEST PICK PILE PILL PINE PINK
PINT PIPE PLAN PLAY PLOT PLUG PLUS POEM POKE POLE POLL POND PONY POOL POOR PORK
PORT POSE POST POUR PRAY PULL PUMP PURE PUSH QUIT QUIZ RACE RACK RAGE RAID RAIL
RAIN RAKE RANG RANK RARE RASH RATE RAVE READ REAL REAP REAR REED REEF REEL RENT
REST RICE RICH RICK RIDE RILE RILL RING RIPE RISE RISK ROAD ROAM ROAR ROCK ROLE
ROLL ROOF ROOK ROOM ROOT ROPE ROSE RUDE RUIN RULE RUSH RUST SACK SAFE SAID SAIL
SAKE SALE SALT SAME SAND SAVE SCAN SCAR SEAL SEAT SEED SEEK SEEM SEEN SELF SELL
SEND SENT SHIP SHOE SHOP SHOT SHOW SHUT SICK SIDE SIFT SIGH SIGN SILK SING SINK
SITE SIZE SLAM SLAP SLID SLIM SLIP SLOT SLOW SNAP SNOW SOAK SOAP SOAR SOCK SODA
SOFA SOFT SOIL SOLD SOLE SOME SONG SOON SOOT SORE SORT SOUL SOUP SOUR SPAN SPIN
SPOT STAR STAY STEM STEP STEW STIR STOP STOW SUCH SUIT SUNG SUNK SURE SURF SWAN
SWAP SWIM TAIL TAKE TALE TALK TALL TAME TANK TAPE TASK TEAL TEAM TEAR TELL TEND
TENT TERM TEST TEXT THAN THAT THAW THEM THEN THEY THIN THIS TICK TIDE TIDY TIED
TILE TIME TINY TIRE TOIL TOLD TOLL TONE TOOK TOOL TORE TORN TOSS TOUR TOWN TRAP
TRAY TREE TREK TRIM TRIO TRIP TRUE TUBE TUNE TURN TWIN TYPE UGLY UNDO UNIT UPON
URGE USED USER VAIN VARY VASE VAST VERY VEST VICE VIEW VOTE WAGE WAIT WAKE WALK
WALL WANT WARD WARE WARM WARN WASH WAVE WEAK WEAR WEED WEEK WEEP WELD WELL WENT
WERE WEST WHAT WHEN WHIP WIDE WIFE WILD WILL WIND WINE WING WIPE WIRE WISE WISH
WITH WOLF WOOD WOOF WOOL WORD WORE WORK WORM WORN WRAP YARD YEAR YELL YOUR ZERO
ZONE ZOOM
`.trim().split(/\s+/));

// Curated ladders; par is recomputed with BFS over the dictionary at load.
const LADDERS = [
  { start: "COLD", target: "WARM" },
  { start: "HEAD", target: "TAIL" },
  { start: "WORD", target: "GAME" },
  { start: "LOVE", target: "HATE" },
  { start: "POOR", target: "RICH" },
  { start: "FOUR", target: "FIVE" },
  { start: "HAND", target: "FOOT" },
  { start: "MOON", target: "STAR" },
  { start: "GIVE", target: "TAKE" },
  { start: "EAST", target: "WEST" },
  { start: "HEAD", target: "FOOT" },
  { start: "CATS", target: "DOGS" },
  { start: "FALL", target: "RISE" },
  { start: "LOST", target: "FIND" },
];

const els = {
  goal: document.querySelector("[data-goal]"),
  slots: document.querySelector("[data-slots]"),
  form: document.querySelector("[data-form]"),
  input: document.querySelector("[data-input]"),
  chain: document.querySelector("[data-chain]"),
  status: document.querySelector("[data-status]"),
  steps: document.querySelector("[data-steps]"),
  par: document.querySelector("[data-par]"),
  solved: document.querySelector("[data-solved]"),
  hint: document.querySelector("[data-hint]"),
  undo: document.querySelector("[data-undo]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
};

let target = "";
let current = "";
let chain = [];
let used = new Set();
let steps = 0;
let par = 0;
let won = false;
let lastLadder = -1;
let slotEls = [];

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function loadSolved() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    const value = raw ? Number(raw) : 0;
    els.solved.textContent = String(Number.isFinite(value) ? value : 0);
    return Number.isFinite(value) ? value : 0;
  } catch {
    els.solved.textContent = "0";
    return 0;
  }
}

function saveSolved(count) {
  try {
    localStorage.setItem(BEST_KEY, String(count));
  } catch {
    /* storage unavailable */
  }
  els.solved.textContent = String(count);
}

function neighbors(word) {
  const result = [];
  for (let pos = 0; pos < WORD_LENGTH; pos += 1) {
    for (const letter of ALPHABET) {
      if (letter === word[pos]) continue;
      const candidate = word.slice(0, pos) + letter + word.slice(pos + 1);
      if (WORDS.has(candidate)) result.push(candidate);
    }
  }
  return result;
}

function bfs(start, goal, blocked) {
  if (start === goal) return [start];
  const prev = new Map([[start, null]]);
  const queue = [start];
  while (queue.length) {
    const word = queue.shift();
    for (const next of neighbors(word)) {
      if (prev.has(next) || (blocked && blocked.has(next))) continue;
      prev.set(next, word);
      if (next === goal) {
        const path = [goal];
        let cursor = goal;
        while (prev.get(cursor)) {
          cursor = prev.get(cursor);
          path.unshift(cursor);
        }
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}

function diffCount(a, b) {
  let diff = 0;
  for (let i = 0; i < WORD_LENGTH; i += 1) {
    if (a[i] !== b[i]) diff += 1;
  }
  return diff;
}

function buildSlots() {
  els.slots.innerHTML = "";
  slotEls = [];
  for (let i = 0; i < WORD_LENGTH; i += 1) {
    const slot = document.createElement("button");
    slot.type = "button";
    slot.className = "word-ladder-slot";
    slot.setAttribute("aria-label", `Letter slot ${i + 1} — click to edit`);
    slot.addEventListener("click", () => {
      els.input.focus();
      const index = Math.min(i, els.input.value.length);
      els.input.setSelectionRange(index, Math.min(index + 1, els.input.value.length));
    });
    els.slots.appendChild(slot);
    slotEls.push(slot);
  }
}

function render() {
  els.goal.textContent = `${chain[0] || "—"} → ${target || "—"}`;
  const typed = els.input.value.toUpperCase();
  slotEls.forEach((slot, i) => {
    const letter = typed[i] || "";
    slot.textContent = letter || "·";
    slot.classList.toggle("is-filled", Boolean(letter));
  });
  els.chain.innerHTML = "";
  chain.forEach((word, i) => {
    const li = document.createElement("li");
    li.textContent = word;
    if (i === chain.length - 1) li.classList.add("is-current");
    if (won && word === target) li.classList.add("is-target-word");
    els.chain.appendChild(li);
  });
  els.steps.textContent = String(steps);
  els.par.textContent = par ? String(par) : "—";
}

function flashInputError() {
  els.input.classList.add("is-error");
  window.setTimeout(() => els.input.classList.remove("is-error"), 340);
}

function submitWord() {
  if (won) return;
  const word = els.input.value.trim().toUpperCase();
  if (word.length !== WORD_LENGTH || !/^[A-Z]{4}$/.test(word)) {
    sfx("error");
    flashInputError();
    setStatus("Type a four-letter word.", "alert");
    return;
  }
  if (!WORDS.has(word)) {
    sfx("error");
    flashInputError();
    setStatus(`${word} is not in the dictionary.`, "alert");
    return;
  }
  if (used.has(word)) {
    sfx("error");
    flashInputError();
    setStatus(`${word} was already used.`, "alert");
    return;
  }
  if (diffCount(current, word) !== 1) {
    sfx("error");
    flashInputError();
    setStatus("Change exactly one letter from the current word.", "alert");
    return;
  }
  chain.push(word);
  used.add(word);
  current = word;
  steps += 1;
  els.input.value = "";
  if (current === target) {
    win();
    return;
  }
  sfx("flip");
  render();
  setStatus(`Good rung! ${steps} step${steps === 1 ? "" : "s"} so far — par is ${par}.`, "good");
}

function win() {
  won = true;
  sfx("win");
  saveSolved(loadSolved() + 1);
  render();
  const perfect = steps <= par;
  els.overlayKicker.textContent = "Ladder complete";
  els.overlayTitle.textContent = `${target} reached!`;
  els.overlayText.textContent = perfect
    ? `${steps} steps — you matched par (${par}). Flawless climbing!`
    : `${steps} steps (par ${par}). Can you find a shorter route next time?`;
  els.overlay.hidden = false;
  setStatus("Ladder solved!", "good");
}

function giveHint() {
  if (won) return;
  const blocked = new Set(used);
  blocked.delete(current);
  const path = bfs(current, target, blocked);
  if (!path || path.length < 2) {
    sfx("error");
    setStatus("No path from here — undo a step and try another branch.", "alert");
    return;
  }
  const next = path[1];
  els.input.value = next;
  render();
  sfx("tick");
  setStatus(`Hint: try ${next}. Press Go to climb.`);
}

function undoStep() {
  if (won || chain.length < 2) {
    setStatus("Nothing to undo.");
    return;
  }
  const removed = chain.pop();
  used.delete(removed);
  current = chain[chain.length - 1];
  steps -= 1;
  els.input.value = "";
  sfx("move");
  render();
  setStatus(`Back to ${current}.`);
}

function newPuzzle() {
  const order = LADDERS.map((_, i) => i).sort(() => Math.random() - 0.5);
  for (const index of order) {
    if (index === lastLadder && LADDERS.length > 1) continue;
    const ladder = LADDERS[index];
    const path = bfs(ladder.start, ladder.target, null);
    if (!path) continue;
    lastLadder = index;
    target = ladder.target;
    current = ladder.start;
    chain = [ladder.start];
    used = new Set([ladder.start]);
    steps = 0;
    par = path.length - 1;
    won = false;
    els.input.value = "";
    els.overlay.hidden = true;
    render();
    setStatus(`Climb from ${ladder.start} to ${ladder.target}. Par: ${par} steps.`);
    return;
  }
  setStatus("Could not load a puzzle — please reload.", "alert");
}

els.form.addEventListener("submit", (event) => {
  event.preventDefault();
  submitWord();
});

els.input.addEventListener("input", () => {
  const cleaned = els.input.value.replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, WORD_LENGTH);
  if (cleaned !== els.input.value) els.input.value = cleaned;
  render();
});

els.hint.addEventListener("click", giveHint);
els.undo.addEventListener("click", undoStep);
els.reset.addEventListener("click", newPuzzle);
els.overlayStart.addEventListener("click", newPuzzle);

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

buildSlots();
loadSolved();
newPuzzle();