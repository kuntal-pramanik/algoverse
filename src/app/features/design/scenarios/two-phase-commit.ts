import { AlgorithmScenario } from '../../../layout/scenario-page/scenario';
import { InputError, parseOneInt } from '../../../shared/input/parse';
import { randomInt } from '../../../shared/random/seeded-random';
import { VisualState } from '../../../shared/visual/visual-state';
import { SceneTracer, matrixPanel, plural } from '../../../ui/scene-view/scene';
import { Box, Message, clusterPanel, inRow } from './cluster';

type Failure = 'none' | 'no' | 'participant' | 'coordinator' | 'recover';
type Phase = 'idle' | 'prepared' | 'committed' | 'aborted' | 'down';

const NAMES = ['Orders', 'Payment', 'Stock', 'Shipping'];
const WORK = ['save order #17', 'reserve €40', 'take 1 book', 'book a courier'];
const REFUSAL = [
  'the order fails a validation check',
  'the card is declined',
  'the book is out of stock',
  'no courier is free',
];
/** One network hop, in ms. */
const HOP = 10;
/** How long the coordinator waits for votes. */
const TIMEOUT = 100;
/** New transactions that queue for a held lock every 100 ms. */
const QUEUE_RATE = 2;

const CODE = [
  'coordinator: log "begin", send PREPARE to every participant',
  'participant: do the work, lock the rows, log "prepared", vote YES',
  '  cannot do it: log "abort", unlock, vote NO',
  'coordinator: all YES → log "commit" (the point of no return)',
  '  any NO, or no answer in time → log "abort"',
  'send the decision; each participant applies it, unlocks, sends ACK',
  'prepared, but no decision arrives: blocked – it may not decide alone',
  'coordinator restarts: read its log, send the decision again',
  'all ACKs in: log "end" and forget the transaction',
];

interface Part {
  readonly name: string;
  readonly work: string;
  phase: Phase;
  locked: boolean;
  lockedAt: number;
  heldFor: number;
  queued: number;
  vote: '' | 'YES' | 'NO';
  readonly log: string[];
}

export const TWO_PHASE_COMMIT: AlgorithmScenario = {
  kind: 'algorithm',
  topicId: 'two-phase-commit',
  legend: [
    { state: 'active', label: 'Working / PREPARE on its way' },
    { state: 'compare', label: 'Prepared: voted YES, waiting (locks held)' },
    { state: 'visited', label: 'YES vote / ACK' },
    { state: 'sorted', label: 'Committed' },
    { state: 'swap', label: 'NO vote / aborted' },
    { state: 'removed', label: 'Crashed' },
  ],
  fields: [
    {
      id: 'failure',
      label: 'What goes wrong',
      kind: 'select',
      default: 'none',
      options: [
        { id: 'none', label: 'Nothing' },
        { id: 'no', label: 'A participant votes NO' },
        { id: 'participant', label: 'A participant crashes' },
        { id: 'coordinator', label: 'Coordinator crashes after "commit"' },
        { id: 'recover', label: 'Coordinator crashes, then recovers' },
      ],
    },
    { id: 'n', label: 'Participants', kind: 'number', default: '3', min: 2, max: 4 },
    { id: 'who', label: 'Participant that fails', kind: 'number', default: '3', min: 1, max: 4 },
  ],
  examples: [
    { label: 'Coordinator crashes: blocked', values: { failure: 'coordinator', n: '3' } },
    { label: 'Payment says no', values: { failure: 'no', n: '3', who: '2' } },
  ],
  help: 'One transaction touches several databases (participants). "Participant that fails" picks which one votes NO or crashes. One network hop takes 10 ms; the coordinator waits 100 ms for votes.',
  code: () => CODE,
  random: (rand, v) => {
    const n = randomInt(rand, 2, 4);
    return {
      ...v,
      n: String(n),
      who: String(randomInt(rand, 1, n)),
      failure: (['none', 'no', 'participant', 'coordinator', 'recover'] as const)[
        randomInt(rand, 0, 4)
      ],
    };
  },
  run: (v) => {
    const fail = failureOf(v['failure']);
    const n = parseOneInt(v['n'], 'the number of participants', 2, 4);
    const who = parseOneInt(v['who'], 'the participant that fails', 1, 4);
    if (who > n) throw new InputError(`There is no participant ${who}; there are only ${n}.`);
    const bad = fail === 'no' || fail === 'participant' ? who - 1 : -1;

    const parts: Part[] = NAMES.slice(0, n).map((name, i) => ({
      name,
      work: WORK[i],
      phase: 'idle',
      locked: false,
      lockedAt: 0,
      heldFor: 0,
      queued: 0,
      vote: '',
      log: [],
    }));
    const coord = { up: true, log: [] as string[] };
    let now = 0;
    let sent = 0;
    let flying: Message[] = [];
    let focus = -1;

    const spots = inRow(n, 0, 120, n === 4 ? 150 : 175);
    const look = (p: Part, i: number): VisualState | undefined =>
      p.phase === 'down'
        ? 'removed'
        : p.phase === 'committed'
          ? 'sorted'
          : p.phase === 'aborted'
            ? 'swap'
            : p.phase === 'prepared'
              ? 'compare'
              : i === focus
                ? 'active'
                : undefined;
    const t = new SceneTracer(() => {
      const boxes: Box[] = [
        {
          id: 'C',
          x: 0,
          y: -60,
          label: 'coordinator',
          width: 120,
          sub: coord.up ? (coord.log.at(-1) ?? 'idle') : 'crashed',
          state: coord.up ? undefined : 'removed',
        },
        ...parts.map((p, i): Box => ({
          id: `P${i}`,
          ...spots[i],
          label: p.name,
          width: 104,
          badge: p.vote || undefined,
          sub:
            p.phase === 'down'
              ? 'crashed'
              : p.locked
                ? `${p.phase === 'prepared' ? 'prepared' : 'working'} · locked`
                : p.phase === 'idle'
                  ? 'idle'
                  : p.phase,
          state: look(p, i),
        })),
      ];
      const width = Math.max(1, coord.log.length, ...parts.map((p) => p.log.length));
      const rows = [coord.log, ...parts.map((p) => p.log)].map((log) =>
        Array.from({ length: width }, (_, i) => log[i] ?? ''),
      );
      return {
        chips: [
          { label: 'time', value: `${now} ms` },
          { label: 'messages', value: sent },
          { label: 'locks held', value: parts.filter((p) => p.locked).length },
          { label: 'transactions waiting', value: parts.reduce((s, p) => s + p.queued, 0) },
        ],
        panels: [
          clusterPanel(
            'coordinator and participants',
            boxes,
            parts.map((_, i) => ({ from: 'C', to: `P${i}` })),
            flying,
            26,
          ),
          matrixPanel(
            'logs on disk (survive a crash)',
            rows,
            (r, c) => {
              const text = rows[r][c];
              return text === 'commit'
                ? 'sorted'
                : text === 'abort'
                  ? 'swap'
                  : text === 'prepared'
                    ? 'compare'
                    : undefined;
            },
            { rows: ['coordinator', ...parts.map((p) => p.name)], cellSize: 70 },
          ),
          {
            kind: 'bars' as const,
            label: 'other transactions queued behind the locks',
            bars: parts.map((p, i) => ({
              id: i,
              value: p.queued,
              caption: p.name,
              state: p.locked ? (p.queued > 2 ? 'swap' : 'compare') : undefined,
            })),
            max: 12,
            height: 120,
          },
        ],
      };
    });
    const msg = (
      id: string,
      i: number,
      label: string,
      toC: boolean,
      at: number,
      state: VisualState,
    ): Message => ({
      id: `${id}${i}`,
      from: toC ? `P${i}` : 'C',
      to: toC ? 'C' : `P${i}`,
      label,
      at,
      state,
    });
    const unlock = (p: Part) => {
      if (!p.locked) return;
      p.locked = false;
      p.heldFor = now - p.lockedAt;
      p.queued = 0;
    };

    t.snap(
      `Goal: one transaction changes ${n} databases (${parts.map((p) => p.name).join(', ')}), and either all of them keep the change or none does. Two-phase commit asks everyone "can you?" first (phase 1), and only when all promise does it say "do it" (phase 2).`,
      -1,
      { participants: n },
    );

    // ---- phase 1: prepare ----
    coord.log.push('begin');
    flying = parts.map((_, i) => msg('prep', i, 'PREP', false, 0.5, 'active'));
    sent += n;
    t.snap(
      `${now} ms: the coordinator writes "begin" to its log and sends PREPARE to all ${n} participants: "do your part, but do not make it final yet – can you promise to commit?"`,
      0,
      { sent: n },
    );
    now += HOP;
    flying = [];
    parts.forEach((p, i) => {
      focus = i;
      if (i === bad && fail === 'participant') {
        p.phase = 'down';
        t.snap(
          `${now} ms: ${p.name} crashes before it can answer. It never wrote "prepared", so it has promised nothing.`,
          1,
          { participant: p.name },
        );
        return;
      }
      if (i === bad) {
        p.vote = 'NO';
        p.phase = 'aborted';
        p.log.push('abort');
        flying = [...flying, msg('vote', i, 'NO', true, 0.3, 'swap')];
        t.snap(
          `${now} ms: ${p.name} tries to ${p.work} but cannot: ${REFUSAL[i]}. It logs "abort", keeps no locks and votes NO. A single NO is enough to abort the whole transaction.`,
          2,
          { participant: p.name, vote: 'NO' },
        );
        return;
      }
      p.locked = true;
      p.lockedAt = now;
      p.phase = 'prepared';
      p.vote = 'YES';
      p.log.push('prepared');
      flying = [...flying, msg('vote', i, 'YES', true, 0.3, 'visited')];
      t.snap(
        `${now} ms: ${p.name} does its part (${p.work}), locks the rows it changed, forces "prepared" to its log and votes YES. That is a promise: from now on it must be able to commit even after a crash – and it may not change its mind.`,
        1,
        { participant: p.name, vote: 'YES' },
      );
    });
    focus = -1;
    sent += parts.filter((p) => p.vote).length;
    now += HOP;
    flying = flying.map((m) => ({ ...m, at: 0.9 }));
    const yes = parts.filter((p) => p.vote === 'YES').length;
    const noVote = parts.find((p) => p.vote === 'NO');
    const silent = parts.find((p) => p.phase === 'down');
    let decision: 'commit' | 'abort';
    if (noVote || silent) {
      decision = 'abort';
      if (silent) {
        t.snap(
          `${now} ms: ${plural(yes, 'YES vote')} arrived, but nothing from ${silent.name}. The coordinator waits ${TIMEOUT} ms for it.`,
          4,
          { yes, missing: silent.name },
        );
        flying = [];
        now += TIMEOUT - HOP;
        tick(parts, TIMEOUT);
      }
      flying = [];
      coord.log.push('abort');
      t.snap(
        noVote
          ? `${now} ms: votes are in: ${parts.map((p) => `${p.name} ${p.vote || 'none'}`).join(', ')}. ${noVote.name} said NO, so the coordinator writes "abort" to its log.`
          : `${now} ms: still no vote from ${silent?.name} after ${TIMEOUT} ms. No answer counts as NO, so the coordinator writes "abort" to its log.`,
        4,
        { yes, decision: 'abort' },
      );
    } else {
      decision = 'commit';
      flying = [];
      coord.log.push('commit');
      t.snap(
        `${now} ms: all ${n} votes are YES. The coordinator writes "commit" to its log – this is the moment the transaction is decided. Even if it crashes now, the log says commit.`,
        3,
        { yes, decision: 'commit' },
      );
    }

    // ---- the coordinator crashes before telling anyone ----
    if (fail === 'coordinator' || fail === 'recover') {
      coord.up = false;
      t.snap(
        `${now} ms: the coordinator crashes right after writing "commit" – before sending it to anyone. Every participant voted YES and holds its locks.`,
        3,
        { decision: 'commit (only in its log)' },
      );
      const rounds = fail === 'coordinator' ? 3 : 2;
      for (let r = 1; r <= rounds; r++) {
        now += 100;
        tick(parts, 100);
        const queued = parts.reduce((s, p) => s + p.queued, 0);
        t.snap(
          r === 1
            ? `${now} ms: the participants have heard nothing. They ask the coordinator – no answer. They ask each other: ${parts.map((p) => `${p.name} says "prepared, I don't know either"`).join('; ')}. Nobody knows the decision, so they are blocked: ${queued} other transactions already queue behind the locks.`
            : `${now} ms: still blocked. Committing alone is unsafe (maybe the coordinator decided abort); aborting alone is unsafe too (it might have decided commit). The locks stay, and the queue grows to ${queued} transactions.`,
          6,
          { blocked: n, waiting: queued, locked: `${now - parts[0].lockedAt} ms` },
        );
      }
      if (fail === 'coordinator') {
        return t.finish(
          `Blocked: all ${n} participants voted YES and now hold their locks for ${now - parts[0].lockedAt} ms and counting, with ${parts.reduce((s, p) => s + p.queued, 0)} transactions waiting. Only the coordinator's log knows the answer (commit). This is the weak spot of two-phase commit; systems run the coordinator on a replicated log (e.g. Raft) so another copy can finish the job.`,
          6,
          {
            messages: sent,
            decision: 'unknown to participants',
            waiting: parts.reduce((s, p) => s + p.queued, 0),
          },
        );
      }
      now += 20;
      tick(parts, 20);
      coord.up = true;
      t.snap(
        `${now} ms: the coordinator restarts and reads its log: begin, commit. The decision was commit, so it sends COMMIT again to every participant.`,
        7,
        { decision: 'commit' },
      );
    }

    // ---- phase 2: the decision ----
    const told = parts
      .map((p, i) => ({ p, i }))
      .filter(({ p }) => p.phase === 'prepared' || p.phase === 'down');
    flying = told.map(({ i }) =>
      msg(
        'dec',
        i,
        decision === 'commit' ? 'COMMIT' : 'ABORT',
        false,
        0.5,
        decision === 'commit' ? 'sorted' : 'swap',
      ),
    );
    sent += told.length;
    t.snap(
      `${now} ms: the coordinator sends ${decision.toUpperCase()} to ${told.map(({ p }) => p.name).join(', ')}${noVote ? ` (${noVote.name} already aborted on its own)` : ''}${silent ? ` – the message to ${silent.name} is lost, it is down` : ''}.`,
      5,
      { decision },
    );
    now += HOP;
    flying = [];
    let acks = 0;
    for (const { p, i } of told) {
      if (p.phase === 'down') continue;
      focus = i;
      p.phase = decision === 'commit' ? 'committed' : 'aborted';
      p.log.push(decision);
      unlock(p);
      acks++;
      flying = [...flying, msg('ack', i, 'ACK', true, 0.3, 'visited')];
      t.snap(
        decision === 'commit'
          ? `${now} ms: ${p.name} makes its change final, logs "commit", unlocks its rows after ${p.heldFor} ms and sends ACK.`
          : `${now} ms: ${p.name} undoes its work (${p.work}), logs "abort", unlocks its rows after ${p.heldFor} ms and sends ACK.`,
        5,
        { participant: p.name, held: `${p.heldFor} ms` },
      );
    }
    focus = -1;
    sent += acks;
    now += HOP;
    flying = flying.map((m) => ({ ...m, at: 0.9 }));
    coord.log.push('end');
    t.snap(
      `${now} ms: ${plural(acks, 'ACK')} arrived. The coordinator logs "end": everyone who took part knows the outcome, so it can forget the transaction.`,
      8,
      { acks },
    );
    flying = [];
    if (silent) {
      now += 50;
      silent.phase = 'aborted';
      silent.log.push('abort');
      t.snap(
        `${now} ms: ${silent.name} restarts. Its log has no "prepared", so it never promised anything and simply aborts its part – no need to ask anyone.`,
        2,
        { participant: silent.name },
      );
    }
    const held = parts.filter((p) => p.heldFor > 0);
    return t.finish(
      `${decision === 'commit' ? 'Committed everywhere' : 'Aborted everywhere'}: ${parts.map((p) => `${p.name} ${p.phase}`).join(', ')}. ${sent} messages (PREPARE, votes, decision, ACK – at most 4 per participant). ${held.length ? `Locks were held for up to ${Math.max(...held.map((p) => p.heldFor))} ms.` : 'No locks were held.'}`,
      8,
      { decision, messages: sent, participants: n },
    );
  },
};

/** Time passes while locks are held: other transactions queue up behind them. */
function tick(parts: Part[], ms: number): void {
  for (const p of parts) if (p.locked) p.queued += Math.round((QUEUE_RATE * ms) / 100);
}

function failureOf(text: string | undefined): Failure {
  return text === 'no' || text === 'participant' || text === 'coordinator' || text === 'recover'
    ? text
    : 'none';
}
