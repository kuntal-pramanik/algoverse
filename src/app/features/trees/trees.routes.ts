import { Routes } from '@angular/router';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'bst' },
  { path: 'bst', loadComponent: () => import('./pages/bst/bst').then((m) => m.BstPage) },
  { path: 'avl', loadComponent: () => import('./pages/avl/avl').then((m) => m.AvlPage) },
  {
    path: 'red-black',
    loadComponent: () => import('./pages/red-black/red-black').then((m) => m.RedBlackPage),
  },
  { path: 'heap', loadComponent: () => import('./pages/heap/heap').then((m) => m.HeapPage) },
  { path: 'trie', loadComponent: () => import('./pages/trie/trie').then((m) => m.TriePage) },
  {
    path: 'segment-tree',
    loadComponent: () => import('./pages/segment-tree/segment-tree').then((m) => m.SegmentTreePage),
  },
  {
    path: 'union-find',
    loadComponent: () => import('./pages/union-find/union-find').then((m) => m.UnionFindPage),
  },
  {
    path: 'fenwick',
    loadComponent: () => import('./pages/fenwick/fenwick').then((m) => m.FenwickPage),
  },
  { path: 'b-tree', loadComponent: () => import('./pages/b-tree/b-tree').then((m) => m.BTreePage) },
  { path: 'lca', loadComponent: () => import('./pages/lca/lca').then((m) => m.LcaPage) },
] satisfies Routes;
