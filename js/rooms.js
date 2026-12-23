/*
 * rooms.js — the 3 worlds and 18 rooms of Warrior Legends. Defines the global WORLDS.
 * Grid characters are listed at the top of js/rules.js. Every room is 15 x 11.
 * par = fewest steps found by the solver + 10%, rounded. After any edit run: node tools/check-rooms.js
 */
(function (root) {
  root.WORLDS = [
    { id: 'crypt', name: 'The Hollow Crypt', hero: {hp: 12, atk: 2, def: 0}, potion: 6,
      foes: [
        {name: 'Skeleton', hp: 4, atk: 3, def: 0},
        {name: 'Bone Knight', hp: 6, atk: 4, def: 1},
        {name: 'Wraith', hp: 3, atk: 6, def: 0}
      ],
      rooms: [
        { id: 'w1-1', name: 'First Light', par: 12, teaches: 'Keys, doors and what a fight costs',
          grid: [
            '###############',
            '####.....######',
            '####.S.k.######',
            '####.....######',
            '######D########',
            '###.......#####',
            '###..h....#####',
            '###.......#####',
            '######1########',
            '#####X..,.R####',
            '###############'
          ] },
        { id: 'w1-2', name: 'Two Locks, One Key', par: 26, teaches: 'A key spent is a door you will not open',
          grid: [
            '###############',
            '#....##...#...#',
            '#.S..D..k.1.X.#',
            '#....##...#...#',
            '#..h.##########',
            '#....####...###',
            '###1#####...###',
            '#....####...###',
            '#.k..D........#',
            '#....####..R..#',
            '###############'
          ] },
        { id: 'w1-3', name: 'Red Herring', par: 84, teaches: 'Moon keys only fit moon doors',
          grid: [
            '###############',
            '#h.k##...##k.m#',
            '#...D.....2...#',
            '#####..S..#####',
            '###.........###',
            '#...##...##...#',
            '#k..D#...#D..R#',
            '#...##...##...#',
            '#######1#######',
            '#a....1..M.X..#',
            '###############'
          ] },
        { id: 'w1-4', name: 'The Vault', par: 70, teaches: 'Plan the whole loop before you open the first door',
          grid: [
            '###############',
            '#R..D....1..a.#',
            '#...#....#....#',
            '#####..S.######',
            '#k..1....D....#',
            '#...#....#..h.#',
            '#####D#########',
            '##.......##k..#',
            '##..k....2....#',
            '##.......##..X#',
            '###############'
          ] },
        { id: 'w1-5', name: 'The Keeper', par: 61, teaches: 'Order matters: which foe first?',
          grid: [
            '###############',
            '##k..#...#..h##',
            '##...3.S.....##',
            '###2###.###M###',
            '#R..#.....#...#',
            '#.a.D.....D.m.#',
            '#...#.....#...#',
            '###1###D###2###',
            '##...#...#...##',
            '##k....k.#.X.##',
            '###############'
          ] },
        { id: 'w1-6', name: 'The Bone King', par: 86, teaches: 'Wards weaken a boss',
          boss: {name: 'The Bone King', hp: 10, atk: 11, def: 1, wardAtk: 3},
          grid: [
            '###############',
            '####R#.X.######',
            '####,##B#######',
            '#w.D.......1.w#',
            '#..#.......#..#',
            '####...h...####',
            '#k.1.......3.h#',
            '#..#...S...#..#',
            '####.......####',
            '#k.2...w...D.a#',
            '###############'
          ] }
      ] },
    { id: 'deep', name: 'The Drowned Deep', hero: {hp: 16, atk: 3, def: 1}, potion: 8,
      foes: [
        {name: 'Mire Crab', hp: 6, atk: 5, def: 0},
        {name: 'Drowned Guard', hp: 8, atk: 5, def: 2},
        {name: 'Lantern Eye', hp: 5, atk: 3, def: 0, gaze: 2}
      ],
      rooms: [
        { id: 'w2-1', name: 'Undertow', par: 33, teaches: 'Currents carry you for free, one way',
          grid: [
            '###############',
            '#S...>>>>>...k#',
            '#...#_____#...#',
            '#.h.#_____#...#',
            '##D##__R__##D##',
            '#...>>>.<<<...#',
            '#...#__v__#.k.#',
            '#...#__v__#...#',
            '##1####v####1##',
            '#.X..2...1.a..#',
            '###############'
          ] },
        { id: 'w2-2', name: 'Long Way Round', par: 34, teaches: 'Using the current as a shortcut',
          grid: [
            '###############',
            '#S..>>>>>>>..k#',
            '#...#######...#',
            '##^##k..D.##v##',
            '#.^.#...#.m#v.#',
            '#.^.#2###M##v.#',
            '#.^.#a..#.X#v.#',
            '##^##...#..#v##',
            '#...###1####..#',
            '#R..<<<.<D..h.#',
            '###############'
          ] },
        { id: 'w2-3', name: 'Fork in the Hall', par: 39, teaches: 'Two rings, two prices',
          grid: [
            '###############',
            '#k...2....1..h#',
            '#.####>>>>###.#',
            '#.#__#....#_#.#',
            '#.#__#.k..#_#.#',
            '#S.<<<....1...#',
            '#.#__#....#_#.#',
            '#.#__#....#_#.#',
            '#.####D######.#',
            '#a..RD....D..X#',
            '###############'
          ] },
        { id: 'w2-4', name: 'The Sluice', par: 53, teaches: 'The lever turns every current around',
          grid: [
            '###############',
            '#k..#######..k#',
            '#...>>>>>>>...#',
            '##M##..S..##1##',
            '#h..#.....#..d#',
            '#...#..L..#...#',
            '#...#.....#...#',
            '##2##..R..##D##',
            '#...<<<<<<<...#',
            '#m..#####XD..a#',
            '###############'
          ] },
        { id: 'w2-5', name: 'Lantern Row', par: 45, teaches: 'Lantern Eyes hurt you in straight lines',
          grid: [
            '###############',
            '##...h...m...##',
            '#S............#',
            '##.#.#.#.#.#.##',
            '#3#1#.M.#.###3#',
            '#.#...#...#...#',
            '#.#.k.#.R.#.a.#',
            '#.###D###D###.#',
            '#...>>>>>>>...#',
            '#...#..X.2...k#',
            '###############'
          ] },
        { id: 'w2-6', name: 'The Drowned Warden', par: 67, teaches: 'Lever, loop and wards together',
          boss: {name: 'The Drowned Warden', hp: 16, atk: 5, def: 6, wardDef: 2},
          grid: [
            '###############',
            '#..h1..w..1...#',
            '#h..#_###_#..a#',
            '##D##_#X#_##1##',
            '#...#_#B#_#...#',
            '#.^.###.###.v.#',
            '#R^.#k.S.k#.v.#',
            '##^###...###v##',
            '#...#.....#...#',
            '#w..D..L..3..w#',
            '###############'
          ] }
      ] },
    { id: 'forge', name: 'The Ember Forge', hero: {hp: 20, atk: 4, def: 2}, potion: 10,
      foes: [
        {name: 'Ember Imp', hp: 8, atk: 6, def: 0},
        {name: 'Slag Golem', hp: 12, atk: 5, def: 2},
        {name: 'Furnace Eye', hp: 6, atk: 4, def: 0, gaze: 3}
      ],
      rooms: [
        { id: 'w3-1', name: 'Thin Crust', par: 24, teaches: 'Crust holds once, then it is lava',
          grid: [
            '###############',
            '#S..c...c..R..#',
            '#...__c__.....#',
            '##c#__.__##D###',
            '#..___c___....#',
            '#.hc.a..cc..k.#',
            '#..___c___....#',
            '##1#__c__##c###',
            '#...__c__....##',
            '#k..1....1..DX#',
            '###############'
          ] },
        { id: 'w3-2', name: 'Crossfire', par: 33, teaches: 'Gaze lines across open ground',
          grid: [
            '###############',
            '#k..#..a..#..d#',
            '#...D.....D...#',
            '##3##..#..##1##',
            '#....c...c....#',
            '#h..##.S.##..R#',
            '#....c...c....#',
            '##.##..#..##3##',
            '#...2.....1..##',
            '#m..#..k..#.MX#',
            '###############'
          ] },
        { id: 'w3-3', name: 'Toll Road', par: 69, teaches: 'Side rooms that cost more than they give',
          grid: [
            '###############',
            '#k.k#R..#....k#',
            '#...#...#.....#',
            '##D###.####1###',
            '#S...1....2...#',
            '#...#__c__#...#',
            '##c##__c__##D##',
            '#...#__h__#..##',
            '#...c.....c..##',
            '#...#.a...#.DX#',
            '###############'
          ] },
        { id: 'w3-4', name: 'Long Burn', par: 53, teaches: 'A long route where every crossing is final',
          grid: [
            '###############',
            '#S..1...#k..k.#',
            '#...#...c.....#',
            '#R..#.h.#.....#',
            '##c####1####D##',
            '#...#...#.....#',
            '#...c...1..a..#',
            '#h..#...#.....#',
            '##D####c####D##',
            '#m..c.k.3...MX#',
            '###############'
          ] },
        { id: 'w3-5', name: 'The Bell', par: 61, teaches: 'The bell re-forms all crust, once',
          grid: [
            '###############',
            '#k..D..b..1..m#',
            '#...##...##...#',
            '##c##__c__##c##',
            '#k..#__S__#..a#',
            '#...#__c__#...#',
            '##c##.....##c##',
            '#...M.....1...#',
            '#...##.h.##..##',
            '#R..##...##.DX#',
            '###############'
          ] },
        { id: 'w3-6', name: 'The Forge Titan', par: 57, teaches: 'Crust, gaze and wards together',
          boss: {name: 'The Forge Titan', hp: 24, atk: 14, def: 7, wardAtk: 3, wardDef: 2},
          grid: [
            '###############',
            '#w..2.#X#.M..w#',
            '#...#.#B#.#...#',
            '##c##.....##c##',
            '#...__...__...#',
            '#..cR..S...c.m#',
            '#...__...__...#',
            '##3##..h..##D##',
            '#.a.#.....#.k.#',
            '#h..1..w..D..k#',
            '###############'
          ] }
      ] }
  ];
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));
