import { Routes } from '@angular/router';

const scenarioPage = () =>
  import('../../layout/scenario-page/scenario-page').then((m) => m.ScenarioPage);

export default [
  { path: '', pathMatch: 'full', redirectTo: 'convex-hull' },
  {
    path: 'convex-hull',
    loadComponent: () => import('./pages/convex-hull/convex-hull').then((m) => m.ConvexHullPage),
  },
  {
    path: 'closest-pair',
    loadComponent: () => import('./pages/closest-pair/closest-pair').then((m) => m.ClosestPairPage),
  },
  {
    path: 'line-intersection',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/line-intersection').then((m) => m.LINE_INTERSECTION),
    },
  },
  {
    path: 'sweep-line',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/sweep-line').then((m) => m.SWEEP_LINE),
    },
  },
  {
    path: 'voronoi',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/voronoi').then((m) => m.VORONOI),
    },
  },
] satisfies Routes;
