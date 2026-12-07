// Ember Derby — Lantern Final. Original 7v7 night soccer, all art and names invented for this game.
export const W = 1600, H = 900;
export const PITCH = { x: 150, y: 150, w: 1300, h: 640 }; // world units == pitch pixels at 1x
export const GOAL_HALF = 86;          // half the goal mouth, world units
export const STEP = 1 / 120;
export const TEAMS = [
  { name: 'Ember Foxes', short: 'EMB', primary: '#ff7a1a', secondary: '#7a1f12', trim: '#ffd166', skin: ['#f2c49b', '#c68642', '#8d5524', '#ffdbac', '#e0ac69', '#a0663a', '#f2c49b'], hair: ['#2b1a12', '#0d0d0d', '#5a3a1a', '#d9d9d9', '#3a2410', '#101010', '#6b4423'] },
  { name: 'Tide Rovers', short: 'TID', primary: '#12b5a5', secondary: '#0b2a4a', trim: '#b8fff4', skin: ['#ffdbac', '#8d5524', '#f2c49b', '#a0663a', '#c68642', '#e0ac69', '#ffdbac'], hair: ['#0d0d0d', '#4a2c14', '#c9c9c9', '#1a1a2e', '#2b1a12', '#7a4a21', '#101010'] },
];
export const DIFFS = [
  { name: 'Rookie', aiSpeed: 0.86, react: 0.55, shot: 0.8, press: 1 },
  { name: 'Pro', aiSpeed: 0.95, react: 0.8, shot: 1.0, press: 2 },
  { name: 'Legend', aiSpeed: 1.06, react: 1.0, shot: 1.18, press: 2 },
];
export const LENGTHS = [2, 3, 5]; // real minutes for a 90-minute match clock
