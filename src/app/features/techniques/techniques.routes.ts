import { Routes } from '@angular/router';

const page = () => import('./pages/technique/technique').then((m) => m.TechniquePage);

const scenarioPage = () =>
  import('../../layout/scenario-page/scenario-page').then((m) => m.ScenarioPage);

export default [
  { path: '', pathMatch: 'full', redirectTo: 'two-pointers' },
  { path: 'two-pointers', loadComponent: page, data: { technique: 'two-pointers' } },
  { path: 'sliding-window', loadComponent: page, data: { technique: 'sliding-window' } },
  { path: 'prefix-sum', loadComponent: page, data: { technique: 'prefix-sum' } },
  { path: 'kadane', loadComponent: page, data: { technique: 'kadane' } },
  { path: 'dutch-flag', loadComponent: page, data: { technique: 'dutch-flag' } },
  { path: 'monotonic-stack', loadComponent: page, data: { technique: 'monotonic-stack' } },
  {
    path: 'merge-intervals',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/merge-intervals').then((m) => m.MERGE_INTERVALS),
    },
  },
  {
    path: 'trapping-rain',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/trapping-rain').then((m) => m.TRAPPING_RAIN),
    },
  },
] satisfies Routes;
