import { Routes } from '@angular/router';

const page = () => import('../../layout/scenario-page/scenario-page').then((m) => m.ScenarioPage);

export default [
  { path: '', pathMatch: 'full', redirectTo: 'minimax' },
  {
    path: 'minimax',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/minimax').then((m) => m.MINIMAX) },
  },
  {
    path: 'mcts',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/mcts').then((m) => m.MCTS) },
  },
] satisfies Routes;
