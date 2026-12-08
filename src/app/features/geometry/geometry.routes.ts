import { Routes } from '@angular/router';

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
] satisfies Routes;
