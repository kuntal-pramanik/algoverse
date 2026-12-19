import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { clusterPanel } from './cluster';

type Rule = 'throughput' | 'buffer' | 'fixed';
type Source = 'edge' | 'origin';

export const LADDER: readonly { readonly name: string; readonly rate: number }[] = [
  { name: '240p', rate: 0.4 },
  { name: '480p', rate: 1 },
  { name: '720p', rate: 2.5 },
  { name: '1080p', rate: 5 },
];
/** Buffer levels (s) from which the buffer rule picks 480p, 720p and 1080p. */
export const BUFFER_STEPS = [4, 8, 12];
const SAFETY = 0.8;
const SOURCE: Record<Source, { delay: number; cap: number; label: string }> = {
  edge: { delay: 0.03, cap: Infinity, label: 'CDN edge (nearby)' },
  origin: { delay: 0.3, cap: 3, label: 'origin (far away)' },
};
const MAX_CHUNKS = 20;

const FIRST: readonly string[] = [
  'for each chunk of L seconds:',
  '  estimate ← throughput measured on the last chunk',
  `  quality ← highest bitrate ≤ ${SAFETY} × estimate (first chunk: the lowest)`,
  '  download: time = size / bandwidth + request delay; playback drains the buffer meanwhile',
  '  buffer empty before the chunk arrives → the video stalls (rebuffering)',
  '  buffer += L; buffer full → wait before asking for the next chunk',
];
const CODE: Record<Rule, readonly string[]> = {
  throughput: FIRST,
  buffer: [
    FIRST[0],
    '  look at the buffer level',
    `  quality by buffer: < ${BUFFER_STEPS[0]} s 240p, < ${BUFFER_STEPS[1]} s 480p, < ${BUFFER_STEPS[2]} s 720p, else 1080p`,
    ...FIRST.slice(3),
  ],
  fixed: [FIRST[0], '  (no adaptation)', '  quality ← always 1080p', ...FIRST.slice(3)],
};
const INTRO: Record<Rule, string> = {
  throughput: `The throughput rule measures how fast the last chunk arrived and picks the best quality that fits into ${SAFETY * 100} % of that speed.`,
  buffer: `The buffer rule looks only at how many seconds are stored: an almost empty buffer means "play it safe", a full one means "we can afford the best quality".`,
  fixed:
    'Fixed quality always asks for 1080p, whatever the network does – the way video worked before adaptive streaming.',
};

export interface ChunkResult {
  readonly quality: number;
  readonly bandwidth: number;
  readonly download: number;
  readonly stall: number;
  readonly wait: number;
  readonly buffer: number;
  readonly measured: number;
  readonly bufferBefore: number;
  readonly estimate: number | null;
}

const f2 = (v: number): number => Math.round(v * 100) / 100;
const f1 = (v: number): number => Math.round(v * 10) / 10;

/** Plays the chunks one by one with the given rule. */
export function stream(
  trace: readonly number[],
  rule: Rule,
  chunk: number,
  maxBuffer: number,
  source: Source,
): ChunkResult[] {
  const { delay, cap } = SOURCE[source];
  let buffer = 0;
  let last: number | null = null;
  return trace.map((bw, i) => {
    const before = buffer;
    let quality: number;
    if (rule === 'fixed') quality = LADDER.length - 1;
    else if (rule === 'buffer') quality = BUFFER_STEPS.filter((s) => before >= s).length;
    else if (last === null) quality = 0;
    else {
      const limit = SAFETY * last;
      quality = Math.max(0, LADDER.map((q) => q.rate <= limit).lastIndexOf(true));
    }
    const bandwidth = Math.min(bw, cap);
    const size = LADDER[quality].rate * chunk;
    const download = size / bandwidth + delay;
    let stall = 0;
    if (i > 0) {
      if (buffer >= download) buffer -= download;
      else {
        stall = download - buffer;
        buffer = 0;
      }
    }
    buffer += chunk;
    const wait = Math.max(0, buffer - maxBuffer);
    buffer -= wait;
    const estimate = last;
    last = size / download;
    return {
      quality,
      bandwidth,
      download,
      stall,
      wait,
      buffer,
      measured: last,
      bufferBefore: before,
      estimate,
    };
  });
}

function parseTrace(text: string | undefined): number[] {
  const tokens = (text ?? '').split(/[\s,;]+/).filter(Boolean);
  if (tokens.length < 3)
    throw new InputError('Enter at least 3 bandwidths in Mbit/s, e.g. 6, 3, 1.5.');
  if (tokens.length > MAX_CHUNKS)
    throw new InputError(
      `Please use at most ${MAX_CHUNKS} chunks so the animation stays readable.`,
    );
  return tokens.map((tk) => {
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(tk))
      throw new InputError(`"${tk.slice(0, 12)}" is not a bandwidth; use numbers like 6 or 1.5.`);
    const v = Number(tk);
    if (v < 0.1 || v > 100)
      throw new InputError(`Keep every bandwidth between 0.1 and 100 Mbit/s (found ${v}).`);
    return v;
  });
}

export const VIDEO_STREAMING: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'video-streaming',
  legend: [
    { state: 'active', label: 'Current chunk' },
    { state: 'found', label: 'Quality chosen' },
    { state: 'sorted', label: 'Buffer after a smooth chunk' },
    { state: 'removed', label: 'Stall (rebuffering)' },
    { state: 'new', label: 'Chunk on its way' },
  ],
  fields: [
    {
      id: 'rule',
      label: 'Quality rule',
      kind: 'choice',
      default: 'throughput',
      options: [
        { id: 'throughput', label: 'Throughput' },
        { id: 'buffer', label: 'Buffer level' },
        { id: 'fixed', label: 'Always 1080p' },
      ],
    },
    {
      id: 'source',
      label: 'Served from',
      kind: 'choice',
      default: 'edge',
      options: [
        { id: 'edge', label: 'CDN edge' },
        { id: 'origin', label: 'Origin' },
      ],
    },
    {
      id: 'trace',
      label: 'Bandwidth per chunk (Mbit/s)',
      kind: 'text',
      default: '6, 6, 5, 3, 1.5, 0.8, 0.8, 2, 4, 6, 8, 8',
    },
    { id: 'chunk', label: 'Chunk length L (s)', kind: 'number', default: '4', min: 2, max: 6 },
    { id: 'maxBuffer', label: 'Buffer limit (s)', kind: 'number', default: '20', min: 12, max: 40 },
  ],
  examples: [
    { label: 'Fixed 1080p on a bad network', values: { rule: 'fixed' } },
    {
      label: 'Train through tunnels',
      values: { rule: 'buffer', trace: '8, 8, 8, 8, 0.5, 0.5, 8, 8, 0.4, 0.4, 0.4, 8, 8, 8' },
    },
  ],
  help: 'Qualities: 240p 0.4, 480p 1, 720p 2.5 and 1080p 5 Mbit/s. A chunk of L seconds at 2.5 Mbit/s is 2.5 × L megabits. Playback starts after the first chunk.',
  code: (v) => CODE[rule(v['rule'])],
  random: (rand, v) => ({
    ...v,
    trace: Array.from(
      { length: randomInt(rand, 6, 16) },
      () => [0.5, 0.8, 1.5, 2, 3, 4, 6, 8][randomInt(rand, 0, 7)],
    ).join(', '),
    chunk: String(randomInt(rand, 2, 6)),
    maxBuffer: String(randomInt(rand, 12, 30)),
  }),
  run: (v) => {
    const r = rule(v['rule']);
    const src: Source = v['source'] === 'origin' ? 'origin' : 'edge';
    const trace = parseTrace(v['trace']);
    const L = parseOneInt(v['chunk'], 'the chunk length', 2, 6);
    const maxBuffer = parseOneInt(v['maxBuffer'], 'the buffer limit', 12, 40);
    const res = stream(trace, r, L, maxBuffer, src);
    const n = trace.length;
    let at = -1;
    let phase: 'pick' | 'done' = 'pick';
    let time = 0;
    let stalls = 0;
    let stallTime = 0;

    const t = new SceneTracer(() => {
      const cur = at >= 0 ? res[at] : undefined;
      const shownUpTo = phase === 'done' ? at : at - 1;
      return {
        chips: [
          { label: 'time', value: `${f1(time)} s` },
          { label: 'buffer', value: `${f1(shownUpTo >= 0 ? res[shownUpTo].buffer : 0)} s` },
          { label: 'stalls', value: stalls },
          { label: 'quality', value: cur ? LADDER[cur.quality].name : '–' },
        ],
        panels: [
          clusterPanel(
            'video servers → player',
            [
              {
                id: 'origin',
                x: -160,
                y: src === 'origin' ? 0 : -60,
                label: 'origin',
                width: 76,
                state: src === 'origin' && cur ? 'active' : undefined,
              },
              ...(src === 'edge'
                ? [
                    {
                      id: 'edge',
                      x: -20,
                      y: 0,
                      label: 'CDN edge',
                      width: 86,
                      sub: 'nearby copy',
                      state: cur ? ('active' as const) : undefined,
                    },
                  ]
                : []),
              {
                id: 'player',
                x: 150,
                y: 0,
                label: 'player',
                width: 80,
                sub: cur && phase === 'done' && cur.stall > 0 ? 'stalled' : 'playing',
                state: cur && phase === 'done' && cur.stall > 0 ? 'removed' : undefined,
              },
            ],
            src === 'edge'
              ? [
                  { from: 'origin', to: 'edge', dashed: true, label: 'filled once' },
                  { from: 'edge', to: 'player', directed: true },
                ]
              : [{ from: 'origin', to: 'player', directed: true, label: 'long way' }],
            cur
              ? [
                  {
                    id: at,
                    from: src,
                    to: 'player',
                    label: LADDER[cur.quality].name,
                    state: 'new',
                    at: phase === 'pick' ? 0.15 : 0.9,
                  },
                ]
              : [],
          ),
          matrixPanel(
            'quality ladder: chosen quality per chunk',
            [
              ...[...LADDER]
                .map((q, qi) => ({ q, qi }))
                .reverse()
                .map(({ qi }) =>
                  Array.from({ length: n }, (_, c) =>
                    c <= at && res[c].quality === qi ? '●' : '',
                  ),
                ),
              trace.map((b) => b),
            ],
            (row, c) => {
              if (c > at) return row === LADDER.length ? 'muted' : undefined;
              const qi = LADDER.length - 1 - row;
              if (row === LADDER.length) return c === at ? 'active' : undefined;
              if (res[c].quality !== qi) return undefined;
              if (c === at) return 'active';
              return res[c].stall > 0 ? 'removed' : 'found';
            },
            {
              rows: [...[...LADDER].reverse().map((q) => `${q.name} ${q.rate}`), 'network'],
              cols: Array.from({ length: n }, (_, c) => `${c + 1}`),
            },
          ),
          {
            kind: 'bars',
            label: 'buffer after each chunk (seconds of video stored)',
            max: maxBuffer,
            bars: Array.from({ length: n }, (_, c) => ({
              id: c,
              value: c <= shownUpTo ? f1(res[c].buffer) : 0,
              caption: `${c + 1}`,
              state: (c > shownUpTo
                ? 'muted'
                : c === at
                  ? 'active'
                  : res[c].stall > 0
                    ? 'removed'
                    : 'sorted') as VisualState,
            })),
          },
        ],
      };
    });

    t.snap(
      `Goal: play a video smoothly over a network whose speed keeps changing. The video is cut into ${plural(n, 'chunk')} of ${L} s, each stored in four qualities. Before every chunk the player chooses a quality: too high and the buffer runs dry (the video stalls), too low and the picture is blurry. ${INTRO[r]}`,
      -1,
      { chunks: n, 'chunk length': L, source: SOURCE[src].label },
    );
    res.forEach((c, i) => {
      at = i;
      phase = 'pick';
      const q = LADDER[c.quality];
      const why =
        r === 'fixed'
          ? `No adaptation: always ${q.name}.`
          : r === 'buffer'
            ? `The buffer holds ${f2(c.bufferBefore)} s${c.quality === 0 ? ` (< ${BUFFER_STEPS[0]} s)` : c.quality === LADDER.length - 1 ? ` (≥ ${BUFFER_STEPS[2]} s)` : ` (${BUFFER_STEPS[c.quality - 1]}–${BUFFER_STEPS[c.quality]} s)`} → ${q.name}.`
            : c.estimate === null
              ? `Nothing has been measured yet, so start safely with the lowest quality, ${q.name}.`
              : `The last chunk arrived at ${f2(c.estimate)} Mbit/s; ${SAFETY} × ${f2(c.estimate)} = ${f2(SAFETY * c.estimate)} → the best quality that fits is ${q.name} (${q.rate} Mbit/s)${q.rate > SAFETY * c.estimate ? ' – nothing fits, so the lowest' : ''}.`;
      t.snap(
        `Chunk ${i + 1}: ${why[0].toLowerCase()}${why.slice(1)}`,
        r === 'fixed' ? 2 : r === 'buffer' ? 2 : c.estimate === null ? 2 : 1,
        {
          chunk: i + 1,
          quality: q.name,
          bitrate: q.rate,
          ...(r === 'throughput' && c.estimate !== null ? { estimate: f2(c.estimate) } : {}),
          ...(r === 'buffer' ? { buffer: f2(c.bufferBefore) } : {}),
        },
      );
      phase = 'done';
      time += c.download + c.wait;
      const size = f2(q.rate * L);
      const capped =
        c.bandwidth < trace[i]
          ? ` (the far-away origin manages only ${c.bandwidth} of the ${trace[i]} Mbit/s)`
          : '';
      const dl = `Download: ${q.rate} × ${L} = ${size} Mbit at ${c.bandwidth} Mbit/s${capped} = ${f2(c.download - SOURCE[src].delay)} s + ${SOURCE[src].delay} s request delay = ${f2(c.download)} s.`;
      let what: string;
      if (i === 0)
        what = `Playback starts once this first chunk is in: a start-up delay of ${f2(c.download)} s.`;
      else if (c.stall > 0) {
        stalls++;
        stallTime += c.stall;
        what = `The buffer held only ${f2(c.bufferBefore)} s, so it ran dry and the video froze for ${f2(c.stall)} s – the spinning wheel everyone hates.`;
      } else
        what = `Playback used ${f2(c.download)} s of the ${f2(c.bufferBefore)} s in the buffer while waiting – no stall.`;
      const after =
        c.wait > 0
          ? ` The chunk adds ${L} s: buffer = ${f2(c.buffer + c.wait)} s, more than the ${maxBuffer} s limit, so the player waits ${f2(c.wait)} s (the video keeps playing) before asking again: buffer = ${f2(c.buffer)} s.`
          : ` The chunk adds ${L} s: buffer = ${f2(c.buffer)} s.`;
      t.snap(`${dl} ${what}${after}`, c.stall > 0 ? 4 : c.wait > 0 ? 5 : 3, {
        'download s': f2(c.download),
        stall: f2(c.stall),
        buffer: f2(c.buffer),
        measured: f2(c.measured),
      });
    });
    const avg = res.reduce((s, c) => s + LADDER[c.quality].rate, 0) / n;
    const switches = res.filter((c, i) => i > 0 && c.quality !== res[i - 1].quality).length;
    return t.finish(
      `Done: average quality ${f2(avg)} Mbit/s, ${plural(switches, 'quality switch', 'quality switches')}, ${plural(stalls, 'stall')} lasting ${f2(stallTime)} s in total, start-up delay ${f2(res[0].download)} s. ${stalls ? 'Stalls annoy viewers far more than a blurrier picture, which is why players adapt.' : 'No stall at all: the player gave up some sharpness to keep the video running.'}`,
      5,
      {
        'average Mbit/s': f2(avg),
        switches,
        stalls,
        'stall s': f2(stallTime),
        qualities: res.map((c) => LADDER[c.quality].name).join(' '),
      },
    );
  },
};

function rule(text: string | undefined): Rule {
  return text === 'buffer' || text === 'fixed' ? text : 'throughput';
}
