import { Routes } from '@angular/router';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'sieve' },
  {
    path: ':topic',
    loadComponent: () => import('./pages/math/math').then((m) => m.MathPage),
  },
] satisfies Routes;
