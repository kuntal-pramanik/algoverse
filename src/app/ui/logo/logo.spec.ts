import { TestBed } from '@angular/core/testing';
import { Logo } from './logo';

describe('Logo', () => {
  it('renders the mark with the wordmark by default', async () => {
    const fixture = TestBed.createComponent(Logo);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('svg.mark')).toBeTruthy();
    expect(el.textContent).toContain('AlgoVerse');
    expect(el.textContent).toContain('DSA Visualizer');
  });

  it('can render the mark alone at a custom size', async () => {
    const fixture = TestBed.createComponent(Logo);
    fixture.componentRef.setInput('wordmark', false);
    fixture.componentRef.setInput('size', 24);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.words')).toBeNull();
    expect(el.style.getPropertyValue('--logo-size')).toBe('24px');
  });
});
