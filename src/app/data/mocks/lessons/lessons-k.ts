import { LessonDto } from '../../models/lesson';

/** Lessons for: operating systems – working together, disks and files. */
export const LESSONS_K: Readonly<Record<string, LessonDto>> = {
  'race-condition': {
    topicId: 'race-condition',
    concept:
      'Two threads change the same variable at the same time. Even a simple counter++ consists of three steps: read, add, write. If the other thread runs between them, an update gets lost. The result depends on the order, which nobody controls.',
    analogy:
      'Two people look at the same shopping list, both see "1 milk", both change it to 2. Three cartons were wanted, but the list says 2.',
    steps: [
      'Each thread reads the counter into its own register.',
      'It adds 1 in the register.',
      'It writes the register back to memory.',
      'If both read before one of them writes, one update is lost.',
      'A lock allows only one thread at a time to do the three steps.',
    ],
    example: 'A reads 0, B reads 0, A writes 1, B writes 1: the counter is 1 instead of 2.',
    whenToUse: [
      'Finding out why a program with threads fails only sometimes',
      'Deciding which parts of a program need a lock',
    ],
    pitfalls: [
      'Tests often pass, because the bad orders are rare',
      'Locking only the writing side is not enough; the reading belongs to the update',
    ],
  },
  peterson: {
    topicId: 'peterson',
    concept:
      'Peterson’s algorithm lets only one of two threads into a critical section, with three shared variables: one flag per thread ("I want to go in") and a turn ("you may go first"). If both want to go in, the turn decides.',
    analogy:
      'Two people meet at a narrow door. Both say "after you". The one who said it last has to wait.',
    steps: [
      'Set your own flag to true.',
      'Set turn to the other thread.',
      'Wait while the other flag is true and it is the turn of the other.',
      'Do the work in the critical section.',
      'Set your flag to false.',
    ],
    example:
      'Both flags are true. A wrote turn last, so turn = B: A waits and B goes in, although A had come first.',
    whenToUse: [
      'Learning why mutual exclusion is hard',
      'As a first example of a proof about threads',
    ],
    pitfalls: [
      'It works for two threads only',
      'Modern processors reorder memory accesses; without memory barriers it fails there',
      'Waiting in a loop wastes CPU time',
    ],
  },
  semaphore: {
    topicId: 'semaphore',
    concept:
      'A semaphore is a counter with a waiting queue. wait takes a permit, or puts the thread to sleep if there is none. signal gives a permit back and wakes a sleeping thread. With one permit it works as a mutex: only one thread is inside.',
    analogy:
      'A restaurant with three tables: guests get a table as long as one is free, later ones wait at the door and are called in order.',
    steps: [
      'wait: count ← count − 1.',
      'If the count is negative, the thread sleeps in the queue.',
      'The thread works in the critical section.',
      'signal: count ← count + 1.',
      'If somebody is asleep, wake up the first one.',
    ],
    example: 'One permit and three threads at once: the count goes 1, 0, −1, −2. Two are asleep.',
    whenToUse: [
      'A mutex protects shared data',
      'A semaphore with n permits limits connections, downloads or workers',
    ],
    pitfalls: [
      'Forgetting signal makes all others sleep forever',
      'A mutex should be unlocked by the thread that locked it; a semaphore has no owner',
      'In many libraries the counter never becomes negative; the idea is the same',
    ],
  },
  'producer-consumer': {
    topicId: 'producer-consumer',
    concept:
      'One thread produces items, another one uses them, and a buffer of limited size lies between them. The semaphore "empty" counts free places, "full" counts items. The producer sleeps when the buffer is full, the consumer when it is empty.',
    analogy:
      'A baker puts bread on a shelf with three places and a seller takes it away. A full shelf stops the baker, an empty one the seller.',
    steps: [
      'Producer: wait(empty), then wait(mutex).',
      'Put the item into the buffer, signal(mutex), signal(full).',
      'Consumer: wait(full), then wait(mutex).',
      'Take an item out, signal(mutex), signal(empty).',
    ],
    example:
      'Three places and four items in a row: the producer sleeps at the fourth until the consumer takes one out.',
    whenToUse: [
      'Pipes between programs, print queues, message queues',
      'Any two parts of a program with different speed',
    ],
    pitfalls: [
      'Taking the mutex first leads to a deadlock when the buffer is full',
      'A larger buffer evens out short bursts only; the slower side still sets the speed',
    ],
  },
  'readers-writers': {
    topicId: 'readers-writers',
    concept:
      'Reading at the same time does no harm, but a writer must be alone. A lock with two modes allows many readers or one writer. The rule for who goes first decides who may have to wait for very long.',
    analogy:
      'Many people can look at a notice board together. To change a notice, everybody must step aside.',
    steps: [
      'A reader goes in if no writer is inside.',
      'A writer goes in only if nobody is inside.',
      'Readers first: new readers join even if a writer waits.',
      'Writers first: a waiting writer stops new readers.',
      'In order: nobody overtakes.',
    ],
    example:
      'R1 reads until 4 and W3 arrives at 2. With readers first, every new reader that arrives in time lets W3 wait longer.',
    whenToUse: [
      'Data that is read often and changed seldom, such as settings or a cache',
      'Databases and file locks',
    ],
    pitfalls: [
      'Readers first can starve the writers, writers first can starve the readers',
      'For very short operations a plain mutex is often faster',
    ],
  },
  'dining-philosophers': {
    topicId: 'dining-philosophers',
    concept:
      'Philosophers sit around a table with one fork between each two of them, and each needs two forks to eat. If all take the left fork at the same time, everybody waits for the right one forever. It is the classic picture of a deadlock.',
    analogy:
      'Four cars arrive at a crossing at the same time, and each gives way to the one on its right.',
    steps: [
      'Everybody takes the left fork, then waits for the right one: a circle of waiting.',
      'Way out 1: number the forks and always take the smaller number first.',
      'Way out 2: a waiter lets only n − 1 philosophers hold forks.',
      'Way out 3: take both forks in one step or none.',
    ],
    example:
      'Five philosophers, each takes one step in turn: after five steps each holds one fork, and nobody can go on.',
    whenToUse: [
      'Threads that need several locks at once',
      'Choosing a fixed order for locks in a program',
    ],
    pitfalls: [
      'The bug can stay hidden for years, because it needs an unlucky order',
      'Giving up and trying again at the same time can go on forever (livelock)',
      'Without a deadlock a philosopher can still starve',
    ],
  },
  'bankers-algorithm': {
    topicId: 'bankers-algorithm',
    concept:
      'Each process says in advance how much it may need at most. Before giving something away, the system checks whether the new state is safe: is there an order in which everybody can get the maximum and finish? Only then is the request granted.',
    analogy:
      'A careful bank lends money only if it can still pay out at least one customer completely, who then pays everything back, and so on.',
    steps: [
      'need = max − has.',
      'Refuse a request that is larger than the need; let it wait if not enough is free.',
      'Pretend to grant it.',
      'Look for a process whose need fits into what is free; it finishes and gives everything back.',
      'If everybody can finish this way, the state is safe.',
    ],
    example:
      'Free 1; has 1, 4, 5 of one resource; may still need 8, 0, 3. P1 finishes and gives 4 back (5 free), then P2, which gives 5 back (10 free), then P0.',
    whenToUse: [
      'Small, fixed systems in which the largest needs are known',
      'Understanding the difference between unsafe and deadlocked',
    ],
    pitfalls: [
      'Unsafe does not mean deadlocked; it only means that a deadlock is possible',
      'Real programs rarely know their largest need',
      'The check costs O(processes² · resources) for every request',
    ],
  },
  'deadlock-detection': {
    topicId: 'deadlock-detection',
    concept:
      'Draw an arrow from each process to the resource it waits for, and from each resource to the process that has it. If each resource exists once, a circle in this graph is exactly a deadlock. A depth-first search finds it.',
    analogy:
      'Anna waits for Ben’s key, Ben for Carl’s, and Carl for Anna’s. Asking "who are you waiting for?" leads back to Anna.',
    steps: [
      'Start at a process that is not checked yet.',
      'Follow the arrows and remember the path.',
      'An arrow back to the path closes a circle: deadlock.',
      'When all arrows of a node are done, take it off the path.',
      'To repair it, stop one process of the circle.',
    ],
    example: 'R1 → P1 → R2 → P2 → R1: P1 has R1 and wants R2, P2 has R2 and wants R1.',
    whenToUse: [
      'Databases look for circles among waiting transactions and cancel one',
      'Finding lock problems in a running program',
    ],
    pitfalls: [
      'If a resource exists several times, a circle alone does not prove a deadlock',
      'A process that waits for someone in the circle is stuck too, without being part of it',
    ],
  },
  'disk-scheduling': {
    topicId: 'disk-scheduling',
    concept:
      'A hard disk has to move its head to the right track before it can read. With many waiting requests the order decides how far the head travels. The strategies go from simple (in order of arrival) to a sweep like an elevator.',
    analogy:
      'A lift does not drive to the floors in the order in which people pressed the buttons. It goes up, stops on the way, and then comes down.',
    steps: [
      'FCFS: in order of arrival.',
      'SSTF: always the nearest request.',
      'SCAN: in one direction to the edge, then back.',
      'C-SCAN: in one direction only, then return to the start.',
      'LOOK and C-LOOK: the same, but only as far as the last request.',
    ],
    example:
      'Head at 53, requests 98, 183, 37, 122, 14, 124, 65, 67: FCFS travels 640 tracks, SSTF only 236.',
    whenToUse: ['Hard disks and tape libraries', 'Lifts, delivery tours and plotters'],
    pitfalls: [
      'SSTF can let far-away requests starve',
      'SSDs have no head, so there the order hardly matters',
      'Books differ on whether the way back of C-SCAN counts; here it does',
    ],
  },
  'file-allocation': {
    topicId: 'file-allocation',
    concept:
      'A disk consists of blocks of equal size. The file system decides which blocks a file gets and how to find them again: next to each other, linked like a list, through an index block, or through an inode with direct and indirect pointers.',
    analogy:
      'A long story in a newspaper: printed on neighbouring pages, or "continued on page 9", or with a table of contents in front.',
    steps: [
      'Contiguous: start and length are enough.',
      'Linked: each block holds the number of the next one.',
      'Indexed: one block holds the list of all block numbers.',
      'Inode: the first few pointers are in the inode, the others in an indirect block.',
      'Compare how many disk reads are needed for a block in the middle.',
    ],
    example:
      'Block 6 of a file: contiguous 1 read, linked 6 reads, indexed 2 reads, inode with 3 direct pointers 2 reads.',
    whenToUse: [
      'Contiguous: CDs and other media that are written once',
      'Linked: the FAT file system (with the links in a table)',
      'Inodes: Unix and Linux file systems',
    ],
    pitfalls: [
      'Contiguous files can hardly grow, and the free space breaks into pieces',
      'One damaged block in a linked file loses the rest of it',
      'The directory, the index and the inode are data on the disk as well',
    ],
  },
  raid: {
    topicId: 'raid',
    concept:
      'RAID combines several disks. Striping spreads the data, so that all disks work at the same time. Mirroring stores copies. Parity stores the XOR of a row, from which any one missing block can be calculated.',
    analogy:
      'You know that three numbers add up to 20, and two of them are 7 and 5. Then you also know the third one.',
    steps: [
      'RAID 0: spread the blocks over all disks, no protection.',
      'RAID 1: the same block on every disk.',
      'RAID 4: data on n − 1 disks, parity on the last one.',
      'RAID 5: like RAID 4, but the parity moves from disk to disk.',
      'Repair: XOR of all remaining blocks in the row.',
    ],
    example: '5 XOR 12 XOR 9 = 0. If the 12 is lost: 5 XOR 9 XOR 0 = 12.',
    whenToUse: [
      'RAID 0 for speed with data that may be lost',
      'RAID 1 for small and important systems',
      'RAID 5 for a lot of data with little overhead',
    ],
    pitfalls: [
      'RAID is no backup: deleted or encrypted files are gone on every disk',
      'With RAID 4 and 5 a second failure during the repair loses everything; RAID 6 survives two',
      'A small write needs extra reads, because the parity must be updated',
    ],
  },
  journaling: {
    topicId: 'journaling',
    concept:
      'Adding to a file changes several places on the disk. If the power fails in between, they no longer fit together. A journaling file system first writes the whole change into a log, then a commit mark, and only then the real places. After a crash it repeats complete entries and ignores incomplete ones.',
    analogy:
      'Before moving the furniture you write down the plan. If you are interrupted, you look at the plan and finish the job.',
    steps: [
      'Write data, inode and bitmap into the journal.',
      'Write "commit".',
      'Write everything to its real place.',
      'Delete the journal entry.',
      'After a crash: with commit do it again, without commit forget it.',
    ],
    example:
      'Crash after the commit and one real write: on restart all three writes are repeated, and the file is complete.',
    whenToUse: [
      'File systems such as ext4, NTFS and XFS',
      'Databases use the same idea and call it a write-ahead log',
    ],
    pitfalls: [
      'Everything is written twice; many systems therefore log only inode and bitmap',
      'The commit must reach the disk after the log entry, so the disk must not swap them',
      'The journal protects the structure, not the latest seconds of your work',
    ],
  },
};
