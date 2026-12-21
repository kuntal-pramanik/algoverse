import { Routes } from '@angular/router';

const scenarioPage = () =>
  import('../../layout/scenario-page/scenario-page').then((m) => m.ScenarioPage);

export default [
  { path: '', pathMatch: 'full', redirectTo: 'bubble' },
  {
    path: 'external-merge-sort',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/external-merge-sort').then((m) => m.EXTERNAL_MERGE_SORT),
    },
  },
  {
    path: 'cases',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/sorting-cases').then((m) => m.SORTING_CASES),
    },
  },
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
