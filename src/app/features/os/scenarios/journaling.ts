import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { randomInt, shuffle } from '../../../shared/random/seeded-random';
import { SceneTracer, plural } from '../../../ui/scene-view/scene';

type Part = 'D' | 'I' | 'B';
const PARTS: readonly Part[] = ['D', 'I', 'B'];
const NAME: Record<Part, string> = { D: 'data', I: 'inode', B: 'bitmap' };

/** What is wrong on the disk when only these parts of the update have arrived. */
export function damage(written: ReadonlySet<Part>): {
  readonly ok: boolean;
  readonly text: string;
} {
  const [d, i, b] = PARTS.map((p) => written.has(p));
  if (i && b && d)
    return { ok: true, text: 'All three parts are there. The file has its new block.' };
  if (!i && !b)
    return {
      ok: true,
      text: d
        ? 'The data is on the disk, but nothing points to it. The new text is lost, yet the file system is in order.'
        : 'Nothing was changed. The new text is lost, yet the file system is in order.',
    };
  if (i && b)
    return {
      ok: false,
      text: 'Inode and bitmap agree, but the block still holds old data. The file now contains garbage.',
    };
  if (i)
    return {
      ok: false,
      text: `The inode uses block 7, but the bitmap says that it is free. Another file may get the same block${d ? '' : ', and what is in it now is garbage'}.`,
    };
  return {
    ok: false,
    text: 'The bitmap says block 7 is in use, but no file owns it. The block is lost: a space leak.',
  };
}

export const JOURNALING: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'journaling',
  legend: [
    { state: 'default', label: 'Old content' },
    { state: 'new', label: 'Just written' },
    { state: 'visited', label: 'New content' },
    { state: 'removed', label: 'Damaged' },
    { state: 'found', label: 'In order / repaired' },
  ],
  help: 'A block is added to a file. That changes three places on the disk: the data block (D), the inode with the list of blocks (I) and the bitmap of used blocks (B). The power fails after the number of writes you choose; with a journal there are 8 writes, without only 3.',
  fields: [
    {
      id: 'mode',
      label: 'File system',
      kind: 'choice',
      default: 'plain',
      options: [
        { id: 'plain', label: 'Without journal' },
        { id: 'journal', label: 'With journal' },
      ],
    },
    { id: 'crash', label: 'Crash after … writes', kind: 'number', default: '2', min: 0, max: 8 },
    { id: 'order', label: 'Order of the writes', kind: 'text', default: 'I, D, B' },
  ],
  examples: [
    { label: 'Garbage in the file', values: { mode: 'plain', order: 'I, B, D', crash: '2' } },
    { label: 'Journal: crash before the commit', values: { mode: 'journal', crash: '2' } },
    { label: 'Journal: crash after the commit', values: { mode: 'journal', crash: '5' } },
  ],
  code: (v) =>
    v['mode'] === 'journal'
      ? [
          'write D, I and B into the journal',
          'write "commit" into the journal',
          'write D, I and B to their real places',
          'clear the journal entry',
          'after a crash:',
          '  entry without commit: ignore it',
          '  entry with commit: write D, I and B again',
        ]
      : [
          'write D, I and B to their places, in any order',
          'after a crash:',
          '  compare all inodes with the bitmap (slow)',
          '  repair what can be repaired',
        ],
  random: (rand) => ({
    crash: String(randomInt(rand, 0, 8)),
    order: shuffle(PARTS, randomInt(rand, 1, 9999)).join(', '),
  }),
  run: (v) => {
    const journal = v['mode'] === 'journal';
    const crash = parseOneInt(v['crash'], 'the number of writes', 0, 8);
    const order = [...(v['order'] ?? '').toUpperCase().replace(/[\s,;]+/g, '')] as Part[];
    if (order.length !== 3 || PARTS.some((p) => !order.includes(p)))
      throw new InputError(
        'The order needs the letters D, I and B, each exactly once, e.g. I, D, B.',
      );

    const disk = new Set<Part>();
    const log: string[] = [];
    let fresh = '';
    let verdict: 'good' | 'bad' | null = null;
    let down = false;
    const old: Record<Part, string> = { D: 'old', I: '4, 5', B: '4, 5' };
    const changed: Record<Part, string> = { D: 'new', I: '4, 5, 7', B: '4, 5, 7' };
    const CAPTION: Record<Part, string> = { D: 'block 7', I: 'inode', B: 'bitmap' };
    const t = new SceneTracer(() => ({
      chips: [{ label: 'power', value: down ? 'failed' : 'on' }],
      panels: [
        ...(journal
          ? [
              {
                kind: 'cells' as const,
                label: 'journal',
                size: 64,
                cells: log.map((x) => ({
                  id: x,
                  value: x,
                  caption: x === 'commit' ? 'valid' : 'copy',
                  state:
                    fresh === `log ${x}`
                      ? ('new' as const)
                      : x === 'commit'
                        ? ('found' as const)
                        : ('visited' as const),
                })),
              },
            ]
          : []),
        {
          kind: 'cells',
          label: 'real places on the disk',
          size: 72,
          cells: PARTS.map((p) => ({
            id: p,
            value: disk.has(p) ? changed[p] : old[p],
            caption: CAPTION[p],
            state:
              fresh === `disk ${p}`
                ? ('new' as const)
                : verdict
                  ? verdict === 'good'
                    ? ('found' as const)
                    : ('removed' as const)
                  : disk.has(p)
                    ? ('visited' as const)
                    : ('default' as const),
          })),
        },
      ],
    }));
    const vars = () => ({
      'on disk': [...disk].map((p) => NAME[p]).join(', ') || 'nothing new',
      ...(journal ? { journal: log.join(', ') || 'empty' } : {}),
    });
    const snap = (note: string, line: number) => t.snap(note, line, vars());
    snap(
      `Goal: add block 7 to a file that uses blocks 4 and 5, and stay consistent even if the power fails at the worst moment. Three places must change, but a disk can write only one at a time.${journal ? ' The idea: first write down what you are going to do.' : ''}`,
      -1,
    );
    const steps: readonly string[] = journal
      ? [...order.map((p) => `log ${p}`), 'commit', ...order.map((p) => `disk ${p}`), 'clear']
      : order.map((p) => `disk ${p}`);
    const store = (p: Part) => {
      disk.add(p);
      fresh = `disk ${p}`;
    };
    steps.slice(0, crash).forEach((step, i) => {
      const nr = `Write ${i + 1} of ${steps.length}`;
      const p = step.slice(-1) as Part;
      if (step === 'commit') {
        log.push('commit');
        fresh = 'log commit';
        snap(
          `${nr}: "commit" goes into the journal. From now on the change counts, whatever happens.`,
          1,
        );
      } else if (step === 'clear') {
        log.length = 0;
        fresh = '';
        snap(`${nr}: everything is in its real place, so the journal entry can be deleted.`, 3);
      } else if (step.startsWith('log')) {
        log.push(NAME[p]);
        fresh = `log ${NAME[p]}`;
        snap(
          `${nr}: a copy of the new ${NAME[p]} goes into the journal. The real place is not touched yet.`,
          0,
        );
      } else {
        store(p);
        snap(`${nr}: the new ${NAME[p]} is written to its real place.`, journal ? 2 : 0);
      }
    });
    fresh = '';
    const crashed = crash < steps.length;
    const state = damage(disk);
    const rescue = journal ? 5 : 1;
    if (!crashed)
      snap(
        `All ${plural(steps.length, 'write')} are done before anything can fail.`,
        journal ? 3 : 0,
      );
    else {
      down = true;
      snap(
        `The power fails after ${plural(crash, 'write')}! Only what is already on the disk survives.`,
        journal ? 4 : 1,
      );
      down = false;
    }
    if (journal && crashed) {
      if (!log.includes('commit')) {
        snap(
          log.length
            ? 'Restart: the journal has an entry without "commit". It may be incomplete, so it is ignored.'
            : 'Restart: the journal is empty, so there is nothing to do.',
          rescue,
        );
        log.length = 0;
      } else {
        snap(
          'Restart: the journal has an entry with "commit". Do all of its writes again, from the start.',
          6,
        );
        for (const p of order) {
          const twice = disk.has(p);
          store(p);
          snap(
            `Write the ${NAME[p]} from the journal to its real place.${twice ? ' It was already there; writing the same again does no harm.' : ''}`,
            6,
          );
        }
        fresh = '';
        log.length = 0;
      }
    }
    const end = damage(disk);
    verdict = end.ok ? 'good' : 'bad';
    if (!journal && crashed) snap(`Restart: compare the three places. ${state.text}`, 2);
    return t.finish(
      journal
        ? `${disk.size ? 'The file has its new block' : 'The file is as it was before'}, and the disk is consistent. With a journal a change happens completely or not at all. The price: 8 writes instead of 3. Many systems save time by logging only inode and bitmap.`
        : end.ok
          ? `${end.text} ${crashed ? 'This time it was harmless; change the order or the moment of the crash.' : 'Without a crash the simple way is fine.'}`
          : `The file system is damaged. ${end.text} Without a journal a check of the whole disk is needed, which can take hours.`,
      3,
      { consistent: end.ok, updated: disk.size === 3 },
    );
  },
};
