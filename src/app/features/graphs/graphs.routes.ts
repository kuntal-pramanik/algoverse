import { Routes } from '@angular/router';

const scenarioPage = () =>
  import('../../layout/scenario-page/scenario-page').then((m) => m.ScenarioPage);

const practicePage = () =>
  import('../../layout/practice-page/practice-page').then((m) => m.PracticePage);

const sandboxPage = () =>
  import('../../layout/sandbox-page/sandbox-page').then((m) => m.SandboxPage);

export default [
  { path: '', pathMatch: 'full', redirectTo: 'bfs' },
  {
    path: 'pathfinding',
    loadComponent: () => import('./pages/pathfinding/pathfinding').then((m) => m.PathfindingPage),
  },
  {
    path: 'path-race',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/path-race').then((m) => m.PATH_RACE),
    },
  },
  {
    path: 'graph-race',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/graph-race').then((m) => m.GRAPH_RACE),
    },
  },
  {
    path: 'practice',
    loadComponent: practicePage,
    resolve: {
      scenario: () => import('./scenarios/graph-practice').then((m) => m.GRAPH_PRACTICE),
    },
  },
  {
    path: 'sandbox',
    loadComponent: sandboxPage,
    resolve: {
      scenario: () => import('./scenarios/graph-sandbox').then((m) => m.GRAPH_SANDBOX),
    },
  },
  {
    path: 'min-cut',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/min-cut').then((m) => m.MIN_CUT),
    },
  },
  {
    path: 'hungarian',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/hungarian').then((m) => m.HUNGARIAN),
    },
  },
  {
    path: 'min-cost-flow',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/min-cost-flow').then((m) => m.MIN_COST_FLOW),
    },
  },
  {
    path: 'johnson',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/johnson').then((m) => m.JOHNSON),
    },
  },
  {
    path: ':algo',
    loadComponent: () =>
      import('./pages/graph-algorithms/graph-algorithms').then((m) => m.GraphAlgorithmsPage),
  },
] satisfies Routes;
