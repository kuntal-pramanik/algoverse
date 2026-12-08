import { Routes } from '@angular/router';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'activity-selection' },
  {
    path: 'activity-selection',
    loadComponent: () =>
      import('./pages/activity-selection/activity-selection').then((m) => m.ActivitySelectionPage),
  },
  {
    path: 'fractional-knapsack',
    loadComponent: () =>
      import('./pages/fractional-knapsack/fractional-knapsack').then(
        (m) => m.FractionalKnapsackPage,
      ),
  },
  {
    path: 'huffman',
    loadComponent: () => import('./pages/huffman/huffman').then((m) => m.HuffmanPage),
  },
  {
    path: 'job-sequencing',
    loadComponent: () =>
      import('./pages/job-sequencing/job-sequencing').then((m) => m.JobSequencingPage),
  },
  {
    path: 'coin-change',
    loadComponent: () => import('./pages/coin-change/coin-change').then((m) => m.CoinChangePage),
  },
] satisfies Routes;
