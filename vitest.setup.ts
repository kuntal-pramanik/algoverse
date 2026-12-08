import '@angular/compiler';
import { setupTestBed } from '@analogjs/vitest-angular/setup-testbed';

// Same environment `ng test` provides: zoneless change detection, TestBed reset after each test.
setupTestBed({ zoneless: true });
