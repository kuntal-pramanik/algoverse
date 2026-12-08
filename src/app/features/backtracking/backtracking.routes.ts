import { Routes } from '@angular/router';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'n-queens' },
  {
    path: 'n-queens',
    loadComponent: () => import('./pages/n-queens/n-queens').then((m) => m.NQueensPage),
  },
  { path: 'hanoi', loadComponent: () => import('./pages/hanoi/hanoi').then((m) => m.HanoiPage) },
  {
    path: 'sudoku',
    loadComponent: () => import('./pages/sudoku/sudoku').then((m) => m.SudokuPage),
  },
  {
    path: 'subsets',
    loadComponent: () => import('./pages/subsets/subsets').then((m) => m.SubsetsPage),
  },
  {
    path: 'rat-maze',
    loadComponent: () => import('./pages/rat-maze/rat-maze').then((m) => m.RatMazePage),
  },
  {
    path: 'graph-coloring',
    loadComponent: () =>
      import('./pages/graph-coloring/graph-coloring').then((m) => m.GraphColoringPage),
  },
  {
    path: 'knights-tour',
    loadComponent: () => import('./pages/knights-tour/knights-tour').then((m) => m.KnightsTourPage),
  },
  {
    path: 'combination-sum',
    loadComponent: () =>
      import('./pages/combination-sum/combination-sum').then((m) => m.CombinationSumPage),
  },
  {
    path: 'word-search',
    loadComponent: () => import('./pages/word-search/word-search').then((m) => m.WordSearchPage),
  },
] satisfies Routes;
