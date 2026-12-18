# EMBER DECK — 18 cards, 12 rounds, every card burns, 53% bot win rate over 10,000 simulated runs

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/t8pgfjkrvb-pixel/makefun-card-game-20261218/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/t8pgfjkrvb-pixel/makefun-card-game-20261218/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

A 3-minute mini roguelike deckbuilder. **Every card you play burns** — it is gone for the
rest of the fight. Unplayed cards discard and cycle back, so the whole game is one
question: *spend this card now, or keep it for the turn that kills you?* The enemy's
intent is always face-up, so you lose by misjudging, never by dice.

![Cover](screenshots/1-cover.jpg)
![Battle](screenshots/2-battle.jpg)
![Draft](screenshots/3-draft.jpg)
![Victory](screenshots/4-win.jpg)

## How to play

| Rule | Detail |
|---|---|
| Run | 12 rounds; round 12 is the boss, the **PYRE TYRANT** |
| Turn | 3 energy, draw 5 cards. Click a card (or keys `1`–`7`) to play it; `Space` ends the turn |
| Burning | A played card goes to the burned pile and never returns this fight. Unplayed cards discard and reshuffle |
| Enemy intent | Always face-up: ⚔️ attack (exact damage), 🔋 charge (next hit ×1.6), 🛡️ shield, 👥 summon a minion (+2 attack each, max 3) |
| Block | Absorbs this turn's attack only, then expires |
| Draft | Win a round: heal 8 HP, the ashes return to your deck, and you draft **1 of 3** cards to keep for the rest of the run |
| Lose | HP hits 0 (unless a Phoenix revive is ready). The lose screen shows the round you reached |
| Extras | `M` mutes the synthesized sound effects, `H` opens help. No network, no assets, works offline |

Starting deck (12 cards): 4× Ember Strike, 2× Twin Sparks, 3× Stone Skin, 1× Bloodfang,
1× Insight, 1× Surge. Player HP 48.

## The 18 cards

| Card | Type | Cost | Effect |
|---|---|---:|---|
| 🔥 Ember Strike | attack | 1 | Deal 7 damage |
| ⚡ Twin Sparks | attack | 1 | Deal 4 damage twice |
| 🗡️ Piercing Lance | attack | 2 | Deal 11, ignores shield |
| 🩸 Bloodfang | attack | 1 | Deal 5, heal 3 |
| 🌫️ Ashfall | attack | 2 | Deal 5 +1 per 3 burned cards (max +7) |
| 🪓 Executioner | attack | 2 | Deal 8, or 15 if the enemy is below half HP |
| 🏹 Shatter | attack | 1 | Deal 5, destroy enemy shield |
| 🪨 Stone Skin | defense | 1 | Gain 8 block |
| 🛡️ Iron Wall | defense | 2 | Gain 15 block |
| 🌵 Thorn Armor | defense | 1 | Gain 5 block, +4 thorns (reflects every attack this fight) |
| ⚔️ Riposte | defense | 1 | Gain 6 block, next attack +5 |
| 👁️ Insight | function | 0 | Draw 2 cards |
| 🔋 Surge | function | 0 | Gain 2 energy |
| 🪞 Echo | function | 1 | Return a random burned card to your hand, un-burned |
| ♨️ Kindle | function | 0 | Burn a random hand card, deal 9 |
| 🌋 INFERNO | rare | 3 | Deal 24 damage |
| ⏳ Time Stop | rare | 2 | Enemy skips its turn, draw 2 |
| 🐦‍🔥 Phoenix | rare | 2 | Heal 10, revive once at 15 HP |

Draft slots each have a 14% chance to offer a rare (gold) card instead of a common.

## The 12 rounds

| Round | Enemy | HP | Attack |
|---:|---|---:|---:|
| 1 | 👺 Ember Imp | 18 | 4 |
| 2 | 🦇 Cave Bat | 23 | 5 |
| 3 | 💀 Bone Archer | 29 | 5 |
| 4 | 🗿 Mud Golem | 34 | 6 |
| 5 | 🧙 Thorn Witch | 39 | 7 |
| 6 | 🐗 Iron Boar | 44 | 8 |
| 7 | 👻 Frost Revenant | 49 | 9 |
| 8 | 🐺 Magma Hound | 55 | 10 |
| 9 | 🕷️ Venom Queen | 60 | 10 |
| 10 | 🦂 Scorpion Lord | 65 | 11 |
| 11 | 🐉 Night Dragon | 70 | 12 |
| 12 | 👹 **PYRE TYRANT** (boss) | 95 | 14 |

Enemy HP = `13 + 5.2 × round` (boss ×1.26), attack = `3 + 0.82 × round` (boss ×1.1),
before minions and charging.

## Balance derivation (measured, not guessed)

The rules live in one pure module, `game/src/logic.js`, with no DOM access. The browser
UI and the balance simulator run **the same code**, so the numbers below are measured on
the shipped game:

- **Method:** `tests/sim.mjs` plays full 12-round runs with a greedy bot. Each turn it
  scores every playable card (damage capped at enemy HP with a lethal bonus, block valued
  against the telegraphed incoming damage, heal/draw/energy at fixed exchange rates,
  minus an energy opportunity cost) and plays the best card until nothing scores above
  the save-it threshold; drafts take the highest-rated card.
- **Runs:** 10,000 seeded runs (`node tests/sim.mjs 10000`, seeds 1000–10999).
- **Result:** **5,275 wins = 52.8% win rate** (rounded to 53% in the title), average
  round reached **10.9 / 12**, average HP left on a win **17.6 / 48**.
- **Deaths by round:** r5: 197 · r6: 273 · r7: 354 · r8: 374 · r9: 572 · r10: 629 ·
  r11: 582 · r12 (boss): 1,609. The boss is the wall, the mid-game is the tax.
- Tuning history: the first build measured 37.1% (boss HP ×1.42, attack ×1.22, heal 6).
  Softening the boss to ×1.26 / ×1.1 and healing 8 HP per round landed at 52.8% — hard
  enough that a win means something, soft enough that "one more run" is rational. A human
  who plans around the face-up intent should beat the greedy bot.

## Run it

```bash
node serve.ts            # serves game/ at http://localhost:8080
node tests/logic.test.mjs  # 32 logic assertions
node tests/sim.mjs 10000   # reproduce the balance numbers above
```

Screenshot scenes are deterministic: `game/index.html?shot=cover|battle|draft|win|lose`.

## Layout

- `game/index.html` — stage, screens and all CSS (cards are pure CSS + emoji)
- `game/src/logic.js` — the whole game as pure functions: cards, enemies, intents,
  burning, drafts, boss, revive. Shared by browser and simulator
- `game/src/main.js` — rendering, card-flight/burn animation, damage floaters, input
- `game/src/audio.js` — WebAudio-synthesized sound effects, no audio files
- `tests/sim.mjs` — greedy-bot balance simulator · `tests/logic.test.mjs` — assertions
- `main.ts` / `vendor/makefun-game.ts` — make.fun entry packaging (dossier builder)

MIT licensed. No network requests, no external assets, no tracking.
