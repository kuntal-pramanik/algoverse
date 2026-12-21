import { Routes } from '@angular/router';

const scenarioPage = () =>
  import('../../layout/scenario-page/scenario-page').then((m) => m.ScenarioPage);

export default [
  { path: '', pathMatch: 'full', redirectTo: 'naive' },
  {
    path: 'aho-corasick',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/aho-corasick').then((m) => m.AHO_CORASICK),
    },
  },
  {
    path: 'suffix-array',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/suffix-array').then((m) => m.SUFFIX_ARRAY),
    },
  },
  {
    path: 'string-hashing',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/string-hashing').then((m) => m.STRING_HASHING),
    },
  },
  {
    path: 'suffix-automaton',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/suffix-automaton').then((m) => m.SUFFIX_AUTOMATON),
    },
  },
  {
    path: ':algo',
    loadComponent: () => import('./pages/strings/strings').then((m) => m.StringsPage),
  },
] satisfies Routes;
