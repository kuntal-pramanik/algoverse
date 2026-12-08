/** Default inputs and quick-pick presets for the greedy visualizers (text formats match greedy-parse). */

export const ACTIVITY_PRESETS = [
  {
    label: 'Classic (11)',
    text: 'A 1-4, B 3-5, C 0-6, D 5-7, E 3-9, F 5-9, G 6-10, H 8-11, I 8-12, J 2-14, K 12-16',
  },
  {
    label: 'Meeting rooms',
    text: 'Standup 9-10, Design 9-12, Lunch 12-13, Review 10-11, Sync 11-12, Demo 13-15, Retro 14-16',
  },
  { label: 'All overlap', text: 'A 0-10, B 1-9, C 2-8, D 3-7' },
  { label: 'No overlap', text: 'A 0-2, B 2-4, C 4-6, D 6-8' },
] as const;

export const KNAPSACK_PRESETS = [
  { label: 'Classic', text: 'A=10/60, B=20/100, C=30/120, D=5/30, E=15/45', number: 50 },
  {
    label: 'Gold & silver',
    text: 'Gold=4/280, Silver=10/300, Bronze=20/200, Gems=2/150',
    number: 18,
  },
  { label: 'Everything fits', text: 'A=5/10, B=5/20, C=5/30', number: 40 },
] as const;

export const HUFFMAN_PRESETS = [
  { label: 'abracadabra', text: 'abracadabra' },
  { label: 'mississippi', text: 'mississippi river' },
  { label: 'Skewed', text: 'aaaaaaaaaaaabbbbbccd' },
  { label: 'Uniform', text: 'abcdefgh' },
] as const;

export const JOB_PRESETS = [
  { label: 'Classic', text: 'J1 2 100, J2 1 19, J3 2 27, J4 1 25, J5 3 15, J6 3 40' },
  { label: 'Tight deadlines', text: 'J1 1 20, J2 1 10, J3 1 40, J4 1 30' },
  { label: 'Spread out', text: 'A 4 70, B 2 60, C 4 50, D 3 40, E 1 30, F 4 20, G 6 10' },
] as const;

export const COIN_PRESETS = [
  { label: 'US coins · 63', text: '1, 5, 10, 25', number: 63 },
  { label: '1,3,4 · 6 (greedy fails)', text: '1, 3, 4', number: 6 },
  { label: '1,7,10 · 14 (greedy fails)', text: '1, 7, 10', number: 14 },
  { label: '3,4 · 6 (greedy gets stuck)', text: '3, 4', number: 6 },
  { label: 'Euro · 289', text: '1, 2, 5, 10, 20, 50, 100, 200', number: 289 },
] as const;
