import { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'AlgoVerse · DSA Visualizer',
    loadComponent: () => import('./pages/home/home').then((m) => m.HomePage),
  },
] satisfies Routes;
