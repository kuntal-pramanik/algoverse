import { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Problem patterns · AlgoVerse',
    loadComponent: () => import('./pages/patterns/patterns').then((m) => m.PatternsPage),
  },
] satisfies Routes;
