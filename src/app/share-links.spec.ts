import { By, Title } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { TitleStrategy, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { TopicTitleStrategy } from './core/services/topic-title';
import { TOPICS } from './data/mocks/catalog';
import { VisualizerTemplate } from './layout/visualizer-template/visualizer-template';

/** Opens an address with the real routes and returns what the page shows and shares. */
async function open(url: string) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes, withComponentInputBinding()),
      { provide: TitleStrategy, useExisting: TopicTitleStrategy },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  await harness.fixture.whenStable();
  const template = harness.fixture.debugElement.query(By.directive(VisualizerTemplate))
    .componentInstance as VisualizerTemplate;
  const player = template.player();
  if (player.playing()) player.toggle();
  return {
    title: TestBed.inject(Title).getTitle(),
    params: new URL(template.shareUrl()).searchParams,
    index: player.index(),
    frames: JSON.stringify(player.frames()),
  };
}

/** A solved sudoku with three blanks, so the solver has little to do. */
const SUDOKU = '000678912672195348198342567859761423426853791713924856961537284287419635345286179';

/** One non-default input per page (or page variant); each must survive being shared. */
const INPUTS: readonly [route: string, query: Record<string, string>][] = [
  ['sorting/quick', { values: '9,2,7,1' }],
  ['sorting/race', { left: 'heap', right: 'merge', values: '4,1,3,2' }],
  ['sorting/timsort', { values: '9,2,7,1,5' }],
  ['graphs/zero-one-bfs', { edges: 'A-B 0, B-C 1, A-C 1', start: 'B', target: 'C' }],
  ['graphs/euler-path', { graph: 'postman' }],
  ['graphs/pathfinding', { algo: 'jps', grid: '40e3w500e2h50e', start: '2', end: '590' }],
  ['searching/search-race', { left: 'jump', right: 'ternary', values: '1, 4, 9', target: '9' }],
  ['graphs/path-race', { layout: 'maze', seed: '42', right: 'jps' }],
  ['graphs/graph-race', { left: 'bfs', right: 'dfs', start: 'C' }],
  ['trees/tree-race', { left: 'treap', right: 'splay', keys: '5, 2, 8' }],
  ['searching/quickselect', { values: '9, 4, 6, 1', k: '2' }],
  ['searching/binary-search-answer', { weights: '4, 2, 6, 1', days: '2' }],
  ['techniques/merge-intervals', { intervals: '1-2, 2-9, 11-12' }],
  ['techniques/trapping-rain', { heights: '4, 0, 2, 5' }],
  ['linear/reverse-k-group', { list: '1, 2, 3, 4', k: '2' }],
  ['hashing/lfu-cache', { capacity: '2', ops: 'put:A%3D1;get:A;put:B%3D2;put:C%3D3' }],
  ['trees/running-median', { stream: '4, 1, 9' }],
  ['trees/skip-list', { ops: 'insert:5%2C3%2C8;delete:3' }],
  ['trees/b-plus-tree', { ops: 'insert:1%2C2%2C3%2C4%2C5;range:2-4' }],
  ['trees/lazy-segment-tree', { values: '1, 2, 3', ops: 'add:0-1%20%2B4;sum:0-2' }],
  ['trees/build-tree', { mode: 'post', order: 'B, C, A', inorder: 'B, A, C' }],
  ['strings/aho-corasick', { patterns: 'ab, b', text: 'abba' }],
  ['dp/tsp', { dist: '0 1 2; 1 0 3; 2 3 0' }],
  ['math/fft', { values: '1, 0, -1, 0' }],
  ['geometry/voronoi', { sites: '10,10 90,90' }],
  ['systems/rate-limiter', { mode: 'sliding', times: '1, 2, 3', limit: '2' }],
  ['os/fcfs', { arrivals: '0, 4', bursts: '3, 2' }],
  ['os/shortest-job', { mode: 'srtf', arrivals: '0, 1', bursts: '5, 2' }],
  ['os/round-robin', { quantum: '3', cost: '1' }],
  ['os/priority', { mode: 'waits', age: '5' }],
  ['os/scheduling-race', { left: 'srtf', right: 'ageing', by: 'response' }],
  ['os/feedback-queue', { slice: '1', boost: '9' }],
  ['os/fair-scheduler', { weights: '3, 1, 1, 2' }],
  ['os/page-replacement', { policy: 'clock', refs: '1, 2, 3, 1, 4' }],
  ['os/belady-anomaly', { policy: 'lru', size: '2' }],
  ['os/virtual-addresses', { size: '64', addresses: '100, 20' }],
  ['os/page-tables', { levels: '3', find: '61' }],
  ['os/memory-fit', { fit: 'best', ops: 'A10, B20, -A, C5' }],
  ['os/buddy-allocator', { total: '128', ops: 'A9, B30, -A' }],
  ['os/thrashing', { view: 'window', window: '3' }],
  ['os/race-condition', { mode: 'lock', turns: 'ABBA' }],
  ['os/peterson', { variant: 'flags', turns: 'AB' }],
  ['os/semaphore', { permits: '3' }],
  ['os/producer-consumer', { order: 'wrong', turns: 'PPC', size: '1' }],
  ['os/readers-writers', { rule: 'fair' }],
  ['os/dining-philosophers', { plan: 'waiter', n: '4', turns: '1, 2, 3, 4' }],
  ['os/bankers-algorithm', { request: '1: 1 0 2' }],
  ['os/deadlock-detection', { edges: 'R1>P1, P2>R1' }],
  ['os/disk-scheduling', { policy: 'cscan', way: 'down' }],
  ['os/file-allocation', { method: 'inode', read: 'E5' }],
  ['os/raid', { level: '4', fail: '1' }],
  ['os/journaling', { mode: 'journal', crash: '5', order: 'B, D, I' }],
  ['systems/consistent-hashing', { replicas: '2', ops: 'add:S1;key:ann;add:S2' }],
  ['searching/binary', { values: '1,4,9,16,25', target: '16' }],
  ['linear/array', { ops: 'load:5,6,7;insert:1:42;delete:0' }],
  ['linear/stack', { ops: 'load:1,2:5;push:9;check:([)]' }],
  ['linear/queue', { ops: 'mode:linear;enqueue:4;dequeue' }],
  ['linear/deque', { ops: 'load:1,2;pushBack:3;popFront' }],
  ['linear/linked-list', { ops: 'mode:doubly;head:1;tail:2;insertAt:1:8;reverse' }],
  ['linear/cycle-detection', { list: '5,6,7,8', loop: '1' }],
  ['linear/merge-lists', { a: '1,5', b: '2,3,9' }],
  ['techniques/sliding-window', { mode: 'fixed', input: '4, 1, 7, 3, 9', param: '2' }],
  ['techniques/prefix-sum', { input: '3, 1, 4, 1, 5', extra: '0-2, 1-4' }],
  ['strings/kmp', { text: 'ABABABC', pattern: 'ABABC' }],
  ['strings/rabin-karp', { text: 'HELLOWORLD', pattern: 'WORLD', q: '13' }],
  ['trees/bst', { ops: 'build:5,3,8,1;delete:3;inorder' }],
  ['trees/avl', { ops: 'build:1,2,3,4;insert:5;delete:1' }],
  ['trees/red-black', { ops: 'random:77;insert:100;delete:100' }],
  ['trees/b-tree', { ops: 'order:5;build:1,2,3,4,5,6,7,8;delete:4' }],
  ['trees/heap', { ops: 'kind:max;build:4,9,2;insert:7;extract' }],
  ['trees/trie', { ops: 'build:cat,car;insert:cart;prefix:ca' }],
  ['trees/segment-tree', { ops: 'build:1,2,3,4;update:2:9;query:1:3' }],
  ['trees/fenwick', { ops: 'build:1,2,3,4;update:2:9;range:2:4' }],
  ['trees/union-find', { ops: 'resize:6;union:1:2;union:2:3;find:3' }],
  ['trees/lca', { ops: 'method:lifting;build:8,4,12,2,6;query:2:6' }],
  ['hashing/hash-table', { ops: 'mode:linear;size:11;insert:22;random:5;remove:22' }],
  ['hashing/lru-cache', { ops: 'capacity:2;put:1:5;get:1;put:2:6;put:3:7' }],
  ['hashing/bloom-filter', { ops: 'configure:20:2;insert:owl;query:fox' }],
  ['graphs/dijkstra', { graph: 'city', start: 'C', target: 'H' }],
  ['graphs/dijkstra', { edges: 'S>A 1, S>B 4, B>A -4, A>C 1', start: 'S', fail: '1' }],
  ['graphs/bfs', { edges: 'A-B, B-C, A-D', at: 'A:40:50,B:90:20,C:150:60,D:60:120', start: 'B' }],
  ['graphs/max-flow', { edges: 'S>A 3, A>T 2, S>T 1', start: 'S', target: 'T' }],
  ['graphs/pathfinding', { algo: 'bfs', grid: '40e3w500e2h50e', start: '2', end: '590' }],
  ['greedy/activity-selection', { input: 'A 1-4, B 3-5, C 5-7' }],
  ['greedy/coin-change', { input: '1, 3, 4', n: '6' }],
  ['dp/fibonacci', { n: '7', approach: 'memo' }],
  ['dp/lcs', { a: 'CAT', b: 'CART', approach: 'memo' }],
  ['dp/knapsack', { weights: '2, 3', values: '4, 5', capacity: '5' }],
  ['dp/subset-sum', { set: '1, 5, 11, 5', target: '9', partition: '1' }],
  ['dp/min-path-sum', { grid: '1 2; 3 4' }],
  ['dp/word-break', { text: 'catsand', dict: 'cat, cats, and, sand' }],
  ['backtracking/n-queens', { n: '5' }],
  ['backtracking/hanoi', { disks: '4' }],
  ['backtracking/sudoku', { puzzle: SUDOKU }],
  ['backtracking/subsets', { mode: 'permutations', items: '4,5' }],
  ['backtracking/rat-maze', { maze: '1100,0110,0011,0001' }],
  ['backtracking/graph-coloring', { colors: '2', edges: 'A-B,B-C' }],
  ['backtracking/knights-tour', { n: '5', strategy: 'plain' }],
  ['backtracking/combination-sum', { candidates: '2,5', target: '9' }],
  ['backtracking/word-search', { board: 'CAT DOG', word: 'CAT' }],
  ['math/sieve', { n: '20' }],
  ['math/gcd', { a: '84', b: '30' }],
  ['math/fast-power', { a: '5', n: '9', m: '100' }],
  ['math/bits', { op: 'xor', a: '9', b: '5', k: '1', width: '16' }],
  ['math/base-conversion', { value: '1F', from: '16', to: '2' }],
  ['geometry/convex-hull', { mode: 'jarvis', points: '10,10 50,80 90,20 50,30' }],
  ['geometry/closest-pair', { points: '10,10 50,80 52,81 90,20' }],
  [
    'analysis/complexity-lab',
    {
      family: 'searching',
      algorithms: 'linear,binary',
      shape: 'hit',
      scale: 'log',
      sizes: '10,20,40',
      seed: '7',
    },
  ],
  ['design/load-balancer', { mode: 'least', down: '2' }],
  ['design/caching-strategies', { mode: 'back', capacity: '3' }],
  ['design/cdn', { ttl: '20' }],
  ['design/message-queue', { consumers: '3' }],
  [
    'design/partitioned-log',
    { partitions: '2', ops: 'produce:ann%3A1%2C%20bob%3A2;join:billing;poll:billing' },
  ],
  ['design/circuit-breaker', { failures: '2' }],
  ['design/back-pressure', { mode: 'block', capacity: '4' }],
  ['design/queueing-utilisation', { seed: '42' }],
  ['design/sharding', { strategy: 'hash', shards: '3' }],
  ['design/replication', { ops: 'write:5;tick;write:8;crash' }],
  ['design/quorums', { w: '2', r: '2' }],
  ['design/cap-theorem', { mode: 'ap' }],
  ['design/transaction-isolation', { anomaly: 'phantom', level: 's' }],
  ['design/write-ahead-log', { mode: 'none', crash: '3' }],
  ['design/query-planner', { query: '100-400' }],
  ['design/unique-ids', { method: 'counter', counter: 'local' }],
  ['design/raft', { servers: '3', ops: 'write:x%3D1;crash:leader;time' }],
  ['design/two-phase-commit', { failure: 'coordinator', who: '3' }],
  ['design/saga', { mode: 'choreography', fail: 'hotel', nights: '3' }],
  ['design/gossip', { n: '16', fanout: '2', seed: '5' }],
  ['design/vector-clocks', { compare: 'A1, C2' }],
  ['design/crdt', { type: 'orset' }],
  ['design/hyperloglog', { b: '6', extra: '5000', seed: '7' }],
  ['design/count-min-sketch', { width: '8' }],
  ['design/geohash-quadtree', { mode: 'quadtree', k: '1' }],
  ['design/inverted-index', { mode: 'or', query: 'mat birds' }],
  ['design/url-shortener', { stage: 'many', ratio: '3' }],
  ['design/news-feed', { mode: 'hybrid', threshold: '3' }],
  [
    'design/chat-system',
    { ops: 'connect:ann;connect:bob;drop:bob;send:ann%3Ebob%20hi;tick;tick;tick;connect:bob' },
  ],
  ['design/ride-hailing', { answer: 'two', seed: '23' }],
  ['design/video-streaming', { rule: 'buffer', source: 'origin' }],
  ['design/design-board', { ops: 'load:2000;app:4;cache:80' }],
  ['compiler/tokenizer', { rule: 'first' }],
  ['compiler/regex-to-nfa', { pattern: 'a(b|c)*' }],
  ['compiler/regex-playground', { goal: 'find', machine: 'nfa' }],
  ['compiler/shunting-yard', { expr: '2 ^ 3 ^ 2' }],
  ['compiler/lr-parsing', { kind: 'lalr' }],
  ['compiler/first-follow', { grammar: 'S -> a S b | ε' }],
  ['compiler/type-inference', { term: 'fun x -> x + 1' }],
  ['compiler/constant-folding', { program: 'let a = 2 * 3; ⏎ print a + 1;' }],
  ['compiler/loop-optimisations', { opt: 'unroll' }],
  ['compiler/register-allocation', { k: '2' }],
  ['compiler/instruction-selection', { mode: 'naive' }],
  ['compiler/garbage-collection', { mode: 'copying', roots: 'A' }],
  ['compiler/reference-counting', { ops: 'new A, new B, A>B, drop B, drop A' }],
  ['sorting/external-merge-sort', { memory: '6', k: '2' }],
  ['hashing/cuckoo-hashing', { size: '5' }],
  ['systems/reservoir-sampling', { k: '2', seed: '42' }],
  ['strings/suffix-automaton', { text: 'abbb', query: 'bb' }],
  ['dp/convex-hull-trick', { h: '2 9 10 30 31', c: '40' }],
  ['trees/interval-kd-tree', { mode: 'kd', target: '5,5' }],
  [
    'trees/persistent-segment-tree',
    { values: '1, 2, 3, 4', ops: 'update:2%3D7;update:v0%3A%201%3D5;sum:v1%3A%201-3' },
  ],
  [
    'trees/fib-pairing-heap',
    { kind: 'pairing', ops: 'insert:5%2C3%2C8;delete-min;decrease:8%201' },
  ],
  ['trees/heavy-light', { u: '1', v: '12' }],
  ['games/minimax', { mode: 'alphabeta', board: 'XOX/.O./X..' }],
  ['games/mcts', { iterations: '20', seed: '5' }],
  ['graphs/min-cut', { trials: '3', seed: '7' }],
  ['graphs/hungarian', { goal: 'max' }],
  ['graphs/min-cost-flow', { demand: '4' }],
  ['graphs/johnson', { edges: 'A>B 1, B>C -3, C>A 1, C>D 2' }],
  ['ml/k-means', { init: 'plusplus', seed: '4' }],
  ['ml/gradient-descent', { mode: 'line', method: 'momentum', rate: '0.02' }],
  ['ml/neural-network', { model: 'network', gate: 'xor', epochs: '300' }],
  ['ml/decision-tree', { criterion: 'entropy', depth: '2' }],
  ['networks/tcp-sliding-window', { mode: 'sr', lost: '3 6' }],
  ['networks/tcp-congestion', { variant: 'tahoe', ssthresh: '8' }],
  ['networks/crc-hamming', { mode: 'hamming', data: '1011', flip: '6' }],
  ['networks/diffie-hellman-rsa', { mode: 'rsa', rp: '61', rq: '53', e: '17', msg: '42' }],
  ['networks/sha-256', { message: 'hello', avalanche: 'off' }],
];

describe('shared links', () => {
  it('reopen the default run of every topic and give each one its own title', async () => {
    const titles = new Set<string>();
    for (const t of TOPICS) {
      const first = await open('/' + t.route);
      titles.add(first.title);
      const again = await open(`/${t.route}?${first.params}`);
      expect(again.frames === first.frames, `${t.route}?${first.params}`).toBe(true);
    }
    expect(titles.size).toBe(TOPICS.length);
  }, 120_000);

  for (const [route, query] of INPUTS) {
    it(`keep the input of ${route} (${Object.keys(query).join(', ')})`, async () => {
      const first = await open(`/${route}?${new URLSearchParams(query)}`);
      for (const [k, v] of Object.entries(query)) expect(first.params.get(k)).toBe(v);
      const standard = await open('/' + route);
      expect(first.frames === standard.frames).toBe(false);
      const params = new URLSearchParams(first.params);
      params.set('step', '2');
      const again = await open(`/${route}?${params}`);
      expect(again.frames === first.frames).toBe(true);
      expect(again.index).toBe(1);
    });
  }

  it('survive nonsense without breaking the page', async () => {
    for (const url of [
      '/linear/array?ops=access:999;insert:x:y;load:;nope:1;%25',
      '/linear/stack?ops=pop;pop;pop;pop;pop;pop;peek;push',
      '/trees/bst?ops=build:a,b;insert;delete:-5;constructor:1',
      '/hashing/hash-table?ops=mode:foo;size:9999;insert',
      '/graphs/pathfinding?grid=9999e&start=-1&end=abc&algo=zzz',
      '/dp/knapsack?weights=99999&values=x&capacity=-4',
      '/math/bits?op=boom&a=-1&width=99',
      '/backtracking/rat-maze?maze=9,9',
      '/geometry/convex-hull?points=oops',
      '/analysis/complexity-lab?sizes=1&algorithms=zzz&seed=x',
      '/trees/treap?ops=insert:x;delete;zzz:1;search:999999',
      '/systems/lsm-tree?capacity=999&ops=put:=',
      '/geometry/sweep-line?segments=1,1',
      '/dp/digit-dp?n=-5&sum=abc',
    ])
      expect((await open(url)).title).toContain('AlgoVerse');
  });
});
