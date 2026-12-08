import { TestBed } from '@angular/core/testing';
import { ClockService } from '../../core/services/clock';
import { ThemeService } from '../../core/services/theme';
import { Topbar } from './topbar';

describe('Topbar', () => {
  afterEach(() => {
    TestBed.inject(ClockService).stop();
    vi.useRealTimers();
  });

  it('emits search and toggles theme', async () => {
    const fixture = TestBed.createComponent(Topbar);
    let searched = false;
    fixture.componentInstance.openSearch.subscribe(() => (searched = true));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('[aria-label="Search topics"]') as HTMLButtonElement).click();
    expect(searched).toBe(true);
    (el.querySelector('[aria-label="Switch to light theme"]') as HTMLButtonElement).click();
    expect(TestBed.inject(ThemeService).theme()).toBe('light');
  });

  it('shows the date as DD-MMM-YYYY and the time as hh:mm:ss AM/PM', () => {
    // fake timers would also freeze Angular's scheduler, so drive change detection by hand
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 15, 5, 9));
    const fixture = TestBed.createComponent(Topbar);
    TestBed.inject(ClockService).start();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const values = [...el.querySelectorAll('.clock .val')].map((v) => v.textContent?.trim());
    expect(values).toEqual(['08-Dec-2026', '03:05:09 PM']);
    expect(el.querySelector('.clock')?.classList.contains('ready')).toBe(true);
    expect(el.querySelector('.clock')?.getAttribute('datetime')).toContain('2026-12-08');

    vi.advanceTimersByTime(1000);
    fixture.detectChanges();
    expect(el.querySelector('.clock .time')?.textContent?.trim()).toBe('03:05:10 PM');
  });

  it('renders the date & time pill beside the theme toggle', async () => {
    const fixture = TestBed.createComponent(Topbar);
    await fixture.whenStable();
    const clock = (fixture.nativeElement as HTMLElement).querySelector('.clock')!;
    expect(clock).toBeTruthy();
  });
});
