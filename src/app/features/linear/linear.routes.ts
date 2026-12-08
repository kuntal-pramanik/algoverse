import { Routes } from '@angular/router';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'array' },
  { path: 'array', loadComponent: () => import('./pages/array/array').then((m) => m.ArrayPage) },
  { path: 'stack', loadComponent: () => import('./pages/stack/stack').then((m) => m.StackPage) },
  { path: 'queue', loadComponent: () => import('./pages/queue/queue').then((m) => m.QueuePage) },
  { path: 'deque', loadComponent: () => import('./pages/deque/deque').then((m) => m.DequePage) },
  {
    path: 'linked-list',
    loadComponent: () => import('./pages/linked-list/linked-list').then((m) => m.LinkedListPage),
  },
  {
    path: 'cycle-detection',
    loadComponent: () =>
      import('./pages/cycle-detection/cycle-detection').then((m) => m.CycleDetectionPage),
  },
  {
    path: 'merge-lists',
    loadComponent: () => import('./pages/merge-lists/merge-lists').then((m) => m.MergeListsPage),
  },
] satisfies Routes;
