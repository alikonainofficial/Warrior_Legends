# Warrior Legends: revamp plan

Repo: `alikonainofficial/Warrior_Legends` · Live: `https://alikonainofficial.github.io/Warrior_Legends/` · Storage id: `warrior`

This plan replaces the November 2026 `PLAN.md`. It comes with a starter kit: working rules, a solver, 18 proven rooms, prototype art and lighting, music data and tools. Build the game around the kit. Do not start those parts again from zero.

## 1. The game in one paragraph

A puzzle-adventure in three hand-made worlds. You are a warrior in a room you can see in full. Keys open doors. Fights have no luck in them: the number over a foe is exactly the health it will cost. Health and keys are both money, and every room asks where to spend them. Nothing moves until you do. Three worlds, 18 rooms, 3 bosses, original pixel art with real lighting, and music that rises with the danger.

### Decisions already made

| Topic | Decision |
|---|---|
| Genre | Turn-based puzzle-adventure with predictable fights. No real-time combat, no random runs. |
| Art | Detailed pixel art with modern lighting, drawn entirely in code. No image files in the game. |
| Audio | All music, ambience and effects synthesised with Web Audio. No audio files. |
| First release | 3 worlds, 6 rooms each, one boss per world. |
| Old rooms | Seven of the eight return, redesigned: Two Locks, One Key; Red Herring; The Vault; The Keeper; Fork in the Hall; Long Way Round; Toll Road. "The tour" is replaced by First Light. |
| Tech | Plain static site on GitHub Pages. See section 3. |

### Removed on purpose

- **Fog of war.** It hid the information the puzzle needs. Lighting now sets the mood; the whole room is always readable.
- **The timer and Deadline mode.** They punish the thinking this game asks for. Steps against par replaces them.
- **The five 2020 tile images** and the three unused `track_*.png` files.

## 2. What is wrong today (why each change matters)

| Finding, from playing the live build | Fixed by |
|---|---|
| All 8 rooms share one brick, one floor, one door, in one 16×12 box | Three worlds with their own tiles, light, shapes and rules |
| A perfect run of the whole game takes about 47 seconds (309 moves) | 18 rooms, 824 steps on the shortest routes, with much more planning between them |
| The warrior has nothing to fight | Nine foes, three bosses |
| Spending your only key wrongly leaves you stuck with no message | Unlimited undo, a "lost" notice, a rewind button, hints |
| Only short beeps, no music or ambience | Four adaptive tunes, three ambiences, a full effects set |
| On a 390 px phone the play area is about a third of the screen height and tiles are about 23 px | A portrait view with tiles of about 40 px, swipes and tap-to-travel |

## 3. Rules for the codebase

1. Static site. No bundler, npm, ES modules, CDN, web fonts or network requests beyond the repo's own files. Plain scripts, one global each, in the style of the existing files.
2. `js/arcade-shell.js` and `css/arcade-shell.css` are shared by seven repos. **Never edit them.** Override with more specific selectors in `css/game.css`, loaded *before* `css/arcade-shell.css`.
3. All text uses the shell's pixel stack: `"Pixelify Sans", "Silkscreen", "Courier New", monospace`. That includes overlay body lines and buttons, which the shell sets in a sans font. `Brick_Breaker/css/game.css` shows the override.
4. `js/rules.js` is the only place where game rules live. The page, the solver and the checker all call it. If a rule changes, change it there, add a test, and re-run both tools.
5. Everything must be original: no characters, tunes or logos from other games.
6. No new features beyond this plan. Section 13 lists what comes later.

### Shell facts to rely on

- Pass `width` and `height` to `Arcade.init`. The shell keeps them for pointer mapping, so the canvas cannot be resized afterwards.
- The shell owns `R` (restart), `P` and `Esc` (pause), and pauses by itself when the tab is hidden. `onRestart` must do nothing outside a room.
- While paused, `update` stops but `draw` keeps running.
- `Arcade.sfx.context()` returns the AudioContext. The shell's mute only affects its own sounds, so the game's audio must check `Arcade.sfx.isMuted()` itself.
- `fx.shake` is capped at 12 and `fx.hitstop` at 120 ms.
- `Arcade.store.best` keeps the higher value. Use `Arcade.store.set` for `best` here (see section 10).

## 4. The starter kit

| File | State | What to do with it |
|---|---|---|
| `js/rules.js` | Finished, tested | Use as is |
| `js/solver.js` | Finished, tested | Use as is, through a worker |
| `js/rooms.js` | 18 rooms, all proven | Use as is. Replaces the old file |
| `js/score.js` | Music data, bar lengths checked | Play it with a new `js/music.js` |
| `js/art.js` | Prototype: the Ember Knight and two spare hero designs, 9 foes, 3 bosses, 6 items | Extend: facings, attacks, cloaks |
| `js/scene.js` | Prototype: tiles, liquid, lighting, prices | Extend and speed up |
| `tools/check-rooms.js` | Finished. Replaces the old checker | Run after any room or rule change |
| `tools/test-rules.js` | 11 tests, all passing | Add a test for every rule bug found |
| `tools/design-room.js` | Places objects in a map you draw | Only if a room must change |
| `tools/preview.html` | Bare playable preview of every room | Compare against it; keep in the repo |
| `docs/look/*.png` | Reference pictures | The visual bar. The game must look at least this good |

### Files after the revamp

```
index.html            css/game.css   css/arcade-shell.css (unchanged)
js/arcade-shell.js (unchanged)
js/rules.js  js/solver.js  js/solver-worker.js  js/rooms.js  js/score.js
js/art.js  js/scene.js  js/music.js  js/sound.js  js/ui.js  js/game.js
tools/check-rooms.js  tools/test-rules.js  tools/design-room.js  tools/example-room.json  tools/preview.html
docs/look/*.png  README.md  PLAN.md
```

Delete `js/sprites.js` and the whole `images/` folder.

## 5. Rules of play

These are already implemented in `js/rules.js`. This section explains them.

- **Step.** Four directions, one tile. Each accepted step adds 1 to Steps. Refused steps cost nothing.
- **Health, Attack, Defence.** Every room starts from its world's fixed values, so replays stay fair.
- **Fight.** Walk into a foe to fight it. You strike first.
  `hits = ceil(foe health / (your attack − foe defence))`, `cost = (hits − 1) × max(0, foe attack − your defence)`.
- **Refused fights.** If the cost would reach your health, or your attack cannot get past its defence, the step is refused. **You can never die by surprise.** The only way to fail is to run out of options.
- **Keys.** Brass keys fit brass doors and moon keys fit moon doors. Each door uses one up.
- **Pickups.** Potion: +health (6, 8 or 10 by world). Whetstone: +1 attack. Shield shard: +1 defence.
- **Secret passage.** A wall with a hairline crack. You can walk through it.
- **Relic.** One per room, always off the shortest route.

### Worlds

| | 1. The Hollow Crypt | 2. The Drowned Deep | 3. The Ember Forge |
|---|---|---|---|
| New rule | Fights and moon doors | **Currents** carry you for one step. A **lever** reverses them all | **Crust** holds once, then turns to lava. A **bell** mends all of it, once |
| Start values (health, attack, defence) | 12, 2, 0 | 16, 3, 1 | 20, 4, 2 |
| Plain foe | Skeleton | Mire Crab | Ember Imp |
| Armoured foe | Bone Knight | Drowned Guard | Slag Golem |
| Special foe | Wraith: hits very hard, dies fast | Lantern Eye: 2 damage per step in its straight line of sight | Furnace Eye: the same, 3 damage |
| Boss | The Bone King: each ward broken lowers his attack | The Drowned Warden: wards lower his defence | The Forge Titan: wards lower both |
| Light | Violet dusk, warm torches | Teal dark, glowing fungi and lamps | Red dark, lit by lava |

The rise in start values is the reward for each boss: +4 health, +1 attack, +1 defence. Show it as gear taken from the boss, on the result screen and on the hero: gold trim on the armour after the King, a brighter sword core after the Warden.

### Rooms

"Luck" is the share of 400 random players who finish. It is the difficulty measure: high is gentle, low is hard.

| Room | Shortest | Par | With relic | Luck |
|---|---|---|---|---|
| 1.1 First Light | 11 | 12 | 19 | 100% |
| 1.2 Two Locks, One Key | 24 | 26 | 64 | 52.5% |
| 1.3 Red Herring | 76 | 84 | 88 | 30.3% |
| 1.4 The Vault | 64 | 70 | 100 | 17.8% |
| 1.5 The Keeper | 55 | 61 | 59 | 8.5% |
| 1.6 The Bone King | 78 | 86 | 82 | 5.8% |
| 2.1 Undertow | 30 | 33 | 34 | 60.0% |
| 2.2 Long Way Round | 31 | 34 | 48 | 52.8% |
| 2.3 Fork in the Hall | 35 | 39 | 41 | 35.8% |
| 2.4 The Sluice | 48 | 53 | 56 | 14.8% |
| 2.5 Lantern Row | 41 | 45 | 49 | 10.3% |
| 2.6 The Drowned Warden | 61 | 67 | 65 | 6.3% |
| 3.1 Thin Crust | 22 | 24 | 40 | 14.8% |
| 3.2 Crossfire | 30 | 33 | 36 | 13.5% |
| 3.3 Toll Road | 63 | 69 | 71 | 5.8% |
| 3.4 Long Burn | 48 | 53 | 52 | 1.8% |
| 3.5 The Bell | 55 | 61 | 61 | 0.3% |
| 3.6 The Forge Titan | 52 | 57 | 56 | 2.8% |

The checker fails if a room is unsolvable, a relic is unreachable or free, a boss can be skipped, a par is out of date, or a room is too large for the live check. Difficulty is measured by random play, not by people. If a person finds a room unfair, change it with `design-room.js` and say so in the commit.

## 6. How it should feel

The aim is "one more room", built on curiosity, skill and fair failure.

**Moving.** 130 ms per step with a slight ease. Holding a key walks on. One press is buffered. Refused steps give a 2 px nudge, a soft thud and a short reason near the hero ("Needs a moon key").

**Fights.** 300–700 ms, however many hits. Any key skips to the end. Order: hero lunges, white flash on the foe, 40–60 ms hit-stop, sparks, the foe hits back, a health number flies off the hero, the foe breaks apart in pieces of its own colours. The last blow is bigger than the rest. Bosses get up to 1.6 s with a health bar.

**Feedback follows success.** Doors, fights won, relics, wards and exits get the rich effects. Ordinary steps stay quiet: footstep, small dust, nothing more. Do not add effects to things the player did not achieve.

**Thinking help.**
- *Undo* (`Z` or `U`, and a button): unlimited, instant, no penalty. Steps count back too.
- *Lost notice:* when no route to the exit remains, the hero's lantern gutters, the music thins, and a small bar says "This path is lost." with `Rewind` and `Restart`. `Rewind` undoes to the last state that could still be won. Never block input.
- *Hint* (`H`, and a button): the first press marks the next thing to go for; the second draws the path to it. A clear with a hint cannot earn the par star.
- *Foe card:* hover, or long-press on a phone, shows name, health, attack, defence and the sum in words: "4 hits, takes 3 back three times: 9".
- *Walk preview:* hovering a tile shows the route and its cost.
- *Easy mode* in settings: start health × 1.5, rounded. Everything still counts. Describe it plainly; do not tease the player for using it.

**Stars per room**, earned in any order and on different tries:
1. Clear the room.
2. Finish in par steps or fewer, without a hint.
3. Leave with the relic.

**Reasons to come back.**
- *World map:* a hand-drawn path of 6 rooms per world. It shows stars earned, and one line of teasing for what is next.
- *Freedom:* clearing a room opens the next **two**. The boss opens after any 4 of the other 5 rooms. Beating it opens the next world.
- *Resume:* leaving mid-room keeps the exact position. The title offers "Continue: 2.4 The Sluice".
- *Journal:* foes met, and the 18 relics with a name and one line each (section 9). Empty slots show as dark shapes.
- *Cloaks:* cosmetic only. These recolour the cape. Crimson at the start, teal at 9 stars, violet at 27, gold at all 54, plus one for each boss: bone, sea, ember. "Old Guard" steel for players who had cleared all 8 rooms of the old version.

**Do not add:** daily streaks, countdown pressure, random rewards, fake near-misses, or nagging to return.

**First minute.** The title appears over a live, torch-lit room 1.1. One key press and you are in it. No tutorial screens. In 1.1, three short in-world prompts appear when needed: move, "Doors cost a key", "The number is what a fight will cost you". Par and stars are first shown on the result screen of 1.2.

## 7. Art direction

Match `docs/look/`. The prototype already sets the method; keep it.

- **Scale.** Tile = 32 art pixels. Room = 15×11 tiles = 480×352. Shown at 2× with smoothing off (960×704).
- **Sprites** are built from solid parts lit from the top left, cut to a 5-step colour ramp with light dithering, then outlined in near-black. The hero is 62×56, foes 40×44, bosses 96×96, items 24×24.
- **The hero is the Ember Knight:** blackened plate, a horned helm with burning eyes, layered pointed pauldrons, a torn crimson cape, and a greatsword with an ember core. He must look dangerous and stand tall. Keep the narrow waist, wide stance and sword held clear of the body; never let him drift back to a squat, big-headed shape. `ART.look` picks the design (`ember`, `shade`, `dawn`). Ship `ember` only unless the owner says otherwise.
- **Nothing hides behind him.** An item on the tile directly above him floats up over his helm; the prototype does this already.
- **Contrast order.** Hero and foes brightest, then items and doors, then floor, then wall tops. If a foe is hard to see in any room, add light to the foe, not to the room.
- **Shape as well as colour.** Brass and moon keys differ in shape. Prices use a word or icon as well as red.

Work to add to the prototype:

1. **Hero:** four facings (front, back, side, mirrored side), 4 walk frames each, idle breathing, lunge, hurt, victory with the relic raised. The sword leaves an ember trail when it swings, and his eyes and sword core glow in the light layer. The cape colour is already a parameter (`cape`). Gear changes after bosses 1 and 2.
2. **Foes:** a 4-frame idle (exists), an attack pose, a hurt flash, and pieces for the break-apart. They turn to face the hero when he is within 3 tiles.
3. **Bosses:** idle, attack, hurt, a reaction when a ward breaks, a longer defeat. Wards link to the boss with a faint line of light that snaps when broken.
4. **Doors** swing open over 200 ms and leave an open frame. **Exit** glows and pulls dust inward. **Ward, lever, bell** animate when used.
5. **Room dressing** per world, seeded so that a room always looks the same. Crypt: cobwebs, tombs set into walls, candle clusters. Deep: pipes, drips with ripples, hanging weed. Forge: chains, vents, cooling slag. Never put dressing where it could be read as an object.
6. **Signature view per world:** the area outside the walls is not plain black. Crypt: faint arches. Deep: dark water with slow light. Forge: distant furnaces.
7. **Light:** keep ambient + pools + multiply + faint bloom. Torches flicker gently.
8. **Particles:** dust, sparks, bubbles, embers, foe pieces. At most 200 at once.
9. **Screens:** title, map, journal and settings are drawn in the same style, not as plain web forms. Between rooms: a 350 ms circle wipe from the exit to the new start.

**Speed.** Prototype frames took about 2–6 ms in a headless browser without a graphics card. Before adding effects: redraw liquid at 12 fps into its own canvas, cache light that does not move, and bake static things once per room. Budget: 6 ms per frame on a laptop and 12 ms on a mid-range phone. If the average over 60 frames passes 14 ms, drop bloom and halve the particles automatically.

**Reduced motion:** no shake, no flicker, no wipe, slides instead of lunges. Flashes never repeat more than 3 times a second.

## 8. Audio direction

### Engine (`js/music.js`, `js/sound.js`)

- Own gains for music, ambience and effects, into one compressor, into the destination. Start on the first key or pointer press.
- Follow the shell's mute by checking `Arcade.sfx.isMuted()` in `draw`, with a 100 ms ramp.
- A look-ahead scheduler: a 25 ms timer schedules notes 120 ms ahead on `currentTime`. Never schedule from `requestAnimationFrame`.
- One reverb from a generated impulse: 2.2 s crypt, 1.6 s deep, 0.9 s forge.
- Fade music to 35% while paused and to silence when the tab is hidden.

### Music (`js/score.js` has the notes)

| Tune | Key, tempo | Instruments |
|---|---|---|
| Map | F major, 70 | Soft pad, plucked lead |
| Crypt | D minor, 76 | Low choir-like pad, bell lead, slow heartbeat drum |
| Deep | E minor, 84 | Watery pad with slow filter, glassy lead with echo |
| Forge | C minor, 104 | Buzzing bass, anvil hits, brass-like lead |
| Boss | The world's tune at its `bossBpm` | Every layer, plus toms on beats 1, 2.5 and 4 |

Layers join and leave over one bar, always in time:

| Layer | Plays when |
|---|---|
| Pad and bass | Always |
| Pulse (chord notes in eighths) | A foe is within 3 tiles, or the first foe has fallen |
| Drums | Health at or below a third, or a boss room |
| Lead | From the first key, fight or relic; rests every second loop so it does not tire the ear |

When the room is lost, only a filtered pad remains. On a clear, the tune resolves to its home chord with a rising flourish.

### Ambience

Crypt: low wind, distant drips, a rare chain. Deep: running water that is louder near currents, bubbles, a far-off groan. Forge: lava rumble, crackle, distant hammer. Randomise timing and pitch so that nothing loops obviously.

### Effects

Footsteps by floor (stone, wet stone, iron, crust), key, moon key, potion, whetstone, shield shard, relic, brass door, moon door, sword hit (3 variants), foe hit back, each foe type falling, boss hurt, ward break, lever, current sweep, crust crack, bell, refused, undo, lost, star (rising with each star), menu move and select. Vary pitch by ±4% so that repeats do not grate.

Settings has separate sliders for music, ambience and effects. Before calling audio finished, render each tune through `OfflineAudioContext` and confirm that the peak stays below 0.95 and no layer is silent. Then ask the owner to listen: taste cannot be tested by a script.

## 9. Words

**Premise**, shown once as three short lines over the title: "Three wardens were set to guard the last ember. They have forgotten why. Go and remind them."

Bosses speak one line on entry and one on defeat. Nothing else interrupts play.

| Boss | Entry | Defeat |
|---|---|---|
| The Bone King | "Kneel. Everyone does, in time." | "Then carry the crown. It is heavier than it looks." |
| The Drowned Warden | "The water keeps what I give it." | "Let it out. Let it all out." |
| The Forge Titan | "I held the fire so that you would never need to." | "Your turn, small one." |

| Room | Relic | Journal line |
|---|---|---|
| 1.1 | Burnt Match | Someone lit the first torch and never came back for it. |
| 1.2 | Spare Key Ring | Empty. It had two keys on it once. |
| 1.3 | Painted Fish | It points the wrong way on purpose. |
| 1.4 | Vault Ledger | Every page says the same thing: "Still here." |
| 1.5 | Keeper's Whistle | It makes no sound. The bones still turn to look. |
| 1.6 | Milk Tooth | Even kings were small. |
| 2.1 | Paper Boat | Dry, somehow. |
| 2.2 | Worn Map | The short way is crossed out in red. |
| 2.3 | Bent Fork | A joke by the masons, eight hundred years old. |
| 2.4 | Valve Handle | It fits nothing down here. Not any more. |
| 2.5 | Blue Lens | Look through it and the eyes look away. |
| 2.6 | Warden's Locket | Two faces. Both of them smiling. |
| 3.1 | Glass Footprint | Someone ran, and very nearly made it. |
| 3.2 | Cracked Mirror | The furnace eyes hate it. |
| 3.3 | Toll Coin | Paid once. Never collected. |
| 3.4 | Candle Stub | It has burned for longer than the forge has. |
| 3.5 | Bell Clapper | So that is why the other bell is silent. |
| 3.6 | The Last Ember | Warm. Not hot. Waiting. |

Interface text is short and plain, in sentence case, for example "Needs a brass key", "It would kill you: costs 9, you have 6".

## 10. Screens, controls and saved data

**Layout.** The game overrides the shell's 960 px limit: `.arcade-stage` grows to fit the window while the room keeps its 15:11 shape, up to 1440 px wide. The page background takes the world's dark colour. Hide the shell's HUD strip and draw the game's own. The HUD (health, attack, defence, keys, steps and par) is a strip above the canvas and the buttons (undo, hint, restart, map) a strip below it, on every screen size. Do not lay either over the room: prices and bosses reach into the top row. The whole layout must fit a 1280×800 window without scrolling.

**Phones.** If the window is portrait and the pointer is coarse, start with a 9×11 tile view (576×704). Its height shows the whole room; it scrolls sideways only, eased, following the hero. A "whole room" button, held down, zooms out. If the orientation changes, save and reload: resume makes this seamless. Buttons are at least 44 px.

**Input.**

| Action | Keyboard | Mouse and touch |
|---|---|---|
| Move | Arrows, WASD | Swipe, hold to keep walking; optional d-pad in settings |
| Travel | | Tap a tile. The hero walks there only if the way is free of anything that costs or changes something. Tapping a foe, door or item walks beside it; a second tap commits |
| Undo, hint, restart, map | `Z` or `U`, `H`, `R`, `M` | Buttons |
| Pause | `P`, `Esc` | Button |

All menus work by keyboard alone, with visible focus. Room ids in code are `w1-1` to `w3-6`; players see 1.1 to 3.6. Announce results and refusals in an `aria-live` region.

**Saved data** through `Arcade.store`:

| Key | Value |
|---|---|
| `arcade.warrior.save2` | `{ v: 2, rooms: { "w1-1": { best, stars: [true, false, true], hinted } }, foes: [], cloak, settings: { music, ambience, effects, easy, shake, dpad } }` |
| `arcade.warrior.run` | `{ room, dirs }`: the steps so far as a string of `UDLR`. Replaying it through `RULES.step` restores the position and the undo history |
| `arcade.warrior.best` | Rooms cleared, 0–18, written with `store.set` |
| `arcade.warrior.plays` | Rooms cleared, counted every time |

Leave the old `arcade.warrior.progress` in place. If all 8 old rooms were cleared, unlock the "Old Guard" cloak. The new game starts from room 1.1 for everyone. Damaged or missing data must never stop the game from loading.

**Sharing.** The result screen has a Copy button:

```
⚔️ Warrior Legends · 2.4 The Sluice · ★★☆ · 51 steps (par 53)
⚔️ Warrior Legends · 3 worlds cleared · 47/54 ★
```

## 11. Code structure

- **`game.js`** owns the state machine (title, map, room, result, journal, settings) and the loop. A step is: call `RULES.step`; if refused, show why; otherwise push the old state to history and play the returned `events` in order as animations. The logical state changes at once. Animation only shows it.
- **`scene.js`** draws a state plus the current animations. It never decides rules.
- **`ui.js`** owns DOM: HUD, buttons, menus, prompts.
- **`solver-worker.js`** loads `rules.js`, `solver.js` and `rooms.js` with `importScripts`. Messages: `{ id, room, dirs, easy, relic }`; replies `{ id, solvable, path }`. After every step that changes `mask` or `flip`, ask whether the room is still winnable. Ignore replies with an old `id`. If a worker cannot start (for example from `file://`), run the solver on the page after the animation ends.
- The worker is needed: measured checks took up to about 240 ms in Crossfire.
- Easy mode passes a changed `hero` to `RULES.parse`, for the page and the solver alike.
- Keep `window.WarriorLegends.debug()` and add `goto(room)` and `play(dirs)` for testing.

## 12. Build order

Work on branch `revamp`. One commit per step, message `Step N: …`. After each step, run both tools, play the changed part in a real browser at 1280×800 and 390×844, and check the console for errors.

**Step 1: Foundations.** Add the kit. New `index.html` and `css/game.css`. Load room 1.1, move with instant steps, undo, restart, exit to the next room. Delete the old files.
*Done when:* all 18 rooms can be finished by sending the solver's path through `play()`.

**Step 2: Movement and camera.** Tweened steps, buffering, currents as one smooth sweep, portrait view with sideways scroll, swipe, tap-to-travel, resume.
*Done when:* a reload in mid-room restores the exact state and undo history, and held keys never skip or repeat a step.

**Step 3: Art, part one.** Speed work first. Then hero facings, walk and lunge, doors, items, exit, room dressing, the space outside the walls.
*Done when:* each world matches or beats its picture in `docs/look/`, inside the frame budget.

**Step 4: Fights and foes.** Fight sequence, prices, foe cards, break-apart, gaze and refusals.
*Done when:* health shown after every fight equals the price shown before it, in all rooms.

**Step 5: Thinking help.** Worker, lost notice, rewind, hints, walk preview, easy mode.
*Done when:* opening the lower door first in room 1.2 reports the room lost and `Rewind` returns to before that door; following hints from the start clears all 18 rooms; and no check causes a visible stutter.

**Step 6: Progress.** Title, map, unlocking, stars, result screen, journal, cloaks, settings, sharing, save data and the old-player cloak.
*Done when:* a fresh player reaches world 2 with one room skipped, and corrupted save data still loads the title.

**Step 7: Sound.** Effects, ambience, adaptive music, mixing, sliders.
*Done when:* the offline render checks pass, mute silences everything, and layers change only on bar lines.

**Step 8: Bosses.** Wards and links, boss poses, lines of speech, boss music, health bar, defeat, gear reward.
*Done when:* the price over each boss updates the moment a ward breaks, and no boss hides the hero, a price or an item.

**Step 9: Polish and ship.** First-minute prompts, wipes, reduced motion, keyboard-only pass, phone pass, README rewrite (rules, controls, tools, saved data), new page title and description.
*Done when:* the full checklist below passes.

### Final checklist

- [ ] `node tools/test-rules.js` and `node tools/check-rooms.js` both exit 0
- [ ] All 18 rooms finished in a browser, with and without the relic
- [ ] `arcade-shell.js` and `arcade-shell.css` are byte-for-byte unchanged
- [ ] No image or audio files are loaded, and no request leaves the site
- [ ] No console errors on desktop or phone size
- [ ] Every price is readable in every room, including against lava
- [ ] Undo works from any point, including after levers, bells and broken crust
- [ ] Mute, sliders, pause and tab switching all behave
- [ ] Playable by keyboard alone, by mouse alone and by touch alone
- [ ] Frame budget met in rooms 3.5 and 3.6
- [ ] The overlay text uses the pixel stack everywhere
- [ ] The old-version save does not break the new game

## 13. Later, not now

- **Daily dungeon:** one room a day, the same for everyone, made by `design-room.js`'s method from a pool of hand-drawn maps and always solver-proven. No streaks.
- **Worlds 4–6:** overgrown ruins, ice cavern, sorcerer's tower. Each needs one new rule.
- **Room editor** with shareable codes.
- **Portfolio card:** replace the screenshot `warriordungeon.png` and the line of text in the portfolio repo once this ships.

## 14. Why this design: the research behind it

| Finding | What it led to |
|---|---|
| *Tower of the Sorcerer* (1996) built a lasting genre on single-use keys and fights without luck. [Glitchwave](https://glitchwave.com/games/genre/magic-tower/), [Thinky Games](https://thinkygames.com/games/tower-of-the-sorcerer/) | Health and keys as two currencies |
| Its best-known pain is the unwinnable save. [TV Tropes](https://www.tvtropes.org/pmwiki/pmwiki.php/VideoGame/TowerOfTheSorcerer) | Lost notice, rewind, unlimited undo |
| In a 1,699-person experiment, curiosity was the only predictor of play time. Feedback tied to success helped; bigger feedback alone did not. [Kao et al. 2024](https://sciety.org/articles/activity/10.31234/osf.io/f83dp) | Secrets, journal and map teasers; rich effects only for achievements |
| Feeling capable, free and connected each predicted enjoyment and future play. [Ryan, Rigby and Przybylski 2006](https://www.rochester.edu/warner/lida/wp-content/uploads/2022/11/02bfe513dd59366750000000.pdf) | Two rooms open at once, stars in any order, shareable results |
| Added scenery raised visual appeal but not immersion, and levelled off. One small study. [Meiners et al. 2025](https://publikationen.bibliothek.kit.edu/1000180225/158028424) | Rich but not cluttered rooms; rules and rooms before decoration |
| *Dead Cells* gives each area its own palette and keeps threats the brightest thing on screen. [Game Developer](https://gamedeveloper.com/production/art-design-deep-dive-giving-back-colors-to-cryptic-worlds-in-i-dead-cells-i-) | World palettes and the contrast order |
| *Into the Breach* shows every enemy action in advance. [GameSpot](https://gamespot.com/reviews/into-the-breach-review-a-mechanized-masterpiece/1900-6416865/) | Prices over foes, tinted gaze lines |
| *Hades* was built so that every run counts. [GameDaily](https://www.gamedaily.biz/?p=588) | Stars, relics and journal entries kept whatever happens next |
| *Celeste*'s optional assist mode was received very positively. [Vice](https://www.vice.com/en/article/celeste-assist-mode-change-and-accessibility) | Easy mode, described without judgement |
| Players see daily-style rewards as motivating, but also as a chore or a source of fear of missing out. [Frommel and Mandryk](https://research-portal.uu.nl/en/publications/daily-quests-or-daily-pests-the-benefits-and-pitfalls-of-engageme/) | No streaks or timed rewards |
| Adding and removing layers changes the music's intensity without breaking its flow. [Wikipedia: Adaptive music](https://en.wikipedia.org/wiki/Adaptive_music) | The four-layer score |
