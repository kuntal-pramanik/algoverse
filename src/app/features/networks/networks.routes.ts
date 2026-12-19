import { Routes } from '@angular/router';

const page = () => import('../../layout/scenario-page/scenario-page').then((m) => m.ScenarioPage);

export default [
  { path: '', pathMatch: 'full', redirectTo: 'tcp-sliding-window' },
  {
    path: 'tcp-sliding-window',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/tcp-sliding-window').then((m) => m.TCP_SLIDING_WINDOW),
    },
  },
  {
    path: 'tcp-congestion',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/tcp-congestion').then((m) => m.TCP_CONGESTION),
    },
  },
  {
    path: 'crc-hamming',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/crc-hamming').then((m) => m.CRC_HAMMING) },
  },
  {
    path: 'diffie-hellman-rsa',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/diffie-hellman-rsa').then((m) => m.DIFFIE_HELLMAN_RSA),
    },
  },
  {
    path: 'sha-256',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/sha-256').then((m) => m.SHA_256) },
  },
] satisfies Routes;
