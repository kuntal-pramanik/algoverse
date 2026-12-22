import { Routes } from '@angular/router';
import { TOPICS } from './data/mocks/catalog';
import { PracticeScenario } from './layout/practice-page/practice';
import { SandboxScenario } from './layout/sandbox-page/sandbox';
import { Scenario, defaultsOf } from './layout/scenario-page/scenario';
import { InputError } from './shared/input/parse';
import { Frame, MAX_FRAMES } from './shared/player/frame';
import { seededRandom } from './shared/random/seeded-random';
import { executeLab } from './shared/sandbox/lab-exec';
import { Scene } from './ui/scene-view/scene';

const FEATURES: Record<string, () => Promise<{ default: Routes }>> = {
  searching: () => import('./features/searching/searching.routes'),
  techniques: () => import('./features/techniques/techniques.routes'),
  linear: () => import('./features/linear/linear.routes'),
  hashing: () => import('./features/hashing/hashing.routes'),
  trees: () => import('./features/trees/trees.routes'),
  graphs: () => import('./features/graphs/graphs.routes'),
  strings: () => import('./features/strings/strings.routes'),
  dp: () => import('./features/dp/dp.routes'),
  math: () => import('./features/math/math.routes'),
  geometry: () => import('./features/geometry/geometry.routes'),
  systems: () => import('./features/systems/systems.routes'),
  design: () => import('./features/design/design.routes'),
  os: () => import('./features/os/os.routes'),
  compiler: () => import('./features/compiler/compiler.routes'),
  sorting: () => import('./features/sorting/sorting.routes'),
  games: () => import('./features/games/games.routes'),
  ml: () => import('./features/ml/ml.routes'),
  networks: () => import('./features/networks/networks.routes'),
};

type AnyScenario = Scenario | PracticeScenario | SandboxScenario;

/** Every scenario, found through the real route files. */
async function all(): Promise<[route: string, scenario: AnyScenario][]> {
  const out: [string, AnyScenario][] = [];
  for (const [feature, load] of Object.entries(FEATURES))
    for (const r of (await load()).default) {
      const resolve = r.resolve?.['scenario'] as (() => Promise<AnyScenario>) | undefined;
      if (resolve) out.push([`${feature}/${r.path}`, await resolve()]);
    }
  return out;
}

const scenarios = async () =>
  (await all()).filter(
    (x): x is [string, Scenario] => x[1].kind === 'algorithm' || x[1].kind === 'structure',
  );

function checkFrames(name: string, frames: Frame<Scene>[], code: readonly string[]): void {
  expect(frames.length, name).toBeGreaterThan(0);
  expect(frames.length, name).toBeLessThanOrEqual(MAX_FRAMES);
  for (const f of frames) {
    expect(f.note.length, name).toBeGreaterThan(10);
    expect(f.note, name).not.toMatch(/undefined|NaN|\[object/);
    expect(f.line ?? -1, `${name}: ${f.note}`).toBeLessThan(code.length);
    expect(f.state.panels.length + (f.state.lanes?.length ?? 0), name).toBeGreaterThan(0);
    // panels are tracked by label, drawings by id
    const labels = f.state.panels.map((p) => p.label);
    expect(new Set(labels).size, name).toBe(labels.length);
    for (const p of [f.state, ...(f.state.lanes ?? []).map((l) => l.scene)].flatMap(
      (s) => s.panels,
    )) {
      if (p.kind !== 'graph') continue;
      const ids = new Set(p.nodes.map((n) => n.id));
      expect(ids.size, `${name}: node ids`).toBe(p.nodes.length);
      expect(new Set(p.edges.map((e) => e.id)).size, `${name}: edge ids`).toBe(p.edges.length);
      expect(
        p.edges.every((e) => ids.has(e.from) && ids.has(e.to)),
        `${name}: edge ends`,
      ).toBe(true);
      expect(
        p.nodes.every((n) => Number.isFinite(n.x + n.y)),
        `${name}: positions`,
      ).toBe(true);
    }
  }
}

describe('scenarios', () => {
  it('belong to a catalog topic with the same route', async () => {
    const found = await all();
    expect(found.length).toBeGreaterThan(40);
    for (const [route, s] of found)
      expect(TOPICS.find((t) => t.route === route)?.id, route).toBe(s.topicId);
  });

  it('tell a complete story for the opening example, every example and every choice', async () => {
    for (const [route, s] of await scenarios()) {
      const base = defaultsOf(s);
      if (s.kind === 'algorithm') {
        const inputs = [base, ...(s.examples ?? []).map((e) => ({ ...base, ...e.values }))];
        for (const f of s.fields)
          for (const o of f.options ?? [])
            // switching between preorder and postorder needs a different list
            if (s.topicId !== 'build-tree') inputs.push({ ...base, [f.id]: o.id });
        for (const v of inputs) {
          const frames = s.run(v);
          expect(frames.length, route).toBeGreaterThan(2);
          expect(frames[0].note, route).toMatch(/^Goal/);
          checkFrames(route, frames, s.code(v));
        }
        continue;
      }
      const m = s.create(base);
      for (const [id, value] of s.initial)
        checkFrames(`${route} ${id}`, m.op(id, value), s.code[id]);
      for (const o of s.ops) expect(s.code[o.id]?.length, `${route} ${o.id}`).toBeGreaterThan(1);
    }
  });

  it('accept their own random inputs', async () => {
    for (const [route, s] of await scenarios())
      for (let seed = 1; seed <= 25; seed++) {
        const rand = seededRandom(seed * 7919);
        if (s.kind === 'algorithm') {
          const base = defaultsOf(s);
          const values = { ...base, ...s.random(rand, base) };
          checkFrames(`${route} ${JSON.stringify(values)}`, s.run(values), s.code(values));
          continue;
        }
        const m = s.create(defaultsOf(s));
        const { id } = s.ops[0];
        for (let i = 0; i < 12; i++) {
          const value = s.randomValue(rand);
          try {
            checkFrames(`${route} ${value}`, m.op(id, value), s.code[id]);
          } catch (e) {
            if (!(e instanceof InputError)) throw e; // e.g. "already there" or "full"
          }
        }
      }
  }, 60_000);

  it('practice tasks can be solved step by step, for every choice and random input', async () => {
    for (const [route, s] of await all()) {
      if (s.kind !== 'practice') continue;
      const tasks = s.fields.find((f) => f.kind === 'choice')!.options!.map((o) => o.id);
      for (const task of tasks)
        for (let seed = 1; seed <= 8; seed++) {
          const base = { ...defaultsOf(s), task };
          const rand = seededRandom(seed * 101);
          const ex = s.create(seed === 1 ? base : { ...base, ...s.random(rand, base) });
          let steps = 0;
          while (ex.question() !== null && steps < 200) {
            const wrong = ex.answer('999');
            expect(wrong.right, route).toBe(false);
            expect(wrong.note.length, route).toBeGreaterThan(10);
            const { right, note } = ex.answer(ex.solution());
            expect(right, `${route} ${task}`).toBe(true);
            checkFrames(route, [{ state: ex.view(), note }], []);
            steps++;
          }
          expect(steps, `${route} ${task}`).toBeGreaterThan(1);
          expect(ex.question()).toBeNull();
          expect(ex.summary().length).toBeGreaterThan(10);
        }
    }
  });

  it('sandbox starters run on their own task and end with a verdict', async () => {
    for (const [route, s] of await all()) {
      if (s.kind !== 'sandbox') continue;
      for (const starter of s.starters)
        for (let seed = 1; seed <= 6; seed++) {
          const base = { ...defaultsOf(s), ...starter.values };
          const values = seed === 1 ? base : { ...base, ...s.random(seededRandom(seed), base) };
          const result = executeLab(starter.code, s.prepare(values), 1500);
          expect(result.error, `${route} ${starter.id}`).toBeNull();
          const frames = s.frames(values, result);
          expect(frames[0].note).toMatch(/^Goal/);
          checkFrames(`${route} ${starter.id}`, frames, []);
        }
      const broken = s.frames(defaultsOf(s), {
        ops: [],
        returned: null,
        error: 'Error: x',
        truncated: false,
      });
      expect(broken.at(-1)!.note).toContain('Your code stopped');
    }
  });

  it('reject empty and nonsense input with a readable message', async () => {
    for (const [route, s] of await scenarios()) {
      const typed = s.fields.filter((f) => !f.options);
      for (const junk of ['', '???', '-99999', 'a,b,,c>>']) {
        const values = { ...defaultsOf(s), ...Object.fromEntries(typed.map((f) => [f.id, junk])) };
        const tries =
          s.kind === 'algorithm'
            ? [() => s.run(values)]
            : s.ops
                .filter((o) => o.needsValue)
                .map((o) => () => s.create(defaultsOf(s)).op(o.id, junk));
        for (const attempt of tries)
          try {
            attempt();
          } catch (e) {
            expect(e, `${route} "${junk}"`).toBeInstanceOf(InputError);
            expect((e as Error).message.length).toBeGreaterThan(10);
          }
      }
    }
  });
});
