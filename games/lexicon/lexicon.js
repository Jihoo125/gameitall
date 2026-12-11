/* Lexicon — a Wordle-style 5-letter word deduction game.
 * Word lists and the scoring function are pure so they can be unit-tested in Node.
 * The interactive game only boots when a DOM is present.
 */

/* ---- Word lists ---------------------------------------------------------- */
/* Common 5-letter answer words (no proper nouns, no obscure or offensive words). */
const ANSWERS = [
  "about","above","abuse","actor","acute","admit","adopt","adult","after","again",
  "agent","agree","ahead","alarm","album","alert","alike","alive","allow","alone",
  "along","alter","amber","among","anger","angle","angry","apart","apple","apply",
  "arena","argue","arise","armor","aroma","array","arrow","aside","asset","atlas",
  "audio","audit","avoid","awake","award","aware","badly","baker","basic","basil",
  "basin","basis","beach","beard","beast","begin","being","belly","below","bench",
  "berry","birth","black","blade","blame","blank","blast","blaze","blend","bless",
  "blind","block","bloom","blunt","blush","board","boast","bonus","boost","booth",
  "bound","brain","brake","brand","brave","bread","break","breed","brick","bride",
  "brief","bring","broad","broke","brown","brush","build","built","bunch","burst",
  "cabin","cable","camel","candy","cargo","carry","catch","cause","cease","chain",
  "chair","chalk","charm","chart","chase","cheap","check","cheek","cheer","chess",
  "chest","chief","child","chill","choir","chose","chunk","cider","civic","civil",
  "claim","clash","class","clean","clear","clerk","click","cliff","climb","cling",
  "clock","close","cloth","cloud","coach","coast","cobra","cocoa","color","comet",
  "comic","coral","count","court","cover","crack","craft","crane","crash","crate",
  "crawl","crazy","cream","creek","crest","crime","crisp","cross","crowd","crown",
  "crude","cruel","crush","crust","curve","cycle","daily","dairy","dance","dealt",
  "death","debut","decay","decor","delay","delta","dense","depth","devil","diary",
  "dirty","dodge","doing","donor","doubt","dough","dozen","draft","drain","drama",
  "drank","dream","dress","dried","drift","drill","drink","drive","drone","drove",
  "drown","dusty","dwarf","dwell","eager","eagle","early","earth","eight","elbow",
  "elder","elect","elite","email","empty","enemy","enjoy","enter","entry","equal",
  "error","essay","event","every","exact","exist","extra","fable","faint","fairy",
  "faith","false","fancy","fatal","fault","favor","feast","fence","ferry","fever",
  "fiber","field","fifth","fifty","fight","final","first","flame","flash","fleet",
  "flesh","float","flock","flood","floor","flour","fluid","flush","flute","focal",
  "focus","force","forge","forth","forty","forum","found","frame","frank","fraud",
  "fresh","front","frost","fruit","fudge","fully","funny","ghost","giant","given",
  "glass","globe","glory","glove","going","grace","grade","grain","grand","grant",
  "grape","graph","grasp","grass","grave","great","greed","green","greet","grief",
  "grill","grind","groan","groom","gross","group","grove","growl","grown","guard",
  "guess","guest","guide","guild","guilt","habit","handy","happy","harsh","haste",
  "hatch","haunt","haven","heart","heavy","hedge","hello","herbs","hobby","honey",
  "honor","horse","hotel","house","human","humid","humor","hurry","ideal","image",
  "imply","index","inner","input","irony","issue","ivory","jelly","jewel","joint",
  "jolly","judge","juice","jumbo","karma","kayak","knock","known","label","labor",
  "large","laser","later","laugh","layer","learn","lease","least","leave","legal",
  "lemon","level","light","limit","linen","liver","lobby","local","lodge","logic",
  "loose","loser","lower","loyal","lucky","lunar","lunch","magic","major","mango",
  "manor","maple","march","marry","marsh","match","mayor","meant","medal","media",
  "melon","mercy","merge","merit","metal","meter","midst","might","minor","minus",
  "mixed","model","moist","money","month","moral","motor","mount","mouse","mouth",
  "movie","muddy","music","naive","nasty","naval","nerve","never","newly","night",
  "noble","noise","north","notch","noted","novel","nurse","occur","ocean","offer",
  "often","olive","onion","opera","orbit","order","organ","other","ought","outer",
  "owner","oxide","ozone","paint","panel","panic","paper","party","pasta","paste",
  "patch","pause","peace","peach","pearl","pedal","penny","perch","phase","phone",
  "photo","piano","piece","pilot","pinch","pitch","pixel","pizza","place","plain",
  "plane","plant","plate","plaza","plead","pluck","point","polar","porch","pound",
  "power","press","price","pride","prime","print","prior","prize","probe","proof",
  "proud","prove","proxy","pulse","punch","pupil","purse","queen","query","quest",
  "queue","quick","quiet","quilt","quite","quota","quote","radar","radio","raise",
  "rally","ranch","range","rapid","ratio","reach","react","ready","realm","rebel",
  "refer","reign","relax","relay","reply","rider","ridge","rifle","right","rigid",
  "risky","rival","river","roast","robin","robot","rocky","rogue","round","route",
  "royal","rugby","ruler","rural","sadly","saint","salad","salsa","sauce","scale",
  "scare","scarf","scene","scent","scope","score","scout","scrap","screw","sense",
  "serve","seven","shade","shaft","shake","shall","shame","shape","share","shark",
  "sharp","shave","sheep","sheer","sheet","shelf","shell","shift","shine","shiny",
  "shirt","shock","shoot","shore","short","shout","shove","shown","sight","silly",
  "since","sixth","sixty","skate","skill","skirt","skull","slate","sleep","slice",
  "slide","slope","small","smart","smash","smell","smile","smoke","snack","snake",
  "sneak","solar","solid","solve","sorry","sound","south","space","spare","spark",
  "speak","speed","spell","spend","spent","spice","spicy","spike","spine","spite",
  "split","spoke","spoon","sport","spray","squad","stack","staff","stage","stair",
  "stake","stale","stall","stamp","stand","stare","start","state","steak","steal",
  "steam","steel","steep","steer","stern","stick","stiff","still","sting","stock",
  "stole","stone","stood","stool","store","storm","story","stove","strap","straw",
  "strip","stuck","study","stuff","style","sugar","suite","sunny","super","surge",
  "swarm","swear","sweat","sweep","sweet","swept","swift","swing","sword","syrup",
  "table","taken","taste","teach","teeth","tempo","tense","tenth","thank","theft",
  "their","theme","there","these","thick","thief","thigh","thing","think","third",
  "thorn","those","three","threw","throw","thumb","tiger","tight","timer","tired",
  "title","toast","today","token","tooth","topic","torch","total","touch","tough",
  "towel","tower","toxic","trace","track","trade","trail","train","trait","trash",
  "treat","trend","trial","tribe","trick","tried","troop","truck","truly","trunk",
  "trust","truth","tulip","tutor","twice","twist","ultra","uncle","under","union",
  "unite","unity","until","upper","upset","urban","usage","usual","utter","valid",
  "value","vapor","vault","venue","verse","video","vigor","villa","vinyl","viral",
  "virus","visit","vital","vivid","vocal","voice","voter","wagon","waste","watch",
  "water","weary","weave","wedge","weigh","weird","whale","wheat","wheel","where",
  "which","while","white","whole","whose","widen","widow","width","witch","woman",
  "women","world","worry","worse","worst","worth","would","wound","wrist","write",
  "wrong","wrote","yacht","yeast","yield","young","youth","zebra"
];

/* Additional common words accepted as guesses (not used as answers). */
const EXTRA_WORDS = [
  "abbey","abode","abyss","acorn","adorn","afoot","agile","aisle","alibi","alloy",
  "aloft","aloud","alpha","amaze","ample","amuse","angel","ankle","annex","anvil",
  "apron","arbor","ardor","ascot","aspen","attic","avail","aunty","avert","axial",
  "bacon","badge","bagel","balmy","banjo","barge","baron","batch","baton","bayou",
  "beech","befit","beige","belch","bicep","birch","bison","blare","bleak","bleat",
  "blimp","blurt","boney","bongo","bosom","botch","bough","boxer","brace","braid",
  "brash","brawn","bribe","brine","brink","brisk","broil","brood","brook","broom",
  "broth","brunt","budge","buggy","bulge","bulky","bully","burro","bushy","butte",
  "bylaw","cache","cacti","cadet","cameo","canoe","caper","carat","caret","carol",
  "carve","caste","catty","caulk","cedar","chafe","chard","chasm","cheat","chime",
  "chirp","chive","choke","chord","chore","chump","churn","chute","cinch","clack",
  "clamp","clang","clank","clasp","cleat","cleft","clink","cloak","clout","clove",
  "clown","cluck","clump","clung","colon","comfy","comma","conch","condo","conic",
  "copse","corny","couch","cough","could","coupe","covet","covey","cower","coyly",
  "cramp","crank","craze","credo","creed","creep","crepe","crept","cress","crick",
  "croak","crock","crone","crony","crook","croon","crimp","crumb","cubby","cubic",
  "cumin","cupid","curio","curly","curry","curvy","cushy","cutie","cynic","daddy",
  "dandy","daunt","debit","decry","defer","deity","demon","demur","denim","derby",
  "deter","detox","deuce","dicey","digit","diner","dingy","diode","ditch","ditto",
  "dizzy","dodgy","dogma","dolly","donut","dowdy","dowel","downy","dowry","drake",
  "drape","drawl","dread","dregs","droll","drool","druid","duchy","dully","dummy",
  "dunce","dusky","duvet","easel","eaten","ebony","edict","eerie","egret","eject",
  "elate","elfin","emote","elope","elude","ember","emcee","enact","endow","ennui",
  "ensue","envoy","epoxy","equip","erase","erode","erupt","ethic","evade","evoke",
  "exalt","excel","exert","exile","expel","extol","exult","evict","facet","faker",
  "fauna","feign","fella","felon","femur","feral","fetch","fetal","fetid","fetus",
  "fiend","fiery","filch","filet","filly","filmy","filth","finch","fjord","flack",
  "flail","flake","flank","flare","flask","fleck","fling","flint","flirt","flora",
  "floss","flout","flown","fluff","fluke","flung","flunk","foamy","foggy","foist",
  "foray","forte","foyer","frail","freak","freed","friar","frill","frisk","frizz",
  "frock","frond","froth","frown","froze","fizzy","fungi","funky","furor","furry",
  "fussy","fuzzy","gaffe","gaily","gamer","gamma","gamut","gassy","gaudy","gauge",
  "gaunt","gauze","gavel","gawky","gecko","geeky","geese","genie","genre","giddy",
  "girth","glade","gland","glare","gleam","glean","glint","gloat","gloom","gloss",
  "gnarl","gnash","gnome","godly","gofer","gooey","goofy","goose","gorge","gouge",
  "gourd","graft","grail","grate","gravy","graze","grime","grimy","gripe","grope",
  "grout","gruel","gruff","grunt","guava","gulch","gully","gumbo","guppy","gusto",
  "gusty","hairy","halve","hardy","harem","harpy","hasty","hater","haute","heady",
  "heath","heave","hefty","heist","helix","heron","hilly","hinge","hippo","hitch",
  "hoard","hoist","holly","homer","horde","hound","hovel","howdy","hubby","huffy",
  "hulky","humus","hunch","husky","hutch","hyena","hyper","icily","icing","idiom",
  "idler","igloo","imbue","impel","incur","inept","inert","infer","ingot","inlay",
  "inlet","inter","intro","ionic","irate","islet","itchy","jaunt","jazzy","jerky",
  "jetty","jiffy","joust","jumpy","junta","juror","kaput","ketch","khaki","kinky",
  "kiosk","kitty","knack","knave","knead","kneel","knelt","knife","knoll","koala",
  "krill","laden","ladle","lager","lance","lanky","lapel","lapse","larch","largo",
  "larva","lasso","latch","lathe","latte","leafy","leaky","leapt","leech","leery",
  "lefty","leggy","lemma","lemur","leper","levee","libel","lilac","limbo","lingo",
  "liter","lithe","livid","llama","loamy","loath","locus","loony","lofty","loopy",
  "lorry","lousy","lover","lucid","lumpy","lunge","lurch","lurid","lusty","lyric",
  "macaw","macho","macro","madam","madly","mafia","magma","maize","mambo","mamma",
  "mangy","mania","manly","manta","mason","mauve","maxim","maybe","meaty","mecca",
  "merry","melee","messy","metro","micro","midge","milky","mimic","mince","miner",
  "mirth","miser","misty","mocha","modal","modem","mogul","molar","moldy","mommy",
  "moody","moose","moron","morph","mossy","motel","mousy","motto","mound","mourn",
  "mover","mucky","mucus","mulch","mummy","munch","mural","murky","mushy","musky",
  "musty","muted","myrrh","nacho","nadir","nanny","nasal","natal","navel","needy",
  "neigh","nerdy","nifty","ninja","ninny","nitro","nomad","noose","nudge","nutty",
  "nylon","nymph","oaken","oases","oasis","ochre","octal","octet","odder","oddly",
  "offal","olden","omega","opine","opium","optic","otter","outdo","outgo","ovary",
  "overt","ovine","ovoid","owing","oxbow","paddy","pagan","palsy","panda","pansy",
  "papal","parka","parry","parse","pasty","patio","patsy","patty","pecan","peppy",
  "perky","pesky","pesto","petal","petty","phony","piety","piggy","pinto","piper",
  "pique","pithy","pivot","plaid","plait","plied","plonk","plumb","plume","plump",
  "plush","poise","polka","polyp","pooch","poppy","poser","poker","pouch","pouty",
  "prawn","preen","pricy","primp","prong","prose","prowl","prune","psalm","puffy",
  "pulpy","puree","pushy","putty","pygmy","quack","quail","qualm","quark","quart",
  "quash","quasi","quill","quirk","rabid","racer","rangy","rarer","raspy","raven",
  "rayon","razor","rearm","rebar","rebut","recap","recur","reedy","refit","regal",
  "rehab","remit","renal","renew","repay","repel","rerun","reset","resin","retch",
  "retry","reuse","revel","revue","rhino","rhyme","rinse","ripen","riper","risen",
  "ritzy","roach","roost","rosin","rotor","rouge","rowdy","ruddy","rumba","rummy",
  "rupee","rusty","sable","saggy","sappy","sassy","satin","satyr","saucy","sauna",
  "saute","savvy","scald","scalp","scaly","scamp","scant","scoff","scold","scone",
  "scoop","scoot","scorn","scour","scowl","scram","scrub","scuba","scuff","scull",
  "seedy","seize","sepia","serum","setup","sever","shack","shady","shawl","sheen",
  "sheik","shied","shoal","shorn","showy","shrub","shrug","shuck","shunt","shush",
  "shyly","siege","sieve","silky","sinew","singe","siren","sissy","sitar","skiff",
  "skimp","skulk","skunk","slack","slain","slang","slant","slash","sleek","slick",
  "slink","sloop","slosh","sloth","slung","slunk","slurp","slush","slyly","smelt",
  "smirk","smock","smoky","smote","snail","snare","snarl","sneer","snide","snipe",
  "snore","snort","snout","snowy","snuck","snuff","soapy","sober","soggy","sonar",
  "sonic","sooty","sower","spade","spank","spasm","spate","spawn","speck","spelt",
  "spied","spiky","spilt","spiny","spire","splat","spoil","spoof","spook","spool",
  "spore","spout","sprig","spunk","spurn","spurt","squab","squat","squib","staid",
  "stalk","stank","stash","stave","stead","steed","stilt","stink","stint","stoic",
  "stoke","stomp","stony","stork","stout","stray","strep","strum","strut","stung",
  "stunt","suave","sulky","sully","sumac","surly","sushi","swain","swami","swamp",
  "swank","swath","swell","swill","swipe","swirl","swish","swoon","swoop","tacit",
  "taffy","tally","talon","tamer","tangy","taper","tapir","tardy","tarot","tarry",
  "tawny","teary","tease","teddy","tepee","tepid","terse","testy","theta","thong",
  "thrum","thyme","tiara","tibia","tidal","tipsy","titan","tizzy","toady","toddy",
  "tonal","tongs","tonic","topaz","torso","torus","totem","trout","trove","truce",
  "trump","truss","tulle","tummy","turbo","twang","tweak","tweed","tweet","twerp",
  "twirl","udder","ulcer","umbra","uncut","undid","undue","unfed","unfit","unify",
  "unlit","unmet","unset","untie","unwed","unzip","upend","urine","usher","usurp",
  "uvula","valet","vapid","vaunt","vegan","venom","verge","verve","vicar","vigil",
  "viola","viper","vixen","vodka","vogue","vomit","vouch","vowel","vying","wacky",
  "wafer","wager","waive","waltz","warty","washy","waxen","weedy","welch","whack",
  "wharf","whelp","whiff","whine","whiny","whirl","whisk","whoop","wimpy","winch",
  "windy","wispy","witty","woken","wonky","woody","woozy","wordy","wormy","woven",
  "wrack","wrath","wreak","wreck","wring","wryly","xenon","yodel","yummy","zesty",
  "zippy","zonal","babes","pleat","rough"
];

/* Full set of accepted guesses: answers plus extras, deduplicated. */
const VALID = new Set([...ANSWERS, ...EXTRA_WORDS]);

/* ---- Scoring (standard Wordle two-pass, duplicate-safe) ------------------ */
/* Returns an array of 5 states: "correct" | "present" | "absent".
 * Pass 1 marks exact-position greens and decrements remaining letter counts.
 * Pass 2 marks yellows only while that letter's remaining count > 0.
 */
function scoreGuess(answer, guess) {
  const result = ["absent", "absent", "absent", "absent", "absent"];
  const remaining = {};
  for (let i = 0; i < 5; i += 1) {
    if (guess[i] === answer[i]) {
      result[i] = "correct";
    } else {
      remaining[answer[i]] = (remaining[answer[i]] || 0) + 1;
    }
  }
  for (let i = 0; i < 5; i += 1) {
    if (result[i] === "correct") continue;
    const ch = guess[i];
    if (remaining[ch] > 0) {
      result[i] = "present";
      remaining[ch] -= 1;
    }
  }
  return result;
}

/* Expose the pure parts for Node unit tests (no-op in the browser). */
if (typeof module !== "undefined" && module.exports) {
  module.exports = { ANSWERS, EXTRA_WORDS, VALID, scoreGuess };
}

/* ---- Interactive game ---------------------------------------------------- */
if (typeof document !== "undefined") {
  (function () {
    "use strict";

    const ROWS = 6;
    const COLS = 5;
    const STATS_KEY = "gameitall-lexicon-stats";
    const FLIP_MS = 320;
    const STAGGER_MS = 120;

    const sfx = (n) => {
      if (window.GameSfx) window.GameSfx.play(n);
    };

    const els = {
      board: document.querySelector("[data-board]"),
      keyboard: document.querySelector("[data-keyboard]"),
      status: document.querySelector("[data-status]"),
      guess: document.querySelector("[data-guess]"),
      played: document.querySelector("[data-played]"),
      winpct: document.querySelector("[data-winpct]"),
      streak: document.querySelector("[data-streak]"),
      overlay: document.querySelector("[data-overlay]"),
      overlayKicker: document.querySelector("[data-overlay-kicker]"),
      overlayTitle: document.querySelector("[data-overlay-title]"),
      overlayText: document.querySelector("[data-overlay-text]"),
      overlayStart: document.querySelector("[data-overlay-start]"),
      overlayShare: document.querySelector("[data-overlay-share]"),
      distribution: document.querySelector("[data-distribution]"),
      shareStatus: document.querySelector("[data-share-status]"),
      newWord: document.querySelector("[data-new]"),
      mute: document.querySelector("[data-mute]"),
    };

    const reduceMotion = window.matchMedia
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;

    const state = {
      answer: "",
      prevAnswer: "",
      row: 0,
      col: 0,
      phase: "playing", // playing | revealing | ended
      guesses: [],
      results: [],
      keyState: {},
      stats: loadStats(),
    };

    const tiles = [];
    const rows = [];
    const keyButtons = {};

    /* -- stats persistence -- */
    function defaultStats() {
      return { played: 0, wins: 0, currentStreak: 0, maxStreak: 0, distribution: [0, 0, 0, 0, 0, 0] };
    }

    function loadStats() {
      const base = defaultStats();
      try {
        const raw = localStorage.getItem(STATS_KEY);
        if (!raw) return base;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") return base;
        const num = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
        base.played = num(parsed.played);
        base.wins = Math.min(num(parsed.wins), base.played);
        base.currentStreak = num(parsed.currentStreak);
        base.maxStreak = num(parsed.maxStreak);
        if (Array.isArray(parsed.distribution)) {
          for (let i = 0; i < 6; i += 1) base.distribution[i] = num(parsed.distribution[i]);
        }
        return base;
      } catch {
        return base;
      }
    }

    function saveStats() {
      try {
        localStorage.setItem(STATS_KEY, JSON.stringify(state.stats));
      } catch {
        /* storage unavailable */
      }
    }

    function renderStats() {
      const s = state.stats;
      els.played.textContent = String(s.played);
      els.winpct.textContent = s.played ? String(Math.round((s.wins / s.played) * 100)) : "0";
      els.streak.textContent = String(s.currentStreak);
    }

    function recordResult(won, guessCount) {
      const s = state.stats;
      s.played += 1;
      if (won) {
        s.wins += 1;
        s.currentStreak += 1;
        s.maxStreak = Math.max(s.maxStreak, s.currentStreak);
        s.distribution[guessCount - 1] += 1;
      } else {
        s.currentStreak = 0;
      }
      saveStats();
      renderStats();
    }

    /* -- status line -- */
    function setStatus(text, tone) {
      els.status.textContent = text;
      els.status.classList.toggle("is-good", tone === "good");
      els.status.classList.toggle("is-alert", tone === "alert");
    }

    /* -- build board + keyboard -- */
    function buildBoard() {
      for (let r = 0; r < ROWS; r += 1) {
        const rowEl = document.createElement("div");
        rowEl.className = "lex-row";
        rowEl.setAttribute("role", "group");
        rowEl.setAttribute("aria-label", "Guess " + (r + 1));
        const rowTiles = [];
        for (let c = 0; c < COLS; c += 1) {
          const tile = document.createElement("div");
          tile.className = "lex-tile";
          tile.setAttribute("aria-label", "Row " + (r + 1) + ", letter " + (c + 1) + ", empty");
          const letter = document.createElement("span");
          letter.className = "lex-letter";
          const mark = document.createElement("span");
          mark.className = "lex-mark";
          mark.setAttribute("aria-hidden", "true");
          tile.appendChild(letter);
          tile.appendChild(mark);
          rowEl.appendChild(tile);
          rowTiles.push({ tile, letter, mark });
        }
        els.board.appendChild(rowEl);
        rows.push(rowEl);
        tiles.push(rowTiles);
      }
    }

    const KEY_ROWS = [
      ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
      ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
      ["enter", "z", "x", "c", "v", "b", "n", "m", "back"],
    ];

    function buildKeyboard() {
      KEY_ROWS.forEach((keys) => {
        const rowEl = document.createElement("div");
        rowEl.className = "lex-keyrow";
        keys.forEach((key) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "lex-key";
          if (key === "enter") {
            btn.classList.add("wide");
            btn.textContent = "Enter";
            btn.setAttribute("aria-label", "Submit guess");
          } else if (key === "back") {
            btn.classList.add("wide");
            btn.textContent = "⌫";
            btn.setAttribute("aria-label", "Delete letter");
          } else {
            btn.textContent = key;
            btn.setAttribute("aria-label", "Letter " + key.toUpperCase());
          }
          btn.dataset.key = key;
          btn.addEventListener("click", () => handleKey(key));
          rowEl.appendChild(btn);
          if (key.length === 1) keyButtons[key] = btn;
        });
        els.keyboard.appendChild(rowEl);
      });
    }

    /* -- tile helpers -- */
    const MARKS = { correct: "✓", present: "●", absent: "✕" };
    const STATE_LABEL = {
      correct: "correct position",
      present: "in word, wrong position",
      absent: "not in word",
    };

    function setTile(r, c, ch) {
      const t = tiles[r][c];
      t.letter.textContent = ch;
      t.tile.classList.toggle("is-filled", Boolean(ch));
      t.tile.setAttribute(
        "aria-label",
        "Row " + (r + 1) + ", letter " + (c + 1) + ", " + (ch ? ch.toUpperCase() : "empty")
      );
    }

    function applyState(r, c, ch, st) {
      const t = tiles[r][c];
      t.tile.dataset.state = st;
      t.mark.textContent = MARKS[st];
      t.tile.setAttribute(
        "aria-label",
        "Row " + (r + 1) + ", letter " + (c + 1) + ", " + ch.toUpperCase() + ", " + STATE_LABEL[st]
      );
    }

    function popTile(r, c) {
      if (reduceMotion) return;
      const tile = tiles[r][c].tile;
      tile.classList.remove("pop");
      void tile.offsetWidth;
      tile.classList.add("pop");
    }

    function shakeRow(r) {
      const rowEl = rows[r];
      rowEl.classList.remove("shake");
      void rowEl.offsetWidth;
      rowEl.classList.add("shake");
    }

    /* -- keyboard state (best known per letter) -- */
    const RANK = { absent: 1, present: 2, correct: 3 };

    function updateKeyState(ch, st) {
      const prev = state.keyState[ch];
      if (prev && RANK[prev] >= RANK[st]) return;
      state.keyState[ch] = st;
      const btn = keyButtons[ch];
      if (btn) btn.dataset.state = st;
    }

    /* -- input -- */
    function handleKey(key) {
      if (state.phase !== "playing") return;
      if (key === "enter") {
        submit();
      } else if (key === "back") {
        if (state.col > 0) {
          state.col -= 1;
          setTile(state.row, state.col, "");
          sfx("move");
        }
      } else if (/^[a-z]$/.test(key)) {
        if (state.col < COLS) {
          setTile(state.row, state.col, key);
          popTile(state.row, state.col);
          state.col += 1;
          sfx("tap");
        }
      }
      updateGuessHud();
    }

    function currentGuess() {
      let word = "";
      for (let c = 0; c < COLS; c += 1) word += tiles[state.row][c].letter.textContent;
      return word;
    }

    function updateGuessHud() {
      const n = Math.min(state.row + 1, ROWS);
      els.guess.textContent = n + " / " + ROWS;
    }

    function submit() {
      const guess = currentGuess();
      if (guess.length < COLS) {
        shakeRow(state.row);
        sfx("error");
        setStatus("Not enough letters", "alert");
        return;
      }
      if (!VALID.has(guess)) {
        shakeRow(state.row);
        sfx("error");
        setStatus("Not in word list", "alert");
        return;
      }

      const result = scoreGuess(state.answer, guess);
      state.guesses.push(guess);
      state.results.push(result);
      state.phase = "revealing";
      sfx("flip");

      const r = state.row;
      const step = reduceMotion ? 0 : STAGGER_MS;
      const flipDur = reduceMotion ? 0 : FLIP_MS;

      for (let c = 0; c < COLS; c += 1) {
        const ch = guess[c];
        const st = result[c];
        const delay = c * step;
        window.setTimeout(() => {
          const tile = tiles[r][c].tile;
          if (!reduceMotion) {
            tile.classList.remove("flip");
            void tile.offsetWidth;
            tile.classList.add("flip");
          }
          window.setTimeout(() => applyState(r, c, ch, st), reduceMotion ? 0 : FLIP_MS / 2);
        }, delay);
      }

      const total = (COLS - 1) * step + flipDur + 40;
      window.setTimeout(() => finishGuess(guess, result), total);
    }

    function finishGuess(guess, result) {
      let newGreen = false;
      for (let c = 0; c < COLS; c += 1) {
        const ch = guess[c];
        const st = result[c];
        if (st === "correct" && state.keyState[ch] !== "correct") newGreen = true;
        updateKeyState(ch, st);
      }
      if (newGreen) sfx("hit");

      const won = guess === state.answer;
      if (won) {
        state.phase = "ended";
        recordResult(true, state.row + 1);
        sfx("win");
        setStatus("Solved in " + (state.row + 1) + "/6!", "good");
        showEndOverlay(true);
        return;
      }

      state.row += 1;
      state.col = 0;
      if (state.row >= ROWS) {
        state.phase = "ended";
        recordResult(false, ROWS);
        sfx("lose");
        setStatus("The word was " + state.answer.toUpperCase() + ".", "alert");
        showEndOverlay(false);
        return;
      }

      state.phase = "playing";
      updateGuessHud();
      setStatus("Guess " + (state.row + 1) + " of " + ROWS + ".");
    }

    /* -- distribution chart -- */
    function renderDistribution(highlightRow) {
      const dist = state.stats.distribution;
      const max = Math.max(1, ...dist);
      els.distribution.textContent = "";
      for (let i = 0; i < ROWS; i += 1) {
        const rowEl = document.createElement("div");
        rowEl.className = "lex-dist-row";
        const label = document.createElement("span");
        label.textContent = String(i + 1);
        const bar = document.createElement("div");
        bar.className = "lex-dist-bar";
        const count = dist[i];
        bar.style.width = Math.max(8, Math.round((count / max) * 100)) + "%";
        bar.textContent = String(count);
        if (count > 0) bar.classList.add("has-count");
        if (highlightRow === i + 1) bar.classList.add("is-highlight");
        rowEl.appendChild(label);
        rowEl.appendChild(bar);
        els.distribution.appendChild(rowEl);
      }
    }

    /* -- end overlay -- */
    function showEndOverlay(won) {
      const n = state.row + 1;
      els.overlayKicker.textContent = won ? "Solved" : "Out of guesses";
      els.overlayTitle.textContent = won ? "Solved in " + n + "/6" : "The word was " + state.answer.toUpperCase();
      els.overlayText.textContent = won
        ? "Nice deduction. Here is your guess distribution."
        : "Better luck next round. Here is your guess distribution.";
      els.overlayStart.textContent = won ? "Next word" : "Try another";
      els.shareStatus.textContent = "";
      renderDistribution(won ? n : 0);
      els.overlay.hidden = false;
      els.overlayStart.focus();
    }

    /* -- share (spoiler-free emoji grid) -- */
    function buildShareText() {
      const won = state.guesses[state.guesses.length - 1] === state.answer;
      const score = won ? String(state.guesses.length) : "X";
      const emoji = { correct: "🟩", present: "🟨", absent: "⬛" };
      const lines = state.results.map((row) => row.map((st) => emoji[st]).join(""));
      return "Lexicon " + score + "/6\n" + lines.join("\n");
    }

    function copyResult() {
      const text = buildShareText();
      const done = (ok) => {
        els.shareStatus.textContent = ok ? "Result copied to clipboard!" : "Copy failed — select and copy manually.";
        if (ok) sfx("score");
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => done(true)).catch(() => fallbackCopy(text, done));
      } else {
        fallbackCopy(text, done);
      }
    }

    function fallbackCopy(text, done) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      document.body.removeChild(ta);
      done(ok);
    }

    /* -- round lifecycle -- */
    function pickAnswer() {
      let next = ANSWERS[Math.floor(Math.random() * ANSWERS.length)];
      while (next === state.prevAnswer && ANSWERS.length > 1) {
        next = ANSWERS[Math.floor(Math.random() * ANSWERS.length)];
      }
      state.prevAnswer = next;
      return next;
    }

    function newRound() {
      state.answer = pickAnswer();
      state.row = 0;
      state.col = 0;
      state.phase = "playing";
      state.guesses = [];
      state.results = [];
      state.keyState = {};
      for (let r = 0; r < ROWS; r += 1) {
        for (let c = 0; c < COLS; c += 1) {
          const t = tiles[r][c];
          t.letter.textContent = "";
          t.mark.textContent = "";
          t.tile.classList.remove("is-filled", "pop", "flip");
          delete t.tile.dataset.state;
          t.tile.setAttribute("aria-label", "Row " + (r + 1) + ", letter " + (c + 1) + ", empty");
        }
        rows[r].classList.remove("shake");
      }
      Object.keys(keyButtons).forEach((ch) => {
        delete keyButtons[ch].dataset.state;
      });
      els.overlay.hidden = true;
      els.shareStatus.textContent = "";
      updateGuessHud();
      renderStats();
      setStatus("Guess the 5-letter word.");
      sfx("click");
    }

    /* -- physical keyboard -- */
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!els.overlay.hidden) return; // ignore while overlay open
      if (state.phase !== "playing") return;
      if (e.key === "Enter") {
        e.preventDefault();
        handleKey("enter");
      } else if (e.key === "Backspace") {
        e.preventDefault();
        handleKey("back");
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        handleKey(e.key.toLowerCase());
      }
    });

    /* -- wire buttons -- */
    els.newWord.addEventListener("click", newRound);
    els.overlayStart.addEventListener("click", newRound);
    els.overlayShare.addEventListener("click", copyResult);
    if (window.GameSfx) window.GameSfx.bindButton(els.mute);

    /* -- boot -- */
    buildBoard();
    buildKeyboard();
    newRound();
  })();
}