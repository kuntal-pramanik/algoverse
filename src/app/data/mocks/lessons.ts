import { LessonDto } from '../models/lesson';
import { LESSONS_A } from './lessons/lessons-a';
import { LESSONS_B } from './lessons/lessons-b';
import { LESSONS_C } from './lessons/lessons-c';
import { LESSONS_D } from './lessons/lessons-d';
import { LESSONS_E } from './lessons/lessons-e';
import { LESSONS_F } from './lessons/lessons-f';
import { LESSONS_G } from './lessons/lessons-g';
import { LESSONS_H } from './lessons/lessons-h';
import { LESSONS_I } from './lessons/lessons-i';
import { LESSONS_J } from './lessons/lessons-j';
import { LESSONS_K } from './lessons/lessons-k';
import { LESSONS_L } from './lessons/lessons-l';
import { LESSONS_M } from './lessons/lessons-m';
import { LESSONS_N } from './lessons/lessons-n';
import { LESSONS_O } from './lessons/lessons-o';
import { LESSONS_P } from './lessons/lessons-p';
import { LESSONS_Q } from './lessons/lessons-q';
import { LESSONS_R } from './lessons/lessons-r';
import { LESSONS_S } from './lessons/lessons-s';
import { LESSONS_T } from './lessons/lessons-t';
import { LESSONS_U } from './lessons/lessons-u';

/** Lessons keyed by topic id (see catalog.ts). */
const CORE_LESSONS: Readonly<Record<string, LessonDto>> = {
  // ── Sorting ───────────────────────────────────────────────
  bubble: {
    topicId: 'bubble',
    concept:
      'Bubble sort walks through the list again and again, comparing neighbours and swapping them when they are in the wrong order. After each pass the biggest unsorted value has "bubbled" to the end.',
    analogy: 'Like bubbles in a glass of soda: the biggest bubbles rise to the top first.',
    steps: [
      'Compare the first two elements.',
      'If the left one is bigger, swap them.',
      'Move one step right and repeat until the end – the largest value is now last.',
      'Repeat the pass on the remaining unsorted part.',
      'Stop early if a full pass made no swaps.',
    ],
    example: '[5, 1, 4] → compare 5,1 → swap → [1, 5, 4] → compare 5,4 → swap → [1, 4, 5].',
    whenToUse: ['Teaching the idea of sorting', 'Tiny or almost-sorted lists'],
    pitfalls: [
      'O(n²) comparisons – far too slow for large inputs',
      'Forgetting the early-exit check',
    ],
  },
  selection: {
    topicId: 'selection',
    concept:
      'Selection sort splits the list into a sorted front and an unsorted back. Each round it scans the unsorted part, finds the smallest value and swaps it into the next front position.',
    analogy:
      'Like picking players for a team: each round you scan everyone left and pick the best one.',
    steps: [
      'Start with the whole list unsorted.',
      'Scan the unsorted part to find the smallest value.',
      'Swap it with the first unsorted element.',
      'The sorted front grows by one – repeat until nothing is left.',
    ],
    example:
      '[4, 2, 1] → min is 1 → swap with 4 → [1, 2, 4] → min of [2, 4] is 2 → already in place → [1, 2, 4].',
    whenToUse: ['When swaps are expensive (at most n − 1 swaps)', 'Small lists and teaching'],
    pitfalls: [
      'Always O(n²) – even on an already sorted list',
      'Not stable: equal values can change order',
    ],
  },
  insertion: {
    topicId: 'insertion',
    concept:
      'Insertion sort builds a sorted list one item at a time. It takes the next value and slides it left past every bigger value until it sits in the right spot.',
    analogy:
      'Like sorting playing cards in your hand: you pick up each new card and slot it in where it belongs.',
    steps: [
      'Treat the first element as a sorted list of one.',
      'Take the next element (the "key").',
      'Shift every bigger element in the sorted part one step right.',
      'Drop the key into the gap.',
      'Repeat for every remaining element.',
    ],
    example: '[3, 1, 2] → key 1: shift 3 → [1, 3, 2] → key 2: shift 3 → [1, 2, 3].',
    whenToUse: [
      'Small or nearly sorted lists (close to O(n))',
      'Data arriving one item at a time (online)',
    ],
    pitfalls: [
      'O(n²) on reversed or random large lists',
      'Shifting off-by-one errors when the key goes to index 0',
    ],
  },
  cocktail: {
    topicId: 'cocktail',
    concept:
      'Cocktail shaker sort is bubble sort that goes both ways. A forward pass pushes the largest value to the end, then a backward pass pushes the smallest value to the front.',
    analogy: 'Like shaking a cocktail back and forth so ingredients settle at both ends.',
    steps: [
      'Sweep left to right, swapping out-of-order neighbours – the max lands at the end.',
      'Sweep right to left, swapping out-of-order neighbours – the min lands at the front.',
      'Shrink both ends of the unsorted range by one.',
      'Stop when a full round makes no swaps.',
    ],
    example: '[3, 1, 2, 0] → forward → [1, 2, 0, 3] → backward → [0, 1, 2, 3].',
    whenToUse: [
      'Lists with small values stuck near the end ("turtles")',
      'Teaching how bubble sort can be improved',
    ],
    pitfalls: ['Still O(n²) in the average and worst case', 'Forgetting to shrink both boundaries'],
  },
  shell: {
    topicId: 'shell',
    concept:
      'Shell sort runs insertion sort on elements that are far apart (a "gap"), then repeats with smaller and smaller gaps. Large gaps move values long distances quickly; the final gap of 1 is a normal insertion sort on an almost-sorted list.',
    analogy:
      'Like tidying a room: first shove things roughly to the right side of the room, then do the fine placement.',
    steps: [
      'Pick a starting gap, e.g. n / 2.',
      'Insertion-sort every group of elements that are "gap" apart.',
      'Shrink the gap (e.g. halve it).',
      'Repeat until a pass with gap 1 finishes.',
    ],
    example:
      '[8, 5, 3, 1, 7, 2, 6, 4], gap 4 → compare 8↔7, 5↔2 → [7, 2, 3, 1, 8, 5, 6, 4] → then gap 2, then gap 1.',
    whenToUse: [
      'Medium-sized arrays with no extra memory',
      'Embedded code where a simple in-place sort is wanted',
    ],
    pitfalls: ['Running time depends heavily on the gap sequence', 'Not stable'],
  },
  merge: {
    topicId: 'merge',
    concept:
      'Merge sort splits the list in half, sorts each half, and then merges the two sorted halves into one. Merging is easy because you only ever compare the front items of each half.',
    analogy:
      'Like two sorted piles of exam papers: you keep taking the smaller top paper to build one sorted pile.',
    steps: [
      'If the list has 0 or 1 items, it is already sorted.',
      'Split the list into two halves.',
      'Recursively sort each half.',
      'Merge: repeatedly take the smaller front item of the two halves.',
      'Copy any leftovers from the half that still has items.',
    ],
    example: '[4, 1, 3, 2] → [4, 1] [3, 2] → [1, 4] [2, 3] → merge → [1, 2, 3, 4].',
    whenToUse: [
      'Guaranteed O(n log n) regardless of input',
      'When a stable sort is needed, or sorting linked lists / huge files',
    ],
    pitfalls: [
      'Needs O(n) extra memory for arrays',
      'Using < instead of ≤ when merging breaks stability',
    ],
  },
  quick: {
    topicId: 'quick',
    concept:
      'Quick sort picks a pivot value and rearranges the list so smaller values are left of it and larger values are right of it (partitioning). Then it sorts the two sides the same way. This version uses the Lomuto scheme, where the pivot is the last element.',
    analogy:
      'Like a teacher saying "everyone shorter than Sam stand left, taller stand right", then repeating inside each group.',
    steps: [
      'Choose the last element as the pivot.',
      'Keep a boundary i: everything before it is smaller than the pivot.',
      'Scan j from left to right; when a[j] < pivot, swap it to position i and move i forward.',
      'Swap the pivot into position i – it is now in its final place.',
      'Recursively quick-sort the left and right parts.',
    ],
    example:
      '[4, 7, 1, 5], pivot 5 → 4 stays, 1 swaps with 7 → [4, 1, 7, 5] → swap pivot with 7 → [4, 1, 5, 7].',
    whenToUse: [
      'General-purpose in-memory sorting – fast in practice',
      'When memory is tight (in-place)',
    ],
    pitfalls: [
      'O(n²) on already-sorted input with a last-element pivot',
      'Not stable; deep recursion on bad pivots',
    ],
  },
  heap: {
    topicId: 'heap',
    concept:
      'Heap sort first arranges the array into a max-heap, a tree where every parent is at least as big as its children, so the biggest value is at the root. It then swaps the root to the end, shrinks the heap, and repairs it, over and over.',
    analogy:
      'Like a sports tournament: the champion rises to the top, leaves the stage, and the rest replay to find the next champion.',
    steps: [
      'Build a max-heap from the array (sift down from the last parent to the root).',
      'Swap the root (largest) with the last element of the heap.',
      'Shrink the heap size by one – that last spot is now sorted.',
      'Sift the new root down until the heap rule holds again.',
      'Repeat until the heap has one element.',
    ],
    example:
      '[4, 10, 3] → heapify → [10, 4, 3] → swap root & last → [3, 4, | 10] → sift down → [4, 3, | 10] → swap → [3, 4, 10].',
    whenToUse: [
      'Guaranteed O(n log n) with O(1) extra memory',
      'When worst-case time matters more than average speed',
    ],
    pitfalls: ['Not stable', 'Usually slower than quick sort in practice (poor cache use)'],
  },
  counting: {
    topicId: 'counting',
    concept:
      'Counting sort does not compare values at all. It counts how many times each value appears, then writes the values back out in order using those counts. It only works for small whole-number keys.',
    analogy:
      'Like a teacher tallying votes: count the marks for each option, then read the options out in order.',
    steps: [
      'Find the largest value k and make a count array of size k + 1.',
      'For each value, add 1 to count[value].',
      'Turn counts into running totals (prefix sums) to know where each value ends.',
      'Walk the input from right to left, placing each value at its position (keeps it stable).',
    ],
    example: '[2, 0, 2, 1] → counts [1, 1, 2] for values 0,1,2 → output [0, 1, 2, 2].',
    whenToUse: [
      'Integers in a small range (k not much bigger than n)',
      'As the stable inner step of radix sort',
    ],
    pitfalls: [
      'Huge memory if the range k is large (e.g. values up to 1,000,000)',
      'Does not work directly on decimals or negative numbers without shifting',
    ],
  },
  radix: {
    topicId: 'radix',
    concept:
      'Radix sort (LSD = least significant digit first) sorts numbers one digit at a time, starting with the ones digit, then tens, then hundreds. Each pass uses a stable bucket sort with 10 buckets (base 10), so earlier digit order is kept.',
    analogy:
      'Like sorting mail: first by house number, then by street, then by city – each pass keeps the earlier order inside groups.',
    steps: [
      'Find the number of digits d in the largest value.',
      'Distribute numbers into buckets 0–9 by their ones digit, then collect them in bucket order.',
      'Repeat for the tens digit, then hundreds, and so on.',
      'After the last digit pass the list is sorted.',
    ],
    example:
      '[170, 45, 802, 2, 24] → ones → [170, 802, 2, 24, 45] → tens → [802, 2, 24, 45, 170] → hundreds → [2, 24, 45, 170, 802].',
    whenToUse: ['Many integers or fixed-length strings', 'When keys have few digits compared to n'],
    pitfalls: [
      'Each bucket pass must be stable or the result is wrong',
      'Negative numbers and floats need special handling',
    ],
  },

  // ── Searching ─────────────────────────────────────────────
  'linear-search': {
    topicId: 'linear-search',
    concept:
      'Linear search checks each element from the start, one by one, until it finds the target or runs out of elements. It works on any list, sorted or not.',
    analogy: 'Like looking for your keys by checking every pocket in turn.',
    steps: [
      'Start at index 0.',
      'Compare the element with the target.',
      'If equal, return the index.',
      'Otherwise move to the next index; if you reach the end, report "not found".',
    ],
    example: 'Find 7 in [4, 9, 7, 1] → 4 no, 9 no, 7 yes → index 2.',
    whenToUse: [
      'Unsorted or tiny lists',
      'Searching a list only once (sorting first would cost more)',
    ],
    pitfalls: [
      'O(n) – slow for big lists searched many times',
      'Forgetting to handle the "not found" case (return −1)',
    ],
  },
  'binary-search': {
    topicId: 'binary-search',
    concept:
      'Binary search finds a value in a sorted list by checking the middle element and throwing away the half that cannot contain the target. Each step halves the search space, so even a million items need only about 20 checks.',
    analogy:
      'Like guessing a number between 1 and 100 when told "higher" or "lower" – always guess the middle.',
    steps: [
      'Set lo = 0 and hi = n − 1.',
      'Compute mid = ⌊(lo + hi) / 2⌋.',
      'If a[mid] equals the target, you are done.',
      'If a[mid] < target, set lo = mid + 1; otherwise set hi = mid − 1.',
      'Repeat while lo ≤ hi; if the range empties, the target is absent.',
    ],
    example:
      'Find 9 in [1, 3, 5, 7, 9, 11] → mid 2 (5) < 9 → lo = 3 → mid 4 (9) → found at index 4.',
    whenToUse: [
      'Sorted arrays with fast index access',
      'Finding boundaries, e.g. the first value ≥ x',
    ],
    pitfalls: [
      'Input must be sorted – on unsorted data it gives wrong answers',
      'Off-by-one bugs (lo < hi vs lo ≤ hi, mid ± 1) cause infinite loops',
    ],
  },
  'jump-search': {
    topicId: 'jump-search',
    concept:
      'Jump search hops through a sorted list in blocks of about √n elements until it passes the target, then walks back through that one block step by step. It needs fewer comparisons than linear search.',
    analogy:
      'Like flipping through a dictionary a chunk of pages at a time, then reading page by page once you overshoot.',
    steps: [
      'Choose a block size m = ⌊√n⌋.',
      'Jump to indices m−1, 2m−1, … while the value there is smaller than the target.',
      'Once a block end is ≥ target (or you hit the end), stop jumping.',
      'Linear-scan inside that block for the target.',
    ],
    example: 'Find 7 in [1..9], m = 3 → check 3, 6, 9 (9 ≥ 7) → scan 7, found at index 6.',
    whenToUse: [
      'Sorted data where jumping back is costly (e.g. some storage media)',
      'A simple middle ground between linear and binary search',
    ],
    pitfalls: ['Requires sorted input', "O(√n) is still slower than binary search's O(log n)"],
  },
  'interpolation-search': {
    topicId: 'interpolation-search',
    concept:
      'Interpolation search guesses where the target probably is based on its value, instead of always checking the middle. On evenly spread data it lands very close to the target in just a few steps.',
    analogy:
      'Like opening a phone book near the end when looking for "Williams" instead of in the middle.',
    steps: [
      'Set lo = 0, hi = n − 1.',
      'Estimate pos = lo + (target − a[lo]) × (hi − lo) / (a[hi] − a[lo]).',
      'If a[pos] is the target, done.',
      'If a[pos] < target, set lo = pos + 1; else set hi = pos − 1.',
      'Repeat while the target is within a[lo]..a[hi].',
    ],
    example:
      'Find 70 in [10, 20, …, 100] → pos = 0 + (70 − 10)·9 / 90 = 6 → a[6] = 70, found in one probe.',
    whenToUse: [
      'Large sorted arrays with uniformly distributed values',
      'Lookups by numeric keys such as IDs',
    ],
    pitfalls: [
      'Degrades to O(n) on skewed data (e.g. 1, 2, 3, 1000000)',
      'Divide-by-zero when a[hi] = a[lo]',
    ],
  },
  'exponential-search': {
    topicId: 'exponential-search',
    concept:
      'Exponential search first finds a range that must contain the target by doubling an index (1, 2, 4, 8, …). Then it runs binary search inside that range. It is great when the list is huge or its length is unknown.',
    analogy:
      'Like searching for a house on a long street by checking number 1, 2, 4, 8, 16… until you overshoot, then narrowing down.',
    steps: [
      'If a[0] is the target, return 0.',
      'Set i = 1 and double i while i < n and a[i] < target.',
      'The target is now between i/2 and min(i, n − 1).',
      'Binary search that range.',
    ],
    example:
      'Find 14 in [2, 4, 6, …, 32] → check i = 1 (4), 2 (6), 4 (10), 8 (18 ≥ 14) → binary search indices 4..8 → found at 6.',
    whenToUse: ['Unbounded or streaming sorted data', 'When the target is likely near the start'],
    pitfalls: ['Requires sorted input', 'Forgetting to clamp i to n − 1 reads past the end'],
  },
  'ternary-search': {
    topicId: 'ternary-search',
    concept:
      'Ternary search splits a sorted range into three parts using two midpoints, m1 and m2, and keeps only the part that can contain the target. It is mostly used to find the peak of a function that rises then falls.',
    analogy: 'Like cutting a cake into thirds and keeping only the piece with the cherry.',
    steps: [
      'Compute m1 = lo + (hi − lo) / 3 and m2 = hi − (hi − lo) / 3.',
      'If either midpoint holds the target, done.',
      'If target < a[m1], search lo..m1 − 1.',
      'If target > a[m2], search m2 + 1..hi; otherwise search m1 + 1..m2 − 1.',
    ],
    example: 'Find 8 in [1..9] → m1 = 2 (3), m2 = 6 (7), 8 > 7 → search 7..8 → m1 = 7 (8) → found.',
    whenToUse: [
      'Finding the max/min of a unimodal function',
      'Learning how divide-and-conquer generalises',
    ],
    pitfalls: [
      'More comparisons than binary search for plain lookups',
      'Requires sorted (or unimodal) input',
    ],
  },

  // ── Linear structures ────────────────────────────────────
  array: {
    topicId: 'array',
    concept:
      'An array stores items side by side in one block of memory, each with a numbered position (index). Because positions are fixed, you can jump straight to any index, but inserting or deleting in the middle means shifting the other items.',
    analogy:
      'Like a row of numbered lockers: you can open locker 5 instantly, but squeezing in a new locker means moving all the later ones.',
    steps: [
      'Access: read a[i] directly by its index in O(1).',
      'Search: check items one by one (O(n)) unless the array is sorted.',
      'Insert at i: shift items i..end one step right, then write the new value.',
      'Delete at i: shift items after i one step left to close the gap.',
    ],
    example: '[3, 8, 5] insert 7 at index 1 → shift 8, 5 right → [3, 7, 8, 5]; a[2] is 8.',
    whenToUse: [
      'Fast random access by index',
      'Data whose size rarely changes; iteration-heavy code',
    ],
    pitfalls: [
      'Inserting/deleting near the front is O(n)',
      'Index out of bounds (valid indices are 0..n − 1)',
    ],
  },
  stack: {
    topicId: 'stack',
    concept:
      'A stack is a list where you can only add or remove at one end, called the top. The last item pushed is the first one popped – "last in, first out" (LIFO).',
    analogy: 'Like a stack of plates: you put plates on top and take them from the top.',
    steps: [
      'Push: place a new item on top.',
      'Pop: remove and return the top item.',
      'Peek: look at the top item without removing it.',
      'isEmpty: check whether there is anything left before popping.',
    ],
    example: 'push 1, push 2, push 3 → [1, 2, 3] → pop → 3 → stack is [1, 2].',
    whenToUse: [
      'Undo history, browser back button, function calls',
      'Matching brackets, evaluating expressions, DFS',
    ],
    pitfalls: [
      'Popping an empty stack (underflow)',
      'Unbounded recursion overflows the call stack',
    ],
  },
  queue: {
    topicId: 'queue',
    concept:
      'A queue adds items at the rear and removes them from the front – "first in, first out" (FIFO). A circular queue stores items in a fixed array and wraps the front and rear indices around to reuse freed space.',
    analogy: 'Like a line at a ticket counter: the first person to join is the first one served.',
    steps: [
      'Enqueue: write the item at rear, then move rear = (rear + 1) mod capacity.',
      'Dequeue: read the item at front, then move front = (front + 1) mod capacity.',
      'Peek: look at the front item without removing it.',
      'Track a size counter to tell "full" from "empty".',
    ],
    example:
      'Capacity 3: enqueue A, B, C → dequeue → A → enqueue D wraps to slot 0 → order B, C, D.',
    whenToUse: ['Task scheduling, print jobs, message buffers', 'Breadth-first search'],
    pitfalls: [
      'A plain array queue wastes the front slots – use a circular buffer',
      'Confusing full and empty when front == rear',
    ],
  },
  deque: {
    topicId: 'deque',
    concept:
      'A deque ("deck") is a double-ended queue: you can add or remove items at both the front and the back in O(1). It can act as both a stack and a queue.',
    analogy: 'Like a train where carriages can be attached or detached at either end.',
    steps: [
      'pushFront: add an item before the current front.',
      'pushBack: add an item after the current back.',
      'popFront / popBack: remove from the chosen end.',
      'peekFront / peekBack: look at either end without removing.',
    ],
    example: 'pushBack 2, pushFront 1, pushBack 3 → [1, 2, 3] → popFront → 1 → popBack → 3 → [2].',
    whenToUse: ['Sliding-window maximum/minimum problems', 'Undo lists with a size limit; 0-1 BFS'],
    pitfalls: [
      'Popping from an empty deque',
      'Middle access is not O(1) in linked-list implementations',
    ],
  },
  'linked-list': {
    topicId: 'linked-list',
    concept:
      'A linked list is a chain of nodes, each holding a value and a pointer to the next node. A doubly linked list also points back to the previous node, and a circular list links the last node back to the first.',
    analogy: 'Like a treasure hunt: each clue tells you where the next clue is hidden.',
    steps: [
      'Traverse: start at head and follow next pointers until null.',
      'Insert at head: new.next = head, then head = new.',
      'Insert after node p: new.next = p.next, then p.next = new.',
      'Delete after node p: p.next = p.next.next.',
    ],
    example: 'head → 1 → 3 → null; insert 2 after 1 → head → 1 → 2 → 3 → null.',
    whenToUse: [
      'Frequent inserts/deletes at known positions',
      'Building stacks, queues and LRU caches',
    ],
    pitfalls: [
      'No O(1) indexing – reaching item i takes i steps',
      'Losing the rest of the list by overwriting a pointer in the wrong order',
    ],
  },

  // ── Trees ─────────────────────────────────────────────────
  bst: {
    topicId: 'bst',
    concept:
      "A binary search tree stores values so that everything in a node's left subtree is smaller and everything in its right subtree is larger. This lets you search by going left or right at each node, like binary search on a tree.",
    analogy:
      'Like a "choose your path" book: at each page you turn left for smaller and right for bigger.',
    steps: [
      'Search: compare with the node; go left if smaller, right if bigger, stop when equal or null.',
      'Insert: search for the value and attach a new leaf where the search hits null.',
      'Delete a leaf: just remove it; a node with one child: replace it by the child.',
      'Delete a node with two children: copy in its in-order successor, then delete that successor.',
      'Traverse: in-order (left, node, right) visits values in sorted order.',
    ],
    example: 'Insert 5, 3, 8, 4 → 5 is root, 3 left, 8 right, 4 right of 3 → in-order: 3, 4, 5, 8.',
    whenToUse: [
      'Keeping data sorted while inserting/deleting',
      'Range queries and ordered iteration',
    ],
    pitfalls: [
      'Inserting sorted data makes a "stick" – height n, so O(n) operations',
      'Forgetting the two-children delete case',
    ],
  },
  avl: {
    topicId: 'avl',
    concept:
      'An AVL tree is a binary search tree that keeps itself balanced: for every node, the heights of the left and right subtrees differ by at most 1. When an insert or delete breaks this, the tree fixes itself with rotations.',
    analogy:
      'Like a mobile hanging from the ceiling: when one side gets too heavy, you shift pieces so it hangs level again.',
    steps: [
      'Insert as in a normal BST, then walk back up updating heights.',
      'Compute balance = height(left) − height(right) at each node.',
      'LL case (balance > 1, inserted into left-left): rotate right.',
      'RR case (balance < −1, right-right): rotate left.',
      'LR case: rotate the left child left, then the node right. RL case: rotate the right child right, then the node left.',
    ],
    example:
      'Insert 1, 2, 3 → node 1 has balance −2 (RR) → rotate left → 2 becomes root with children 1 and 3.',
    whenToUse: [
      'Lookup-heavy workloads needing guaranteed O(log n)',
      'Ordered maps/sets where worst cases matter',
    ],
    pitfalls: [
      'Picking the wrong rotation for LR/RL zig-zag cases',
      'Forgetting to update heights after a rotation',
    ],
  },
  'red-black': {
    topicId: 'red-black',
    concept:
      'A red-black tree is a binary search tree where every node is coloured red or black. Colour rules (root is black, no red node has a red child, every path to a leaf has the same number of black nodes) keep the tree roughly balanced, so height stays O(log n).',
    analogy:
      'Like a building code: as long as every floor follows a few simple rules, the building cannot lean too far.',
    steps: [
      'Insert the new node like a BST and colour it red.',
      'If its parent is black, you are done.',
      'Case 1 – uncle is red: recolour parent and uncle black, grandparent red, then continue from the grandparent.',
      'Case 2 – uncle is black and node is an "inner" (zig-zag) child: rotate at the parent to make it a straight line.',
      'Case 3 – uncle is black and straight line: rotate at the grandparent and swap the colours of parent and grandparent.',
      'Finally, colour the root black.',
    ],
    example:
      'Insert 10, 20, 30 → 30 (red) under 20 (red), uncle black → rotate left at 10 → 20 black root, 10 and 30 red.',
    whenToUse: [
      'Insert/delete-heavy ordered maps (Java TreeMap, C++ std::map)',
      'When fewer rotations than AVL are preferred',
    ],
    pitfalls: [
      'Deletion has many cases and is easy to get wrong',
      'Slightly taller than AVL, so lookups can be a bit slower',
    ],
  },
  'binary-heap': {
    topicId: 'binary-heap',
    concept:
      'A binary heap is a complete binary tree stored in an array where every parent is smaller than its children (min-heap) or larger (max-heap). The top element is always the min (or max), so it is the classic way to build a priority queue.',
    analogy:
      'Like a hospital emergency room: the most urgent patient is always seen next, no matter when they arrived.',
    steps: [
      'Store the tree in an array: children of index i are 2i + 1 and 2i + 2; the parent is ⌊(i − 1) / 2⌋.',
      'Insert: append at the end, then sift up – swap with the parent while it breaks the heap rule.',
      'Extract: take the root, move the last element to the root, then sift down – swap with the smaller child.',
      'Peek: read index 0 in O(1).',
    ],
    example: 'Min-heap [1, 3, 5], insert 2 → [1, 3, 5, 2] → 2 < parent 3 → swap → [1, 2, 5, 3].',
    whenToUse: [
      'Priority queues, schedulers, Dijkstra, Huffman coding',
      'Getting the top-k items from a stream',
    ],
    pitfalls: [
      'A heap is not sorted – only the root is guaranteed',
      'Searching for an arbitrary value is O(n)',
    ],
  },
  trie: {
    topicId: 'trie',
    concept:
      'A trie (prefix tree) stores words letter by letter along paths from the root. Words that share a beginning share the same path, so finding all words with a given prefix is fast.',
    analogy: 'Like a phone\'s autocomplete: typing "ca" narrows the choices to cat, car, cab…',
    steps: [
      'Start at the root node.',
      'Insert: for each character, follow the child for that letter, creating it if missing.',
      'Mark the node after the last character as "end of word".',
      'Search: follow the characters; the word exists only if the path exists and the end mark is set.',
      'Prefix check: just verify the path exists.',
    ],
    example:
      'Insert "cat" and "car" → root → c → a → {t*, r*}; search "ca" → path exists but not a word.',
    whenToUse: ['Autocomplete and spell checking', 'Prefix lookups, word games, IP routing'],
    pitfalls: [
      'Uses a lot of memory (one node per character)',
      'Forgetting the end-of-word flag makes "ca" look like a word',
    ],
  },
  'segment-tree': {
    topicId: 'segment-tree',
    concept:
      'A segment tree is a binary tree where each node stores the sum of one range of an array; the root covers the whole array and leaves cover single items. It answers range-sum questions and handles updates in O(log n) instead of O(n).',
    analogy:
      'Like a company report: each manager knows the total sales of their team, so the CEO never needs to ask every employee.',
    steps: [
      'Build: leaves hold array values; each parent stores left sum + right sum.',
      "Query [l, r]: if a node's range is fully inside, use its sum; if fully outside, ignore it; otherwise ask both children.",
      'Update index i: change the leaf, then recompute sums on the path back to the root.',
    ],
    example: '[2, 4, 1, 3] → root 10, children 6 (2+4) and 4 (1+3); sum of [1, 2] = 4 + 1 = 5.',
    whenToUse: [
      'Many range queries mixed with updates',
      'Range min/max/sum problems in competitive programming',
    ],
    pitfalls: [
      'Allocate about 4n nodes or the array overflows',
      'Off-by-one errors in range boundaries',
    ],
  },
  'union-find': {
    topicId: 'union-find',
    concept:
      "A disjoint set (union-find) tracks which items belong to the same group. Each group is a tree, and its root is the group's representative. Union by rank and path compression keep the trees almost flat, so operations are nearly O(1).",
    analogy: 'Like clubs merging: every member just needs to know who their club president is.',
    steps: [
      'Start with every item as its own set (parent[x] = x, rank 0).',
      'Find(x): follow parents to the root; path compression points every visited node straight at the root.',
      'Union(a, b): find both roots; attach the lower-rank root under the higher-rank root.',
      'If both ranks are equal, pick one as the root and increase its rank by 1.',
    ],
    example:
      'union(1,2), union(3,4) → {1,2} {3,4}; union(2,4) → {1,2,3,4}; find(3) == find(1) → same set.',
    whenToUse: [
      "Kruskal's MST and cycle detection",
      'Grouping connected components, network connectivity',
    ],
    pitfalls: [
      'Without rank and compression, trees can become long chains (O(n) finds)',
      'Cannot split a set apart once merged',
    ],
  },

  // ── Hashing ───────────────────────────────────────────────
  'hash-table': {
    topicId: 'hash-table',
    concept:
      'A hash table turns a key into an array index using a hash function, so it can store and find values in about O(1) time. When two keys land in the same slot (a collision), it either keeps a small list there (chaining) or looks for another free slot (open addressing).',
    analogy:
      'Like a coat check: your ticket number tells the attendant exactly which hook your coat is on.',
    steps: [
      'Compute the slot: h(key) = key mod tableSize.',
      'Separate chaining: append the key to the list in that slot.',
      'Linear probing: if the slot is taken, try h + 1, h + 2, … (wrapping around).',
      'Quadratic probing: try h + 1², h + 2², h + 3², …',
      'Resize and rehash when the table gets too full (high load factor).',
    ],
    example:
      'Size 7: insert 10 → slot 3; insert 17 → slot 3 taken → linear probe → slot 4 (quadratic: 3+1² = 4).',
    whenToUse: [
      'Fast lookups by key: dictionaries, caches, sets',
      'Counting frequencies, removing duplicates',
    ],
    pitfalls: [
      'Bad hash functions or high load cause O(n) worst case',
      'With open addressing, deleting needs "tombstones" or later searches break',
    ],
  },

  // ── Graphs ────────────────────────────────────────────────
  bfs: {
    topicId: 'bfs',
    concept:
      'Breadth-first search explores a graph in layers: first the start node, then all its neighbours, then their neighbours, and so on. Because it uses a queue, it finds the shortest path in an unweighted graph.',
    analogy: 'Like ripples spreading out from a stone dropped in a pond.',
    steps: [
      'Put the start node in a queue and mark it visited.',
      'Dequeue a node and process it.',
      'Enqueue every unvisited neighbour and mark it visited.',
      'Repeat until the queue is empty.',
    ],
    example:
      'A–B, A–C, B–D: start A → queue [B, C] → visit B, add D → visit C → visit D. Order: A, B, C, D.',
    whenToUse: [
      'Shortest path by number of edges',
      'Level-order traversal, finding nearest things (friends of friends)',
    ],
    pitfalls: [
      'Marking nodes visited when dequeued (not enqueued) adds duplicates',
      'Not correct for weighted shortest paths – use Dijkstra',
    ],
  },
  dfs: {
    topicId: 'dfs',
    concept:
      'Depth-first search follows one path as far as it can go, then backs up to the last junction and tries the next path. It uses a stack, either an explicit one or the recursion call stack.',
    analogy:
      'Like exploring a maze by always taking the first unexplored turn and backtracking at dead ends.',
    steps: [
      'Visit the start node and mark it visited.',
      'Pick an unvisited neighbour and go there (recurse / push it).',
      'When a node has no unvisited neighbours, backtrack to the previous node.',
      'Repeat until every reachable node is visited.',
    ],
    example:
      'A–B, A–C, B–D: start A → B → D (dead end, back to B, back to A) → C. Order: A, B, D, C.',
    whenToUse: [
      'Cycle detection, connected components, topological order',
      'Maze solving and puzzle search',
    ],
    pitfalls: [
      'Does not find shortest paths',
      'Deep recursion can overflow the call stack on large graphs',
    ],
  },
  dijkstra: {
    topicId: 'dijkstra',
    concept:
      "Dijkstra's algorithm finds the shortest distance from one start node to every other node in a weighted graph. It always settles the closest unsettled node next, using a priority queue, and relaxes (improves) its neighbours' distances.",
    analogy: 'Like a GPS that keeps extending the shortest known routes outward from your home.',
    steps: [
      'Set dist[start] = 0 and every other distance to ∞.',
      'Pop the node u with the smallest distance from the priority queue.',
      'For each edge u → v with weight w, if dist[u] + w < dist[v], update dist[v] and push v.',
      'Skip nodes that were already settled.',
      'Repeat until the queue is empty.',
    ],
    example: 'A→B 4, A→C 1, C→B 2 → settle A (0), C (1), then B via C = 1 + 2 = 3 instead of 4.',
    whenToUse: ['Road maps and network routing', 'Any shortest path with non-negative weights'],
    pitfalls: [
      'Gives wrong answers with negative edge weights – use Bellman-Ford',
      'Using a plain array instead of a heap makes it O(V²)',
    ],
  },
  'bellman-ford': {
    topicId: 'bellman-ford',
    concept:
      'Bellman-Ford finds shortest paths from one start node even when some edges have negative weights. It simply relaxes every edge V − 1 times; one extra round that still improves something means there is a negative cycle.',
    analogy:
      'Like passing along a rumour about cheaper routes: after enough rounds, everyone knows the cheapest one.',
    steps: [
      'Set dist[start] = 0 and all others to ∞.',
      'Repeat V − 1 times: for every edge u → v with weight w, if dist[u] + w < dist[v], update dist[v].',
      'Do one more pass over all edges.',
      'If any distance still improves, report a negative cycle.',
    ],
    example: 'A→B 4, A→C 5, C→B −3 → round 1: B = 4, C = 5 → then B = 5 − 3 = 2.',
    whenToUse: [
      'Graphs with negative edge weights',
      'Detecting negative cycles (e.g. currency arbitrage)',
    ],
    pitfalls: [
      'O(V·E) – much slower than Dijkstra',
      'Shortest paths are undefined if a negative cycle is reachable',
    ],
  },
  prim: {
    topicId: 'prim',
    concept:
      "Prim's algorithm builds a minimum spanning tree – the cheapest set of edges that connects every node without cycles. It starts from one node and keeps adding the cheapest edge that reaches a new node.",
    analogy:
      'Like a city laying cable: from the power station, always extend to the nearest house not yet connected.',
    steps: [
      'Start the tree with any one node.',
      'Put all edges leaving the tree into a priority queue.',
      'Pop the cheapest edge; if it reaches a node already in the tree, skip it.',
      "Otherwise add the edge and the new node, and push the new node's edges.",
      'Stop when all V nodes are in the tree (V − 1 edges).',
    ],
    example: 'A–B 1, B–C 2, A–C 3: start A → take A–B (1) → take B–C (2) → total cost 3.',
    whenToUse: ['Dense graphs needing an MST', 'Designing cheap networks: cables, pipes, roads'],
    pitfalls: [
      'Only works on connected, undirected graphs',
      'An MST is not the same as shortest paths from a source',
    ],
  },
  kruskal: {
    topicId: 'kruskal',
    concept:
      "Kruskal's algorithm builds a minimum spanning tree by looking at edges from cheapest to most expensive and keeping each one unless it would create a cycle. A union-find structure checks for cycles quickly.",
    analogy:
      'Like building bridges between islands, always funding the cheapest bridge that connects two separate groups.',
    steps: [
      'Sort all edges by weight.',
      'Make each node its own set in union-find.',
      'For each edge (u, v): if find(u) ≠ find(v), add the edge and union(u, v).',
      'If find(u) = find(v), skip the edge – it would make a cycle.',
      'Stop after adding V − 1 edges.',
    ],
    example:
      'Edges A–B 1, B–C 2, A–C 3 → take A–B, take B–C, skip A–C (A and C already joined) → cost 3.',
    whenToUse: [
      'Sparse graphs needing an MST',
      'Clustering by cutting the most expensive MST edges',
    ],
    pitfalls: [
      'Forgetting the cycle check produces a non-tree',
      'On a disconnected graph you get a forest, not one tree',
    ],
  },
  'topological-sort': {
    topicId: 'topological-sort',
    concept:
      "A topological sort lists the nodes of a directed acyclic graph (DAG) so that every arrow points forward – each task comes after the tasks it depends on. Kahn's algorithm repeatedly takes a node with no remaining incoming edges (in-degree 0).",
    analogy:
      'Like getting dressed: socks must come before shoes, but shirt and socks can go in any order.',
    steps: [
      'Count the in-degree (incoming edges) of every node.',
      'Put all nodes with in-degree 0 in a queue.',
      'Dequeue a node, append it to the output, and decrease the in-degree of each neighbour.',
      'Enqueue any neighbour whose in-degree drops to 0.',
      'If the output has fewer than V nodes, the graph has a cycle.',
    ],
    example: 'A→C, B→C, C→D → in-degrees A0 B0 C2 D1 → output A, B (C drops to 0) → C → D.',
    whenToUse: [
      'Task scheduling, build systems, course prerequisites',
      'Resolving package dependencies',
    ],
    pitfalls: [
      'Impossible if the graph has a cycle',
      'Usually many valid orders exist – do not expect one unique answer',
    ],
  },
  pathfinding: {
    topicId: 'pathfinding',
    concept:
      'Grid pathfinding finds a route from a start cell to a goal cell around walls. BFS and Dijkstra explore outward evenly, Greedy best-first rushes toward the goal, and A* combines both: it ranks cells by f = g + h, where g is the cost so far and h is a guess of the remaining distance.',
    analogy:
      'Like walking through a city: you know how far you have walked, and you estimate how far the destination still is "as the crow flies".',
    steps: [
      'Treat each open cell as a node connected to its 4 neighbours.',
      'A*: push the start with g = 0 and h = Manhattan distance |dx| + |dy| to the goal.',
      'Pop the cell with the lowest f = g + h.',
      'For each neighbour, if g + 1 beats its known g, record the parent and push it.',
      'When the goal is popped, follow parent links back to draw the path.',
    ],
    example:
      'Start (0,0), goal (2,3): h = 2 + 3 = 5; stepping to (0,1) gives g = 1, h = 4, f = 5 – it stays on course.',
    whenToUse: [
      'Games and robots moving on grids or maps',
      'Comparing how informed vs. blind searches explore',
    ],
    pitfalls: [
      'A* is only optimal if h never overestimates (Manhattan is safe for 4-way moves)',
      'Greedy best-first and DFS can return paths that are not the shortest',
    ],
  },

  // ── Greedy ────────────────────────────────────────────────
  'activity-selection': {
    topicId: 'activity-selection',
    concept:
      'Activity selection picks the largest number of activities that do not overlap in time. The greedy trick is to always pick the activity that finishes earliest, which leaves the most time for the rest.',
    analogy:
      'Like booking a meeting room: take the meeting that frees the room soonest, then repeat.',
    steps: [
      'Sort activities by finish time.',
      'Pick the first activity.',
      'For each next activity, pick it if it starts at or after the last picked one finishes.',
      'Skip activities that overlap.',
    ],
    example:
      '(1,4), (3,5), (0,6), (5,7), (8,9) → pick (1,4) → skip (3,5), (0,6) → pick (5,7) → pick (8,9) = 3 activities.',
    whenToUse: [
      'Scheduling a single resource (room, machine)',
      'Interval problems where only the count matters',
    ],
    pitfalls: [
      'Sorting by start time or by duration gives wrong answers',
      'Does not maximise total value when activities have weights – that needs DP',
    ],
  },
  'fractional-knapsack': {
    topicId: 'fractional-knapsack',
    concept:
      'In the fractional knapsack you may take parts of items to fill a bag with a weight limit and maximise value. Taking items in order of best value per kilogram, and splitting the last one, is always optimal.',
    analogy:
      'Like filling a bag with spices: grab the most valuable spice per gram first, then scoop part of the next.',
    steps: [
      'Compute value / weight for every item.',
      'Sort items by this ratio, highest first.',
      'Take whole items while they fit.',
      'Take the fraction of the next item that fills the remaining capacity, then stop.',
    ],
    example:
      'Capacity 50; (w10, v60), (w20, v100), (w30, v120) → ratios 6, 5, 4 → 60 + 100 + ⅔·120 = 240.',
    whenToUse: [
      'Resources that can be divided (liquids, time, bandwidth)',
      'Upper bounds in branch-and-bound for 0/1 knapsack',
    ],
    pitfalls: [
      'Does not work for 0/1 knapsack (items cannot be split) – use DP',
      'Forgetting to sort by ratio rather than by value',
    ],
  },
  huffman: {
    topicId: 'huffman',
    concept:
      'Huffman coding compresses data by giving short bit codes to frequent symbols and longer codes to rare ones. It builds a tree by repeatedly merging the two least frequent symbols; no code is a prefix of another, so decoding is unambiguous.',
    analogy: 'Like Morse code, where the common letter E gets the shortest signal.',
    steps: [
      'Put every symbol with its frequency into a min-priority queue.',
      'Remove the two smallest nodes and merge them under a new node with the summed frequency.',
      'Push the merged node back; repeat until one tree remains.',
      "Label left edges 0 and right edges 1; each symbol's path is its code.",
    ],
    example:
      'A:5, B:2, C:1, D:1 → merge C+D = 2 → merge B+2 = 4 → merge 4+A = 9 → A=0, B=10, C=110, D=111.',
    whenToUse: [
      'Lossless compression (ZIP, JPEG, MP3 internals)',
      'Any data where symbol frequencies are very uneven',
    ],
    pitfalls: [
      'The code table must be stored or sent with the data',
      'Gains little when all symbols are equally frequent',
    ],
  },
  'job-sequencing': {
    topicId: 'job-sequencing',
    concept:
      'Job sequencing schedules jobs that each take one time slot, have a deadline, and earn a profit if finished on time. The greedy plan is to consider the most profitable jobs first and place each in the latest free slot before its deadline.',
    analogy:
      'Like a freelancer who accepts the best-paying gigs first and schedules each as late as allowed to keep earlier days free.',
    steps: [
      'Sort jobs by profit, highest first.',
      'Create empty slots 1..maxDeadline.',
      'For each job, look from slot = deadline down to 1 for a free slot.',
      'If found, assign the job there; otherwise skip it.',
    ],
    example:
      'A(d2, 100), C(d2, 27), D(d1, 25), B(d1, 19), E(d3, 15) → A→slot 2, C→slot 1, D & B no slot, E→slot 3 → profit 142.',
    whenToUse: ['Unit-time tasks with deadlines and rewards', 'Simple CPU or ad-slot scheduling'],
    pitfalls: [
      'Placing jobs in the earliest slot instead of the latest wastes slots',
      'Only works when every job takes the same time',
    ],
  },
  'greedy-coin': {
    topicId: 'greedy-coin',
    concept:
      'Greedy coin change always takes the largest coin that still fits into the remaining amount. It is optimal for everyday currencies like {1, 5, 10, 25}, but for some coin systems it gives more coins than needed.',
    analogy: 'Like a cashier who always hands over the biggest coin first.',
    steps: [
      'Sort coins from largest to smallest.',
      'Take the largest coin ≤ the remaining amount.',
      'Subtract it and repeat.',
      'Stop when the amount reaches 0.',
    ],
    example:
      'Coins {1, 3, 4}, amount 6 → greedy 4 + 1 + 1 = 3 coins, but 3 + 3 = 2 coins is better.',
    whenToUse: ['Canonical coin systems (US, euro)', 'Quick approximate answers'],
    pitfalls: [
      'Fails on non-canonical systems like {1, 3, 4} – use DP coin change',
      'May not find any answer even when one exists (coins {3, 5}, amount 9: 5 leaves 4)',
    ],
  },

  // ── Dynamic programming ─────────────────────────────────
  fibonacci: {
    topicId: 'fibonacci',
    concept:
      'Each Fibonacci number is the sum of the two before it. Naive recursion recomputes the same values exponentially many times; tabulation fills a table from the bottom up so each value is computed once.',
    analogy:
      'Like climbing stairs and writing down how many ways reach each step, so you never recount.',
    steps: [
      'Create a table with dp[0] = 0 and dp[1] = 1.',
      'For i from 2 to n, set dp[i] = dp[i − 1] + dp[i − 2].',
      'Return dp[n].',
      'Optional: keep only the last two values for O(1) space.',
    ],
    example: 'dp = [0, 1, 1, 2, 3, 5, 8] → F(6) = 8.',
    whenToUse: [
      'Learning the core DP idea: reuse sub-results',
      'Counting problems like "ways to climb stairs"',
    ],
    pitfalls: ['Plain recursion is O(2ⁿ)', 'Values overflow 32-bit integers quickly (F(47) > 2³¹)'],
  },
  lcs: {
    topicId: 'lcs',
    concept:
      'The longest common subsequence is the longest sequence of characters that appears in both strings in the same order, not necessarily next to each other. A 2-D table stores the answer for every pair of prefixes.',
    analogy:
      'Like comparing two versions of a document to find the lines they still share – the idea behind "diff".',
    steps: [
      'Make a table of size (n + 1) × (m + 1) filled with 0.',
      'If a[i] = b[j], set dp[i][j] = dp[i − 1][j − 1] + 1.',
      'Otherwise set dp[i][j] = max(dp[i − 1][j], dp[i][j − 1]).',
      'dp[n][m] is the length; backtrack from there (diagonal on matches) to recover the letters.',
    ],
    example: '"ABCB" vs "BDCB" → LCS = "BCB", length 3.',
    whenToUse: ['Diff tools and version control', 'DNA and text similarity'],
    pitfalls: [
      'Confusing subsequence (gaps allowed) with substring (contiguous)',
      'O(n·m) memory for very long strings',
    ],
  },
  knapsack: {
    topicId: 'knapsack',
    concept:
      'In the 0/1 knapsack, each item is either taken whole or left behind, and the goal is the most value within a weight limit. Greedy does not work here, so a table tries every capacity with and without each item.',
    analogy:
      'Like packing a carry-on with a weight limit: each gadget goes in whole or not at all.',
    steps: [
      'Make a table dp[i][w] = best value using the first i items with capacity w.',
      'If item i is heavier than w, copy dp[i − 1][w].',
      'Otherwise take the max of skipping it (dp[i − 1][w]) or taking it (value + dp[i − 1][w − weight]).',
      'The answer is dp[n][W]; backtrack to see which items were taken.',
    ],
    example:
      'W = 4; items (w1, v15), (w3, v20), (w4, v30) → take items 1 and 2 = 35 (beats item 3 alone = 30).',
    whenToUse: [
      'Budget or resource allocation with indivisible items',
      'Subset-sum style yes/no problems',
    ],
    pitfalls: [
      'Greedy by value/weight ratio gives wrong answers here',
      'O(n·W) becomes huge when W is large',
    ],
  },
  'edit-distance': {
    topicId: 'edit-distance',
    concept:
      'Edit (Levenshtein) distance is the fewest single-character inserts, deletes or replacements needed to turn one word into another. A 2-D table builds the answer from shorter prefixes.',
    analogy:
      'Like a spell checker counting how many keystrokes separate your typo from a real word.',
    steps: [
      'Fill the first row with 0..m and the first column with 0..n (building from an empty string).',
      'If a[i] = b[j], dp[i][j] = dp[i − 1][j − 1] (no cost).',
      'Otherwise dp[i][j] = 1 + min(delete dp[i − 1][j], insert dp[i][j − 1], replace dp[i − 1][j − 1]).',
      'The answer is dp[n][m].',
    ],
    example: '"kitten" → "sitting": k→s, e→i, insert g → distance 3.',
    whenToUse: ['Spell checking and fuzzy search', 'Comparing DNA sequences or OCR output'],
    pitfalls: [
      'Forgetting to initialise the first row and column',
      'Mixing up which neighbour cell means insert vs delete',
    ],
  },
  'coin-change': {
    topicId: 'coin-change',
    concept:
      'DP coin change finds the fewest coins that add up to an amount, with unlimited coins of each type. It solves every smaller amount first, so it works even when greedy fails.',
    analogy:
      'Like a cashier who first works out the best change for 1¢, 2¢, 3¢… and reuses those answers.',
    steps: [
      'Set dp[0] = 0 and every other dp[a] = ∞.',
      'For each amount a from 1 to A, and each coin c ≤ a:',
      'set dp[a] = min(dp[a], dp[a − c] + 1).',
      'If dp[A] is still ∞, the amount cannot be made.',
    ],
    example: 'Coins {1, 3, 4}, amount 6 → dp = [0, 1, 2, 1, 1, 2, 2] → 2 coins (3 + 3).',
    whenToUse: [
      'Any coin system, especially non-canonical ones',
      'Minimum steps/items to reach a target',
    ],
    pitfalls: [
      'Not checking for ∞ (unreachable amounts)',
      'Confusing it with counting the number of ways (a different recurrence)',
    ],
  },
  lis: {
    topicId: 'lis',
    concept:
      'The longest increasing subsequence is the longest set of values, taken left to right (gaps allowed), where each is bigger than the last. In the O(n²) DP, each element looks back at every earlier smaller element and extends the best chain.',
    analogy:
      'Like picking stepping stones across a river where each stone must be higher than the one before.',
    steps: [
      'Set dp[i] = 1 for every i (each element alone is a chain).',
      'For each i, look at every j < i.',
      'If a[j] < a[i], set dp[i] = max(dp[i], dp[j] + 1).',
      'The answer is the largest value in dp.',
    ],
    example:
      '[10, 9, 2, 5, 3, 7, 101, 18] → dp = [1, 1, 1, 2, 2, 3, 4, 4] → length 4 (e.g. 2, 3, 7, 18).',
    whenToUse: [
      'Sequence and ranking problems',
      'Building blocks like box stacking or envelope nesting',
    ],
    pitfalls: [
      'Answer is max(dp), not dp[n − 1]',
      'O(n²) is slow for big n – an O(n log n) method exists',
    ],
  },

  // ── Backtracking ─────────────────────────────────────────
  'n-queens': {
    topicId: 'n-queens',
    concept:
      'N-Queens places N chess queens on an N×N board so that no two share a row, column or diagonal. Backtracking places one queen per row and undoes a choice as soon as it leads to a conflict.',
    analogy:
      'Like seating guests who must not sit near rivals: seat one at a time, and when stuck, move the last guest.',
    steps: [
      'Start at row 0.',
      'Try each column; place a queen if no earlier queen attacks it.',
      'Move on to the next row.',
      'If no column works, remove the previous queen and try its next column (backtrack).',
      'When all N rows have queens, record the solution.',
    ],
    example: 'N = 4 → queens in columns 2, 4, 1, 3 (rows 1–4) is a valid solution.',
    whenToUse: [
      'Learning constraint search and pruning',
      'Scheduling/placement problems with conflicts',
    ],
    pitfalls: [
      'Forgetting to check both diagonals (row − col and row + col)',
      'Not undoing the placement when backtracking',
    ],
  },
  hanoi: {
    topicId: 'hanoi',
    concept:
      'Tower of Hanoi moves a stack of disks from one peg to another, one disk at a time, never putting a bigger disk on a smaller one. The recursive idea: move the top n − 1 disks out of the way, move the biggest disk, then move the n − 1 disks on top of it.',
    analogy:
      'Like moving a stack of pancakes between plates with a spare plate, never placing a big pancake on a small one.',
    steps: [
      'If n = 1, move the disk from source to target.',
      'Move n − 1 disks from source to the spare peg (using target as helper).',
      'Move the largest disk from source to target.',
      'Move the n − 1 disks from spare to target (using source as helper).',
    ],
    example: 'n = 2: small A→B, large A→C, small B→C → 3 moves (2² − 1).',
    whenToUse: [
      'Learning recursion and how it breaks problems into smaller copies',
      'Understanding exponential growth',
    ],
    pitfalls: [
      'Moves grow as 2ⁿ − 1 – 30 disks need over a billion moves',
      'Mixing up which peg is the helper in each call',
    ],
  },
  sudoku: {
    topicId: 'sudoku',
    concept:
      'A Sudoku solver fills empty cells so every row, column and 3×3 box contains the digits 1–9 exactly once. Backtracking tries a digit, moves on, and undoes the digit if it later leads to a dead end.',
    analogy: 'Like writing in pencil: try a number, and erase it when it causes a contradiction.',
    steps: [
      'Find the next empty cell.',
      'Try digits 1–9 that are not already in its row, column or box.',
      'Place a valid digit and recurse to the next empty cell.',
      'If no digit works, clear the cell and return to the previous one (backtrack).',
      'When no empty cells remain, the puzzle is solved.',
    ],
    example: 'A cell whose row has {1, 2, 5}, column {3, 9} and box {4, 6, 8} can only be 7.',
    whenToUse: [
      'Constraint puzzles (Sudoku, crosswords, map colouring)',
      'Learning pruning in search',
    ],
    pitfalls: [
      'Forgetting the 3×3 box check',
      'Slow on hard puzzles without heuristics (e.g. pick the cell with the fewest options first)',
    ],
  },
  subsets: {
    topicId: 'subsets',
    concept:
      'Generating subsets and permutations means listing every possible selection or ordering of items. Recursion builds them one decision at a time, forming a tree of choices; backtracking undoes each choice to try the next one.',
    analogy:
      'Like ordering a pizza: for each topping you decide "yes" or "no", and every path of decisions is a different pizza.',
    steps: [
      'Subsets: for each item, branch into "include it" and "skip it".',
      'When every item has been decided, record the current subset.',
      'Permutations: at each level, pick any unused item, mark it used, and recurse.',
      'After the recursive call, undo the choice (unmark / pop) and try the next option.',
    ],
    example:
      '{1, 2, 3} → 2³ = 8 subsets: [], [1], [2], [3], [1,2], [1,3], [2,3], [1,2,3]; 3! = 6 permutations.',
    whenToUse: [
      'Brute-force search over all combinations',
      'Generating test cases, combinations or orderings',
    ],
    pitfalls: [
      'Output size explodes: 2ⁿ subsets, n! permutations',
      'Storing the same mutable list instead of a copy gives repeated results',
    ],
  },
  // ── Sorting race
  'sorting-race': {
    topicId: 'sorting-race',
    concept:
      'The sorting race runs two algorithms on exactly the same numbers in two lanes. Both lanes take one step at a time - usually one comparison or one move - so you can watch one strategy pull ahead while the other is still busy.',
    analogy:
      'Like two people tidying identical bookshelves: one swaps neighbouring books again and again, the other splits the shelf and merges sorted halves. Same shelf, very different amounts of work.',
    steps: [
      'Choose an algorithm for lane A and one for lane B.',
      'Pick a dataset (random, nearly sorted, reversed, few unique) or type your own numbers.',
      'Press play: both lanes advance one step per tick, with live comparison and write counters.',
      'When a lane finishes it stays sorted and is marked; the other keeps going.',
      'The last step names the winner and compares steps, comparisons and writes.',
    ],
    example:
      'Bubble vs Quick on 16 random numbers: Quick usually finishes in about a third of the steps. Switch to "Nearly sorted" and Insertion beats Quick.',
    whenToUse: [
      'Seeing Big-O differences on a concrete input',
      'Finding inputs where a "slow" algorithm wins (insertion sort on nearly sorted data)',
    ],
    pitfalls: [
      'A step is one animation frame - algorithms that copy into buffers (merge, counting) show extra write steps',
      'Small inputs can hide the difference; try 32 values',
    ],
  },

  // ── Best vs worst input
  'sorting-cases': {
    topicId: 'sorting-cases',
    concept:
      'Big-O tables list a best, an average and a worst case, and this page shows where those come from. One algorithm sorts the very same values three times: already sorted, in the order you typed, and reversed. Only the order differs, yet the amount of work can differ enormously.',
    analogy:
      'Like tidying a bookshelf: if the books are already in order you only glance along the row, if they are exactly backwards you move almost every book. The shelf and the books are the same – the starting order decides the effort.',
    steps: [
      'Choose an algorithm above the canvas.',
      'Type your own values or keep the example; all three lanes get exactly these values.',
      'Press play: every lane takes one step at a time and counts comparisons and writes.',
      'A lane that finishes early stays on its sorted result.',
      'The last step marks the best and the worst case and says how far apart they are.',
    ],
    example:
      'Insertion Sort on 10 values: already sorted needs 9 comparisons and no moves (O(n)); reversed needs 45 comparisons and 45 moves (O(n²)). Quick Sort with the last element as pivot is the other way round: the typed (random) order is its best case, while sorted and reversed input both make every partition lopsided – O(n²).',
    whenToUse: [
      'Understanding why best, average and worst case are listed separately',
      'Choosing an algorithm when you know your data is nearly sorted (or adversarial)',
    ],
    pitfalls: [
      'The worst case depends on the algorithm: reversed input is bad for Insertion Sort, but already sorted input is just as bad as reversed for a naive Quick Sort',
      'Merge Sort and Heap Sort barely care about the order – their best and worst case are both O(n log n)',
    ],
  },

  // ── Write your own sort
  'sort-sandbox': {
    topicId: 'sort-sandbox',
    concept:
      'The sandbox lets you write a sorting algorithm yourself. Your JavaScript gets the number of values n and two tools: compare(i, j) to look at two values and swap(i, j) to exchange them. Every call you make is recorded and animated, and the last step tells you whether the result is really sorted.',
    analogy:
      'Like sorting cards with your eyes closed and a helper: you may only ask "is card i bigger than card j?" and say "swap these two" – the helper shows everyone exactly what you did.',
    steps: [
      'Pick an example under "Start from", or clear the editor and write your own.',
      'Use compare(i, j): it is positive when a[i] > a[j], negative when smaller, 0 when equal.',
      'Use swap(i, j) to exchange two values; indices run from 0 to n − 1.',
      'Press Run (or Ctrl + Enter): the code runs in a background worker and the animation plays.',
      'Read the last step: sorted, not sorted (with the first pair out of order), or the error your code hit.',
    ],
    example:
      'for (let i = 1; i < n; i++) for (let j = i; j > 0 && compare(j - 1, j) > 0; j--) swap(j - 1, j);  →  insertion sort.',
    whenToUse: [
      'Practising an algorithm after watching it',
      'Testing an idea of your own and counting its comparisons',
      'Finding the bug in a broken sort',
    ],
    pitfalls: [
      'Indices outside 0 … n − 1 stop the run with an error',
      'Endless loops are stopped after 2 seconds; very long runs are cut at 3 000 operations',
    ],
  },

  // ── Algorithm analysis ───────────────────────────────────
  'complexity-lab': {
    topicId: 'complexity-lab',
    concept:
      'Big-O describes how the work of an algorithm grows as its input grows. The Complexity Lab measures it for real: it runs algorithms on inputs of 16, 32, 64 … items, counts every comparison (or move) and plots the counts, so you can see which curves stay flat and which shoot up.',
    analogy:
      'Like timing how long it takes to read 1, 2 and 4 books: if 4 books take four times as long, the work grows linearly; if they take sixteen times as long, something is checking every page against every other page.',
    steps: [
      'Pick the algorithms to compare and the kind of input (random, sorted, reversed…).',
      'The lab builds an input for each size and counts the operations each algorithm performs.',
      'Every step adds one size to the chart and says how much the count grew since the previous size.',
      'When n doubles: ×2 means O(n), ≈ ×2.2 means O(n log n), ×4 means O(n²), +1 step means O(log n).',
      'At the end the lab fits each curve and names its growth class next to what the theory predicts.',
    ],
    example:
      'Bubble sort on random data: n = 512 → 130,000 comparisons, n = 1,024 → 523,000. The size doubled and the count grew ×4 – the signature of O(n²). Merge sort grew only ×2.2 over the same step.',
    whenToUse: [
      'Seeing why O(n log n) sorts win on big inputs',
      'Spotting best and worst cases (try insertion sort on sorted data, quick sort on reversed data)',
      'Comparing O(n), O(√n) and O(log n) searches',
    ],
    pitfalls: [
      'Small sizes blur the difference between close classes such as n and n log n – use larger sizes',
      'Counts are operations, not seconds: real speed also depends on memory and the computer',
    ],
  },
};

/** Every lesson, keyed by topic id. */
export const LESSONS: Readonly<Record<string, LessonDto>> = {
  ...CORE_LESSONS,
  ...LESSONS_A,
  ...LESSONS_B,
  ...LESSONS_C,
  ...LESSONS_D,
  ...LESSONS_E,
  ...LESSONS_F,
  ...LESSONS_G,
  ...LESSONS_H,
  ...LESSONS_I,
  ...LESSONS_J,
  ...LESSONS_K,
  ...LESSONS_L,
  ...LESSONS_M,
  ...LESSONS_N,
  ...LESSONS_O,
  ...LESSONS_P,
  ...LESSONS_Q,
  ...LESSONS_R,
  ...LESSONS_S,
  ...LESSONS_T,
  ...LESSONS_U,
};
