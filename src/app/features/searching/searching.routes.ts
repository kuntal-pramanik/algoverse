import { Routes } from '@angular/router';

const scenarioPage = () =>
  import('../../layout/scenario-page/scenario-page').then((m) => m.ScenarioPage);

export default [
  { path: '', pathMatch: 'full', redirectTo: 'linear' },
  {
    path: 'quickselect',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/quickselect').then((m) => m.QUICKSELECT),
    },
  },
  {
    path: 'binary-search-answer',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () =>
        import('./scenarios/binary-search-answer').then((m) => m.BINARY_SEARCH_ANSWER),
    },
  },
  {
    path: ':algo',
    loadComponent: () => import('./pages/searching/searching').then((m) => m.SearchingPage),
  },
] satisfies Routes;
