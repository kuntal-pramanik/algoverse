import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LCA_SEED } from '../../services/lca-engine';
import { LcaPage } from './lca';

describe('LcaPage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders the tree and shows the lifting table after switching method', async () => {
    const fixture = TestBed.createComponent(LcaPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.node').length).toBe(LCA_SEED.length);
    el.querySelectorAll<HTMLButtonElement>('[role="radio"]')[1].click();
    (el.querySelector('tree-ops form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.textContent).toContain('up[0]');
  });
});
