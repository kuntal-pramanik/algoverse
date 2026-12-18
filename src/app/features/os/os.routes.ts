import { Routes } from '@angular/router';

const page = () => import('../../layout/scenario-page/scenario-page').then((m) => m.ScenarioPage);

export default [
  { path: '', pathMatch: 'full', redirectTo: 'fcfs' },
  {
    path: 'fcfs',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/fcfs').then((m) => m.FCFS) },
  },
  {
    path: 'shortest-job',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/shortest-job').then((m) => m.SHORTEST_JOB) },
  },
  {
    path: 'round-robin',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/round-robin').then((m) => m.ROUND_ROBIN) },
  },
  {
    path: 'priority',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/priority').then((m) => m.PRIORITY) },
  },
  {
    path: 'scheduling-race',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/scheduling-race').then((m) => m.SCHEDULING_RACE),
    },
  },
  {
    path: 'feedback-queue',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/feedback-queue').then((m) => m.FEEDBACK_QUEUE) },
  },
  {
    path: 'fair-scheduler',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/fair-scheduler').then((m) => m.FAIR_SCHEDULER) },
  },
  {
    path: 'page-replacement',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/page-replacement').then((m) => m.PAGE_REPLACEMENT),
    },
  },
  {
    path: 'belady-anomaly',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/belady').then((m) => m.BELADY) },
  },
  {
    path: 'virtual-addresses',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/virtual-addresses').then((m) => m.VIRTUAL_ADDRESSES),
    },
  },
  {
    path: 'page-tables',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/page-tables').then((m) => m.PAGE_TABLES) },
  },
  {
    path: 'memory-fit',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/memory-fit').then((m) => m.MEMORY_FIT) },
  },
  {
    path: 'buddy-allocator',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/buddy-allocator').then((m) => m.BUDDY_ALLOCATOR),
    },
  },
  {
    path: 'thrashing',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/thrashing').then((m) => m.THRASHING) },
  },
  {
    path: 'race-condition',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/race-condition').then((m) => m.RACE_CONDITION) },
  },
  {
    path: 'peterson',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/peterson').then((m) => m.PETERSON) },
  },
  {
    path: 'semaphore',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/semaphore').then((m) => m.SEMAPHORE) },
  },
  {
    path: 'producer-consumer',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/producer-consumer').then((m) => m.PRODUCER_CONSUMER),
    },
  },
  {
    path: 'readers-writers',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/readers-writers').then((m) => m.READERS_WRITERS),
    },
  },
  {
    path: 'dining-philosophers',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/dining-philosophers').then((m) => m.DINING_PHILOSOPHERS),
    },
  },
  {
    path: 'bankers-algorithm',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/bankers').then((m) => m.BANKERS) },
  },
  {
    path: 'deadlock-detection',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/deadlock-detection').then((m) => m.DEADLOCK_DETECTION),
    },
  },
  {
    path: 'disk-scheduling',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/disk-scheduling').then((m) => m.DISK_SCHEDULING),
    },
  },
  {
    path: 'file-allocation',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/file-allocation').then((m) => m.FILE_ALLOCATION),
    },
  },
  {
    path: 'raid',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/raid').then((m) => m.RAID) },
  },
  {
    path: 'journaling',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/journaling').then((m) => m.JOURNALING) },
  },
] satisfies Routes;
