import { LessonDto } from '../../models/lesson';

/** Lessons for: system design – data at scale (sharding, replication, consistency, databases, ids). */
export const LESSONS_N: Readonly<Record<string, LessonDto>> = {
  sharding: {
    topicId: 'sharding',
    concept:
      'Sharding splits one big table over several machines (shards), so that each holds and serves only part of the rows. A router decides from the row’s key where it lives: by range of keys, which keeps neighbours together, or by a hash of the key, which spreads rows evenly.',
    analogy:
      'A library too big for one room: books A–F in room 1, G–M in room 2… (range), or each book in the room given by its catalogue number mod 4 (hash).',
    steps: [
      'Pick a shard key that almost every query contains (for example the user id).',
      'Range: give each shard a block of keys. Hash: shard = hash(key) mod N.',
      'The router sends each read and write to the one shard that owns the key.',
      'A query over a key range asks only the shards whose ranges overlap it (range), or all shards (hash).',
      'Watch the load per shard: a hot shard needs to be split or moved.',
    ],
    example:
      'User ids 0–99 on 4 shards by range: S0 0–24, S1 25–49, S2 50–74, S3 75–99. A query for ids 20–45 asks only S0 and S1. Adding a fifth shard by splitting S0 moves 2 of 12 rows; with id mod 4 → mod 5, 10 of the 12 rows would move.',
    whenToUse: [
      'One machine can no longer hold the data or take the write load',
      'Most queries touch a single key (one user, one order)',
      'Range sharding for time series and range scans; hash sharding for even load',
    ],
    pitfalls: [
      'Sequential keys (timestamps, new user ids) all land on the last range shard: a hot shard',
      'Hash mod N moves almost every row when N changes; use consistent hashing or fixed partitions',
      'Queries and joins across shards are slow, and transactions across shards are hard',
    ],
  },
  replication: {
    topicId: 'replication',
    concept:
      'Replication keeps copies of the same data on several machines. One leader takes all writes and sends them to the followers, which serve reads and can take over if the leader fails. Copying can wait for the followers (synchronous: safe but slow) or not (asynchronous: fast, but followers lag behind).',
    analogy:
      'A teacher writes on the board and pupils copy it into their notebooks. Ask a slow pupil and you get yesterday’s notes; if the teacher leaves, the pupil with the most complete notes takes over.',
    steps: [
      'Every write goes to the leader, which appends it to its log.',
      'The leader sends each log entry to every follower; they apply entries in order.',
      'Synchronous: answer the client only after the followers have it. Asynchronous: answer at once.',
      'Reads from a follower may be stale while copies are still on their way (replication lag).',
      'If the leader crashes, the follower with the longest log becomes leader; with asynchronous copying, writes it never received are lost.',
    ],
    example:
      'Followers N2 (delay 1) and N3 (delay 3). The client writes x = 5 at time 0 and x = 8 at time 1. At time 1, N3 still says x = 0. If the leader now crashes, N2 (it has v1) takes over and x = 8 is lost, although the client was told "ok".',
    whenToUse: [
      'Surviving the loss of a machine without losing service',
      'Spreading many reads over several machines',
      'Keeping a copy close to users in another region',
    ],
    pitfalls: [
      'Reading your own write from a lagging follower: route such reads to the leader',
      'Asynchronous failover can lose acknowledged writes',
      'Two machines that both think they are leader (split brain) need fencing or a consensus protocol',
    ],
  },
  quorums: {
    topicId: 'quorums',
    concept:
      'In a leaderless store each value lives on N replicas. A write counts as done when W replicas confirm it, and a read asks R replicas and keeps the answer with the highest version. If R + W > N, every read set overlaps every write set, so a read always meets the latest successful write.',
    analogy:
      'Five friends keep the club’s diary. If every news item is told to at least three of them, and you always ask three of them, at least one of the people you ask has heard the latest news.',
    steps: [
      'Choose N, W and R; for example N = 5, W = 3, R = 3.',
      'A write gets a new version number and is sent to all replicas; it succeeds after W acks.',
      'A read asks the replicas and waits for R answers.',
      'It returns the value with the highest version.',
      'Read repair: replicas that answered with an older version are sent the newer one.',
    ],
    example:
      'N = 5, W = 2, R = 2: x = 35 reaches N1 and N2, and the read asks N3 and N4, which still hold x = 10 – a stale read, because 2 + 2 = 4 ≤ 5. With W = R = 3, 3 + 3 = 6 > 5, so the read always includes a replica with x = 35.',
    whenToUse: [
      'Dynamo-style stores such as Cassandra and Riak',
      'Tuning: W = N, R = 1 for fast reads; W = 1, R = N for fast writes',
      'Staying available while some replicas are down (writes need W up, reads need R up)',
    ],
    pitfalls: [
      'R + W > N is not linearizability: concurrent writes and sloppy quorums can still surprise you',
      'With fewer than W replicas up, writes fail',
      'Versions must be compared correctly; wall-clock timestamps can drift between machines',
    ],
  },
  'cap-theorem': {
    topicId: 'cap-theorem',
    concept:
      'CAP says that when the network splits into parts that cannot talk (a partition), a replicated system must choose: stay Consistent (every read sees the latest write, so some requests are refused) or stay Available (every request gets an answer, which may be stale). Without a partition you can have both.',
    analogy:
      'Two bank branches lose their phone line. Either they stop paying out money until the line is back (consistent), or they keep paying out and sort out overdrafts later (available).',
    steps: [
      'Replicas normally copy every write to each other.',
      'A partition cuts some replicas off from the others.',
      'CP: a replica that cannot reach a majority refuses reads and writes.',
      'AP: every replica answers from its own copy and accepts writes locally.',
      'When the network heals, AP systems must merge conflicting writes (for example, last writer wins); CP systems just let the cut-off replicas catch up.',
    ],
    example:
      'Three replicas, N1 cut off from N2 and N3. CP: A’s write at N1 is refused (1 of 3 is no majority), while B on the majority side reads and writes normally. AP: A writes 7 at N1, B reads the old 1 at N2 and writes 9; after healing, 9 wins and A’s 7 is lost.',
    whenToUse: [
      'CP for money, stock levels and locks, where a wrong answer is worse than none',
      'AP for shopping carts, likes and caches, where an answer now matters most',
      'Deciding how a database you choose behaves when a data centre link fails',
    ],
    pitfalls: [
      'It is not "pick two of three": partitions happen anyway, so the real choice is C or A during one',
      'Many systems let you choose per request (consistency levels)',
      'Even without partitions there is a trade-off between latency and consistency (PACELC)',
    ],
  },
  'transaction-isolation': {
    topicId: 'transaction-isolation',
    concept:
      'When transactions run at the same time, they can see each other’s half-done work. Isolation levels decide how much: read uncommitted, read committed, repeatable read (snapshot isolation in most databases) and serializable. Many databases keep several versions of each row (MVCC), so readers never block writers.',
    analogy:
      'Editing a shared document: you may see others typing live (read uncommitted), only saved versions (read committed), the document as it was when you opened it (snapshot), or work as if you were alone (serializable).',
    steps: [
      'Every write creates a new version of the row, tagged with its transaction.',
      'Read committed: each statement sees the newest committed versions.',
      'Snapshot isolation: the transaction sees the versions committed before its snapshot.',
      'Snapshot: writing a row that someone committed after your snapshot aborts you (first committer wins).',
      'Serializable: the database also aborts transactions whose reads and writes form a cycle.',
    ],
    example:
      'A = 100. T1 and T2 both read 100; T1 writes 110 and commits; T2 writes 100 + 20 = 120. Under read committed A ends at 120: a lost update. Under snapshot isolation T2 is aborted, retries, reads 110 and writes 130.',
    whenToUse: [
      'Read committed: the default of many databases, fine for simple reads and writes',
      'Snapshot isolation: reports and read-modify-write that must see one consistent state',
      'Serializable: checks across rows, such as "only book if the slot is free"',
    ],
    pitfalls: [
      'Snapshot isolation still allows write skew and phantom-based double bookings',
      'Higher levels abort more transactions: the application must retry them',
      'The same level name means different things in different databases',
    ],
  },
  'write-ahead-log': {
    topicId: 'write-ahead-log',
    concept:
      'A database changes pages in memory and writes them to disk later. To survive a crash it first appends each change to a log on disk: what changed, the old value and the new one. After a crash it replays the log, redoing committed changes and undoing uncommitted ones.',
    analogy:
      'A cook writes every step on a notepad before doing it. If the kitchen loses power, the notepad shows which dishes were finished and which half-made ones to throw away.',
    steps: [
      'Before changing a page, append a log record (transaction, page, old value, new value).',
      'On commit, append COMMIT and flush the log to disk: from then on the commit is durable.',
      'Before a changed page is written to disk, the log up to its last change must be on disk (the WAL rule).',
      'A checkpoint writes all dirty pages to disk, so recovery can start there.',
      'Recovery: redo the changes of committed transactions, then undo those of unfinished ones, newest first.',
    ],
    example:
      'T1 moves 30 from A (100) to B (50) and commits; T2 changes C from 20 to 25 and its page reaches the disk, then the power fails. Recovery redoes A = 70 and B = 80 from the log, and undoes C back to 20. Without a log, C = 25 would stay and nobody would know.',
    whenToUse: [
      'Every relational database (PostgreSQL WAL, MySQL redo log, SQLite WAL mode)',
      'Replication: followers can replay the leader’s log',
      'Any store that must not lose or half-apply a change on a crash',
    ],
    pitfalls: [
      'Flushing the log on every commit is slow; group commit batches several commits',
      'Without checkpoints the log grows and recovery takes longer and longer',
      'A disk that lies about having flushed (write cache) breaks the guarantee',
    ],
  },
  'query-planner': {
    topicId: 'query-planner',
    concept:
      'For a query like WHERE col BETWEEN a AND b the database can walk an index or read the whole table. The query planner estimates how many rows match (selectivity) from statistics and the cost of each plan in page reads, then runs the cheaper one. An index only wins when few rows match, because each row it finds may cost a random read.',
    analogy:
      'Finding every recipe with saffron in a cookbook: use the index at the back if there are three, but if half the recipes use it, just read the book from cover to cover.',
    steps: [
      'Estimate selectivity: matching values / all values, from the column statistics.',
      'Expected rows k = table rows × selectivity.',
      'Index cost ≈ random-read cost × (tree height + k).',
      'Full scan cost = number of pages × sequential-read cost.',
      'Pick the cheaper plan; the break-even point is where both costs are equal.',
    ],
    example:
      '100,000 rows, 100 per page: 1,000 pages. A 3-level index and random reads costing 4: matching 200 rows costs 4 × (3 + 200) = 812 < 1,000, so the index wins. The break-even is k < 1,000 / 4 − 3 = 247 rows, only 0.25% of the table.',
    whenToUse: [
      'Understanding why a database ignores your index (EXPLAIN)',
      'Deciding which columns are worth indexing',
      'Seeing why fresh statistics matter after a big data change',
    ],
    pitfalls: [
      'Old or missing statistics make the planner guess the wrong row count',
      'Values that are not evenly spread (skew) break the simple estimate',
      'A covering or clustered index changes the costs: matching rows are no longer random reads',
    ],
  },
  'unique-ids': {
    topicId: 'unique-ids',
    concept:
      'Every record needs an id that no other record has, even when many machines create records at once. A single auto-increment counter is simple but becomes a bottleneck; Snowflake ids combine time, machine number and a sequence; UUIDs are so random that a clash is practically impossible.',
    analogy:
      'Ticket numbers: one ticket machine at the door (a single counter) creates a queue; giving each desk its own roll of numbered tickets (ranges) or printing the desk number on each ticket (Snowflake) needs no queue.',
    steps: [
      'Auto-increment: ask one shared counter for the next number – one round trip per id.',
      'Ranges: ask the counter for a block of numbers and hand them out locally.',
      'Snowflake: id = time in ms (41 bits) | machine (10 bits) | sequence (12 bits).',
      'If a machine uses all 4,096 sequence numbers in one millisecond, it waits for the next one.',
      'UUID v4: 122 random bits; no coordination at all.',
    ],
    example:
      'Snowflake with a 2-bit sequence: machine 1 at 1000 ms makes 1000 · 2^12 + 1 · 2^2 + 0 = 4,096,004, then …005, …006, …007; the fifth id waits for 1001 ms. Two machines with their own counters both hand out 1, 2, 3 – three clashes.',
    whenToUse: [
      'Snowflake: short, time-ordered ids at high rates (tweets, orders, messages)',
      'UUID: ids made by clients or offline devices without asking a server',
      'Auto-increment: a single database that is not under heavy write load',
    ],
    pitfalls: [
      'A clock that jumps backwards can make Snowflake repeat ids; generators must refuse or wait',
      'Random UUIDs scatter inserts over the whole index (newer UUID v7 adds a time prefix)',
      'Sequential ids reveal how many orders or users you have',
    ],
  },
};
