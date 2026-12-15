import { TestBed } from '@angular/core/testing';
import { seedOf, thumbPaths } from './thumb-paths';
import { TopicThumb } from './topic-thumb';

describe('TopicThumb', () => {
  it('draws the same picture for the same topic and another one for another topic', () => {
    const of = (id: string) => thumbPaths('tree', seedOf(id));
    expect(of('avl')).toEqual(of('avl'));
    expect(thumbPaths('bars', seedOf('bubble'))).not.toEqual(thumbPaths('bars', seedOf('heap')));
  });

  it('is hidden from screen readers', async () => {
    const fixture = TestBed.createComponent(TopicThumb);
    fixture.componentRef.setInput('kind', 'bars');
    fixture.componentRef.setInput('topic', 'bubble');
    await fixture.whenStable();
    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.querySelectorAll('path').length).toBe(3);
  });
});
