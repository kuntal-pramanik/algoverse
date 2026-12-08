import { Routes } from '@angular/router';

const page = () => import('./pages/technique/technique').then((m) => m.TechniquePage);

export default [
  { path: '', pathMatch: 'full', redirectTo: 'two-pointers' },
  { path: 'two-pointers', loadComponent: page, data: { technique: 'two-pointers' } },
  { path: 'sliding-window', loadComponent: page, data: { technique: 'sliding-window' } },
  { path: 'prefix-sum', loadComponent: page, data: { technique: 'prefix-sum' } },
  { path: 'kadane', loadComponent: page, data: { technique: 'kadane' } },
  { path: 'dutch-flag', loadComponent: page, data: { technique: 'dutch-flag' } },
  { path: 'monotonic-stack', loadComponent: page, data: { technique: 'monotonic-stack' } },
] satisfies Routes;
