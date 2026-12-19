import { LessonDto } from '../../models/lesson';

/** Lessons for: system design – agreement between machines, and sketches for big streams. */
export const LESSONS_O: Readonly<Record<string, LessonDto>> = {
  raft: {
    topicId: 'raft',
    concept:
      'Raft keeps the same log of commands on several servers, so the group behaves like one reliable machine. One server is elected leader for a numbered term; it accepts commands, copies them to the followers and marks an entry committed once a majority stores it. If the leader fails, the others notice the silence and elect a new one in a higher term.',
    analogy:
      'A committee with a chairperson who keeps the minutes. Nothing counts as decided until most members have a copy of the minutes, and if the chair disappears, the members vote for a new chair – but only for someone whose minutes are at least as complete as their own.',
    steps: [
      'Every follower waits a random election timeout (150–300 ms). Hearing nothing from a leader, it becomes a candidate: term + 1, votes for itself, asks the others for votes.',
      'A server votes at most once per term, and only for a candidate whose log is at least as up to date as its own (higher last term, or same last term and at least as long).',
      'Votes from a majority make the candidate leader. It sends AppendEntries every 50 ms as a heartbeat, so nobody starts a new election.',
      'A client command is appended to the leader’s log and sent to the followers. Each message names the entry just before the new ones; a follower whose log differs there says no, and the leader steps back one entry and retries.',
      'An entry of the current term stored on a majority is committed, together with every entry before it. Older-term entries are never committed just by counting copies.',
      'Any message with a higher term makes the receiver adopt that term and become a follower – this is how a stale leader steps down.',
    ],
    example:
      'Five servers, so a majority is 3. Leader S1 (term 2) writes x=1; S1, S4 and S5 store it: committed. S1 crashes. S2 never got x=1, so when it asks for votes, S4 and S5 say no – their logs are more up to date – and S2 cannot reach 3 votes. S4 times out, wins in term 3 with S3, S4 and S5, and x=1 survives.',
    whenToUse: [
      'Configuration and metadata stores that must never disagree (etcd, Consul, ZooKeeper-style services)',
      'The replicated log under a database or message queue (CockroachDB, TiKV, Kafka KRaft)',
      'Leader election for a group of 3, 5 or 7 machines',
    ],
    pitfalls: [
      'A cluster of n servers survives only ⌊(n − 1) / 2⌋ failures: 2 of 5, 1 of 3 – and 4 servers survive no more than 3',
      'Timeouts must be random; equal timeouts cause split votes again and again',
      'A leader cut off from the others still believes it leads; reading from it without checking can return stale data',
      'Committing an old-term entry just because a majority has it is unsafe – wait for an entry of the current term',
    ],
  },
  'two-phase-commit': {
    topicId: 'two-phase-commit',
    concept:
      'Two-phase commit makes one transaction that spans several databases all-or-nothing. In phase 1 a coordinator asks every participant to prepare and promise; in phase 2 it tells them all to commit – or, if anyone said no or stayed silent, to abort.',
    analogy:
      'A wedding: the officiant asks each person "do you?" and only after both say yes declares them married. If one says no, nobody is married. If the officiant faints after hearing two yeses, the couple stands there not knowing whether they are married.',
    steps: [
      'The coordinator logs "begin" and sends PREPARE to every participant.',
      'A participant does its work, locks the rows, forces "prepared" to its log and votes YES – a promise it may not break. If it cannot, it aborts locally and votes NO.',
      'All YES: the coordinator logs "commit" – the point of no return. Any NO or a missing vote after the timeout: it logs "abort".',
      'It sends the decision; each participant applies it, releases its locks and sends ACK.',
      'With all ACKs in, the coordinator logs "end" and forgets the transaction.',
    ],
    example:
      'Orders, Payment and Stock: 3 PREPAREs, 3 YES votes, 3 COMMITs and 3 ACKs – 12 messages, 4 per participant. If the coordinator crashes right after logging commit, all three sit in "prepared", holding their locks; they cannot commit or abort alone until the coordinator comes back and re-sends COMMIT.',
    whenToUse: [
      'A transaction across a few databases or shards inside one data centre (XA transactions, distributed SQL)',
      'When all-or-nothing really matters and the participants are reliable and close together',
    ],
    pitfalls: [
      'It blocks: prepared participants hold their locks while the coordinator is down',
      'Every transaction costs two round trips and forced log writes, so it is slow across continents',
      'The coordinator must log its decision before sending it, or a restart could change the outcome',
    ],
  },
  saga: {
    topicId: 'saga',
    concept:
      'A saga is a long business transaction split into small local transactions, one per service. Each step has a compensation – an action that undoes its effect. If a step fails, the finished steps are compensated in reverse order, so the system ends consistent without ever locking all services at once.',
    analogy:
      'Booking a trip yourself: you buy the train ticket, then book the hotel, then find the concert sold out. You cannot "un-happen" the purchases, but you can cancel the hotel and refund the ticket – newest first.',
    steps: [
      'Run step 1 as a local transaction in its own service; it commits at once.',
      'Remember its compensation (for example "refund €330") and move on to the next step.',
      'If a step fails, its own local transaction rolls back by itself.',
      'Then run the compensations of the finished steps in reverse order; a compensation is retried until it succeeds.',
      'Orchestration: one orchestrator sends the commands. Choreography: each service reacts to the event of the previous one.',
    ],
    example:
      'Order → Payment (€330 = 2 nights × €90 + a €150 flight) → Hotel → Flight → E-mail. The flight is full: the saga cancels the hotel booking, refunds €330 and marks order #17 as cancelled – 3 compensations, newest first.',
    whenToUse: [
      'Microservices that each own their database, where a distributed lock is not an option',
      'Long-running processes: bookings, orders, sign-up flows',
    ],
    pitfalls: [
      'No isolation: others can see the half-finished state (a paid order without a flight)',
      'Compensations must be idempotent and must not fail for good',
      'Some actions cannot be undone (an e-mail that was sent): put them last',
      'Choreography with many services is hard to follow; orchestration keeps the flow in one place',
    ],
  },
  gossip: {
    topicId: 'gossip',
    concept:
      'In a gossip protocol every node that knows a piece of news passes it to a few random peers each round. Like a rumour, it spreads to the whole cluster in about log n rounds, with no central server and no node that has to know everyone.',
    analogy:
      'Office gossip: you tell two colleagues at lunch, each of them tells two more the next day, and within a week the whole building knows – even if a few people are on holiday.',
    steps: [
      'One node learns the news.',
      'Each round, every informed node picks fanout random peers and pushes the news to them.',
      'A peer that did not know it becomes informed and joins in from the next round.',
      'Optionally, uninformed nodes also ask random peers (pull), which finds the last stragglers faster.',
      'After O(log n) rounds every live node knows; failed nodes simply miss out.',
    ],
    example:
      '16 nodes, fanout 1, push: at best the informed group doubles each round – 1, 2, 4, 8, 16 – so log₂ 16 = 4 rounds. In practice some pushes hit nodes that already knew, so it usually takes a few more rounds and many messages are duplicates.',
    whenToUse: [
      'Cluster membership and failure detection (Cassandra, Consul, Serf)',
      'Spreading configuration or anti-entropy repair between replicas',
      'Very large clusters where a central coordinator would be a bottleneck',
    ],
    pitfalls: [
      'Duplicates are the price: late rounds send mostly wasted messages',
      'It is eventually consistent – a node may lag behind for a few rounds',
      'Without a stop rule nodes gossip forever; real systems cap rounds or use versions',
    ],
  },
  'vector-clocks': {
    topicId: 'vector-clocks',
    concept:
      'Machines cannot agree on wall-clock time, so they track causality instead. A vector clock is one counter per process; comparing two vectors tells whether one event happened before another, or whether they were concurrent – something a single Lamport number cannot tell.',
    analogy:
      'A group chat where every message lists how many messages from each person the sender had already read. If your list includes my message, you replied after seeing it; if neither list includes the other, we wrote at the same time.',
    steps: [
      'Every process starts with [0, 0, 0].',
      'Local event: add 1 to your own entry.',
      'Send: add 1 to your own entry and attach a copy of the vector to the message.',
      'Receive: take the larger value in each entry of your vector and the message’s, then add 1 to your own entry.',
      'a happened before b if every entry of V(a) ≤ V(b) and they differ; if neither is ≤ the other, they are concurrent.',
    ],
    example:
      'A sends to B: A = [1,0,0]. B had a local event, [0,1,0]; on receiving, max([0,1,0], [1,0,0]) = [1,1,0], plus 1 → [1,2,0], so A’s send happened before it. C’s local event [0,0,1] and A’s [1,0,0] are concurrent: each is larger in one entry.',
    whenToUse: [
      'Detecting conflicting writes in replicated stores (Dynamo-style databases, Riak)',
      'Debugging and tracing distributed systems: which event could have caused which',
      'Collaborative editing and version histories',
    ],
    pitfalls: [
      'One entry per process: vectors grow with the number of writers',
      'Lamport clocks give a total order, but L(a) < L(b) does not mean a caused b',
      'Concurrency is detected, not resolved – the application still has to merge',
    ],
  },
  crdt: {
    topicId: 'crdt',
    concept:
      'A CRDT (conflict-free replicated data type) is a data structure that replicas can change independently, even offline, and later merge in any order to the same result. The merge is built from operations like max and set union, which give the same answer whichever way round and however often they are applied.',
    analogy:
      'Each family member keeps their own tally of the jars of jam they made on a shared sheet with one column per person. Copying sheets between people only ever raises a column to the larger number, so every copy ends up with the same total.',
    steps: [
      'G-counter: one slot per replica; a replica only increases its own slot; the value is the sum.',
      'PN-counter: two G-counters, P for adds and N for subtracts; the value is sum(P) − sum(N).',
      'Merging counters: take the maximum of each slot.',
      'OR-set: every add gets a unique tag; a remove marks only the tags it has seen; merging unites tags and removals.',
      'An item is in the OR-set while one of its tags is not removed, so a concurrent add wins over a remove.',
    ],
    example:
      'PN-counter on replicas A, B, C: A +5, B +3, A −2, C +4, B −1. P = [5, 3, 4] and N = [2, 1, 0]; after the merges every replica shows 12 − 3 = 9. A naive copy that keeps only the newest value ends up showing one replica’s local result and loses the rest.',
    whenToUse: [
      'Collaborative and offline-first apps (shared documents, to-do lists, notes)',
      'Counters and sets in geo-replicated databases (Redis Enterprise, Riak, Azure Cosmos DB)',
      'Anywhere replicas must accept writes without asking each other first',
    ],
    pitfalls: [
      'Metadata grows: per-replica slots, tags and tombstones take space and need clean-up',
      'Only some operations fit; "subtract but never below zero" cannot be a plain CRDT',
      'The merged result is well defined but may not be what a user expected (add wins)',
    ],
  },
  hyperloglog: {
    topicId: 'hyperloglog',
    concept:
      'HyperLogLog estimates how many different items a stream contains while storing only m small registers. It hashes each item and remembers, per bucket, the longest run of leading zeros seen – rare patterns suggest many different items. Repeats hash the same way, so they never change the estimate.',
    analogy:
      'If someone tells you the longest streak of heads they flipped was 10 in a row, you guess they flipped a coin about a thousand times. Asking many people and averaging gives a much steadier guess.',
    steps: [
      'Hash each item to 32 bits.',
      'The first b bits choose one of m = 2^b registers.',
      'ρ = the position of the first 1 in the remaining bits; the register keeps max(register, ρ).',
      'Estimate E = α_m · m² / Σ 2^(−M[j]), a harmonic mean with the bias constant α_m (0.673 for m = 16, 0.709 for m = 64).',
      'For small counts, if E ≤ 2.5·m and V registers are still 0, use linear counting: m · ln(m / V).',
    ],
    example:
      'm = 16. If all 16 registers held 3, then Σ 2^(−3) = 16 / 8 = 2 and E = 0.673 × 256 / 2 ≈ 86. With only a few items, say 4 registers still 0 and E ≤ 40, linear counting gives 16 × ln(16 / 4) ≈ 22. The typical error is 1.04 / √16 = 26 %; Redis uses m = 16384 for about 0.81 %.',
    whenToUse: [
      'Unique visitors, unique search queries, distinct IPs – counts too big to keep every id',
      'Merging counts from many servers: the merge is the maximum of each register',
      'Databases and analytics engines (Redis PFCOUNT, BigQuery, Presto approx_distinct)',
    ],
    pitfalls: [
      'It only estimates; the error is about 1.04 / √m, not zero',
      'It cannot say whether one particular item was seen – use a Bloom filter for that',
      'A poor hash function breaks the maths; the bits must look random',
    ],
  },
  'count-min-sketch': {
    topicId: 'count-min-sketch',
    concept:
      'A Count-Min sketch estimates how often each item occurs in a stream using a small table of d rows × w columns. Each item adds to one counter per row, chosen by that row’s hash function; the estimate is the smallest of its d counters. Shared counters can only add extra counts, so the estimate is never too low.',
    analogy:
      'Several tally sheets, each sorting votes into a few boxes by a different rule. A box may mix your votes with someone else’s, but on at least one sheet you probably share with few people – so the smallest of your boxes is the best guess.',
    steps: [
      'Create d rows of w counters, all 0, and one hash function per row.',
      'add(x): for each row r, increase C[r][h_r(x)] by 1 (or by x’s count).',
      'estimate(x): read C[r][h_r(x)] in every row and take the minimum.',
      'Collisions make estimates too high, never too low.',
      'For heavy hitters, keep a small list of the k items with the largest estimates as the stream passes.',
    ],
    example:
      'w = 5, d = 3. "cat" lands in columns 2, 1 and 2 of the three rows; after the stream those counters hold 7, 7 and 9, so the estimate is 7 – exactly right, because in the first two rows no other item shares its counter. "emu" reads 6, 5, 9: estimate 5, although it appeared once.',
    whenToUse: [
      'Top-k and heavy hitters in network traffic, search queries or logs',
      'Frequency limits and abuse detection on streams too big to count exactly',
      'Approximate join sizes and frequencies in databases',
    ],
    pitfalls: [
      'Error grows with the stream size: it is at most e / w × N with chance 1 − e^(−d); w = 272 and d = 5 give about 1 % of N with 99.3 % confidence',
      'Rare items are badly overestimated in a small table',
      'The table does not store item names: listing the top items needs a separate heap',
    ],
  },
};
