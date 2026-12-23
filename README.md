# Warrior Legends

A turn-based puzzle-adventure in three hand-made worlds. Keys open doors. Fights have no luck in them: the number over a
foe is exactly the health it will cost. Health and keys are both money, and every room asks where to spend them.
Nothing moves until you do.

Play: https://alikonainofficial.github.io/Warrior_Legends/

18 rooms, 3 bosses, 18 relics. All pictures, music and sounds are made in code: there are no image or audio files, no
libraries and no build step. To run it, open `index.html`.

## How to play

| Action | Keyboard | Mouse and touch |
|---|---|---|
| Move | Arrow keys or WASD; hold to keep walking | Swipe, and hold to keep walking. Direction buttons are in Settings on touch screens |
| Travel | | Click or tap a tile. He walks there only if the way costs and changes nothing. Tapping a door, foe or item walks up to it; a second tap commits |
| Undo | `Z` or `U` | Undo |
| Hint | `H` | Hint. The first marks the next thing to go for, the second draws the way |
| Restart, map | `R`, `M` | Restart, Map |
| Pause | `P` or `Esc` | Pause |
| What a foe costs, in words | | Hover, or press and hold |

Menus work with the arrow keys, `Tab`, `Enter` and `Esc`.

## Rules

- **Fights.** Walk into a foe to fight it. You strike first.
  `hits = ceil(foe health / (your attack - foe defence))` and `cost = (hits - 1) x max(0, foe attack - your defence)`.
  A heart beside the number is health you will lose, a skull means it would kill you, and a shield means you can't hurt it yet.
- **You can never die by surprise.** A step that would kill you is refused, and a refused step costs nothing.
- **Keys.** Brass keys fit brass doors, moon keys fit moon doors, and each door uses one up.
- **Pickups.** Potion: health. Whetstone: +1 attack. Shield shard: +1 defence.
- **Bosses.** Each ward you break makes its boss weaker.
- **The Drowned Deep.** Currents carry you for one step. A lever turns them all around. Lantern Eyes hurt you in straight lines.
- **The Ember Forge.** Crust holds once, then turns to lava. A bell mends all of it, once.
- **Secrets.** Look for a hairline crack in a wall.

If a room can no longer be won, the game says so and offers to rewind to the last moment it could. Undo is unlimited.

**Stars:** one for clearing a room, one for par steps or fewer without a hint, one for leaving with the relic. They can be
earned on different tries. Clearing a room opens the next two; any four of a world's first five rooms open its boss; the
boss opens the next world. Stars and bosses also unlock cloaks, which are only for looks.

**Easy mode** in Settings starts each room with half as much health again. Everything still counts.

## Files

```
index.html
css/game.css            the game's look; loaded before the shell's
css/arcade-shell.css    shared by all the arcade games: do not edit here
js/arcade-shell.js      the same
js/rules.js             every rule of play, as pure functions
js/solver.js            finds the shortest way out of any position
js/solver-worker.js     runs the solver away from the page, for hints and the "lost" notice
js/rooms.js             the 3 worlds and 18 rooms
js/art.js               every sprite
js/scene.js             draws a room, the map and the title
js/score.js             the music as notes
js/sound.js             mixing, effects, ambience
js/music.js             plays the score in layers that follow the danger
js/ui.js                the page around the picture: numbers, buttons, menus
js/game.js              the state of play and the loop
docs/look/              reference pictures for the art
docs/screenshots/       the finished game
```

## Tools

They need Node and nothing else.

```
node tools/test-rules.js                      tests of the rules and the score
node tools/check-rooms.js [--paths]           proves every room can be won, checks pars, measures difficulty
node tools/design-room.js room.json [secs]    places doors, foes and items in a map you draw
tools/preview.html                            a bare view of every room; open it in a browser
```

Run the first two after any change to a rule or a room. The page, the solver and the checker all use `js/rules.js`, so what
the checker proves is what the player plays.

In the browser console: `WarriorLegends.goto('2.4')`, `WarriorLegends.play('RRUL')`, `WarriorLegends.debug()`.

## Saved data

All in `localStorage`.

| Key | Value |
|---|---|
| `arcade.warrior.save2` | `{ v: 2, rooms: { "w1-1": { best, stars, hinted } }, foes, cloak, settings }` |
| `arcade.warrior.run` | `{ room, dirs, easy, hinted }`: the steps so far. Replaying them restores the position and every undo |
| `arcade.warrior.best` | rooms cleared, 0 to 18 |
| `arcade.warrior.plays` | rooms cleared, counted every time |
| `arcade.warrior.progress` | left over from the old eight-room version. Never changed; if all eight were cleared, it unlocks a cloak |

Originally built while following Chris DeLeon's *Hands-On Intro to Game Programming*.
