import { seedOf, thumbPaths } from '../../ui/topic-thumb/thumb-paths';
import { TOPICS } from './catalog';
import { THUMB_TOPICS, thumbKind } from './thumbs';

describe('topic thumbnails', () => {
  it('give every topic a different, valid picture', () => {
    const seen = new Set<string>();
    for (const t of TOPICS) {
      const p = thumbPaths(thumbKind(t), seedOf(t.id));
      expect(p.accent.length, t.id).toBeGreaterThan(0);
      expect(p.lines + p.base + p.accent, t.id).not.toMatch(/NaN|undefined/);
      seen.add(JSON.stringify(p));
    }
    expect(seen.size).toBe(TOPICS.length);
  });

  it('only map topics that exist', () => {
    const ids = new Set(TOPICS.map((t) => t.id));
    expect(THUMB_TOPICS.filter((id) => !ids.has(id))).toEqual([]);
  });
});
