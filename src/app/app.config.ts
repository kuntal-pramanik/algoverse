import {
  ApplicationConfig,
  DOCUMENT,
  inject,
  isDevMode,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';
import {
  TitleStrategy,
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withViewTransitions,
} from '@angular/router';

import { provideServiceWorker } from '@angular/service-worker';
import { routes } from './app.routes';
import { TopicTitleStrategy } from './core/services/topic-title';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withViewTransitions({
        // A background tab never runs the cross-fade, which would leave the page frozen on the
        // transition snapshot – skip it unless the page is actually visible.
        onViewTransitionCreated: ({ transition }) => {
          if (inject(DOCUMENT).visibilityState !== 'visible') transition.skipTransition();
        },
      }),
      withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
    ),
    { provide: TitleStrategy, useExisting: TopicTitleStrategy },
    provideClientHydration(withEventReplay()),
    // offline use and installing as an app (see ngsw-config.json); only in production builds
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
