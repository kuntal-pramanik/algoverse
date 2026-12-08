import { Routes } from '@angular/router';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'linear' },
  {
    path: ':algo',
    loadComponent: () => import('./pages/searching/searching').then((m) => m.SearchingPage),
  },
] satisfies Routes;
