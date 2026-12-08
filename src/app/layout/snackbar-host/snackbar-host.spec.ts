import { TestBed } from '@angular/core/testing';
import { SnackbarService } from '../../core/services/snackbar';
import { SnackbarHost } from './snackbar-host';

describe('SnackbarHost', () => {
  it('renders snacks, runs actions and dismisses', async () => {
    const fixture = TestBed.createComponent(SnackbarHost);
    const service = TestBed.inject(SnackbarService);
    let undone = false;
    service.show('Copied', {
      tone: 'success',
      duration: 0,
      action: { label: 'Undo', run: () => (undone = true) },
    });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.snack.t-success')?.textContent).toContain('Copied');
    (el.querySelector('.act') as HTMLButtonElement).click();
    expect(undone).toBe(true);
    await fixture.whenStable();
    expect(el.querySelector('.snack')).toBeNull();
  });
});
