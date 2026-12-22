import { LessonDto } from '../../models/lesson';

/** Lessons for: system design – building blocks (load balancing, caches, queues, resilience). */
export const LESSONS_M: Readonly<Record<string, LessonDto>> = {
  'load-balancer': {
    topicId: 'load-balancer',
    concept:
      'A load balancer sits in front of several servers and decides which one handles each request. Spreading the work lets a service grow by adding machines, and when one machine fails the others take over. The rule it uses to pick a server decides how evenly the work is shared.',
    analogy:
      'A host at a busy restaurant seating guests: taking the tables in turn is simple, but a good host looks at which waiters are already swamped.',
    steps: [
      'Requests arrive at one address: the load balancer.',
      'Round robin hands them to the servers in turn: S1, S2, S3, S1…',
      'Weighted round robin gives a bigger server more turns, spread out over the cycle.',
      'Least connections sends each request to the server with the fewest requests still open.',
      'Health checks notice a server that stops answering; it gets no more requests, and its open ones are sent again.',
    ],
    example:
      'Three servers, one request per second, lasting 6, 1, 1, 6, 1, 1 s. Round robin sends both 6-second requests to S1: 12 s of work against 2 s for S2 and S3. Least connections sees at 3 s that S1 is still busy and sends the second long request elsewhere. Weighted round robin with weights 3, 1, 1 sends 10 requests as S1 S2 S1 S3 S1 S1 S2 S1 S3 S1 – 6 to S1, 2 to each of the others.',
    whenToUse: [
      'Any service that runs on more than one machine',
      'Round robin when requests are short and alike; least connections when their lengths vary',
      'Weights when the servers differ in size',
    ],
    pitfalls: [
      'Round robin counts requests, not work: long requests can pile up on one server',
      'Without health checks, requests keep going to a dead server',
      'The load balancer itself must not be the one machine whose failure stops everything',
    ],
  },
  'caching-strategies': {
    topicId: 'caching-strategies',
    concept:
      'A cache keeps recent answers in fast memory in front of a slow database. Reads are the easy part; the strategy decides what happens on a write. Cache-aside writes the database and deletes the cached copy, write-through updates both before answering, and write-back only updates the cache and writes the database later.',
    analogy:
      'A notepad on your desk next to a filing cabinet in the basement. Write-back is jotting changes on the notepad and filing them later – quick, until someone throws the notepad away.',
    steps: [
      'Read: look in the cache first – a hit is answered from memory.',
      'Miss: read the database and keep the value in the cache; when the cache is full, drop the least recently used entry.',
      'Cache-aside write: write the database, then delete the key from the cache.',
      'Write-through write: write the cache and the database before answering.',
      'Write-back write: write the cache only and mark the entry dirty; it reaches the database when it is evicted.',
    ],
    example:
      'Cache of 2, database a=10, b=20, c=30. With write-back and a and b cached, "w a=5" only changes the cache. After b is read again, reading c needs room, so the least recently used entry, a=5, is evicted – and only now written to the database. Next "w c=8" is dirty when the cache crashes: c=8 is lost, and the next read of c returns the old 30. Separately, if another service writes b=7 straight into the database, a cached b=20 stays stale under every strategy until it is evicted.',
    whenToUse: [
      'Cache-aside: the common default for read-heavy data',
      'Write-through: when reads must see the latest write and writes are rare enough to wait',
      'Write-back: many writes to the same keys, where losing a few on a crash is acceptable',
    ],
    pitfalls: [
      'Data changed behind the cache’s back stays stale – add a time to live or invalidation messages',
      'Write-back loses dirty entries when the cache dies',
      'A small cache with a random access pattern mostly misses and only adds a hop',
    ],
  },
  cdn: {
    topicId: 'cdn',
    concept:
      'A content delivery network (CDN) keeps copies of files on edge servers close to the users. Distance costs time – light in fibre needs about 1 ms per 100 km there and back – so a nearby copy answers far faster than an origin on another continent. Each copy is kept for a time to live (TTL) and then fetched again.',
    analogy:
      'A chain of local corner shops stocked from one central warehouse: you buy milk round the corner instead of driving to the warehouse.',
    steps: [
      'A user’s request goes to the nearest edge server.',
      'If the edge has a fresh copy (younger than the TTL), it answers at once: a hit.',
      'Otherwise it fetches the file from the origin – the long trip – and keeps a copy.',
      'Later users near that edge get the copy until the TTL runs out.',
    ],
    example:
      'Origin in London, user in Sydney 16,990 km away: 20 ms of fixed work + 170 ms of round trip = 190 ms for every request. With an edge 300 km from the user, the first request misses and costs 20 + 3 + 170 = 193 ms, but every later request within the TTL costs 20 + 3 = 23 ms.',
    whenToUse: [
      'Images, scripts, videos and other files that many users ask for',
      'Users spread over many countries',
      'Taking load off the origin server',
    ],
    pitfalls: [
      'The first request at each edge is still slow (a cold cache)',
      'A long TTL means old versions linger after a change – version file names or purge the cache',
      'Personal or fast-changing data is a poor fit for caching at the edge',
    ],
  },
  'message-queue': {
    topicId: 'message-queue',
    concept:
      'A message queue sits between producers and consumers. The producer hands over a message and moves on; the queue keeps it until a consumer has processed it and sent an acknowledgement (ack). If no ack comes, the message is delivered again, so nothing is lost – but a message can be processed more than once.',
    analogy:
      'A ticket system in a repair shop: a ticket stays on the board until a mechanic signs it off. If a mechanic goes home mid-job, the ticket goes back on the board – even if the work was already done.',
    steps: [
      'The producer sends messages; the queue stores them in order.',
      'A consumer receives a message; the queue hides it for the visibility timeout instead of deleting it.',
      'After processing, the consumer acks and the queue deletes the message.',
      'No ack before the timeout: the message becomes visible again and is redelivered.',
      'After the maximum number of attempts, the message moves to a dead-letter queue.',
    ],
    example:
      'Two consumers, visibility timeout 4 s, 2 s of work per message. C2 receives m2 at 0 s, does the work and crashes at 2 s before acking. At 4 s m2 is visible again; C2 restarts at 5 s, receives m2 at 7 s and acks it at 9 s – m2 was processed twice. A message that always fails is tried 3 times and then lands in the dead-letter queue.',
    whenToUse: [
      'Decoupling a fast producer from slower workers',
      'Absorbing bursts of work',
      'Jobs that must not be lost, such as orders, e-mails or payments',
    ],
    pitfalls: [
      'Delivery is at least once: consumers must be idempotent (e.g. remember processed ids)',
      'A visibility timeout shorter than the work causes needless duplicates',
      'Without a dead-letter queue, one poison message is retried forever',
    ],
  },
  'partitioned-log': {
    topicId: 'partitioned-log',
    concept:
      'A partitioned log, as in Kafka, stores messages in a few append-only lists called partitions. A message’s key decides its partition, so all messages with one key stay in order. Readers do not remove anything: each consumer group remembers its own position (offset) in every partition and reads at its own pace.',
    analogy:
      'A newspaper archive: the papers are never thrown away, and every reader keeps their own bookmark. A new reader can start from the first issue.',
    steps: [
      'Produce: partition = hash(key) mod P; append the message at the end.',
      'Its position in the partition is its offset: 0, 1, 2…',
      'A consumer group shares the partitions among its consumers; each partition has exactly one reader in the group.',
      'Polling reads the record at the group’s offset and commits offset + 1.',
      'A group can rewind its offsets to read old records again.',
    ],
    example:
      'P = 3 and hash = the sum of the character codes. "ann" = 97 + 110 + 110 = 317 and 317 mod 3 = 2, so every ann message goes to partition 2, in order. "bob" (307) and "dan" (307) go to partition 1, "cat" (312) to partition 0. Group billing with 2 consumers: billing-1 reads P0 and P2, billing-2 reads P1. With 4 consumers on 3 partitions, one of them stays idle.',
    whenToUse: [
      'Event streams that several services read independently',
      'Replaying history after a bug fix or for a new service',
      'High throughput: partitions are read in parallel',
    ],
    pitfalls: [
      'Order is only kept inside a partition, not across them',
      'More consumers than partitions leaves some idle',
      'A hot key sends all its traffic to one partition',
    ],
  },
  'circuit-breaker': {
    topicId: 'circuit-breaker',
    concept:
      'A circuit breaker protects callers from a broken service. While it is closed, calls go through. After K failures in a row it opens and fails calls at once, without waiting for timeouts. After a cool-down it lets one trial call through (half open): success closes it, failure opens it again – often with a longer cool-down.',
    analogy:
      'The fuse box at home: when something shorts, the fuse trips so the wiring is not damaged; you reset it once the fault looks fixed, and if it trips again, you wait longer before trying.',
    steps: [
      'Closed: calls go through and failures in a row are counted.',
      'K failures in a row: open – every call fails fast.',
      'Cool-down over: half open – one trial call is let through.',
      'Trial succeeds: closed again, and the cool-down returns to its base value.',
      'Trial fails: open again with the cool-down doubled, up to a cap (exponential backoff).',
    ],
    example:
      'K = 3, cool-down 2 s, cap 8 s; the service is down from 3 s to 15 s. Calls at 3, 4 and 5 s time out, so the breaker opens until 7 s. The trial at 7 s fails (cool-down 4 s, until 11 s), the trial at 11 s fails (cool-down 8 s, until 19 s), and the trial at 19 s succeeds. Only 5 calls reach the broken service instead of 13.',
    whenToUse: [
      'Calls to another service over the network',
      'Dependencies that can hang rather than fail quickly',
      'Giving an overloaded service room to recover',
    ],
    pitfalls: [
      'Calls fail fast for a while even after the service is back, until a trial succeeds',
      'Plain retries without backoff multiply the load on a sick service',
      'K and the cool-down need tuning: too touchy trips on noise, too lax barely helps',
    ],
  },
  'back-pressure': {
    topicId: 'back-pressure',
    concept:
      'When requests arrive faster than a service can handle them, the difference has to go somewhere. An unbounded buffer stores it and grows forever. A bounded buffer either drops what does not fit (load shedding) or tells the sender to wait (back pressure), so the overload is handled at the edge instead of piling up inside.',
    analogy:
      'A motorway on-ramp with traffic lights: instead of letting every car onto a jammed motorway, the lights hold cars on the ramp so the traffic keeps moving.',
    steps: [
      'Each second A requests arrive and the consumer serves up to S of them.',
      'Unbounded buffer: everything joins; with A > S it grows by A − S every second.',
      'Bounded + drop: space = capacity − buffer; accept that many, refuse the rest quickly.',
      'Bounded + back pressure: the sender may only send what fits and holds the rest.',
    ],
    example:
      'A = 5, S = 3, capacity 6, for 10 s. The unbounded buffer ends with 20 waiting and the longest wait has grown to 4 s – and keeps growing. With back pressure the buffer never holds more than 6 and no request waits more than 1 s in it, while 17 requests are still held by the sender, which must slow down. Dropping turns away about 2 of every 5 requests once the buffer is full.',
    whenToUse: [
      'Any pipeline whose stages run at different speeds',
      'Servers under bursts of traffic',
      'Streams between services (reactive streams, TCP flow control)',
    ],
    pitfalls: [
      'An unbounded queue hides overload until memory runs out',
      'Dropping without telling the sender looks like random failures',
      'Back pressure only moves the problem: somewhere the source must slow down',
    ],
  },
  'queueing-utilisation': {
    topicId: 'queueing-utilisation',
    concept:
      'A server that is busy a fraction ρ of the time (its utilisation, arrivals λ divided by capacity μ) makes customers wait. With random arrivals and service times, the average wait in line is ρ / (1 − ρ) service times, so it explodes as ρ gets close to 1. Little’s law, L = λ × W, links the number of customers in the system to the time each one spends there.',
    analogy:
      'A supermarket checkout: at half load you rarely queue, but once the cashier is busy almost all the time, a short burst of shoppers builds a line that takes ages to clear.',
    steps: [
      'Utilisation ρ = λ / μ, e.g. 8 arrivals per minute at a server for 10 per minute: ρ = 0.8.',
      'Average wait in line ≈ ρ / (1 − ρ) × the service time.',
      'At ρ = 0.5 that is 1 service time, at 0.8 it is 4, at 0.9 it is 9, at 0.95 it is 19.',
      'Little’s law: average number in the system L = λ × W (W = wait + service).',
      'At ρ ≥ 1 the line grows without limit.',
    ],
    example:
      'λ = 8 per minute, μ = 10 per minute: the service time is 6 s and ρ = 0.8. The average wait in line is 0.8 / 0.2 × 6 s = 24 s, so W = 24 + 6 = 30 s. Little’s law: L = 8/60 per s × 30 s = 4 customers in the system. Raise λ to 9 per minute (ρ = 0.9) and the wait jumps to 9 × 6 = 54 s.',
    whenToUse: [
      'Capacity planning: how many servers for a target waiting time',
      'Explaining why latency soars on a "only 90 % busy" machine',
      'Checking measurements: if L, λ and W disagree, something is miscounted',
    ],
    pitfalls: [
      'Averages hide the tail: single waits can be several times the mean',
      'A short measurement that starts with an empty queue underestimates the wait',
      'The formula assumes random (Poisson) arrivals; bursty traffic is worse',
    ],
  },
};
