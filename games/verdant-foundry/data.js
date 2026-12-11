'use strict';
/* Verdant Foundry — static game data: items, recipes, buildings, technologies. */
window.VF = window.VF || {};

VF.DATA = (() => {
  const ITEMS = {
    'iron-ore':      { name: 'Iron ore',      kind: 'ore',    color: '#9db4c8', dark: '#5f7891' },
    'copper-ore':    { name: 'Copper ore',    kind: 'ore',    color: '#d98a4a', dark: '#8f5427' },
    'stone':         { name: 'Stone',         kind: 'stone',  color: '#b9b2a0', dark: '#7d766a' },
    'coal':          { name: 'Coal',          kind: 'coal',   color: '#33383f', dark: '#15181c' },
    'wood':          { name: 'Wood',          kind: 'log',    color: '#8a5a33', dark: '#5c3a1e' },
    'water':         { name: 'Water',         kind: 'drop',   color: '#4aa3e0', dark: '#2a6ea6' },
    'biomass':       { name: 'Biomass',       kind: 'leaf',   color: '#6fbf4a', dark: '#3f7f2a' },
    'iron-plate':    { name: 'Iron plate',    kind: 'plate',  color: '#c4ccd4', dark: '#8a939c' },
    'copper-plate':  { name: 'Copper plate',  kind: 'plate',  color: '#e0955a', dark: '#a05f30' },
    'steel-plate':   { name: 'Steel plate',   kind: 'plate',  color: '#8b98a6', dark: '#545f6b' },
    'brick':         { name: 'Stone brick',   kind: 'brick',  color: '#b06a4a', dark: '#7a4530' },
    'wire':          { name: 'Copper wire',   kind: 'wire',   color: '#e0955a', dark: '#a05f30' },
    'circuit':       { name: 'Electronic components', kind: 'circuit', color: '#4caf6e', dark: '#2c6e44' },
    'pack-botany':   { name: 'Botany pack',   kind: 'flask',  color: '#7cc24a', dark: '#4a7f2a' },
    'pack-industry': { name: 'Industry pack', kind: 'flask',  color: '#4aa3e0', dark: '#2a6ea6' },
    'pack-eco':      { name: 'Ecology pack',  kind: 'flask',  color: '#b07ae0', dark: '#7448a0' },
  };

  const FUELS = { coal: 8, wood: 3, biomass: 6 };          // furnace burn seconds
  const GEN_FUELS = { biomass: 10, wood: 4 };              // biomass generator seconds

  // machine: furnace | assembler | bio
  const RECIPES = {
    'iron-plate':    { name: 'Iron plate',    machine: 'furnace',   in: { 'iron-ore': 1 },                  out: { 'iron-plate': 1 },   time: 2 },
    'copper-plate':  { name: 'Copper plate',  machine: 'furnace',   in: { 'copper-ore': 1 },                out: { 'copper-plate': 1 }, time: 2 },
    'brick':         { name: 'Stone brick',   machine: 'furnace',   in: { stone: 2 },                       out: { brick: 1 },          time: 3 },
    'steel-plate':   { name: 'Steel plate',   machine: 'furnace',   in: { 'iron-plate': 2 },                out: { 'steel-plate': 1 },  time: 5, tech: 'steel' },
    'biomass':       { name: 'Biomass mulch', machine: 'bio',       in: { wood: 2, water: 1 },              out: { biomass: 3 },        time: 3 },
    'algae':         { name: 'Algae culture', machine: 'bio',       in: { water: 2 },                       out: { biomass: 1 },        time: 5 },
    'wire':          { name: 'Copper wire',   machine: 'assembler', in: { 'copper-plate': 1 },              out: { wire: 2 },           time: 1, tech: 'electronics' },
    'circuit':       { name: 'Electronic components', machine: 'assembler', in: { wire: 3, 'iron-plate': 1 }, out: { circuit: 1 },    time: 2, tech: 'electronics' },
    'pack-botany':   { name: 'Botany pack',   machine: 'assembler', in: { biomass: 2, wood: 1 },            out: { 'pack-botany': 1 },  time: 3 },
    'pack-industry': { name: 'Industry pack', machine: 'assembler', in: { circuit: 1, 'iron-plate': 2, coal: 1 }, out: { 'pack-industry': 1 }, time: 4, tech: 'industry' },
    'pack-eco':      { name: 'Ecology pack',  machine: 'assembler', in: { 'steel-plate': 1, circuit: 2, biomass: 4 }, out: { 'pack-eco': 1 }, time: 6, tech: 'ecology' },
  };

  // power: kW consumed (positive) or generated (negative handled by kind)
  const BUILDINGS = {
    belt:        { name: 'Conveyor belt',     kind: 'belt',      cost: { 'iron-plate': 1 }, yield: 2, hotkey: '1', desc: 'Moves items forward. Drag to lay a line.' },
    under:       { name: 'Underground belt',  kind: 'under',     cost: { 'iron-plate': 4, brick: 2 }, yield: 2, tech: 'undergrounds', hotkey: '2', desc: 'Tunnels items up to 4 tiles. Place an entry, then an exit in line.' },
    inserter:    { name: 'Inserter',          kind: 'inserter',  cost: { 'iron-plate': 3 }, power: 1, hotkey: '3', desc: 'Grabs from the tile behind, drops to the tile ahead.' },
    drill:       { name: 'Mining drill',      kind: 'drill',     cost: { 'iron-plate': 6 }, power: 4, hotkey: '4', desc: 'Place on an ore deposit. Outputs to the tile it faces.' },
    woodcutter:  { name: 'Woodcutter',        kind: 'woodcutter', cost: { 'iron-plate': 4, wood: 2 }, power: 2, desc: 'Chops mature trees within 3 tiles and outputs wood. Felled forests regrow as saplings.' },
    quarry:      { name: 'Quarry',            kind: 'quarry',    cost: { 'iron-plate': 6, stone: 4 }, power: 3, desc: 'Breaks surface rocks within 2 tiles into stone. Rocks are finite — plan ahead.' },
    furnace:     { name: 'Furnace',           kind: 'furnace',   cost: { stone: 6 }, hotkey: '5', desc: 'Smelts ore into plates. Burns coal, wood or biomass as fuel.' },
    assembler:   { name: 'Assembler',         kind: 'assembler', cost: { 'iron-plate': 8, 'copper-plate': 4 }, power: 6, hotkey: '6', desc: 'Crafts components and science packs. Click it to pick a recipe.' },
    bio:         { name: 'Bio-processor',     kind: 'bio',       cost: { 'iron-plate': 4, stone: 4 }, power: 3, hotkey: '7', desc: 'Turns wood and water into biomass. Algae recipe runs on water alone.' },
    chest:       { name: 'Storage chest',     kind: 'chest',     cost: { wood: 4 }, hotkey: '8', desc: 'Buffers up to 240 items. Click to inspect or take all.' },
    lab:         { name: 'Research lab',      kind: 'lab',       cost: { 'iron-plate': 8, 'copper-plate': 4 }, power: 4, hotkey: '9', desc: 'Consumes science packs to advance the selected technology.' },
    pump:        { name: 'Water pump',        kind: 'pump',      cost: { 'iron-plate': 4 }, power: 3, hotkey: '0', desc: 'Place on water. Pumps water items to the tile it faces.' },
    solar:       { name: 'Solar panel',       kind: 'solar',     cost: { 'iron-plate': 4, 'copper-plate': 2 }, gen: 10, desc: 'Generates 10 kW in daylight. Sleeps at night.' },
    wind:        { name: 'Wind turbine',      kind: 'wind',      cost: { 'iron-plate': 6, 'copper-plate': 2 }, gen: 6, desc: 'Generates 6 kW day and night.' },
    biogen:      { name: 'Biomass generator', kind: 'biogen',    cost: { 'steel-plate': 4, brick: 6 }, gen: 30, tech: 'biopower', desc: 'Burns biomass for 30 kW of steady green power.' },
  };

  const TOOL_ORDER = ['belt', 'under', 'inserter', 'drill', 'woodcutter', 'quarry', 'furnace', 'assembler', 'bio', 'chest', 'lab', 'pump', 'solar', 'wind', 'biogen'];

  const TECHS = {
    undergrounds: { name: 'Subsurface logistics', pack: 'pack-botany', cost: 10, prereq: [], tier: 0, desc: 'Unlocks underground belts for crossing obstacles without weaving.' },
    steel:        { name: 'Steel smelting',       pack: 'pack-botany', cost: 20, prereq: [], tier: 0, desc: 'Furnaces can re-smelt iron plates into steel plates.' },
    electronics:  { name: 'Electronics',          pack: 'pack-botany', cost: 30, prereq: ['steel'], tier: 1, desc: 'Assemblers learn copper wire and electronic components.' },
    biopower:     { name: 'Biomass power',        pack: 'pack-botany', cost: 25, prereq: ['steel'], tier: 1, desc: 'Unlocks the biomass generator: 30 kW from renewable fuel.' },
    industry:     { name: 'Industrial science',   pack: 'pack-botany', cost: 40, prereq: ['electronics'], tier: 2, desc: 'Unlocks the industry pack recipe.' },
    'fast-belts': { name: 'Express conveyors',    pack: 'pack-industry', cost: 30, prereq: ['undergrounds', 'industry'], tier: 3, desc: 'Every conveyor belt runs twice as fast.' },
    'solar-arrays': { name: 'Solar arrays',       pack: 'pack-industry', cost: 25, prereq: ['industry'], tier: 3, desc: 'Solar panels produce double power.' },
    ecology:      { name: 'Ecological science',   pack: 'pack-industry', cost: 50, prereq: ['biopower', 'industry'], tier: 3, desc: 'Unlocks the ecology pack recipe.' },
    'verdant-core': { name: 'The Verdant Core',   pack: 'pack-eco', cost: 60, prereq: ['ecology', 'fast-belts', 'solar-arrays'], tier: 4, desc: 'Fuse industry and nature into a self-sustaining core. Completes the game.' },
  };

  const START_INV = {
    drill: 2, belt: 30, inserter: 6, furnace: 3, chest: 2, solar: 3, wind: 1,
    assembler: 1, lab: 1, pump: 1, bio: 1, woodcutter: 1,
    coal: 15, wood: 15, 'iron-plate': 10, stone: 10,
  };

  const ORE_ITEMS = [null, 'iron-ore', 'copper-ore', 'stone', 'coal'];
  const DAY_LEN = 240;           // seconds per full day
  const DAY_PORTION = 0.6;       // fraction of the cycle that is daylight
  const BELT_SPEED = 2;          // tiles / second
  const BELT_GAP = 0.28;         // min spacing between items on a belt
  const CHEST_CAP = 240;
  const UNDER_RANGE = 4;
  const WOOD_RADIUS = 3;         // woodcutter reach (Chebyshev)
  const QUARRY_RADIUS = 2;       // quarry reach
  const SAPLING_TIME = 40;       // seconds for a sapling to mature
  const REGROW_EVERY = 5;        // seconds between regrowth ticks
  const SAPLING_CAP = 400;

  return { ITEMS, FUELS, GEN_FUELS, RECIPES, BUILDINGS, TOOL_ORDER, TECHS, START_INV, ORE_ITEMS, DAY_LEN, DAY_PORTION, BELT_SPEED, BELT_GAP, CHEST_CAP, UNDER_RANGE, WOOD_RADIUS, QUARRY_RADIUS, SAPLING_TIME, REGROW_EVERY, SAPLING_CAP };
})();