import { Routes } from '@angular/router';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'bubble' },
  {
    path: 'race',
    loadComponent: () => import('./pages/sorting-race/sorting-race').then((m) => m.SortingRacePage),
  },
  {
    path: ':algo',
    loadComponent: () => import('./pages/sorting/sorting').then((m) => m.SortingPage),
  },
] satisfies Routes;
