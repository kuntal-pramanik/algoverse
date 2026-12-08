import { Routes } from '@angular/router';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'naive' },
  {
    path: ':algo',
    loadComponent: () => import('./pages/strings/strings').then((m) => m.StringsPage),
  },
] satisfies Routes;
