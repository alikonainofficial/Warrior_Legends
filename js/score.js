/*
 * score.js — the music as data; js/music.js plays it with Web Audio. Defines the global SCORE.
 * Each tune is 8 bars of 4/4. lead: "note:beats" per bar. chords: one per bar, [root, third, fifth] for the pad.
 * bass: rhythm of the chord root in eighths, x = play. Boss music = the world's tune at bossBpm with every layer on.
 */
(function (root) {
  root.SCORE = {
    map: { key: 'F major', bpm: 70, bossBpm: 0, bass: 'x.......',
      chords: ['F3 A3 C4', 'C3 E3 G3', 'D3 F3 A3', 'Bb2 D3 F3', 'F3 A3 C4', 'C3 E3 G3', 'G3 Bb3 D4', 'C3 E3 G3'],
      lead: ['A4:1 C5:1 F5:2', 'E5:1.5 D5:0.5 C5:2', 'D5:1 F5:1 A5:2', 'F5:1 G5:1 D5:2', 'C5:1 F5:1 A5:1.5 G5:0.5', 'G5:2 E5:2', 'Bb4:1 D5:1 G5:1 F5:1', 'E5:1 D5:1 C5:2'] },
    crypt: { key: 'D minor', bpm: 76, bossBpm: 112, bass: 'x...x...',
      chords: ['D3 F3 A3', 'Bb2 D3 F3', 'G3 Bb3 D4', 'A2 C#3 E3', 'D3 F3 A3', 'F3 A3 C4', 'G3 Bb3 D4', 'A2 C#3 E3'],
      lead: ['D5:1.5 A4:0.5 D5:1 F5:1', 'D5:1.5 Bb4:0.5 F5:2', 'G5:1 F5:0.5 D5:0.5 Bb4:2', 'C#5:1 E5:1 A4:2', 'D5:1.5 A4:0.5 F5:1 A5:1', 'F5:0.5 G5:0.5 C5:1 A4:2', 'Bb4:1 D5:1 G5:1 F5:1', 'E5:1.5 C#5:0.5 A4:2'] },
    deep: { key: 'E minor', bpm: 84, bossBpm: 116, bass: 'x..x..x.',
      chords: ['E3 G3 B3', 'C3 E3 G3', 'A2 C3 E3', 'D3 F#3 A3', 'E3 G3 B3', 'G3 B3 D4', 'A2 C3 E3', 'B2 D#3 F#3'],
      lead: ['B4:1 E5:1 G5:1.5 F#5:0.5', 'E5:2 C5:1 G4:1', 'A4:1 C5:1 E5:1.5 D5:0.5', 'D5:1 F#5:1 A5:2', 'G5:1.5 F#5:0.5 E5:1 B4:1', 'D5:2 B4:1 D5:1', 'C5:1 E5:1 A5:1 G5:1', 'F#5:1.5 D#5:0.5 B4:2'] },
    forge: { key: 'C minor', bpm: 104, bossBpm: 132, bass: 'x.xxx.xx',
      chords: ['C3 Eb3 G3', 'C3 Eb3 G3', 'Ab2 C3 Eb3', 'Bb2 D3 F3', 'C3 Eb3 G3', 'Eb3 G3 Bb3', 'F3 Ab3 C4', 'G2 B2 D3'],
      lead: ['C5:0.5 C5:0.5 Eb5:1 G5:1.5 F5:0.5', 'Eb5:0.5 D5:0.5 C5:1 G4:2', 'Ab4:0.5 C5:0.5 Eb5:1 Ab5:1.5 G5:0.5', 'F5:1 D5:1 Bb4:2', 'C5:0.5 Eb5:0.5 G5:1 C6:1.5 Bb5:0.5', 'G5:1 Eb5:1 Bb4:2', 'Ab5:1 G5:0.5 F5:0.5 C5:2', 'B4:1 D5:1 G5:2'] }
  };
})(typeof window !== 'undefined' ? window : globalThis);
