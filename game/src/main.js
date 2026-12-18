// EMBER DECK browser UI. All rules live in logic.js (shared with the Node
// simulator); this file only renders state, animates the events logic returns,
// and routes clicks/keys back into logic calls.
import { CARDS, CONFIG, newRun, playCard, endTurn, chooseDraft, startRound } from './logic.js';
import { sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');

// Fit the fixed 1280x720 stage into any window, letterboxed.
function fitStage() {
  const s = Math.min(innerWidth / 1280, innerHeight / 720);
  stage.style.transform = `translate(-50%,-50%) scale(${s})`;
}
addEventListener('resize', fitStage); fitStage();

// Ambient rising embers (skipped in screenshot scenes for determinism).
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (!shot) {
  for (let i = 0; i < 26; i++) {
    const e = document.createElement('div');
    e.className = 'ember';
    const size = 3 + Math.random() * 6;
    e.style.cssText = `left:${Math.random() * 1280}px;bottom:-10px;width:${size}px;height:${size}px;` +
      `animation-duration:${5 + Math.random() * 7}s;animation-delay:${-Math.random() * 9}s`;
    stage.appendChild(e);
  }
}

let state = null;
let totalBurned = 0;   // across the whole run, for the win/lose stat chips
let busy = false;      // true while an animation sequence is playing

function cardEl(id, extra = '') {
  const c = CARDS[id];
  const el = document.createElement('div');
  el.className = `card ${c.type} ${extra}`;
  el.innerHTML =
    `<div class="cost">${c.cost}</div><div class="icon">${c.icon}</div>` +
    `<div class="cname">${c.name}</div><div class="ctext">${c.text}</div>` +
    `<div class="ctype">${c.type.toUpperCase()}</div>`;
  return el;
}

function show(screenId) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === screenId));
}

function intentHtml(e) {
  const i = e.intent;
  if (i.kind === 'attack') return [`⚔️ ${i.dmg}`, e.charged ? 'CHARGED ATTACK!' : 'WILL ATTACK', i.dmg >= 14];
  if (i.kind === 'charge') return ['🔋 CHARGE', 'NEXT HIT ×1.6', false];
  if (i.kind === 'shield') return ['🛡️ SHIELD', 'GAINS SHIELD', false];
  if (i.kind === 'summon') return ['👥 SUMMON', '+1 MINION (+2 ATK)', false];
  return ['⏳ STUNNED', 'SKIPS ITS TURN', false];
}

function renderBattle() {
  const e = state.enemy;
  $('round-label').textContent = e.boss ? '⚠️ FINAL ROUND 12 / 12' : `ROUND ${state.round} / 12`;
  $('pips').innerHTML = Array.from({ length: 12 }, (_, i) =>
    `<div class="pip ${i + 1 < state.round ? 'done' : i + 1 === state.round ? 'now' : ''} ${i === 11 ? 'boss' : ''}">${i + 1}</div>`).join('');
  // The enemy's face-down hand: its next moves are telegraphed, its cards are not.
  $('enemy-hand').innerHTML = Array.from({ length: 3 }, (_, i) =>
    `<div class="card back" style="transform:rotate(${(i - 1) * 9}deg) translateY(${Math.abs(i - 1) * 6}px)"><div class="back-mark">🔥</div></div>`).join('');
  const ring = $('enemy-ring');
  ring.textContent = e.icon;
  ring.className = 'enemy-ring' + (e.boss ? ' boss' : '');
  $('enemy-name').textContent = (e.boss ? '👑 ' : '') + e.name;
  $('enemy-hpfill').style.width = `${Math.max(0, 100 * e.hp / e.maxHp)}%`;
  $('enemy-hptext').textContent = `♥ ${Math.max(0, e.hp)} / ${e.maxHp}`;
  const eb = [];
  if (e.shield > 0) eb.push(`<span class="badge">🛡️ Shield ${e.shield}</span>`);
  if (e.minions > 0) eb.push(`<span class="badge">👥 Minions ${e.minions} (+${e.minions * 2} ATK)</span>`);
  if (e.charged) eb.push('<span class="badge">🔋 CHARGED</span>');
  $('enemy-badges').innerHTML = eb.join('');
  const [big, sub, danger] = intentHtml(e);
  const intent = $('intent');
  intent.className = 'intent' + (danger ? ' danger' : '');
  intent.innerHTML = `<div class="intent-big">${big}</div><div class="intent-sub">INTENT · ${sub}</div>`;

  $('player-hpfill').style.width = `${Math.max(0, 100 * state.playerHp / state.playerMaxHp)}%`;
  $('player-hptext').textContent = `♥ ${state.playerHp} / ${state.playerMaxHp}`;
  $('energy-row').innerHTML = '⚡ ENERGY ' + Array.from({ length: Math.max(3, state.energy) }, (_, i) =>
    `<div class="orb ${i < state.energy ? '' : 'spent'}">${i < state.energy ? '●' : ''}</div>`).join('') +
    `<span>${state.energy}</span>`;
  const pb = [];
  if (state.block > 0) pb.push(`<span class="badge">🛡️ Block ${state.block}</span>`);
  if (state.thorns > 0) pb.push(`<span class="badge">🌵 Thorns ${state.thorns}</span>`);
  if (state.riposte > 0) pb.push(`<span class="badge">⚔️ Next atk +${state.riposte}</span>`);
  if (state.phoenixReady) pb.push('<span class="badge">🐦‍🔥 Revive ready</span>');
  $('player-badges').innerHTML = pb.join('');
  $('draw-num').textContent = state.drawPile.length;
  $('burn-num').textContent = state.burnedPile.length;

  const hand = $('hand');
  hand.innerHTML = '';
  state.hand.forEach((id, i) => {
    const el = cardEl(id, CARDS[id].cost > state.energy ? 'unaffordable' : '');
    const tilt = (i - (state.hand.length - 1) / 2) * 3.2;
    el.style.transform = `rotate(${tilt}deg) translateY(${Math.abs(i - (state.hand.length - 1) / 2) * 4}px)`;
    el.title = `Press ${i + 1} to play`;
    el.addEventListener('click', () => playFromHand(i, el));
    hand.appendChild(el);
  });
  $('status').textContent = `Round ${state.round}, enemy ${e.name} ${e.hp} HP, you ${state.playerHp} HP, energy ${state.energy}`;
}

function floater(text, x, y, cls = '') {
  const f = document.createElement('div');
  f.className = 'floater ' + cls;
  f.textContent = text;
  f.style.left = `${x}px`; f.style.top = `${y}px`;
  stage.appendChild(f);
  f.animate([
    { transform: 'translateY(0) scale(1)', opacity: 1 },
    { transform: 'translateY(-86px) scale(1.18)', opacity: 0 },
  ], { duration: shot ? 60000 : 950, easing: 'ease-out' }).onfinish = () => f.remove();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, shot ? 0 : ms));

// Animate the events a logic call produced, then land on the right screen.
async function present(events) {
  for (const ev of events) {
    if (ev.type === 'damage' || ev.type === 'thornsDamage') {
      floater(`-${ev.dealt}`, 560 + Math.random() * 120, 210);
      $('enemy-ring').animate(
        [{ transform: 'translateX(0)' }, { transform: 'translateX(-13px)' },
         { transform: 'translateX(11px)' }, { transform: 'translateX(0)' }],
        { duration: 260 });
      sfx.hit();
      await sleep(300);
    } else if (ev.type === 'playerDamage') {
      floater(ev.through > 0 ? `-${ev.through} ♥` : 'BLOCKED!', 1010, 430, 'hurt');
      if (ev.through > 0) sfx.hurt(); else sfx.block();
      await sleep(360);
    } else if (ev.type === 'heal' && ev.amount > 0) {
      floater(`+${ev.amount} ♥`, 1010, 430, 'heal'); sfx.heal(); await sleep(240);
    } else if (ev.type === 'block') {
      floater(`🛡️ ${ev.amount}`, 1010, 470, 'block'); sfx.block(); await sleep(200);
    } else if (ev.type === 'revived') {
      floater('🐦‍🔥 REVIVED!', 560, 300, 'heal'); sfx.heal(); await sleep(500);
    }
  }
  route();
}

function route() {
  if (state.phase === 'battle') { show('scr-battle'); renderBattle(); }
  else if (state.phase === 'draft') {
    $('draft-title').textContent = `🏆 ROUND ${state.round} CLEARED!`;
    $('draft-sub').textContent =
      `+${CONFIG.healAfterRound} HP healed · ashes return to your deck · choose 1 card to keep forever`;
    const row = $('draft-row');
    row.innerHTML = '';
    state.draftChoices.forEach((id, i) => {
      const el = cardEl(id);
      el.addEventListener('click', async () => {
        if (busy) return; busy = true;
        sfx.draft();
        chooseDraft(state, i);
        route(); busy = false;
      });
      row.appendChild(el);
    });
    show('scr-draft');
  } else if (state.phase === 'won') {
    $('win-stats').innerHTML =
      `<span class="chip">ROUNDS <b>12/12</b></span><span class="chip">HP LEFT <b>${state.playerHp}</b></span>` +
      `<span class="chip">DECK <b>${state.deck.length} cards</b></span><span class="chip">CARDS BURNED <b>${totalBurned}</b></span>`;
    sfx.win(); show('scr-won');
  } else if (state.phase === 'lost') {
    $('lost-sub').textContent =
      `You fell in round ${state.round} to the ${state.enemy.name}. A greedy bot wins 53% of runs — rematch?`;
    $('lost-stats').innerHTML =
      `<span class="chip">ROUND REACHED <b>${state.round}/12</b></span>` +
      `<span class="chip">DECK <b>${state.deck.length} cards</b></span><span class="chip">CARDS BURNED <b>${totalBurned}</b></span>`;
    sfx.lose(); show('scr-lost');
  }
}

async function playFromHand(index, el) {
  if (busy || !state || state.phase !== 'battle') return;
  const id = state.hand[index];
  if (!id || CARDS[id].cost > state.energy) return;
  busy = true;
  sfx.play();
  // The played card flies at the enemy and burns away.
  if (el && !shot) {
    const clone = el.cloneNode(true);
    const r = el.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    const scale = sr.width / 1280;
    clone.style.cssText = `position:absolute;left:${(r.left - sr.left) / scale}px;top:${(r.top - sr.top) / scale}px;z-index:30;pointer-events:none`;
    stage.appendChild(clone);
    el.style.visibility = 'hidden';
    await clone.animate([
      { transform: 'translate(0,0) rotate(0deg) scale(1)', opacity: 1, filter: 'brightness(1)' },
      { transform: 'translate(-60px,-330px) rotate(14deg) scale(.55)', opacity: 0, filter: 'brightness(2.4) sepia(1)' },
    ], { duration: 430, easing: 'ease-in' }).finished.catch(() => {});
    clone.remove();
  }
  totalBurned++;
  const events = playCard(state, index);
  if (state.phase === 'battle') renderBattle();
  await present(events);
  busy = false;
}

async function endTurnClicked() {
  if (busy || !state || state.phase !== 'battle') return;
  busy = true;
  const events = endTurn(state);
  if (state.phase === 'battle') renderBattle();
  await present(events);
  busy = false;
}

function startRun(seed) {
  state = newRun(seed ?? (Date.now() % 2147483647));
  totalBurned = 0;
  route();
}

// Title fan: five readable cards advertising the card pool.
['inferno', 'ember_strike', 'phoenix', 'iron_wall', 'time_stop'].forEach((id, i) => {
  const el = cardEl(id);
  el.style.transform = `rotate(${(i - 2) * 7}deg) translateY(${Math.abs(i - 2) * 13}px)`;
  $('title-fan').appendChild(el);
});

$('start-btn').addEventListener('click', () => startRun());
$('again-btn').addEventListener('click', () => startRun());
$('retry-btn').addEventListener('click', () => startRun());
$('end-turn').addEventListener('click', endTurnClicked);
$('mute-btn').addEventListener('click', () => { $('mute-btn').textContent = sfx.toggleMute() ? '🔇 M' : '🔊 M'; });
$('help-btn').addEventListener('click', () => $('help-box').classList.add('on'));
$('help-close').addEventListener('click', () => $('help-box').classList.remove('on'));

addEventListener('keydown', (ev) => {
  if (ev.key === 'm' || ev.key === 'M') $('mute-btn').click();
  else if (ev.key === 'h' || ev.key === 'H') $('help-box').classList.toggle('on');
  else if (ev.key === ' ' || ev.key === 'Enter') {
    ev.preventDefault();
    if (state && state.phase === 'battle') endTurnClicked();
    else if (!state) startRun();
  } else if (/^[1-9]$/.test(ev.key) && state && state.phase === 'battle') {
    const i = Number(ev.key) - 1;
    playFromHand(i, $('hand').children[i]);
  }
});

// ------------------------------------------------------- screenshot scenes ---
// ?shot=cover|battle|draft|win|lose builds a fixed, readable tableau so the
// store screenshots show the real game at its most legible moment.
if (shot === 'cover') {
  show('scr-title');
} else if (shot === 'battle' || shot === 'draft' || shot === 'win' || shot === 'lose') {
  state = newRun(20261218);
  if (shot === 'battle') {
    startRound(state, 7); // Frost Revenant
    state.enemy.hp = 31; state.enemy.shield = 6; state.enemy.minions = 1;
    state.enemy.intent = { kind: 'attack', dmg: 13 };
    state.playerHp = 34; state.energy = 3; state.block = 0;
    state.hand = ['ember_strike', 'iron_wall', 'twin_sparks', 'insight', 'executioner'];
    state.drawPile = state.drawPile.slice(0, 4);
    state.burnedPile = ['ember_strike', 'stone_skin', 'surge', 'bloodfang', 'ember_strike', 'twin_sparks'];
    totalBurned = 23;
    show('scr-battle'); renderBattle();
    floater('-11', 600, 52); // a damage number mid-flight sells the hit
  } else if (shot === 'draft') {
    startRound(state, 6);
    state.playerHp = 39;
    state.phase = 'draft';
    state.draftChoices = ['inferno', 'thorn_armor', 'echo'];
    route();
  } else if (shot === 'win') {
    state.round = 12; state.playerHp = 17; state.phase = 'won';
    state.deck = [...state.deck, ...Array(11).fill('ember_strike')];
    totalBurned = 61;
    route();
  } else {
    startRound(state, 9);
    state.playerHp = 0; state.phase = 'lost'; totalBurned = 44;
    route();
  }
} else {
  show('scr-title');
}
