import { Routes } from '@angular/router';

const scenarioPage = () =>
  import('../../layout/scenario-page/scenario-page').then((m) => m.ScenarioPage);

const practicePage = () =>
  import('../../layout/practice-page/practice-page').then((m) => m.PracticePage);

const sandboxPage = () =>
  import('../../layout/sandbox-page/sandbox-page').then((m) => m.SandboxPage);

export default [
  { path: '', pathMatch: 'full', redirectTo: 'fibonacci' },
  {
    path: 'convex-hull-trick',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/convex-hull-trick').then((m) => m.CONVEX_HULL_TRICK),
    },
  },
  {
    path: 'tsp',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/tsp').then((m) => m.TSP),
    },
  },
  {
    path: 'tree-dp',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/tree-dp').then((m) => m.TREE_DP),
    },
  },
  {
    path: 'digit-dp',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/digit-dp').then((m) => m.DIGIT_DP),
    },
  },
  {
    path: 'egg-drop',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/egg-drop').then((m) => m.EGG_DROP),
    },
  },
  {
    path: 'burst-balloons',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/burst-balloons').then((m) => m.BURST_BALLOONS),
    },
  },
  {
    path: 'practice',
    loadComponent: practicePage,
    resolve: {
      scenario: () => import('./scenarios/dp-practice').then((m) => m.DP_PRACTICE),
    },
  },
  {
    path: 'sandbox',
    loadComponent: sandboxPage,
    resolve: {
      scenario: () => import('./scenarios/dp-sandbox').then((m) => m.DP_SANDBOX),
    },
  },
  {
    path: ':algo',
    loadComponent: () => import('./pages/dp/dp').then((m) => m.DpPage),
  },
] satisfies Routes;
