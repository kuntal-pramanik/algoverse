import { Routes } from '@angular/router';

const page = () => import('../../layout/scenario-page/scenario-page').then((m) => m.ScenarioPage);

export default [
  { path: '', pathMatch: 'full', redirectTo: 'tokenizer' },
  {
    path: 'tokenizer',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/tokenizer').then((m) => m.TOKENIZER) },
  },
  {
    path: 'regex-to-nfa',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/regex-to-nfa').then((m) => m.REGEX_TO_NFA) },
  },
  {
    path: 'nfa-to-dfa',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/nfa-to-dfa').then((m) => m.NFA_TO_DFA) },
  },
  {
    path: 'dfa-minimisation',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/dfa-minimisation').then((m) => m.DFA_MINIMISATION),
    },
  },
  {
    path: 'regex-playground',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/regex-playground').then((m) => m.REGEX_PLAYGROUND),
    },
  },
  {
    path: 'shunting-yard',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/shunting-yard').then((m) => m.SHUNTING_YARD) },
  },
  {
    path: 'recursive-descent',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/recursive-descent').then((m) => m.RECURSIVE_DESCENT),
    },
  },
  {
    path: 'first-follow',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/first-follow').then((m) => m.FIRST_FOLLOW) },
  },
  {
    path: 'll1-parsing',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/ll1-parsing').then((m) => m.LL1_PARSING) },
  },
  {
    path: 'pratt-parsing',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/pratt-parsing').then((m) => m.PRATT_PARSING) },
  },
  {
    path: 'lr-parsing',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/lr-parsing').then((m) => m.LR_PARSING) },
  },
  {
    path: 'cyk',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/cyk').then((m) => m.CYK) },
  },
  {
    path: 'ambiguous-grammars',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/ambiguous-grammars').then((m) => m.AMBIGUOUS_GRAMMARS),
    },
  },
  {
    path: 'syntax-tree',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/syntax-tree').then((m) => m.SYNTAX_TREE) },
  },
  {
    path: 'symbol-table',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/symbol-table').then((m) => m.SYMBOL_TABLE) },
  },
  {
    path: 'type-checking',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/type-checking').then((m) => m.TYPE_CHECKING) },
  },
  {
    path: 'type-inference',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/type-inference').then((m) => m.TYPE_INFERENCE) },
  },
  {
    path: 'three-address-code',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/three-address-code').then((m) => m.THREE_ADDRESS_CODE),
    },
  },
  {
    path: 'control-flow-graph',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/control-flow-graph').then((m) => m.CONTROL_FLOW_GRAPH),
    },
  },
  {
    path: 'constant-folding',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/constant-folding').then((m) => m.CONSTANT_FOLDING),
    },
  },
  {
    path: 'common-subexpressions',
    loadComponent: page,
    resolve: {
      scenario: () =>
        import('./scenarios/common-subexpressions').then((m) => m.COMMON_SUBEXPRESSIONS),
    },
  },
  {
    path: 'liveness-analysis',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/liveness-analysis').then((m) => m.LIVENESS_ANALYSIS),
    },
  },
  {
    path: 'ssa-form',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/ssa-form').then((m) => m.SSA_FORM) },
  },
  {
    path: 'loop-optimisations',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/loop-optimisations').then((m) => m.LOOP_OPTIMISATIONS),
    },
  },
  {
    path: 'register-allocation',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/register-allocation').then((m) => m.REGISTER_ALLOCATION),
    },
  },
  {
    path: 'instruction-selection',
    loadComponent: page,
    resolve: {
      scenario: () =>
        import('./scenarios/instruction-selection').then((m) => m.INSTRUCTION_SELECTION),
    },
  },
  {
    path: 'stack-machine',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/stack-machine').then((m) => m.STACK_MACHINE) },
  },
  {
    path: 'garbage-collection',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/garbage-collection').then((m) => m.GARBAGE_COLLECTION),
    },
  },
  {
    path: 'reference-counting',
    loadComponent: page,
    resolve: {
      scenario: () => import('./scenarios/reference-counting').then((m) => m.REFERENCE_COUNTING),
    },
  },
  {
    path: 'tiny-compiler',
    loadComponent: page,
    resolve: { scenario: () => import('./scenarios/tiny-compiler').then((m) => m.TINY_COMPILER) },
  },
] satisfies Routes;
