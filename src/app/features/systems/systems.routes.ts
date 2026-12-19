import { Routes } from '@angular/router';

const page = () => import('../../layout/scenario-page/scenario-page').then((m) => m.ScenarioPage);

export default [
  { path: '', pathMatch: 'full', redirectTo: 'consistent-hashing' },
  {
    path: 'consistent-hashing',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/consistent-hashing').then((m) => m.CONSISTENT_HASHING),
    },
  },
  {
    path: 'rate-limiter',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/rate-limiter').then((m) => m.RATE_LIMITER) },
  },
  {
    path: 'lsm-tree',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/lsm-tree').then((m) => m.LSM_TREE) },
  },
  {
    path: 'merkle-tree',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/merkle-tree').then((m) => m.MERKLE_TREE) },
  },
  {
    path: 'pagerank',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/pagerank').then((m) => m.PAGERANK) },
  },
  {
    path: 'lz77',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/lz77').then((m) => m.LZ77) },
  },
  {
    path: 'reservoir-sampling',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/reservoir-sampling').then((m) => m.RESERVOIR_SAMPLING),
    },
  },
] satisfies Routes;
