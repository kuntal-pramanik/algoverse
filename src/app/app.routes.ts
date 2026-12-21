import { Routes } from '@angular/router';
import { EMBED_PATH } from './core/services/embed';

/** Every catalog feature; each is also reachable under `/embed/…` (animation and controls only). */
const FEATURES: Routes = [
  { path: 'sorting', loadChildren: () => import('./features/sorting/sorting.routes') },
  { path: 'searching', loadChildren: () => import('./features/searching/searching.routes') },
  { path: 'linear', loadChildren: () => import('./features/linear/linear.routes') },
  { path: 'techniques', loadChildren: () => import('./features/techniques/techniques.routes') },
  { path: 'strings', loadChildren: () => import('./features/strings/strings.routes') },
  { path: 'trees', loadChildren: () => import('./features/trees/trees.routes') },
  { path: 'hashing', loadChildren: () => import('./features/hashing/hashing.routes') },
  { path: 'graphs', loadChildren: () => import('./features/graphs/graphs.routes') },
  { path: 'greedy', loadChildren: () => import('./features/greedy/greedy.routes') },
  { path: 'dp', loadChildren: () => import('./features/dp/dp.routes') },
  {
    path: 'backtracking',
    loadChildren: () => import('./features/backtracking/backtracking.routes'),
  },
  { path: 'math', loadChildren: () => import('./features/math/math.routes') },
  { path: 'analysis', loadChildren: () => import('./features/analysis/analysis.routes') },
  { path: 'geometry', loadChildren: () => import('./features/geometry/geometry.routes') },
  { path: 'systems', loadChildren: () => import('./features/systems/systems.routes') },
  { path: 'design', loadChildren: () => import('./features/design/design.routes') },
  { path: 'os', loadChildren: () => import('./features/os/os.routes') },
  { path: 'compiler', loadChildren: () => import('./features/compiler/compiler.routes') },
  { path: 'games', loadChildren: () => import('./features/games/games.routes') },
  { path: 'ml', loadChildren: () => import('./features/ml/ml.routes') },
  { path: 'networks', loadChildren: () => import('./features/networks/networks.routes') },
];

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadChildren: () => import('./features/home/home.routes'),
  },
  ...FEATURES,
  { path: 'patterns', loadChildren: () => import('./features/guide/guide.routes') },
  { path: EMBED_PATH, children: FEATURES },
  { path: '**', redirectTo: '' },
];
