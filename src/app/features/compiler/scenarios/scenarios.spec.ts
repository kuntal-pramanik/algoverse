import { AlgorithmScenario, defaultsOf } from '../../../layout/scenario-page/scenario';
import { InputError } from '../../../shared/input/parse';
import { exprTokens, toPostfix } from './expr';
import { significant, tokenize } from './lexer';
import {
  alphabetOf,
  closure,
  Dfa,
  dfaAccepts,
  minimise,
  move,
  Nfa,
  parseRegex,
  subsetConstruction,
  thompson,
} from './regex';
import { AMBIGUOUS_GRAMMARS } from './ambiguous-grammars';
import { compileBytecode, execute } from './bytecode';
import { cheney, GARBAGE_COLLECTION, markSweep, minor } from './garbage-collection';
import { parseHeap } from './heap';
import { INSTRUCTION_SELECTION, readStore, select } from './instruction-selection';
import { leaked, parseOps, REFERENCE_COUNTING, runRc } from './reference-counting';
import { colour, interference, REGISTER_ALLOCATION } from './register-allocation';
import { STACK_MACHINE } from './stack-machine';
import { check, lower, TINY_COMPILER } from './tiny-compiler';
import { COMMON_SUBEXPRESSIONS } from './common-subexpressions';
import { CONSTANT_FOLDING, optimise } from './constant-folding';
import { CONTROL_FLOW_GRAPH } from './control-flow-graph';
import { LIVENESS_ANALYSIS } from './liveness-analysis';
import { hoist, LOOP_OPTIMISATIONS, unroll } from './loop-optimisations';
import { oneLineProgram, parseProgram, SAMPLE_PROGRAMS } from './mini';
import { SSA_FORM } from './ssa-form';
import { SYMBOL_TABLE } from './symbol-table';
import { basicBlocks, genTac, runTac } from './tac';
import { THREE_ADDRESS_CODE } from './three-address-code';
import { TYPE_CHECKING } from './type-checking';
import { TYPE_INFERENCE } from './type-inference';
import { CYK, ENGLISH } from './cyk';
import { DFA_MINIMISATION } from './dfa-minimisation';
import { FIRST_FOLLOW } from './first-follow';
import {
  augment,
  EXPR_GRAMMAR,
  firstFollow,
  LL_GRAMMAR,
  lrStates,
  parseGrammar,
  parseTrees,
} from './grammar';
import { LL1_PARSING } from './ll1-parsing';
import { LR_PARSING } from './lr-parsing';
import { bracketed, PRATT_PARSING, prattParse } from './pratt-parsing';
import { RECURSIVE_DESCENT } from './recursive-descent';
import { SYNTAX_TREE } from './syntax-tree';
import { NFA_TO_DFA } from './nfa-to-dfa';
import { REGEX_PLAYGROUND } from './regex-playground';
import { REGEX_TO_NFA } from './regex-to-nfa';
import { SHUNTING_YARD } from './shunting-yard';
import { TOKENIZER } from './tokenizer';

/** Variables shown on the last step of a run. */
export const end = (s: AlgorithmScenario, values: Record<string, string> = {}) =>
  s.run({ ...defaultsOf(s), ...values }).at(-1)!.vars!;

/** Runs an NFA on a text by following sets of states. */
function nfaAccepts(nfa: Nfa, text: string): boolean {
  let set = closure(nfa, [nfa.start]);
  for (const c of text) set = closure(nfa, move(nfa, set, c));
  return set.includes(nfa.accept);
}

/** Whether a DFA, started in state `s`, accepts the text. */
function runFrom(dfa: Dfa, s: number | undefined, text: string): boolean {
  for (const c of text) s = s === undefined ? undefined : dfa.next[s][c];
  return s !== undefined && dfa.accepting[s];
}

/** Every text over the alphabet up to a length, for brute-force comparisons. */
function texts(alphabet: readonly string[], max: number): string[] {
  const out = [''];
  for (const s of out) if (s.length < max) for (const c of alphabet) out.push(s + c);
  return out;
}

const PATTERNS = [
  '(a|b)*abb',
  'ab*c',
  'a(b|c)+',
  '(ab)?c',
  'go+d|bad',
  '(a|bc)*d',
  'a**',
  '(a|b)?(a|b)?',
];

describe('tokenizer', () => {
  const kinds = (s: string, longest = true) =>
    tokenize(s, longest)
      .filter((t) => t.kind !== 'space')
      .map((t) => `${t.kind}:${t.text}`);

  it('takes the longest match and lets keywords win ties', () => {
    expect(kinds('iffy <= if')).toEqual(['name:iffy', 'operator:<=', 'keyword:if']);
    expect(kinds('x//c\ny')).toEqual(['name:x', 'comment://c', 'name:y']);
  });

  it('cuts in the wrong place when the first rule wins', () => {
    expect(kinds('iffy <= 1', false)).toEqual([
      'keyword:if',
      'name:fy',
      'operator:<',
      'operator:=',
      'number:1',
    ]);
  });

  it('reports unknown characters and keeps going', () => {
    expect(kinds('a # b')).toEqual(['name:a', 'error:#', 'name:b']);
    expect(() => significant('a # b')).toThrow(InputError);
    expect(end(TOKENIZER, { source: 'a # b' })).toMatchObject({ tokens: 3, errors: 1 });
    expect(end(TOKENIZER)).toMatchObject({ tokens: 20, errors: 0 });
  });
});

describe('regular expressions and automata', () => {
  it('parse with the usual precedence and reject broken patterns', () => {
    expect(parseRegex('ab|c').kind).toBe('alt');
    expect(parseRegex('ab*').kind).toBe('cat');
    for (const bad of ['', '(a', 'a)', '*a', 'a||b', 'A', '()'])
      expect(() => parseRegex(bad), bad).toThrow(InputError);
  });

  it("Thompson's NFA accepts exactly the texts the pattern describes", () => {
    for (const p of PATTERNS) {
      const re = parseRegex(p);
      const { nfa } = thompson(re);
      const js = new RegExp(`^(${p.replace(/\*\*/g, '*')})$`);
      for (const s of texts(alphabetOf(re), 6))
        expect(nfaAccepts(nfa, s), `${p} on "${s}"`).toBe(js.test(s));
      expect(nfa.states.length).toBeLessThanOrEqual(2 * p.length + 2);
      expect(new Set(nfa.states.map((s) => `${s.x},${s.y}`)).size, p).toBe(nfa.states.length);
    }
    expect(end(REGEX_TO_NFA)).toMatchObject({ states: 14, arrows: 16 });
  });

  it('subset construction and minimisation keep the language', () => {
    for (const p of PATTERNS) {
      const re = parseRegex(p);
      const { nfa } = thompson(re);
      const dfa = subsetConstruction(nfa, alphabetOf(re));
      for (const s of texts(alphabetOf(re), 6))
        expect(dfaAccepts(dfa, s), `${p} "${s}"`).toBe(nfaAccepts(nfa, s));
      const groups = minimise(dfa);
      // states of one group behave the same on every text
      for (let a = 0; a < groups.length; a++)
        for (let b = 0; b < groups.length; b++) {
          const same = texts(alphabetOf(re), 4).every(
            (s) => runFrom(dfa, a, s) === runFrom(dfa, b, s),
          );
          expect(groups[a] === groups[b], `${p}: ${a} and ${b}`).toBe(same);
        }
    }
    const abb = parseRegex('(a|b)*abb');
    const dfa = subsetConstruction(thompson(abb).nfa, ['a', 'b']);
    expect(dfa.sets.length).toBe(5);
    expect(new Set(minimise(dfa)).size).toBe(4);
  });
});

describe('automata topics', () => {
  it('build the textbook DFA and minimise it', () => {
    expect(end(NFA_TO_DFA)).toMatchObject({ 'NFA states': 14, 'DFA states': 5, accepting: 'E' });
    expect(end(DFA_MINIMISATION)).toMatchObject({ before: 5, after: 4 });
    expect(end(DFA_MINIMISATION, { pattern: 'ab|cb' })).toMatchObject({ before: 5, after: 3 });
    expect(end(DFA_MINIMISATION, { pattern: '(a|b)*' })['after']).toBe(1);
  });

  it('refuse patterns whose DFA is too large to draw', () => {
    expect(() => NFA_TO_DFA.run({ pattern: '(a|b)*a(a|b)(a|b)(a|b)(a|b)' })).toThrow(InputError);
  });

  it('run the playground on the DFA and on the NFA with the same answers', () => {
    for (const machine of ['dfa', 'nfa']) {
      expect(end(REGEX_PLAYGROUND, { machine })['match']).toBe(true);
      expect(end(REGEX_PLAYGROUND, { machine, text: 'abba' })['match']).toBe(false);
      expect(end(REGEX_PLAYGROUND, { machine, text: '' })['match']).toBe(false);
      const found = REGEX_PLAYGROUND.run({
        ...defaultsOf(REGEX_PLAYGROUND),
        machine,
        goal: 'find',
        pattern: 'go+d',
        text: 'god good goood gd',
      }).at(-1)!;
      expect(found.vars!['matches']).toBe(3);
      expect(found.note).toContain('"goood"');
    }
  });
});

describe('shunting yard', () => {
  const postfix = (s: string) => toPostfix(exprTokens(s)).join(' ');

  it('respects precedence, grouping and brackets', () => {
    expect(postfix('3 + 4 * 2 - 1')).toBe('3 4 2 * + 1 -');
    expect(postfix('2 ^ 3 ^ 2')).toBe('2 3 2 ^ ^');
    expect(postfix('8 - 3 - 2')).toBe('8 3 - 2 -');
    expect(postfix('(1 + 2) * (3 + 4)')).toBe('1 2 + 3 4 + *');
  });

  it('evaluates the postfix', () => {
    expect(end(SHUNTING_YARD)).toMatchObject({ postfix: '3 4 2 * + 1 -', value: 10 });
    expect(end(SHUNTING_YARD, { expr: '2 ^ 3 ^ 2' })['value']).toBe(512);
    expect(end(SHUNTING_YARD, { expr: '8 - 3 - 2' })['value']).toBe(3);
    expect(end(SHUNTING_YARD, { expr: '1 / 0' })['value']).toBeUndefined();
  });

  it('rejects unbalanced or half-finished expressions', () => {
    for (const bad of ['(1 + 2', '1 + 2)', '1 +', '1 2', '-3', '1 $ 2'])
      expect(() => SHUNTING_YARD.run({ expr: bad }), bad).toThrow(InputError);
  });
});

const ASSIGN = 'S → L = R | R; L → * R | id; R → L';

describe('grammars and parsers', () => {
  const sets = (m: Map<string, Set<string>>, k: string) => [...m.get(k)!].sort().join(' ');

  it('compute the textbook FIRST and FOLLOW sets', () => {
    const { first, follow } = firstFollow(parseGrammar(LL_GRAMMAR));
    expect(sets(first, 'E')).toBe('( id');
    expect(sets(first, "E'")).toBe('+ ε');
    expect(sets(follow, 'E')).toBe('$ )');
    expect(sets(follow, 'T')).toBe('$ ) +');
    expect(sets(follow, 'F')).toBe('$ ) * +');
    expect(end(FIRST_FOLLOW)["FIRST(T')"]).toBe('* ε');
  });

  it('reject broken grammars and unknown tokens', () => {
    for (const bad of ['E', 'e → a', 'S → A', 'S → a ε', 'S → $'])
      expect(() => parseGrammar(bad), bad).toThrow(InputError);
    expect(() => LL1_PARSING.run({ ...defaultsOf(LL1_PARSING), input: 'id ? id' })).toThrow(
      InputError,
    );
  });

  it('LL(1) and recursive descent accept good input and stop at errors', () => {
    for (const s of [LL1_PARSING, RECURSIVE_DESCENT]) {
      expect(end(s)['accepted']).toBe(true);
      expect(end(s, { input: '( id + id ) * id' })['accepted']).toBe(true);
      expect(end(s, { input: 'id + * id' })['accepted']).toBe(false);
      expect(end(s, { input: '( id + id' })['accepted']).toBe(false);
    }
    expect(end(LL1_PARSING, { grammar: EXPR_GRAMMAR })['conflicts']).toBeGreaterThan(0);
    expect(end(RECURSIVE_DESCENT, { grammar: EXPR_GRAMMAR })['left-recursive']).toBe('E');
  });

  it('Pratt parsing groups by binding power', () => {
    const tree = (s: string) => bracketed(prattParse(exprTokens(s, true)));
    expect(tree('1 + 2 * 3 - 4')).toBe('((1 + (2 * 3)) - 4)');
    expect(tree('-2 ^ 2')).toBe('(-(2 ^ 2))');
    expect(tree('-2 * 3')).toBe('((-2) * 3)');
    expect(tree('2 ^ 3 ^ 2')).toBe('(2 ^ (3 ^ 2))');
    expect(tree('a * (b + c)')).toBe('(a * (b + c))');
    for (const s of ['1 + 2 * 3 - 4', '-2 ^ 2', 'a * (b + c) - -d'])
      expect(end(PRATT_PARSING, { expr: s })['tree']).toBe(tree(s));
  });

  it('LR tables: LR(0) and SLR conflicts where the textbook has them', () => {
    expect(lrStates(augment(parseGrammar(EXPR_GRAMMAR)), 'slr').length).toBe(12);
    expect(end(LR_PARSING)['accepted']).toBe(true);
    expect(end(LR_PARSING, { input: 'id + * id' })['accepted']).toBe(false);
    expect(end(LR_PARSING, { kind: 'lr0' })['conflicts']).toBeGreaterThan(0);
    expect(end(LR_PARSING, { kind: 'slr', grammar: ASSIGN, input: 'id = * id' })['conflicts']).toBe(
      1,
    );
    expect(end(LR_PARSING, { kind: 'lalr', grammar: ASSIGN, input: 'id = * id' })['accepted']).toBe(
      true,
    );
    expect(lrStates(augment(parseGrammar(ASSIGN)), 'lalr').length).toBe(10);
    expect(end(LR_PARSING, { kind: 'lalr' })['accepted']).toBe(true);
  });

  it('CYK decides membership', () => {
    expect(end(CYK)['fits']).toBe(true);
    expect(end(CYK, { input: 'she fish eats' })['fits']).toBe(false);
    const anbn = 'S → A B | A C; C → S B; A → a; B → b';
    expect(end(CYK, { grammar: anbn, input: 'a a a b b b' })['fits']).toBe(true);
    expect(end(CYK, { grammar: anbn, input: 'a a b b b' })['fits']).toBe(false);
    expect(() => CYK.run({ grammar: 'S → a S b | a b', input: 'a b' })).toThrow(InputError);
    void ENGLISH;
  });

  it('find two trees exactly when a sentence is ambiguous', () => {
    expect(end(AMBIGUOUS_GRAMMARS)['trees']).toBe(2);
    expect(end(AMBIGUOUS_GRAMMARS, { grammar: EXPR_GRAMMAR })['trees']).toBe(1);
    expect(end(AMBIGUOUS_GRAMMARS, { input: 'id' })['trees']).toBe(1);
    expect(end(AMBIGUOUS_GRAMMARS, { input: 'id id' })['trees']).toBe(0);
    const dangling = 'S → if c then S | if c then S else S | go';
    expect(
      parseTrees(parseGrammar(dangling), 'if c then if c then go else go'.split(' '), 5).length,
    ).toBe(2);
  });

  it('the AST keeps only operators and values', () => {
    expect(end(SYNTAX_TREE)).toMatchObject({ 'parse tree': 13, AST: 5 });
    expect(end(SYNTAX_TREE, { expr: '(a + b) * c' })['AST']).toBe(5);
  });
});

const prog = (p: string) => ({ program: oneLineProgram(p) });
const OUTPUTS = ['120', '10', '22', '30'];

describe('the small language', () => {
  it('parses programs and reports errors with their line', () => {
    expect(parseProgram(SAMPLE_PROGRAMS[0]).length).toBe(4);
    expect(() => parseProgram('let x = ;')).toThrow(/Line 1/);
    expect(() => parseProgram('let x = 1;\nprint (x;')).toThrow(/Line 2/);
    expect(() => parseProgram('while x { }')).toThrow(InputError);
  });

  it('three-address code runs and prints what the program prints', () => {
    SAMPLE_PROGRAMS.forEach((p, i) =>
      expect(runTac(genTac(parseProgram(p))).output.join(' ')).toBe(OUTPUTS[i]),
    );
    expect(end(THREE_ADDRESS_CODE)['output']).toBe('10'); // b = 6 * 3 = 18 > 10, prints 18 − 8
    expect(end(THREE_ADDRESS_CODE, prog(SAMPLE_PROGRAMS[0]))['output']).toBe('120');
  });
});

describe('meaning', () => {
  it('links names to the right scope and reports missing ones', () => {
    expect(end(SYMBOL_TABLE)['errors']).toBe(1);
    expect(
      end(
        SYMBOL_TABLE,
        prog('let a = 1;\nif (a > 0) {\n  let b = a * 2;\n  print b;\n}\nprint b;'),
      )['errors'],
    ).toBe(1);
    expect(end(SYMBOL_TABLE, prog('let x = 1;\nlet x = 2;'))['errors']).toBe(1);
    expect(end(SYMBOL_TABLE, prog(SAMPLE_PROGRAMS[0]))['errors']).toBe(0);
  });

  it('type checking finds exactly the type errors', () => {
    expect(end(TYPE_CHECKING)['errors']).toBe(2);
    expect(end(TYPE_CHECKING, prog('let x = true;\nx = 1;\nprint -x;'))['errors']).toBe(2);
    expect(end(TYPE_CHECKING, prog('let a = 3;\nlet ok = a < 5 && !(a == 0);'))['errors']).toBe(0);
    for (const p of SAMPLE_PROGRAMS) expect(end(TYPE_CHECKING, prog(p))['errors']).toBe(0);
  });

  it('type inference finds the most general type', () => {
    const ty = (term: string) => end(TYPE_INFERENCE, { term })['type'];
    expect(ty('let id = fun x -> x in if id true then id 1 else 2')).toBe('int');
    expect(ty('fun x -> x + 1')).toBe('int → int');
    expect(ty('fun f -> fun x -> f (f x)')).toMatch(/^\((t\d+) → \1\) → \1 → \1$/);
    expect(ty('let twice = fun f -> fun x -> f (f x) in twice (fun n -> n * 2) 5')).toBe('int');
    expect(ty('fun x -> x x')).toBe('error');
    expect(ty('fun x -> if x then 1 else x')).toBe('error');
    expect(ty('fun x -> y')).toBe('error');
    expect(() => TYPE_INFERENCE.run({ term: 'fun -> x' })).toThrow(InputError);
  });
});

describe('better code', () => {
  it('cuts code into basic blocks', () => {
    const code = genTac(parseProgram(SAMPLE_PROGRAMS[0]));
    expect(basicBlocks(code).map((b) => b.succ)).toEqual([[1], [2, 3], [1], []]);
    expect(end(CONTROL_FLOW_GRAPH, prog(SAMPLE_PROGRAMS[0]))).toMatchObject({
      blocks: 4,
      edges: 4,
    });
  });

  it('constant folding and dead code removal keep the output', () => {
    for (const p of [
      ...SAMPLE_PROGRAMS,
      'let a = 2 * 3;\nlet b = a + 4;\nif (b > 9) { print b; } else { print a; }',
    ]) {
      const code = genTac(parseProgram(p));
      const better = optimise(code);
      expect(runTac(better).output).toEqual(runTac(code).output);
      expect(better.length).toBeLessThanOrEqual(code.length);
    }
    expect(end(CONSTANT_FOLDING)).toMatchObject({ after: 1, output: '6' });
  });

  it('value numbering reuses repeated calculations without changing the output', () => {
    const r = end(COMMON_SUBEXPRESSIONS);
    expect(r['same']).toBe(true);
    expect(r['reused']).toBe(2); // c + b, and b + c inside e; b + c after b = 7 is new
    expect(
      end(
        COMMON_SUBEXPRESSIONS,
        prog('let x = 4;\nlet y = 9;\nlet p = x * y + 1;\nlet q = x * y - 1;'),
      )['reused'],
    ).toBe(1);
  });

  it('liveness reaches a fixed point', () => {
    expect(end(LIVENESS_ANALYSIS)['live at start']).toBe('∅');
    expect(end(LIVENESS_ANALYSIS)['rounds']).toBeGreaterThanOrEqual(2);
  });

  it('SSA places φ functions at the joins', () => {
    expect(end(SSA_FORM)['φ functions']).toBe(3);
    expect(end(SSA_FORM, prog(SAMPLE_PROGRAMS[1]))['φ functions']).toBe(0);
  });

  it('loop optimisations save steps and keep the output', () => {
    for (const p of SAMPLE_PROGRAMS) {
      const code = genTac(parseProgram(p));
      const want = runTac(code).output;
      expect(runTac(hoist(code).code).output, p).toEqual(want);
      expect(runTac(unroll(code)).output, p).toEqual(want);
    }
    const h = end(LOOP_OPTIMISATIONS);
    // two instructions leave a loop of 6 iterations and run once in front of it: 12 − 2 saved
    expect(h['after']).toBe((h['before'] as number) - 10);
    const u = end(LOOP_OPTIMISATIONS, { opt: 'unroll' });
    expect(u['after']).toBeLessThan(u['before'] as number);
    expect(() => LOOP_OPTIMISATIONS.run({ opt: 'hoist', program: 'print 1;' })).toThrow(InputError);
  });
});

describe('running it', () => {
  it('register allocation never gives neighbours the same register', () => {
    for (const p of SAMPLE_PROGRAMS) {
      const g = interference(genTac(parseProgram(p)));
      for (const k of [2, 3, 4]) {
        const { reg } = colour(g, k);
        for (const [a, b] of g.edges)
          if (reg.has(a) && reg.has(b)) expect(reg.get(a)).not.toBe(reg.get(b));
      }
    }
    expect(end(REGISTER_ALLOCATION, { k: '4' })['spilled']).toBe(0);
    expect(end(REGISTER_ALLOCATION, { k: '2' })['spilled']).toBeGreaterThan(0);
  });

  it('maximal munch needs fewer instructions than one tile per node', () => {
    const tree = readStore('y = x * 8 + (a - 3) * b');
    expect(select(tree, false).code).toEqual([
      'LW r1, x',
      'LI r2, 8',
      'MUL r3, r1, r2',
      'LW r4, a',
      'LI r5, 3',
      'SUB r6, r4, r5',
      'LW r7, b',
      'MUL r8, r6, r7',
      'ADD r9, r3, r8',
      'SW r9, y',
    ]);
    expect(select(tree, true).code).toEqual([
      'LW r1, x',
      'SLLI r2, r1, 3',
      'LW r3, a',
      'ADDI r4, r3, -3',
      'LW r5, b',
      'MUL r6, r4, r5',
      'ADD r7, r2, r6',
      'SW r7, y',
    ]);
    expect(select(readStore('count = count + 1'), true).code).toEqual(['ADDM count, 1']);
    expect(end(INSTRUCTION_SELECTION)['instructions']).toBe(8);
    expect(() => INSTRUCTION_SELECTION.run({ mode: 'munch', program: 'print 1' })).toThrow(
      InputError,
    );
  });

  it('the stack machine prints what the program prints', () => {
    SAMPLE_PROGRAMS.forEach((p, i) =>
      expect(execute(compileBytecode(parseProgram(p))).output.join(' ')).toBe(OUTPUTS[i]),
    );
    expect(end(STACK_MACHINE)['output']).toBe('11');
  });

  it('garbage collectors agree on what is garbage', () => {
    const h = parseHeap('A>B, B>C, C>A, A>D, E>F, F>E, G>H, D>H, I', 'A, G');
    const ms = markSweep(h);
    expect(ms.freed).toEqual(['E', 'F', 'I']);
    expect(ms.holes).toBe(2); // E F, and I
    expect(cheney(h)).toEqual(['A', 'G', 'B', 'D', 'H', 'C']);
    const m = minor(h, new Set(['A', 'B', 'E']));
    expect(m.remembered).toEqual(['A', 'B', 'E']);
    expect(m.survivors).toEqual(['C', 'D', 'F', 'G', 'H']);
    expect(m.freed).toEqual(['I']);
    expect(end(GARBAGE_COLLECTION)).toMatchObject({ freed: 3, live: 6 });
    expect(end(GARBAGE_COLLECTION, { mode: 'copying' })).toMatchObject({ copied: 6, freed: 3 });
    expect(end(GARBAGE_COLLECTION, { mode: 'generational' })).toMatchObject({
      promoted: 5,
      freed: 1,
    });
    expect(() =>
      GARBAGE_COLLECTION.run({ mode: 'mark-sweep', pointers: 'A>B', roots: 'Z', old: '' }),
    ).toThrow(InputError);
  });

  it('reference counting frees chains and leaks cycles', () => {
    const chain = runRc(parseOps('new A, new B, new C, A>B, B>C, drop C, drop B, drop A'));
    expect([...chain.freed].sort()).toEqual(['A', 'B', 'C']);
    const cycle = runRc(parseOps('new A, new B, A>B, B>A, drop A, drop B'));
    expect(cycle.freed.size).toBe(0);
    expect(leaked(cycle)).toEqual(['A', 'B']);
    expect(leaked(runRc(parseOps('new A, new B, A>B, B>A, B!>A, drop A, drop B')))).toEqual([]);
    expect(end(REFERENCE_COUNTING)).toMatchObject({ freed: 3, leaked: 2 });
    expect(() => runRc(parseOps('new A, drop A, drop A'))).toThrow(InputError);
    expect(() => parseOps('make A')).toThrow(InputError);
  });

  it('the tiny compiler runs every stage and keeps the output', () => {
    SAMPLE_PROGRAMS.forEach((p, i) => {
      const program = parseProgram(p);
      expect(check(program)).toEqual([]);
      expect(execute(lower(optimise(genTac(program)))).output.join(' ')).toBe(OUTPUTS[i]);
    });
    expect(end(TINY_COMPILER)['output']).toBe('60');
    expect(check(parseProgram('let ok = true;\nlet n = 3;\nprint n + ok;'))).toHaveLength(1);
    expect(check(parseProgram('{ let a = 1; }\nprint a;'))).toHaveLength(1);
  });
});
