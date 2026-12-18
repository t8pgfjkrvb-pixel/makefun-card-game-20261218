// Logic assertions for EMBER DECK. Run: node tests/logic.test.mjs
import assert from 'node:assert';
import {
  CARDS, CARD_IDS, START_DECK, ENEMIES, CONFIG,
  newRun, playCard, endTurn, chooseDraft, startRound, enemyStats,
} from '../game/src/logic.js';

let passed = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); passed++; };

// Pool shape: 18 cards = 7 attack / 4 defense / 4 function / 3 rare.
ok(CARD_IDS.length === 18, '18 cards');
const byType = (t) => CARD_IDS.filter((id) => CARDS[id].type === t).length;
ok(byType('attack') === 7 && byType('defense') === 4 && byType('function') === 4 && byType('rare') === 3,
  '7/4/4/3 type split');
ok(START_DECK.length === 12, '12-card starting deck');
ok(ENEMIES.length === 12 && ENEMIES[11].boss, '12 enemies, last is boss');
ok(enemyStats(12).hp > enemyStats(11).hp && enemyStats(12).boss, 'boss is the biggest');

// A run starts in round 1 with 5 cards, 3 energy, full HP, telegraphed intent.
const s = newRun(42);
ok(s.round === 1 && s.phase === 'battle', 'starts round 1 battle');
ok(s.hand.length === 5 && s.energy === 3, '5-card hand, 3 energy');
ok(s.playerHp === CONFIG.playerMaxHp, 'full HP');
ok(s.enemy.intent.kind === 'attack', 'first intent is a plain attack');

// Playing a card burns it: burned pile +1, hand -1, energy spent, never discards.
s.hand = ['ember_strike', 'stone_skin'];
s.energy = 3;
const enemyHpBefore = s.enemy.hp;
playCard(s, 0);
ok(s.burnedPile.length === 1 && s.burnedPile[0] === 'ember_strike', 'played card burns');
ok(s.discardPile.length === 0, 'played card does not discard');
ok(s.hand.length === 1 && s.energy === 2, 'hand and energy spent');
ok(s.enemy.hp === enemyHpBefore - 7, 'ember strike deals 7');

// Unaffordable cards cannot be played.
s.hand = ['inferno']; s.energy = 2;
playCard(s, 0);
ok(s.hand.length === 1 && s.burnedPile.length === 1, 'cannot play over energy');

// Block absorbs the telegraphed attack; block then expires.
s.hand = ['iron_wall']; s.energy = 3;
s.enemy.intent = { kind: 'attack', dmg: 10 };
playCard(s, 0);
ok(s.block === 15, 'iron wall gives 15 block');
const hpBefore = s.playerHp;
endTurn(s);
ok(s.playerHp === hpBefore, 'block fully absorbed the attack');
ok(s.block === 0, 'block expires next turn');
ok(s.hand.length === 5, 'new turn draws back to 5');

// Piercing ignores shield; shatter destroys it.
s.enemy.hp = 40; s.enemy.shield = 20; s.hand = ['piercing_lance']; s.energy = 3;
const hp2 = s.enemy.hp;
playCard(s, 0);
ok(s.enemy.hp === hp2 - 11 && s.enemy.shield === 20, 'lance pierces shield');
s.hand = ['shatter']; s.energy = 3;
playCard(s, 0);
ok(s.enemy.shield === 0, 'shatter destroys shield');

// Winning a round heals, offers 3 distinct drafts, and the pick joins the deck.
s.enemy.hp = 3; s.hand = ['ember_strike']; s.energy = 3; s.playerHp = 30;
const deckBefore = s.deck.length;
playCard(s, 0);
ok(s.phase === 'draft', 'round win goes to draft');
ok(s.playerHp === 30 + CONFIG.healAfterRound, 'heals after round');
ok(s.draftChoices.length === 3 && new Set(s.draftChoices).size === 3, '3 distinct drafts');
const picked = s.draftChoices[1];
chooseDraft(s, 1);
ok(s.deck.length === deckBefore + 1 && s.deck.includes(picked), 'draft joins deck');
ok(s.round === 2 && s.phase === 'battle' && s.burnedPile.length === 0, 'ashes return next round');

// Phoenix revive: lethal damage revives at 15 once, then death is death.
const p = newRun(7);
p.phoenixReady = true; p.playerHp = 4; p.hand = [];
p.enemy.intent = { kind: 'attack', dmg: 99 };
endTurn(p);
ok(p.phase === 'battle' && p.playerHp === 15 && !p.phoenixReady, 'phoenix revives once at 15');
p.playerHp = 4; p.hand = []; p.enemy.intent = { kind: 'attack', dmg: 99 };
endTurn(p);
ok(p.phase === 'lost', 'second lethal hit ends the run');

// Time Stop stuns: enemy does nothing that turn.
const t = newRun(9);
t.hand = ['time_stop']; t.energy = 3;
const tHp = t.playerHp;
playCard(t, 0);
ok(t.enemy.intent.kind === 'stunned', 'time stop stuns');
t.hand = [];
endTurn(t);
ok(t.playerHp === tHp, 'stunned enemy deals no damage');

// Boss round exists and winning it wins the run.
const b = newRun(11);
startRound(b, 12);
ok(b.enemy.boss && b.enemy.name === 'PYRE TYRANT', 'round 12 is the boss');
b.enemy.hp = 5; b.hand = ['ember_strike']; b.energy = 3;
playCard(b, 0);
ok(b.phase === 'won', 'killing the boss wins the run');

// Determinism: same seed, same opening hand.
ok(JSON.stringify(newRun(123).hand) === JSON.stringify(newRun(123).hand), 'seeded runs are deterministic');

console.log(`logic.test.mjs: ${passed} assertions passed`);
