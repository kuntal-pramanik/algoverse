import { LessonDto } from '../../models/lesson';

/** Lessons for: operating systems – more schedulers and memory. */
export const LESSONS_J: Readonly<Record<string, LessonDto>> = {
  'feedback-queue': {
    topicId: 'feedback-queue',
    concept:
      'A multilevel feedback queue has several ready queues, the highest first. New processes start at the top. Whoever uses a whole time slice moves down, where slices are longer. The scheduler learns from behaviour which processes are short, so nobody has to guess run times.',
    analogy:
      'A help desk answers quick questions at the first counter. If yours takes longer, you are sent to the second counter, where fewer people are called but each gets more time.',
    steps: [
      'A new process joins the highest queue, Q1.',
      'The CPU always takes the first process of the highest queue that is not empty.',
      'A process that uses its whole slice moves one queue down.',
      'A process that waits for I/O before the slice ends stays in its queue.',
      'A boost moves everybody back to Q1 from time to time.',
    ],
    example:
      'Slices 2, 4, 8 and a job of 14: it runs 2 in Q1, 4 in Q2 and the last 8 in Q3, while short jobs never leave Q1.',
    whenToUse: [
      'General purpose systems with interactive and long-running programs',
      'When run times are unknown',
    ],
    pitfalls: [
      'Without a boost, long jobs starve while short ones keep arriving',
      'A program can cheat by giving up the CPU just before its slice ends',
      'The number of queues, the slices and the boost must be tuned',
    ],
  },
  'fair-scheduler': {
    topicId: 'fair-scheduler',
    concept:
      'The completely fair scheduler gives each process a virtual run time. It grows while the process runs, more slowly if the process has a high weight. The process with the smallest virtual run time runs next. A red-black tree keeps the processes sorted, so the next one is always the leftmost node.',
    analogy:
      'Friends share a game console and write down how long each has played. The one with the fewest minutes plays next.',
    steps: [
      'Take the leftmost process out of the tree.',
      'Its slice is its share of a fixed period: weight / sum of all weights.',
      'After running, add time / weight to its virtual run time.',
      'Put it back into the tree, now further to the right.',
      'A newcomer starts with the smallest virtual run time, not with 0.',
    ],
    example:
      'Weights 1 and 2, period 6: slices 2 and 4. Both virtual run times grow by 2, so the turns stay even.',
    whenToUse: [
      'Desktop and server systems; Linux used it from 2007 until a successor with deadlines (EEVDF) took over in 2023',
      'Sharing a CPU between users or containers in fixed proportions',
    ],
    pitfalls: [
      'With very many processes the slices would be tiny, so a smallest slice is needed',
      'Fair does not mean fast: an urgent task needs a real-time scheduler',
    ],
  },
  'page-replacement': {
    topicId: 'page-replacement',
    concept:
      'Memory is divided into frames, and a program into pages of the same size. When a page is needed that is not in memory, a page fault happens and it is fetched from disk. If every frame is taken, one page has to leave. The strategy decides which one.',
    analogy:
      'Your desk has room for three books. When you need a fourth, one goes back to the library. You would best return the one you will not need for the longest time.',
    steps: [
      'Is the page in memory? Then it is a hit.',
      'If not, use a free frame when there is one.',
      'FIFO replaces the oldest page, LRU the one unused for the longest time.',
      'Optimal replaces the page that is needed again latest; it is only a yardstick.',
      'Clock gives a page with bit 1 a second chance and sets the bit to 0.',
    ],
    example: 'Requests 1, 2, 3, 1, 4 with 3 frames: FIFO throws out 1, LRU throws out 2.',
    whenToUse: ['Virtual memory in every operating system', 'Caches in databases and browsers'],
    pitfalls: [
      'LRU fails completely on a loop that is one page larger than memory',
      'Exact LRU is expensive, so real systems use a kind of clock',
      'A changed page must be written to disk before it leaves',
    ],
  },
  'belady-anomaly': {
    topicId: 'belady-anomaly',
    concept:
      'You would expect fewer page faults with more memory. With FIFO this is not always true: for some request orders one more frame causes more faults. LRU and the optimal strategy never show this, because what they keep in a small memory they also keep in a larger one.',
    analogy:
      'A larger fridge in which you always throw out the oldest food first: with bad luck you throw out exactly what you want tomorrow.',
    steps: [
      'Run the same requests with m and with m + 1 frames.',
      'After each request compare the contents of both memories.',
      'If the small one holds a page that the large one lacks, the large one can be worse next time.',
      'Count the faults for every memory size.',
    ],
    example: 'FIFO with 1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5: 9 faults with 3 frames, 10 with 4.',
    whenToUse: [
      'Understanding why FIFO is rarely used alone',
      'Checking whether a cache strategy behaves predictably when it grows',
    ],
    pitfalls: [
      'The anomaly is possible, not typical: with most inputs more memory helps',
      'Clock can show it as well, because it behaves like FIFO when all bits are equal',
    ],
  },
  'virtual-addresses': {
    topicId: 'virtual-addresses',
    concept:
      'Programs use virtual addresses, as if each had the memory for itself. The hardware cuts an address into a page number and an offset. The page table tells in which frame the page lies. The TLB is a tiny, fast memory for the latest translations.',
    analogy:
      'A hotel guest asks for "room 12 of our group". The desk looks up which real room that is. The porter remembers the last few answers and need not ask again.',
    steps: [
      'Page = address div page size, offset = address mod page size.',
      'Look into the TLB; a hit gives the frame at once.',
      'On a miss read the page table in memory.',
      'If the page is on disk, the operating system loads it (page fault).',
      'Physical address = frame · page size + offset.',
    ],
    example:
      'Page size 16, address 37: page 2, offset 5. Page 2 is in frame 5, so the real address is 5 · 16 + 5 = 85.',
    whenToUse: [
      'Every modern computer and phone',
      'Protecting programs from each other and using more memory than there is',
    ],
    pitfalls: [
      'The offset never changes; only the page number is translated',
      'Jumping around in memory makes the TLB useless',
      'When another process runs, old TLB entries must not be used',
    ],
  },
  'page-tables': {
    topicId: 'page-tables',
    concept:
      'A flat page table needs an entry for each possible page, even if the program uses only a few. A multi-level table is a tree: the first table points to smaller tables, and those are created only when a page in their range is used.',
    analogy:
      'A phone book with one volume per city: you only buy the volumes of the cities where you know somebody.',
    steps: [
      'Split the page number into one index per level.',
      'Follow the first index in the root table.',
      'If the next table does not exist yet, create it.',
      'The last table holds the frame number.',
      'To look up a page, follow the same indexes.',
    ],
    example:
      '64 pages as 8 · 8: page 62 = 7 · 8 + 6, so entry 7 of the root and entry 6 of that table. With 7 pages in 2 groups only 24 entries exist.',
    whenToUse: ['Processors with large address spaces: x86-64 uses four or five levels'],
    pitfalls: [
      'One memory access per level; only the TLB makes this fast',
      'If the pages are spread out, the tables need more space than a flat one',
    ],
  },
  'memory-fit': {
    topicId: 'memory-fit',
    concept:
      'Programs ask for connected pieces of memory of different sizes and give them back later. This leaves holes. First fit takes the first hole that is large enough, best fit the smallest, worst fit the largest. If the free memory is split into many small holes, a request can fail although enough is free in total.',
    analogy:
      'Parking along a street without marked places: there may be ten metres free, but in gaps of two metres.',
    steps: [
      'Go through the holes from left to right.',
      'Choose a hole by the rule of the strategy.',
      'Cut the requested size off; the rest stays a hole.',
      'When a block is freed, join it with free neighbours.',
    ],
    example:
      'Holes of 30 and 15, request 12: first fit leaves 18 and 15, best fit leaves 30 and 3.',
    whenToUse: ['Memory allocators such as malloc', 'Any resource handed out in connected pieces'],
    pitfalls: [
      'Best fit leaves many tiny holes that nobody can use',
      'Worst fit destroys the large holes that big requests need',
      'External fragmentation (holes) is something else than internal fragmentation (waste inside a block)',
    ],
  },
  'buddy-allocator': {
    topicId: 'buddy-allocator',
    concept:
      'All blocks have a size that is a power of two. A large block is split into two halves, the buddies, until the size fits. When a block is freed and its buddy is free too, both merge. The address of the buddy is found with a single XOR.',
    analogy:
      'A bar of chocolate that you may only break in the middle. Two pieces can be glued together only if they were broken from the same piece.',
    steps: [
      'Round the request up to the next power of two.',
      'Take the smallest free block that is large enough.',
      'Split it in halves until it has the right size.',
      'On free: buddy address = address XOR size.',
      'If the buddy is free, merge and repeat with the larger block.',
    ],
    example:
      'Memory 64, request 14: round up to 16, split 64 → 32 + 32 → 16 + 16, use the first 16, waste 2.',
    whenToUse: ['Page allocation in the Linux kernel', 'When giving back must be quick and simple'],
    pitfalls: [
      'A request for 17 gets 32: almost half is wasted (internal fragmentation)',
      'Two free neighbours that are not buddies cannot be merged',
    ],
  },
  thrashing: {
    topicId: 'thrashing',
    concept:
      'Each program needs a certain set of pages at a time, its working set. If all working sets fit into memory, more programs use the CPU better. If they do not fit, every program keeps losing pages it needs again at once. Then all wait for the disk and hardly any work is done: the system is thrashing.',
    analogy:
      'Five cooks share a tiny table. Each one clears away the things of the others to make room, and nobody gets to cook.',
    steps: [
      'Divide the frames among the programs.',
      'Count the page faults of each program with that many frames.',
      'Compare the CPU work with the waiting time for the disk.',
      'Add programs until the CPU use falls.',
      'The working set is the set of different pages in the last Δ requests.',
    ],
    example:
      'A loop over 4 pages with 12 frames: 3 programs get 4 frames each and run well, with 4 programs each gets 3 and every request is a fault.',
    whenToUse: [
      'Deciding how many programs or containers a machine can hold',
      'Explaining why a computer with too little memory suddenly becomes very slow',
    ],
    pitfalls: [
      'Low CPU use does not always mean that there is room for more programs',
      'A window that is too small misses pages, one that is too large contains old ones',
      'The percentages here are upper limits of a simple model, not measurements',
    ],
  },
};
