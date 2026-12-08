import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HashTablePage } from './hash-table';

describe('HashTablePage', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders slots, inserts keys and shows validation errors', async () => {
    const fixture = TestBed.createComponent(HashTablePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('hash-table-view li.row').length).toBe(11);

    const field = el.querySelector('input[aria-label="Key"]') as HTMLInputElement;
    field.value = 'oops';
    field.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('whole');

    field.value = '5';
    field.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });
});
