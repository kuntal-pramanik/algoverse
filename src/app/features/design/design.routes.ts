import { Routes } from '@angular/router';

const page = () => import('../../layout/scenario-page/scenario-page').then((m) => m.ScenarioPage);

export default [
  { path: '', pathMatch: 'full', redirectTo: 'load-balancer' },
  {
    path: 'load-balancer',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/load-balancer').then((m) => m.LOAD_BALANCER) },
  },
  {
    path: 'caching-strategies',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/caching-strategies').then((m) => m.CACHING_STRATEGIES),
    },
  },
  {
    path: 'cdn',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/cdn').then((m) => m.CDN) },
  },
  {
    path: 'message-queue',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/message-queue').then((m) => m.MESSAGE_QUEUE) },
  },
  {
    path: 'partitioned-log',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/partitioned-log').then((m) => m.PARTITIONED_LOG),
    },
  },
  {
    path: 'circuit-breaker',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/circuit-breaker').then((m) => m.CIRCUIT_BREAKER),
    },
  },
  {
    path: 'back-pressure',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/back-pressure').then((m) => m.BACK_PRESSURE) },
  },
  {
    path: 'queueing-utilisation',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/queueing-utilisation').then((m) => m.QUEUEING) },
  },
  {
    path: 'sharding',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/sharding').then((m) => m.SHARDING) },
  },
  {
    path: 'replication',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/replication').then((m) => m.REPLICATION) },
  },
  {
    path: 'quorums',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/quorums').then((m) => m.QUORUMS) },
  },
  {
    path: 'cap-theorem',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/cap-theorem').then((m) => m.CAP_THEOREM) },
  },
  {
    path: 'transaction-isolation',
    loadComponent: page,
    resolve: {
      scenario: () =>
        import('./scenarios/transaction-isolation').then((m) => m.TRANSACTION_ISOLATION),
    },
  },
  {
    path: 'write-ahead-log',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/write-ahead-log').then((m) => m.WRITE_AHEAD_LOG),
    },
  },
  {
    path: 'query-planner',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/query-planner').then((m) => m.QUERY_PLANNER) },
  },
  {
    path: 'unique-ids',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/unique-ids').then((m) => m.UNIQUE_IDS) },
  },
  {
    path: 'raft',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/raft').then((m) => m.RAFT) },
  },
  {
    path: 'two-phase-commit',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/two-phase-commit').then((m) => m.TWO_PHASE_COMMIT),
    },
  },
  {
    path: 'saga',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/saga').then((m) => m.SAGA) },
  },
  {
    path: 'gossip',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/gossip').then((m) => m.GOSSIP) },
  },
  {
    path: 'vector-clocks',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/vector-clocks').then((m) => m.VECTOR_CLOCKS) },
  },
  {
    path: 'crdt',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/crdt').then((m) => m.CRDT) },
  },
  {
    path: 'hyperloglog',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/hyperloglog').then((m) => m.HYPERLOGLOG) },
  },
  {
    path: 'count-min-sketch',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/count-min-sketch').then((m) => m.COUNT_MIN_SKETCH),
    },
  },
  {
    path: 'geohash-quadtree',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/geohash-quadtree').then((m) => m.GEO_INDEX) },
  },
  {
    path: 'inverted-index',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/inverted-index').then((m) => m.INVERTED_INDEX) },
  },
  {
    path: 'url-shortener',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/url-shortener').then((m) => m.URL_SHORTENER) },
  },
  {
    path: 'news-feed',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/news-feed').then((m) => m.NEWS_FEED) },
  },
  {
    path: 'chat-system',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/chat-system').then((m) => m.CHAT_SYSTEM) },
  },
  {
    path: 'ride-hailing',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/ride-hailing').then((m) => m.RIDE_HAILING) },
  },
  {
    path: 'video-streaming',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/video-streaming').then((m) => m.VIDEO_STREAMING),
    },
  },
  {
    path: 'design-board',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/design-board').then((m) => m.DESIGN_BOARD) },
  },
] satisfies Routes;
