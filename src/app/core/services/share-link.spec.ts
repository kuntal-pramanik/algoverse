import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { OpHistory } from './share-link';

@Component({ template: '' })
class Host {
  readonly calls: string[][] = [];
  readonly ops = new OpHistory(
    {
      add: (v) => void this.calls.push(['add', v]),
      find: (v) => void this.calls.push(['find', v]),
      mode: (v) => void this.calls.push(['mode', v]),
      load: (v) => void this.calls.push(['load', v]),
      bad: () => false,
      worse: () => 'Not allowed.',
    },
    { reads: ['find'], fresh: ['load'], settings: ['mode'] },
  );
}

async function open(query: Record<string, string> = {}): Promise<Host> {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
      },
    ],
  });
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  return fixture.componentInstance;
}

describe('OpHistory', () => {
  it('replays a link to the same operations, whatever characters they contain', async () => {
    const a = await open();
    a.ops.run('load', '5, 3, 8');
    a.ops.run('add', 'if (x[0]) { y(); } : 100%');
    const b = await open(a.ops.share());
    expect(b.calls).toEqual(a.calls);
    expect(b.ops.share()).toEqual(a.ops.share());
  });

  it('keeps only what matters', async () => {
    const h = await open();
    h.ops.run('mode', 'x');
    h.ops.run('mode', 'y');
    h.ops.run('add', '1');
    h.ops.run('find', '1');
    h.ops.run('add', '2');
    expect(h.ops.share().ops).toBe('mode:x;mode:y;add:1;add:2');
    h.ops.run('load', '9');
    expect(h.ops.share().ops).toBe('mode:x;mode:y;load:9');
  });

  it('ignores rejected and unknown operations', async () => {
    const h = await open({ ops: 'bad;worse;toString;add:7', step: '3' });
    expect(h.calls).toEqual([['add', '7']]);
    expect(h.ops.share().ops).toBe('add:7');
    expect(h.ops.run('worse')).toBe('Not allowed.');
  });

  it('does nothing without a shared input', async () => {
    expect((await open({ step: '4' })).calls).toEqual([]);
  });
});
