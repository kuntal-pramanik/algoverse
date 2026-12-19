import { Routes } from '@angular/router';

const scenarioPage = () =>
  import('../../layout/scenario-page/scenario-page').then((m) => m.ScenarioPage);

const practicePage = () =>
  import('../../layout/practice-page/practice-page').then((m) => m.PracticePage);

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
  {
    path: 'running-median',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/running-median').then((m) => m.RUNNING_MEDIAN),
    },
  },
  {
    path: 'top-k',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/top-k').then((m) => m.TOP_K),
    },
  },
  {
    path: 'skip-list',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/skip-list').then((m) => m.SKIP_LIST),
    },
  },
  {
    path: 'treap',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/treap').then((m) => m.TREAP),
    },
  },
  {
    path: 'splay-tree',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/splay-tree').then((m) => m.SPLAY_TREE),
    },
  },
  {
    path: 'b-plus-tree',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/b-plus-tree').then((m) => m.B_PLUS_TREE),
    },
  },
  {
    path: 'lazy-segment-tree',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/lazy-segment-tree').then((m) => m.LAZY_SEGMENT_TREE),
    },
  },
  {
    path: 'sparse-table',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/sparse-table').then((m) => m.SPARSE_TABLE),
    },
  },
  {
    path: 'interval-kd-tree',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/interval-kd-tree').then((m) => m.INTERVAL_KD_TREE),
    },
  },
  {
    path: 'persistent-segment-tree',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () =>
        import('./scenarios/persistent-segment-tree').then((m) => m.PERSISTENT_SEGMENT_TREE),
    },
  },
  {
    path: 'fib-pairing-heap',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/fib-pairing-heap').then((m) => m.FIB_PAIRING_HEAP),
    },
  },
  {
    path: 'heavy-light',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/heavy-light').then((m) => m.HEAVY_LIGHT),
    },
  },
  {
    path: 'build-tree',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/build-tree').then((m) => m.BUILD_TREE),
    },
  },
  {
    path: 'tree-race',
    loadComponent: scenarioPage,
    resolve: {
      scenario: () => import('./scenarios/tree-race').then((m) => m.TREE_RACE),
    },
  },
  {
    path: 'practice',
    loadComponent: practicePage,
    resolve: {
      scenario: () => import('./scenarios/tree-practice').then((m) => m.TREE_PRACTICE),
    },
  },
] satisfies Routes;
