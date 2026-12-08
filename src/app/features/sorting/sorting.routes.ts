import { Routes } from '@angular/router';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'bubble' },
  {
    path: ':algo',
    loadComponent: () => import('./pages/sorting/sorting').then((m) => m.SortingPage),
  },
] satisfies Routes;
