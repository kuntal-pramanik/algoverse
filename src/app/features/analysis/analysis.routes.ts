import { Routes } from '@angular/router';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'complexity-lab' },
  {
    path: 'complexity-lab',
    loadComponent: () =>
      import('./pages/complexity-lab/complexity-lab').then((m) => m.ComplexityLabPage),
  },
] satisfies Routes;
