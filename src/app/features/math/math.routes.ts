import { Routes } from '@angular/router';

const scenarioPage = () =>
  import('../../layout/scenario-page/scenario-page').then((m) => m.ScenarioPage);

export default [
  { path: '', pathMatch: 'full', redirectTo: 'sieve' },
  {
    path: 'mod-inverse',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/mod-inverse').then((m) => m.MOD_INVERSE),
    },
  },
  {
    path: 'fft',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/fft').then((m) => m.FFT),
    },
  },
  {
    path: ':topic',
    loadComponent: () => import('./pages/math/math').then((m) => m.MathPage),
  },
] satisfies Routes;
