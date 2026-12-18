// EMBER DECK — pure game logic. No DOM, no timers: the browser UI (main.js) and the
// Node balance simulator (tests/sim.mjs) run this exact code, so the win rate printed
// in the README is measured on the shipped rules, not a re-implementation.
//
// Core hook: every card you play BURNS — it leaves the fight for good. Unplayed cards
// cycle through the discard pile, but a played card never comes back this battle.
// After a victory the ashes return to your deck and you draft 1 of 3 new cards.
// 12 rounds, round 12 is the boss. Enemy intent is always face-up: you lose by
// misjudging, not by dice.

// ------------------------------------------------------------------ tuning ---
export const CONFIG = {
  playerMaxHp: 48,
  healAfterRound: 8,        // HP restored after each victory
  energyPerTurn: 3,
  handSize: 5,
  totalRounds: 12,
  enemyHpBase: 13,          // enemy HP  = base + perRound * round (boss x bossHpMul)
  enemyHpPerRound: 5.2,
  enemyAtkBase: 3,          // enemy ATK = base + perRound * round (boss x bossAtkMul)
  enemyAtkPerRound: 0.82,
  bossHpMul: 1.26,
  bossAtkMul: 1.1,
  chargeMul: 1.6,           // a charged attack hits this much harder
  minionAtk: 2,             // each summoned minion adds this to enemy attacks
  rareDraftChance: 0.14,    // per draft slot, chance the slot offers a rare card
};

// ------------------------------------------------------------------- cards ---
// type: attack | defense | function | rare. `text` is what the card face shows.
export const CARDS = {
  ember_strike:   { name: 'Ember Strike',   icon: '🔥', type: 'attack',   cost: 1, text: 'Deal 7 damage',                 dmg: 7 },
  twin_sparks:    { name: 'Twin Sparks',    icon: '⚡', type: 'attack',   cost: 1, text: 'Deal 4 damage twice',           dmg: 4, hits: 2 },
  piercing_lance: { name: 'Piercing Lance', icon: '🗡️', type: 'attack',   cost: 2, text: 'Deal 11, ignores shield',       dmg: 11, pierce: true },
  bloodfang:      { name: 'Bloodfang',      icon: '🩸', type: 'attack',   cost: 1, text: 'Deal 5, heal 3',                dmg: 5, heal: 3 },
  ashfall:        { name: 'Ashfall',        icon: '🌫️', type: 'attack',   cost: 2, text: 'Deal 5 +1 per 3 burned cards',  dmg: 5, ashBonus: true },
  executioner:    { name: 'Executioner',    icon: '🪓', type: 'attack',   cost: 2, text: 'Deal 8, or 15 if enemy below half HP', dmg: 8, execute: 15 },
  shatter:        { name: 'Shatter',        icon: '🏹', type: 'attack',   cost: 1, text: 'Deal 5, destroy enemy shield',  dmg: 5, shatter: true },
  stone_skin:     { name: 'Stone Skin',     icon: '🪨', type: 'defense',  cost: 1, text: 'Gain 8 block',                  block: 8 },
  iron_wall:      { name: 'Iron Wall',      icon: '🛡️', type: 'defense',  cost: 2, text: 'Gain 15 block',                 block: 15 },
  thorn_armor:    { name: 'Thorn Armor',    icon: '🌵', type: 'defense',  cost: 1, text: 'Gain 5 block, +4 thorns',       block: 5, thorns: 4 },
  riposte:        { name: 'Riposte',        icon: '⚔️', type: 'defense',  cost: 1, text: 'Gain 6 block, next attack +5',  block: 6, riposte: 5 },
  insight:        { name: 'Insight',        icon: '👁️', type: 'function', cost: 0, text: 'Draw 2 cards',                  draw: 2 },
  surge:          { name: 'Surge',          icon: '🔋', type: 'function', cost: 0, text: 'Gain 2 energy',                 energy: 2 },
  echo:           { name: 'Echo',           icon: '🪞', type: 'function', cost: 1, text: 'Return a burned card to hand',  echo: true },
  kindle:         { name: 'Kindle',         icon: '♨️', type: 'function', cost: 0, text: 'Burn a hand card, deal 9',      kindle: 9 },
  inferno:        { name: 'INFERNO',        icon: '🌋', type: 'rare',     cost: 3, text: 'Deal 24 damage',                dmg: 24 },
  time_stop:      { name: 'Time Stop',      icon: '⏳', type: 'rare',     cost: 2, text: 'Enemy skips its turn, draw 2',  timeStop: true, draw: 2 },
  phoenix:        { name: 'Phoenix',        icon: '🐦‍🔥', type: 'rare',   cost: 2, text: 'Heal 10, revive once at 15 HP', heal: 10, phoenix: true },
};
export const CARD_IDS = Object.keys(CARDS); // 18 cards: 7 attack, 4 defense, 4 function, 3 rare

// Starting deck: 12 cards. Drafts add one card after each of rounds 1-11.
export const START_DECK = [
  'ember_strike', 'ember_strike', 'ember_strike', 'ember_strike',
  'twin_sparks', 'twin_sparks',
  'stone_skin', 'stone_skin', 'stone_skin',
  'bloodfang', 'insight', 'surge',
];

// ----------------------------------------------------------------- enemies ---
export const ENEMIES = [
  { name: 'Ember Imp',      icon: '👺' },
  { name: 'Cave Bat',       icon: '🦇' },
  { name: 'Bone Archer',    icon: '💀' },
  { name: 'Mud Golem',      icon: '🗿' },
  { name: 'Thorn Witch',    icon: '🧙' },
  { name: 'Iron Boar',      icon: '🐗' },
  { name: 'Frost Revenant', icon: '👻' },
  { name: 'Magma Hound',    icon: '🐺' },
  { name: 'Venom Queen',    icon: '🕷️' },
  { name: 'Scorpion Lord',  icon: '🦂' },
  { name: 'Night Dragon',   icon: '🐉' },
  { name: 'PYRE TYRANT',    icon: '👹', boss: true },
];

export function enemyStats(round) {
  const boss = round >= CONFIG.totalRounds;
  const hp = Math.round((CONFIG.enemyHpBase + CONFIG.enemyHpPerRound * round) * (boss ? CONFIG.bossHpMul : 1));
  const atk = Math.round((CONFIG.enemyAtkBase + CONFIG.enemyAtkPerRound * round) * (boss ? CONFIG.bossAtkMul : 1));
  return { hp, atk, boss };
}

// --------------------------------------------------------------------- rng ---
// mulberry32: tiny seeded PRNG so simulations and screenshot scenes are reproducible.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(rng, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// -------------------------------------------------------------------- state ---
export function newRun(seed) {
  const rng = makeRng(seed);
  const state = {
    rng,
    phase: 'battle',           // battle | draft | won | lost
    round: 0,
    playerHp: CONFIG.playerMaxHp,
    playerMaxHp: CONFIG.playerMaxHp,
    deck: [...START_DECK],     // the run deck: burned cards return here after a win
    phoenixReady: false,       // revive blessing, once until consumed
    draftChoices: [],
    log: [],
    // per-battle fields, filled by startRound
    enemy: null, hand: [], drawPile: [], discardPile: [], burnedPile: [],
    energy: 0, block: 0, thorns: 0, riposte: 0, turn: 0,
  };
  startRound(state, 1);
  return state;
}

export function startRound(state, round) {
  const spec = ENEMIES[round - 1];
  const stats = enemyStats(round);
  state.round = round;
  state.phase = 'battle';
  state.enemy = {
    name: spec.name, icon: spec.icon, boss: !!spec.boss,
    hp: stats.hp, maxHp: stats.hp, atk: stats.atk,
    shield: 0, minions: 0, charged: false, intent: null,
  };
  state.drawPile = shuffle(state.rng, [...state.deck]);
  state.hand = []; state.discardPile = []; state.burnedPile = [];
  state.block = 0; state.thorns = 0; state.riposte = 0; state.turn = 0;
  rollIntent(state);
  beginPlayerTurn(state);
}

// Enemy intent is rolled in the open: attack / charge / shield / summon.
export function rollIntent(state) {
  const e = state.enemy;
  const r = state.rng();
  let kind = 'attack';
  if (state.turn > 0) { // first turn always a plain attack, so round 1 teaches the loop
    if (r < 0.18) kind = 'charge';
    else if (r < 0.34) kind = 'shield';
    else if (r < 0.46 && e.minions < 3) kind = 'summon';
  }
  if (e.charged) kind = 'attack'; // a charged enemy always unleashes
  e.intent = { kind, dmg: intentDamage(state) };
}

export function intentDamage(state) {
  const e = state.enemy;
  const base = e.atk + e.minions * CONFIG.minionAtk;
  return e.charged ? Math.round(base * CONFIG.chargeMul) : base;
}

function drawCards(state, n) {
  for (let i = 0; i < n; i++) {
    if (state.drawPile.length === 0) {
      if (state.discardPile.length === 0) return; // everything else is burned or in hand
      state.drawPile = shuffle(state.rng, state.discardPile);
      state.discardPile = [];
    }
    state.hand.push(state.drawPile.pop());
  }
}

export function beginPlayerTurn(state) {
  state.turn++;
  state.energy = CONFIG.energyPerTurn;
  state.block = 0; // block only lasts through the enemy turn it was played for
  drawCards(state, CONFIG.handSize);
}

// Damage to the enemy, through shield unless piercing. Returns HP damage dealt.
function damageEnemy(state, amount, pierce = false) {
  const e = state.enemy;
  let left = amount;
  if (!pierce && e.shield > 0) {
    const absorbed = Math.min(e.shield, left);
    e.shield -= absorbed; left -= absorbed;
  }
  e.hp -= left;
  return left;
}

// Play hand[index]. The card burns: it goes to the burned pile, never the discard.
// Returns an events array the UI animates; the simulator ignores it.
export function playCard(state, index) {
  const events = [];
  if (state.phase !== 'battle') return events;
  const id = state.hand[index];
  if (!id) return events;
  const card = CARDS[id];
  if (card.cost > state.energy) return events;
  state.energy -= card.cost;
  state.hand.splice(index, 1);
  state.burnedPile.push(id); // <-- the hook: played cards burn
  events.push({ type: 'play', card: id });

  if (card.shatter && state.enemy.shield > 0) {
    events.push({ type: 'shatter', amount: state.enemy.shield });
    state.enemy.shield = 0;
  }
  if (card.dmg) {
    let per = card.dmg;
    if (card.ashBonus) per += Math.min(7, Math.floor(state.burnedPile.length / 3));
    if (card.execute && state.enemy.hp <= state.enemy.maxHp / 2) per = card.execute;
    if (state.riposte > 0) { per += state.riposte; state.riposte = 0; }
    const hits = card.hits || 1;
    for (let h = 0; h < hits; h++) {
      const dealt = damageEnemy(state, per, card.pierce);
      events.push({ type: 'damage', amount: per, dealt });
    }
  }
  if (card.kindle) {
    if (state.hand.length > 0) {
      const victim = Math.floor(state.rng() * state.hand.length);
      const [burned] = state.hand.splice(victim, 1);
      state.burnedPile.push(burned);
      events.push({ type: 'kindleBurn', card: burned });
    }
    const dealt = damageEnemy(state, card.kindle);
    events.push({ type: 'damage', amount: card.kindle, dealt });
  }
  if (card.block) { state.block += card.block; events.push({ type: 'block', amount: card.block }); }
  if (card.thorns) { state.thorns += card.thorns; events.push({ type: 'thorns', amount: card.thorns }); }
  if (card.riposte) { state.riposte += card.riposte; events.push({ type: 'riposte', amount: card.riposte }); }
  if (card.heal) {
    const healed = Math.min(card.heal, state.playerMaxHp - state.playerHp);
    state.playerHp += healed;
    events.push({ type: 'heal', amount: healed });
  }
  if (card.energy) { state.energy += card.energy; events.push({ type: 'energy', amount: card.energy }); }
  if (card.echo && state.burnedPile.length > 1) {
    // Return a random burned card (not Echo itself) to hand, un-burned.
    const pool = state.burnedPile.slice(0, -1);
    const pick = pool[Math.floor(state.rng() * pool.length)];
    state.burnedPile.splice(state.burnedPile.indexOf(pick), 1);
    state.hand.push(pick);
    events.push({ type: 'echo', card: pick });
  }
  if (card.timeStop) { state.enemy.intent = { kind: 'stunned', dmg: 0 }; events.push({ type: 'timeStop' }); }
  if (card.phoenix) { state.phoenixReady = true; events.push({ type: 'phoenix' }); }
  if (card.draw) { drawCards(state, card.draw); events.push({ type: 'draw', amount: card.draw }); }

  if (state.enemy.hp <= 0) winRound(state, events);
  return events;
}

function winRound(state, events) {
  events.push({ type: 'roundWon', round: state.round });
  if (state.round >= CONFIG.totalRounds) {
    state.phase = 'won';
    return;
  }
  state.playerHp = Math.min(state.playerMaxHp, state.playerHp + CONFIG.healAfterRound);
  state.draftChoices = rollDraft(state);
  state.phase = 'draft';
}

// 3 distinct offers; each slot independently may upgrade to a rare.
export function rollDraft(state) {
  const commons = CARD_IDS.filter((id) => CARDS[id].type !== 'rare');
  const rares = CARD_IDS.filter((id) => CARDS[id].type === 'rare');
  const picks = [];
  while (picks.length < 3) {
    const pool = state.rng() < CONFIG.rareDraftChance ? rares : commons;
    const id = pool[Math.floor(state.rng() * pool.length)];
    if (!picks.includes(id)) picks.push(id);
  }
  return picks;
}

export function chooseDraft(state, index) {
  if (state.phase !== 'draft') return;
  const id = state.draftChoices[index];
  if (id) state.deck.push(id); // ashes return: startRound rebuilds piles from deck
  state.draftChoices = [];
  startRound(state, state.round + 1);
}

// End the player turn: hand discards, enemy executes its telegraphed intent.
export function endTurn(state) {
  const events = [];
  if (state.phase !== 'battle') return events;
  state.discardPile.push(...state.hand);
  state.hand = [];
  const e = state.enemy;
  const intent = e.intent;
  events.push({ type: 'enemyIntent', kind: intent.kind });

  if (intent.kind === 'attack') {
    const dmg = intentDamage(state);
    const through = Math.max(0, dmg - state.block);
    state.playerHp -= through;
    events.push({ type: 'playerDamage', amount: dmg, through, blocked: dmg - through });
    e.charged = false;
    if (state.thorns > 0 && through >= 0) {
      const dealt = damageEnemy(state, state.thorns);
      events.push({ type: 'thornsDamage', amount: state.thorns, dealt });
    }
  } else if (intent.kind === 'charge') {
    e.charged = true;
    events.push({ type: 'charged' });
  } else if (intent.kind === 'shield') {
    e.shield += 6 + state.round;
    events.push({ type: 'enemyShield', amount: e.shield });
  } else if (intent.kind === 'summon') {
    e.minions = Math.min(3, e.minions + 1);
    events.push({ type: 'summon', minions: e.minions });
  } // stunned: nothing happens, that is the point of Time Stop

  if (e.hp <= 0) { winRound(state, events); return events; } // killed by thorns
  if (state.playerHp <= 0) {
    if (state.phoenixReady) {
      state.phoenixReady = false;
      state.playerHp = 15;
      events.push({ type: 'revived', hp: 15 });
    } else {
      state.playerHp = 0;
      state.phase = 'lost';
      events.push({ type: 'lost', round: state.round });
      return events;
    }
  }
  rollIntent(state);
  beginPlayerTurn(state);
  return events;
}
