import { Routes } from '@angular/router';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'bfs' },
  {
    path: 'pathfinding',
    loadComponent: () => import('./pages/pathfinding/pathfinding').then((m) => m.PathfindingPage),
  },
  {
    path: ':algo',
    loadComponent: () =>
      import('./pages/graph-algorithms/graph-algorithms').then((m) => m.GraphAlgorithmsPage),
  },
] satisfies Routes;
