import { Routes } from '@angular/router';

const scenarioPage = () =>
  import('../../layout/scenario-page/scenario-page').then((m) => m.ScenarioPage);

export default [
  { path: '', pathMatch: 'full', redirectTo: 'hash-table' },
  {
    path: 'hash-table',
    loadComponent: () => import('./pages/hash-table/hash-table').then((m) => m.HashTablePage),
  },
  {
    path: 'lru-cache',
    loadComponent: () => import('./pages/lru-cache/lru-cache').then((m) => m.LruCachePage),
  },
  {
    path: 'bloom-filter',
    loadComponent: () => import('./pages/bloom-filter/bloom-filter').then((m) => m.BloomFilterPage),
  },
  {
    path: 'lfu-cache',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/lfu-cache').then((m) => m.LFU_CACHE),
    },
  },
  {
    path: 'cuckoo-hashing',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/cuckoo-hashing').then((m) => m.CUCKOO_HASHING),
    },
  },
] satisfies Routes;
