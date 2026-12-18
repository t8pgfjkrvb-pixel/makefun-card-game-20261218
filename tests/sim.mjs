// Balance simulator: a greedy bot plays full 12-round runs through the shipped
// logic (game/src/logic.js). Usage: node tests/sim.mjs [runs] [seedBase]
// The README win-rate claim comes from this script's output, unrounded inputs.
import { CARDS, newRun, playCard, endTurn, chooseDraft } from '../game/src/logic.js';

const RUNS = Number(process.argv[2] || 10000);
const SEED_BASE = Number(process.argv[3] || 1000);

// Rough card power for draft picks (what a decent player would take).
const DRAFT_VALUE = {
  inferno: 30, time_stop: 26, phoenix: 24, executioner: 20, piercing_lance: 18,
  ashfall: 17, iron_wall: 16, kindle: 15, echo: 14, thorn_armor: 13,
  riposte: 12, twin_sparks: 12, ember_strike: 11, shatter: 11, bloodfang: 11,
  stone_skin: 10, insight: 9, surge: 8,
};

// Estimate a card's value in the current battle state; greedy bot plays the best.
function cardValue(state, id) {
  const c = CARDS[id];
  const e = state.enemy;
  const incoming = e.intent.kind === 'attack' ? e.intent.dmg : 0;
  let v = 0;
  if (c.dmg) {
    let per = c.dmg;
    if (c.ashBonus) per += Math.min(7, Math.floor(state.burnedPile.length / 3));
    if (c.execute && e.hp <= e.maxHp / 2) per = c.execute;
    if (state.riposte > 0) per += state.riposte;
    let total = per * (c.hits || 1);
    if (!c.pierce && !c.shatter) total = Math.max(0, total - e.shield * 0.7);
    v += Math.min(total, e.hp) * 1.05;
    if (total >= e.hp + (c.pierce || c.shatter ? 0 : e.shield)) v += 60; // lethal now
  }
  if (c.kindle) v += Math.min(c.kindle, e.hp) * 1.0 - 3.5; // minus the burned hand card
  if (c.block) v += Math.min(c.block, Math.max(0, incoming - state.block)) * 0.95 + c.block * 0.04;
  if (c.thorns) v += 4.5;
  if (c.riposte) v += 4;
  if (c.heal) v += Math.min(c.heal, state.playerMaxHp - state.playerHp) * 0.9;
  if (c.draw) v += c.draw * 3.2;
  if (c.energy) v += c.energy * 2.6;
  if (c.echo) v += state.burnedPile.length > 1 ? 6 : 0;
  if (c.timeStop) v += incoming * 0.95 + 3;
  if (c.phoenix) v += state.phoenixReady ? 0 : 9;
  return v - c.cost * 2.4; // energy is the scarce resource
}

function botTurn(state) {
  for (let guard = 0; guard < 30; guard++) {
    let best = -1, bestScore = 0.4; // below this, saving the card beats burning it
    state.hand.forEach((id, i) => {
      if (CARDS[id].cost > state.energy) return;
      const s = cardValue(state, id);
      if (s > bestScore) { bestScore = s; best = i; }
    });
    if (best === -1) break;
    playCard(state, best);
    if (state.phase !== 'battle') return;
  }
  endTurn(state);
}

let wins = 0, roundsSum = 0, hpLeftSum = 0;
const deathRound = {};
for (let i = 0; i < RUNS; i++) {
  const state = newRun(SEED_BASE + i);
  for (let guard = 0; guard < 600 && state.phase !== 'won' && state.phase !== 'lost'; guard++) {
    if (state.phase === 'draft') {
      let best = 0;
      state.draftChoices.forEach((id, j) => {
        if (DRAFT_VALUE[id] > DRAFT_VALUE[state.draftChoices[best]]) best = j;
      });
      chooseDraft(state, best);
    } else {
      botTurn(state);
    }
  }
  if (state.phase === 'won') { wins++; hpLeftSum += state.playerHp; }
  else deathRound[state.round] = (deathRound[state.round] || 0) + 1;
  roundsSum += state.round;
}

console.log(JSON.stringify({
  runs: RUNS,
  wins,
  winRatePct: +(100 * wins / RUNS).toFixed(1),
  avgRoundReached: +(roundsSum / RUNS).toFixed(2),
  avgHpLeftOnWin: wins ? +(hpLeftSum / wins).toFixed(1) : 0,
  deathsByRound: deathRound,
}, null, 2));
