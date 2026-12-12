import { Routes } from '@angular/router';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'bubble' },
  {
    path: 'sandbox',
    loadComponent: () => import('./pages/sort-sandbox/sort-sandbox').then((m) => m.SortSandboxPage),
  },
  {
    path: 'race',
    loadComponent: () => import('./pages/sorting-race/sorting-race').then((m) => m.SortingRacePage),
  },
  {
    path: ':algo',
    loadComponent: () => import('./pages/sorting/sorting').then((m) => m.SortingPage),
  },
] satisfies Routes;
