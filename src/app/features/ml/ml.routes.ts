import { Routes } from '@angular/router';

const page = () => import('../../layout/scenario-page/scenario-page').then((m) => m.ScenarioPage);

export default [
  { path: '', pathMatch: 'full', redirectTo: 'k-means' },
  {
    path: 'k-means',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/k-means').then((m) => m.K_MEANS) },
  },
  {
    path: 'gradient-descent',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/gradient-descent').then((m) => m.GRADIENT_DESCENT),
    },
  },
  {
    path: 'neural-network',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/neural-network').then((m) => m.NEURAL_NETWORK),
    },
  },
  {
    path: 'decision-tree',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/decision-tree').then((m) => m.DECISION_TREE) },
  },
] satisfies Routes;
