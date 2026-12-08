import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BTreePage } from './b-tree';

describe('BTreePage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders multi-key nodes and switches order', async () => {
    const fixture = TestBed.createComponent(BTreePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('btree-view g.node').length).toBeGreaterThan(1);
    el.querySelectorAll<HTMLButtonElement>('[role="radio"]')[2].click();
    await fixture.whenStable();
    expect(el.textContent).toContain('order m = 5');
  });
});
