import { Routes } from '@angular/router';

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
] satisfies Routes;
