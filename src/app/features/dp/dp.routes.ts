import { Routes } from '@angular/router';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'fibonacci' },
  {
    path: ':algo',
    loadComponent: () => import('./pages/dp/dp').then((m) => m.DpPage),
  },
] satisfies Routes;
