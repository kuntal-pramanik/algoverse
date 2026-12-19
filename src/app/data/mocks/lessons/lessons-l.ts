import { LessonDto } from '../../models/lesson';

/** Lessons for: compiler design – reading the text and understanding its structure. */
export const LESSONS_L: Readonly<Record<string, LessonDto>> = {
  tokenizer: {
    topicId: 'tokenizer',
    concept:
      'A tokenizer (lexer) reads the source text one character at a time and groups the characters into tokens: keywords, names, numbers, operators and brackets. Spaces and comments are dropped. The parser then works with a short list of words instead of many single characters.',
    analogy:
      'Reading a sentence, you see words, not letters. "therapist" is one word, even though "the" and "rapist" are hiding in it.',
    steps: [
      'Start at the first character.',
      'Try every rule (keyword, name, number, operator…) at this position.',
      'Take the longest match; when two rules match equally long, the earlier rule wins.',
      'Emit the token, unless it is a space or a comment, and continue after it.',
      'If no rule matches, report an error and skip one character.',
    ],
    example:
      'In "iffy <= 9", the keyword rule matches "if" and the name rule matches "iffy". The longer match wins: a name. "<=" is one operator, not "<" and "=".',
    whenToUse: [
      'The first stage of every compiler and interpreter',
      'Syntax highlighting in editors',
      'Reading configuration files, query languages and templates',
    ],
    pitfalls: [
      'Taking the first matching rule instead of the longest cuts "<=" into two tokens',
      'Keywords must win ties against names, so their rule comes first',
      'Stopping at the first error hides the next mistakes',
    ],
  },
  'regex-to-nfa': {
    topicId: 'regex-to-nfa',
    concept:
      'A regular expression describes a set of texts. Thompson’s construction turns it into a nondeterministic finite automaton (NFA): a graph of states with arrows that read letters, plus ε-arrows that read nothing. Each operator has one small rule, and the pieces are glued together.',
    analogy:
      'Building with Lego: every letter is a two-stud brick, and "or", "then" and "repeat" are standard connector pieces. Any pattern can be built from them.',
    steps: [
      'A letter becomes two states joined by an arrow that reads it.',
      'A then B: an ε-arrow from the end of A to the start of B.',
      'A or B: a new start with ε-arrows into both, and both ends joined to a new end.',
      'A*: ε-arrows into A, out of A, back to its start, and one past it.',
      'The start and end of the whole pattern become the start and accept state.',
    ],
    example:
      'For ab*: a gives 0 ─a→ 1. b* wraps b (3 ─b→ 4) with new states 2 and 5. An ε-arrow joins 1 to 2. The text "abb" goes 0, 1, 2, 3, 4, 3, 4, 5: accepted.',
    whenToUse: [
      'The first step of building a regex engine or a tokenizer generator (lex, flex)',
      'Matching patterns in time linear in the text, with no backtracking',
    ],
    pitfalls: [
      'An NFA can be in several states at once; running it means following a set of states',
      'ε-arrows must be followed before and after every letter',
      'Back-references like \\1 are not regular and cannot be built this way',
    ],
  },
  'shunting-yard': {
    topicId: 'shunting-yard',
    concept:
      'Dijkstra’s shunting-yard algorithm rewrites an infix expression such as 3 + 4 * 2 into postfix order: 3 4 2 * +. Values go straight to the output. Operators wait on a stack until an operator that binds less tightly arrives, so stronger operators come out first.',
    analogy:
      'A railway shunting yard: the wagons (values) go straight through, while the engines (operators) wait on a side track until it is their turn to join the train.',
    steps: [
      'A number or a name goes to the output.',
      'An operator first pops every stacked operator that binds tighter (or the same, if it groups to the left), then is pushed.',
      'A "(" is pushed and works as a wall.',
      'A ")" pops operators to the output until the "(" and drops both.',
      'At the end, every operator left on the stack goes to the output.',
    ],
    example:
      '3 + 4 * 2: output 3, push +, output 4. * binds tighter than +, so + stays and * is pushed. Output 2, then pop * and +: 3 4 2 * +, which evaluates to 11.',
    whenToUse: [
      'Calculators and spreadsheet formulas',
      'Parsing expressions inside a larger parser',
      'Producing code for a stack machine',
    ],
    pitfalls: [
      'Power groups to the right: 2 ^ 3 ^ 2 is 2 ^ 9, so an equal operator must not be popped',
      'Minus groups to the left: 8 - 3 - 2 is 3, so an equal operator is popped',
      'A unary minus needs its own token, otherwise it looks like a binary operator',
    ],
  },
  'nfa-to-dfa': {
    topicId: 'nfa-to-dfa',
    concept:
      'An NFA may be in several states at once, which is awkward to run. The subset construction builds a DFA in which every state stands for one set of NFA states – all the places the NFA could be at that moment. The DFA is always in exactly one state, so it needs one table lookup per letter.',
    analogy:
      'Instead of sending a search party down every path of a maze at once, you draw a new map whose rooms are "the set of rooms the party could be in". On that map you walk alone.',
    steps: [
      'The start state is the ε-closure of the NFA start: everything reachable without reading.',
      'For a DFA state D and a letter c, move: collect the NFA states reached by a c-arrow from D.',
      'Add everything reachable from there by ε-arrows (the ε-closure).',
      'If that set is new, it becomes a new DFA state; draw the arrow D ─c→ set.',
      'Repeat until no DFA state is left unprocessed. States containing the NFA accept state accept.',
    ],
    example:
      'For (a|b)*abb the 14-state NFA becomes a DFA of 5 states A–E. E contains the accept state, so it is accepting; "babb" ends in E.',
    whenToUse: [
      'Tokenizer generators (lex, flex) build one DFA for all token rules',
      'Fast regex matching when the same pattern runs over a lot of text',
    ],
    pitfalls: [
      'The DFA can need up to 2ⁿ states, e.g. for "the third letter from the end is a"',
      'Forgetting the ε-closure after move gives wrong, smaller sets',
      'A missing arrow means "no match possible", often drawn as a dead state',
    ],
  },
  'dfa-minimisation': {
    topicId: 'dfa-minimisation',
    concept:
      'Two DFA states are equivalent if every text leads both to acceptance or both to rejection. Minimisation merges equivalent states. Moore’s algorithm starts with two groups – accepting and not – and keeps splitting a group whenever its states send some letter to different groups.',
    analogy:
      'Sorting job applicants: first by "has the licence or not", then inside each group by where their answers lead, until nobody in a group can be told apart any more.',
    steps: [
      'Put accepting states in one group and the others in a second group.',
      'For every state, note the group that each letter leads to.',
      'Split a group when its states lead to different groups.',
      'Repeat until no group splits.',
      'Each group becomes one state of the minimal DFA.',
    ],
    example:
      'For ab|cb, the states after "a" and after "c" both go to an accepting state on b and nowhere else, so they merge; so do the two accepting ends. 5 states become 3.',
    whenToUse: [
      'Making tokenizer tables smaller',
      'Checking whether two patterns describe the same language: their minimal DFAs are equal',
    ],
    pitfalls: [
      'A split can make other groups disagree, so check again after every round',
      'A missing arrow (dead state) is a target of its own; do not ignore it',
      'Unreachable states should be removed first; they do not change the language',
    ],
  },
  'regex-playground': {
    topicId: 'regex-playground',
    concept:
      'A pattern turned into an automaton can test a text in a single pass. A DFA follows one arrow per letter. An NFA keeps a set of current states and moves them all together. To find matches inside a text, the automaton starts at each position and keeps the longest accepted piece.',
    analogy:
      'A ticket gate that reads one character of the ticket at a time and lights up green when the ticket so far is valid.',
    steps: [
      'Start in the start state (for an NFA: its ε-closure).',
      'Read one letter and follow its arrow (for an NFA: from every current state).',
      'If no arrow fits, the text cannot match from here.',
      'When the text ends, it matches if an accepting state is reached.',
      'To find matches, remember the last accepting position and continue after the match.',
    ],
    example:
      'go+d on "god good gd": from position 0 "god" is accepted; from 4 "good"; "gd" gets stuck at d because at least one o is needed.',
    whenToUse: [
      'Searching logs and code with patterns',
      'Validating input such as identifiers, numbers and codes',
      'Every tokenizer works exactly this way',
    ],
    pitfalls: [
      'Backtracking regex engines can take exponential time; automata never do',
      'Longest match and first match give different results',
      'An NFA step costs more than a DFA step, but the DFA may be much larger',
    ],
  },
  'recursive-descent': {
    topicId: 'recursive-descent',
    concept:
      'A recursive-descent parser has one function per non-terminal. The function looks at the next token, chooses the rule that can start with it, and then handles the symbols of that rule in order: it matches terminals and calls the functions of non-terminals. The grammar turns directly into code, and the call stack holds what is still expected.',
    analogy:
      'Filling in a form with sections: the "address" section has its own sub-steps (street, town), and you return to the main form when the section is done.',
    steps: [
      'parse() calls the function of the start symbol.',
      'A function looks at the next token and picks a rule of its non-terminal.',
      'For a terminal in the rule it checks the token and reads on.',
      'For a non-terminal it calls that function, which returns when done.',
      'At the end the whole input must be used up.',
    ],
    example:
      "For E → T E', E() calls T(), which calls F(). F() sees id and matches it. Back in T(), T'() sees + and chooses ε, because + can follow T.",
    whenToUse: [
      'Hand-written parsers – most production compilers (GCC, Clang, Go, Rust) use one',
      'Small languages, configuration formats and calculators',
      'When good error messages matter: every function knows what it expected',
    ],
    pitfalls: [
      'Left recursion (E → E + T) makes E() call E() forever',
      'Two rules starting with the same token need left factoring or more look-ahead',
      'Very deep nesting can overflow the call stack',
    ],
  },
  'first-follow': {
    topicId: 'first-follow',
    concept:
      'FIRST(A) is the set of tokens that a text produced by A can start with; ε is in it if A can produce nothing. FOLLOW(A) is the set of tokens that can come right after A in some sentence. A predictive parser uses them to choose a rule from one token of look-ahead.',
    analogy:
      'Knowing that a German sentence can start with "Der", "Die" or "Ich" (FIRST), and that a verb can be followed by an object or a full stop (FOLLOW).',
    steps: [
      'FIRST of a terminal is the terminal itself.',
      'For A → X1 X2 …, add FIRST(X1) to FIRST(A); if X1 can be empty, add FIRST(X2) too, and so on.',
      'Put $ (end of input) into FOLLOW of the start symbol.',
      'For A → … B β, add FIRST(β) to FOLLOW(B); if β can be empty, add FOLLOW(A).',
      'Repeat every rule until no set changes (a fixed point).',
    ],
    example:
      "In E → T E', E' → + T E' | ε: FIRST(E') = { +, ε }. Since E' can be empty, FOLLOW(T) gets FOLLOW(E) = { $, ) } as well as +.",
    whenToUse: [
      'Building LL(1) tables and checking a grammar for conflicts',
      'SLR parsers use FOLLOW to decide where to reduce',
      'Error recovery: skip tokens until one in FOLLOW',
    ],
    pitfalls: [
      'Forgetting that a nullable symbol lets the next symbol’s FIRST through',
      'Stopping after one pass – later rules can make earlier sets grow',
      'ε belongs to FIRST, never to FOLLOW',
    ],
  },
  'll1-parsing': {
    topicId: 'll1-parsing',
    concept:
      'An LL(1) parser reads Left to right, builds a Leftmost derivation and looks 1 token ahead. It keeps a stack of symbols it still expects. A terminal on top must match the next token; a non-terminal on top is replaced by the rule found in the table at [non-terminal, token].',
    analogy:
      'A to-do list where the top item is either a concrete task (do it) or a project (replace it by its sub-tasks, first one on top).',
    steps: [
      'Push $ and the start symbol.',
      'Terminal on top: if it equals the token, pop it and read on, otherwise report an error.',
      'Non-terminal on top: look up table[X, token]; an empty cell is a syntax error.',
      'Replace X by the right side of the rule, pushed backwards.',
      'When $ is on top and the input is at $, accept.',
    ],
    example:
      "id + id: E → T E', T → F T', F → id matches id; T' sees + and becomes ε; E' → + T E' matches +, and so on.",
    whenToUse: [
      'Table-driven parsers generated by tools such as ANTLR (LL(*))',
      'Fast parsers for simple, well-designed languages',
    ],
    pitfalls: [
      'Left-recursive or ambiguous grammars produce table conflicts',
      'Rules that start alike must be left-factored first',
      'The parse tree comes from the derivation, the AST needs a separate step',
    ],
  },
  'pratt-parsing': {
    topicId: 'pratt-parsing',
    concept:
      'A Pratt parser gives every operator a left and a right binding power. The function expr(min) reads a value and keeps extending it with operators whose left power is at least min, parsing their right side with expr(right power). Higher powers win the value between two operators.',
    analogy:
      'Two magnets pulling at a paper clip between them: the stronger magnet (higher binding power) gets the clip.',
    steps: [
      'Read a value: a number, a bracketed expression, or a prefix operator with its operand.',
      'Look at the next operator and its binding powers (left, right).',
      'If left < min, stop: the operator belongs to a caller.',
      'Otherwise read it and parse the right side with expr(right).',
      'Combine left, operator and right into one node and continue.',
    ],
    example:
      '1 + 2 * 3: + (1, 2) takes 1 and calls expr(2). There * has left power 3 ≥ 2, so it takes 2 and 3 first. Result: (1 + (2 * 3)).',
    whenToUse: [
      'Expression parsing inside a recursive-descent parser (V8, rustc, many interpreters)',
      'Languages with many operators and levels',
      'Adding user-defined operators with their own precedence',
    ],
    pitfalls: [
      'Right-grouping operators need a right power lower than the left one',
      'Prefix and postfix operators need their own powers',
      'A bracket must reset the minimum power to 0',
    ],
  },
  'lr-parsing': {
    topicId: 'lr-parsing',
    concept:
      'An LR parser works bottom-up: it shifts tokens onto a stack until the top matches the right side of a rule, then reduces them to the rule’s left side. A table built from item sets (rules with a dot marking progress) decides every step. LR(0), SLR and LALR differ only in where they allow a reduce.',
    analogy:
      'Doing a jigsaw puzzle: you pick up pieces one by one, and whenever a few of them form a recognisable part, you join them into one bigger piece.',
    steps: [
      'Build the item sets: closure of S′ → • S, then goto on every symbol.',
      'Shift on terminals after the dot; reduce where an item has the dot at its end.',
      'LR(0) reduces everywhere, SLR only on FOLLOW, LALR only on exact look-aheads.',
      'Parse: look up ACTION[state, token] – shift, reduce or accept.',
      'After a reduce, GOTO[state, A] gives the next state.',
    ],
    example:
      'For E → E + T | T, the state with T → T • * F and E → T • has a conflict in LR(0). SLR reduces E → T only on FOLLOW(E) = { +, ), $ }, so * shifts – no conflict.',
    whenToUse: [
      'Parser generators: yacc and bison produce LALR tables',
      'Grammars with left recursion, which LR handles naturally',
    ],
    pitfalls: [
      'Shift/reduce and reduce/reduce conflicts hint at ambiguity or a too-weak table',
      'LR(1) tables can be huge; LALR merges states and keeps most of the power',
      'Error messages are harder than in recursive descent',
    ],
  },
  cyk: {
    topicId: 'cyk',
    concept:
      'The CYK algorithm decides whether a sentence belongs to a context-free grammar in Chomsky normal form (rules A → B C or A → a). A table holds, for every piece of the sentence, the non-terminals that can produce it. Longer pieces are built from two shorter pieces – dynamic programming.',
    analogy:
      'Checking a long word chain by first checking every pair, then every triple built from those pairs, and so on, until the whole chain is checked.',
    steps: [
      'For each word, note the non-terminals with a rule A → word.',
      'For pieces of length 2, 3, … n, try every split into a left and a right part.',
      'For a rule A → B C with B in the left cell and C in the right cell, add A.',
      'The sentence fits if the start symbol is in the cell of the whole sentence.',
    ],
    example:
      '"she eats a fish": "a fish" is NP (Det N), "eats a fish" is VP (V NP), and the whole sentence is S (NP VP).',
    whenToUse: [
      'Parsing any context-free grammar, even ambiguous ones',
      'Natural-language processing, where grammars are ambiguous by nature',
      'Counting the parse trees of a sentence',
    ],
    pitfalls: [
      'O(n³) is too slow for programs with thousands of tokens',
      'The grammar must be converted to Chomsky normal form first',
      'The table only says yes or no; trees need back-pointers',
    ],
  },
  'ambiguous-grammars': {
    topicId: 'ambiguous-grammars',
    concept:
      'A grammar is ambiguous if some sentence has two different parse trees. For a programming language this means two meanings: is id + id * id a sum or a product? The usual fix is one non-terminal per precedence level, or precedence rules in the parser generator.',
    analogy:
      '"I saw the man with the telescope" – who has the telescope? The words are the same, the structure differs.',
    steps: [
      'Find one parse tree for the sentence.',
      'Look for a second, different tree for the same sentence.',
      'Two trees: the grammar is ambiguous for this sentence.',
      'Compare how the trees group the tokens – that is the difference in meaning.',
    ],
    example:
      'With E → E + E | E * E | id, id + id * id is (id + id) * id or id + (id * id). With levels E → E + T, T → T * F, only the second remains.',
    whenToUse: [
      'Checking a new grammar before writing a parser for it',
      'Understanding conflicts reported by parser generators',
      'The dangling-else problem in if-then-else statements',
    ],
    pitfalls: [
      'Ambiguity cannot be detected automatically for every grammar (it is undecidable)',
      'An unambiguous grammar can still be hard to parse with LL(1)',
      'The usual dangling-else rule: else belongs to the nearest if',
    ],
  },
  'syntax-tree': {
    topicId: 'syntax-tree',
    concept:
      'The parse tree records every grammar rule that was used, including helper levels such as E → T → F and the brackets. The abstract syntax tree (AST) keeps only what matters for meaning: operators with their operands. The later stages of the compiler work on the AST.',
    analogy:
      'A family tree drawn with every registry form attached (parse tree) versus just the people and their relations (AST).',
    steps: [
      'Build the parse tree: rules are nodes, tokens are leaves.',
      'Walk it bottom-up.',
      'Replace nodes with a single child by that child.',
      'Drop brackets – the tree shape already shows the grouping.',
      'Turn E → E op T into one node op with two children.',
    ],
    example: '1 + 2 * 3 has a parse tree of 13 nodes. The AST is + (1, * (2, 3)): 5 nodes.',
    whenToUse: [
      'Every compiler, interpreter, linter and code formatter',
      'Refactoring tools and code search work on ASTs',
    ],
    pitfalls: [
      'Brackets disappear from the AST; a formatter that needs them must keep extra data',
      'Keep source positions in AST nodes, or error messages cannot point to the line',
    ],
  },
  'symbol-table': {
    topicId: 'symbol-table',
    concept:
      'A symbol table records every declared name and what it stands for. Because blocks can declare their own names, it is a stack of scopes: entering a block pushes a new scope, leaving it pops the scope. Looking up a name searches from the innermost scope outwards, so an inner declaration hides an outer one.',
    analogy:
      'Asking for "Anna" at work: first your own team, then your department, then the whole company. The first Anna found is the one you mean.',
    steps: [
      'Start with the global scope.',
      'A block opens a new scope; its "}" closes it and forgets its names.',
      'let x declares x in the innermost scope (an error if it is already there).',
      'A use of x searches the scopes from the inside out.',
      'If no scope has x, report "not declared".',
    ],
    example:
      'let x = 1; { let x = 2; print x; } print x; prints 2 and then 1 – the inner x shadows the outer one only inside the block.',
    whenToUse: [
      'Every compiler and interpreter, between parsing and type checking',
      'Editors: "go to definition" and "rename symbol"',
    ],
    pitfalls: [
      'Using a name declared in a block after the block has ended',
      'let x = x + 1 reads the outer x, because the new x is declared after the value',
      'Shadowing is legal but confusing; many linters warn about it',
    ],
  },
  'type-checking': {
    topicId: 'type-checking',
    concept:
      'Type checking gives every expression a type and checks that each operator gets the types it needs. Types are computed bottom-up: the leaves (numbers, variables) have known types, and each operator derives its result type from its operands. A mismatch is a type error, reported before the program runs.',
    analogy:
      'A recipe checker: "add 2 cups to 3 eggs" makes no sense, and you can tell before cooking anything.',
    steps: [
      'Numbers are int, true and false are bool, a variable has the type it was declared with.',
      'Arithmetic needs two ints and gives int; comparisons give bool.',
      '&&, || and ! need bools.',
      'An assignment must keep the variable’s type; a condition must be bool.',
      'An error gets the type "error", so it does not cause a cascade of follow-up errors.',
    ],
    example:
      'let big = n > 3 gives big the type bool. Then n + big is an error: + needs two ints but gets int and bool.',
    whenToUse: [
      'Statically typed languages: Java, C#, Go, Rust, TypeScript',
      'Finding bugs early and helping the code generator choose instructions',
    ],
    pitfalls: [
      'Reporting the same root error many times without an "error" type',
      'Implicit conversions (int to float) make the rules longer',
      'Some languages accept 0 as false; this one does not',
    ],
  },
  'type-inference': {
    topicId: 'type-inference',
    concept:
      'Type inference finds types without annotations. Every unknown type gets a type variable; each use adds an equation, such as "the type of f is (type of the argument) → result". Unification solves the equations. A let can be generalised so the value works for many types – that is polymorphism (Hindley–Milner, used by ML, OCaml, Haskell and F#).',
    analogy: 'A sudoku of types: every use is a clue, and the clues together fix every unknown.',
    steps: [
      'A function parameter gets a new type variable.',
      'An application f a adds the equation type(f) = type(a) → β.',
      'Unify: a variable becomes the other type; two arrows unify part by part.',
      'A variable may not occur inside its own solution (occurs check).',
      'At let, generalise the variables that nothing else depends on.',
    ],
    example:
      'fun x -> x + 1: x gets t1; + needs int, so t1 = int; the result is int → int. And let id = fun x -> x lets id be used both on true and on 1.',
    whenToUse: [
      'Functional languages and modern languages with local inference (Rust, Swift, Kotlin, TypeScript)',
      'Generic code without writing the types out',
    ],
    pitfalls: [
      'fun x -> x x fails the occurs check: it would need an infinite type',
      'A lambda parameter is not generalised – only let is',
      'Error messages can point far from the real mistake',
    ],
  },
  'three-address-code': {
    topicId: 'three-address-code',
    concept:
      'Three-address code is an intermediate form with at most one operator per instruction: x = a op b. Nested expressions are flattened with temporary names, and if and while become conditional jumps to labels. It is close to machine code but still independent of any processor.',
    analogy:
      'Turning a long spoken calculation into a list of steps on paper, writing each partial result down before using it.',
    steps: [
      'Generate the operands first, then the operator: children before parents.',
      'Each operator result gets a new temporary – or goes straight into the assigned variable.',
      'if: compute the condition, ifFalse c goto else, then-part, goto end, else-part.',
      'while: label, condition, ifFalse c goto end, body, goto the label.',
    ],
    example: 'b = (a + 2) * (a - 1) becomes t1 = a + 2; t2 = a - 1; b = t1 * t2.',
    whenToUse: [
      'Between the syntax tree and machine code in most compilers (LLVM IR, GCC GIMPLE)',
      'As the input of optimisations and register allocation',
    ],
    pitfalls: [
      'Too many temporaries make later stages slower; reuse the target variable where possible',
      '&& and || usually need jumps for short-circuit evaluation (this simple version computes both sides)',
    ],
  },
  'control-flow-graph': {
    topicId: 'control-flow-graph',
    concept:
      'A basic block is a run of instructions that is always executed from start to end: control enters only at the first instruction and leaves only at the last. The control-flow graph has the blocks as nodes and possible jumps as edges. Loops show up as back edges.',
    analogy:
      'A road map where each road segment has no junctions, and the junctions between segments are the edges.',
    steps: [
      'Mark the leaders: the first instruction, every jump target, every instruction after a jump.',
      'Each block runs from a leader to just before the next leader.',
      'Add an edge to the target of the block’s jump.',
      'Add an edge to the next block, unless the block ends with an unconditional goto.',
    ],
    example:
      'A while loop gives a block for the test, one for the body (with a back edge to the test) and one after the loop.',
    whenToUse: [
      'Every optimising compiler: data-flow analysis, SSA, loop optimisations',
      'Static analysis tools and code-coverage reports',
    ],
    pitfalls: [
      'Forgetting the fall-through edge of a conditional jump',
      'Labels that nobody jumps to still start a block in this simple method',
    ],
  },
  'constant-folding': {
    topicId: 'constant-folding',
    concept:
      'Constant folding calculates at compile time what is already known: 2 * 3 becomes 6. Constant propagation replaces a variable by its known value. Together they turn conditions into constants, which makes branches unreachable, which leaves assignments unread – and dead-code elimination removes them. The passes repeat until nothing changes.',
    analogy:
      'Tidying a recipe: "add 2 × 3 spoons" becomes "add 6 spoons", and the step "if it is Christmas in July, add cinnamon" can simply be crossed out.',
    steps: [
      'Inside a block, replace variables that hold a known constant by the constant.',
      'Calculate operators on constants; simplify x + 0, x * 1 and x * 0.',
      'A jump on a constant condition becomes goto or disappears.',
      'Delete unreachable code, jumps to the next line and unused labels.',
      'Delete assignments whose value is never read, and repeat.',
    ],
    example:
      'a = 6; b = a + 4 → b = 10; b > 9 → 1, so "ifFalse 1" never jumps and the else-part is unreachable.',
    whenToUse: [
      'Every optimising compiler runs these passes many times',
      'Removing debug code guarded by a constant flag',
    ],
    pitfalls: [
      'Propagating across a loop header is wrong: the value may change in the loop',
      'Folding must use the target machine’s arithmetic (overflow, division by zero)',
      'An assignment with a side effect (a call) cannot be deleted just because its result is unused',
    ],
  },
  'common-subexpressions': {
    topicId: 'common-subexpressions',
    concept:
      'A common subexpression is a calculation that has already been done with the same inputs. Local value numbering gives every value a number; the same operator on the same numbers yields the same number. If that value is still in a variable, a copy replaces the second calculation.',
    analogy:
      'Writing a calculated total on a sticky note instead of adding up the receipt again – as long as nobody changed the receipt.',
    steps: [
      'Give every name and constant a value number.',
      'For x = a op b, form the key (VN(a), op, VN(b)); sort it for + and *.',
      'If the key is known and its variable still holds that value, write x = that variable.',
      'Otherwise give x a new number and remember the key.',
      'Clear the tables at the start of every basic block.',
    ],
    example:
      'a = b + c; d = c + b → d = a, because + is commutative. After b = 7, b + c is a new value.',
    whenToUse: [
      'Inside basic blocks of every optimising compiler',
      'Global versions (GVN) work across blocks on SSA form',
    ],
    pitfalls: [
      'A variable may be overwritten after the value was stored in it – check it still holds it',
      'Only + and * (and equality) may swap their operands; − and / may not',
      'Reuse can make a value live longer and need a register',
    ],
  },
  'liveness-analysis': {
    topicId: 'liveness-analysis',
    concept:
      'A variable is live at a point if some path from there reads it before writing it. Liveness is a backward data-flow analysis: per block, in = use ∪ (out − def) and out = the union of in of the successors. Starting from empty sets, the equations are applied until nothing changes.',
    analogy:
      'Deciding which papers to keep on your desk: keep a paper if some task ahead will still need it before it is replaced.',
    steps: [
      'Per block, use = variables read before being written; def = variables written.',
      'Start with in = out = ∅.',
      'Go through the blocks backwards: out = ∪ in of successors.',
      'in = use ∪ (out − def).',
      'Repeat until no set changes.',
    ],
    example:
      'In a loop that adds x to y and decreases x, both x and y are live at the loop test, because the next iteration reads them.',
    whenToUse: [
      'Register allocation: live-together values need different registers',
      'Dead-code elimination and warnings about unused values',
    ],
    pitfalls: [
      'Going forwards needs many more rounds; liveness flows backwards',
      'A loop makes the sets depend on each other – one pass is not enough',
    ],
  },
  'ssa-form': {
    topicId: 'ssa-form',
    concept:
      'In static single assignment (SSA) form every variable is assigned exactly once: x = …; x = x + 1 becomes x₁ = …; x₂ = x₁ + 1. Where control flow joins, a φ function chooses the version that arrives on each path. φs go exactly where dominance ends – at the dominance frontiers.',
    analogy:
      'Saving document versions as report_1, report_2 instead of overwriting; where two people’s edits meet, someone picks which version to keep.',
    steps: [
      'Compute dominators: B dominates C if every path to C passes B.',
      'The dominance frontier of B: joins that B reaches but does not dominate.',
      'Place x = φ(…) in the frontier of every block that assigns x (and repeat for new φs).',
      'Walk the dominator tree: each assignment creates a new version, uses read the newest one.',
      'Fill in each φ operand from the matching predecessor.',
    ],
    example:
      'y = 0 before a loop and y = y + x inside: the loop test gets y₂ = φ(y₁, y₃), where y₁ comes from before the loop and y₃ from the end of the body.',
    whenToUse: [
      'The IR of LLVM, GCC, the JVM JIT, V8 and most modern compilers',
      'Makes constant propagation, dead-code removal and value numbering simple',
    ],
    pitfalls: [
      'φ functions are not real instructions – they become copies before code generation',
      'Too many φs (for dead variables) waste time; pruned SSA uses liveness',
    ],
  },
  'loop-optimisations': {
    topicId: 'loop-optimisations',
    concept:
      'Programs spend most of their time in loops, so compilers work hard on them. Loop-invariant code motion moves a calculation whose operands do not change in the loop to a pre-header, so it runs once. Unrolling copies the body so that one trip does several iterations, saving jumps and giving bigger blocks to optimise.',
    analogy:
      'Instead of checking the weather before every single step of a walk, check once before you leave. And carry two bags per trip instead of one.',
    steps: [
      'Find the loop: a jump back to an earlier label.',
      'An instruction is invariant if its operands are constants or not changed in the loop.',
      'Its target must be assigned only once in the loop and not read before it or after the loop.',
      'Move invariant instructions in front of the loop.',
      'Unrolling: copy the test and the body before the jump back.',
    ],
    example:
      'step = k * 2 + 1 inside a loop over i: k never changes, so both instructions move out – 2 instructions × 6 iterations saved.',
    whenToUse: [
      'Hot loops in numeric code, image processing, games',
      'Unrolling enables vectorisation (SIMD)',
    ],
    pitfalls: [
      'Moving code out of a loop that runs zero times can change the result if the value is used later',
      'Unrolling makes code larger and can hurt the instruction cache',
      'Division by zero moved out of a guarded loop could fail where the original did not',
    ],
  },
  'register-allocation': {
    topicId: 'register-allocation',
    concept:
      'A processor has only a few registers, but a program has many values. Two values that are live at the same time need different registers, so they interfere. The interference graph has an edge for each conflict, and assigning registers is colouring that graph with k colours. Chaitin’s method removes nodes with fewer than k neighbours, then colours them in reverse order; a value that gets no colour is spilled to memory.',
    analogy:
      'Seating guests at k tables when some pairs refuse to sit together: seat the easy guests last, because whoever else sits down, there will be a table left for them.',
    steps: [
      'Run liveness analysis.',
      'Add an edge between a value being written and every value live at that moment.',
      'Simplify: remove a node with fewer than k neighbours and push it on a stack.',
      'If none is left, push the node with most neighbours as a possible spill.',
      'Select: pop the nodes and give each a register its neighbours do not use; spill if none is free.',
    ],
    example:
      'With a, b, c, d, e, f where only three are ever live together, three registers are enough; with two, some value has to be spilled to memory.',
    whenToUse: [
      'The back end of every optimising compiler (GCC, LLVM)',
      'JIT compilers often use the faster linear-scan method instead',
    ],
    pitfalls: [
      'A copy x = y does not make x and y interfere – they could share a register',
      'Spilling adds loads and stores, so the graph must be built again',
      'Finding the minimum number of registers is NP-hard; this is a heuristic',
    ],
  },
  'instruction-selection': {
    topicId: 'instruction-selection',
    concept:
      'Instruction selection turns the expression tree into real machine instructions. Each instruction matches a small pattern of tree nodes – a tile. The tree must be covered by tiles without overlap. Maximal munch starts at the root and always takes the largest tile that fits, then covers the subtrees that are left.',
    analogy:
      'Covering a floor with tiles of different shapes: start at one corner with the biggest tile that fits, and fill the gaps with smaller ones.',
    steps: [
      'Start at the root of the tree.',
      'Try the tiles from largest to smallest; take the first that matches here.',
      'Cover the subtrees the tile leaves open in the same way.',
      'Emit the instruction after its operands, so they are already in registers.',
    ],
    example:
      'x * 8 matches SLLI (shift left by 3) instead of LI 8 and MUL; count = count + 1 is one ADDM instruction instead of LW, ADDI and SW.',
    whenToUse: [
      'Code generators for every processor: x86 has many complex addressing modes to match',
      'LLVM’s SelectionDAG and GCC’s machine descriptions are tile matchers',
    ],
    pitfalls: [
      'Maximal munch is greedy: it is fast but not always optimal; dynamic programming finds the cheapest cover',
      'Tiles must agree on where results are (registers vs memory)',
    ],
  },
  'stack-machine': {
    topicId: 'stack-machine',
    concept:
      'A stack machine has no registers for operands: instructions take their inputs from the top of a stack and push their result back. Compiling for it is simple – push the operands, then apply the operator – and the code is short. The JVM, .NET, Python and WebAssembly all run such bytecode.',
    analogy:
      'A pile of plates: you can only use the top plates, and every result goes back on top.',
    steps: [
      'PUSH a number or LOAD a variable onto the stack.',
      'An operator pops its operands and pushes the result.',
      'STORE pops into a variable; PRINT pops and prints.',
      'JZ pops a condition and jumps if it is 0; JMP always jumps.',
      'HALT stops the machine.',
    ],
    example:
      '(x + 4) * 2 becomes LOAD x, PUSH 4, ADD, PUSH 2, MUL – postfix order, exactly like the shunting-yard output.',
    whenToUse: [
      'Portable virtual machines and interpreters',
      'Compact code for small devices and network transfer',
    ],
    pitfalls: [
      'Many more instructions are executed than on a register machine',
      'JIT compilers translate the stack code to registers for speed',
    ],
  },
  'garbage-collection': {
    topicId: 'garbage-collection',
    concept:
      'A garbage collector frees objects the program can no longer reach. Mark and sweep marks everything reachable from the roots, then frees what is unmarked. A copying collector copies the live objects into an empty half and forgets the old one, which also compacts memory. A generational collector collects the young objects often, because most objects die young.',
    analogy:
      'Cleaning out a cupboard: tag everything you still use, then throw out the rest (mark and sweep) – or move what you use into a new cupboard and throw the old one away whole (copying).',
    steps: [
      'Roots: the variables and stack slots the program can use.',
      'Mark: follow pointers from the roots and mark each object once.',
      'Sweep: free every object without a mark.',
      'Copying: copy root objects to to-space, then scan it and copy what it points to.',
      'Generational: trace young objects only, from the roots and the remembered set.',
    ],
    example:
      'A and G are roots; E and F point to each other but nobody else points to them: both are garbage, even though each is pointed to.',
    whenToUse: [
      'Java, C#, Go, JavaScript, Python (as a backup) and most managed languages',
      'Any program whose objects form complex graphs with cycles',
    ],
    pitfalls: [
      'Simple collectors pause the program while they run',
      'Copying needs twice the memory; mark and sweep leaves holes',
      'Generational collectors need a write barrier to keep the remembered set correct',
    ],
  },
  'reference-counting': {
    topicId: 'reference-counting',
    concept:
      'Each object counts how many pointers lead to it. A new pointer adds one, a removed pointer subtracts one, and when the count reaches zero the object is freed at once – which removes its own pointers and can free more objects. The weakness: objects in a cycle keep each other’s counts above zero, so an unreachable cycle is never freed.',
    analogy:
      'A shared flat where the last person to move out turns off the lights. But two friends who each say "I’ll stay as long as you stay" never leave.',
    steps: [
      'new: count 1, held by a variable.',
      'A new pointer to X: count(X) + 1.',
      'A pointer to X removed: count(X) − 1.',
      'Count 0: free X and remove the pointers it holds (cascade).',
    ],
    example:
      'A → B → A, then both variables are dropped: A and B still have count 1 each – a leak.',
    whenToUse: [
      'Swift and Objective-C (ARC), C++ shared_ptr, Rust Rc, Python (with a cycle collector)',
      'When memory must be freed promptly (files, sockets, GPU buffers)',
    ],
    pitfalls: [
      'Cycles leak – use weak pointers for back links (parent pointers, delegates)',
      'Every pointer copy updates a count, which is slow with threads (atomic operations)',
      'Freeing a long chain can cause a long pause too',
    ],
  },
  'tiny-compiler': {
    topicId: 'tiny-compiler',
    concept:
      'A compiler is a chain of stages. The lexer makes tokens, the parser builds a syntax tree, the checker resolves names and types, code generation writes three-address code, the optimiser improves it, and the back end produces code for a machine. Every stage reads only what the previous one produced.',
    analogy:
      'A factory line: raw material goes in at one end, each station does one job, and a finished product comes out at the other.',
    steps: [
      'Lexer: characters → tokens.',
      'Parser: tokens → syntax tree.',
      'Semantic checks: scopes and types; stop on errors.',
      'Code generation: tree → three-address code.',
      'Optimiser: fold constants, delete dead code.',
      'Back end: three-address code → bytecode, then run it.',
    ],
    example:
      'let scale = 2 * 3 is folded to scale = 6 by the optimiser before any bytecode is made, so the machine never multiplies 2 by 3.',
    whenToUse: [
      'Understanding how real compilers are organised (front end, middle end, back end)',
      'Building a small language, a query engine or a template compiler',
    ],
    pitfalls: [
      'Error messages need positions from the lexer all the way through',
      'Each stage’s output must be valid input for the next – test them separately',
    ],
  },
};
