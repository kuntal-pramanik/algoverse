import { LessonDto } from '../../models/lesson';

/** Lessons for: system design – counting and finding, and case studies. */
export const LESSONS_P: Readonly<Record<string, LessonDto>> = {
  'geohash-quadtree': {
    topicId: 'geohash-quadtree',
    concept:
      'To find nearby things quickly, a map is cut into cells and every point is filed under its cell. A geohash names equal-sized cells with a short code: each bit halves the map, so places close together usually share the start of their code and a prefix search finds them. A quadtree splits a square into four only where many points crowd together.',
    analogy:
      'Postcodes: to find a plumber near you, you look in your own postcode area and the ones next to it, not in the whole country.',
    steps: [
      'Geohash: halve the x range and write 1 if the point is in the upper half, then do the same for y; repeat.',
      'Every 5 bits become one base-32 character (0–9 and b–z without a, i, l, o).',
      'Search the rider’s cell and its 8 neighbours with a prefix search – a driver just over a border has a different prefix.',
      'If the nearest driver found is farther than one cell width, use a shorter prefix (bigger cells) and search again.',
      'Quadtree: put points into a square; when it holds more than k, split it into 4 and move the points down.',
      'Search the squares nearest to the rider first and skip any square farther away than the best driver so far.',
    ],
    example:
      'On a 0–100 map, the rider at (60, 52) gets the bits 11000 01010 = geohash "sb". With 6 bits the cells are 12.5 wide; the 9 cells around the rider hold D6 (12.2 away) and D11 (11.2 away). 11.2 ≤ 12.5, so D11 is certainly the nearest – after measuring 2 distances instead of 12.',
    whenToUse: [
      'Nearby search: drivers, restaurants, friends, shops',
      'Geohash when the database only offers sorted keys or prefix search',
      'Quadtree when points are very uneven (busy cities, empty countryside)',
    ],
    pitfalls: [
      'Searching only the rider’s own cell misses a driver just across the border',
      'Two places on either side of a cell border can have very different codes',
      'A fixed cell size is too big in the city and too small in the countryside',
      'A quadtree needs a depth limit, or many points at one spot split for ever',
    ],
  },
  'inverted-index': {
    topicId: 'inverted-index',
    concept:
      'An inverted index stores, for every word, the sorted list of documents (and positions) where it appears – the posting list. A search looks up the lists of its words and combines them: AND intersects the lists, OR unites them. The matches are then ranked, for example by TF-IDF.',
    analogy:
      'The index at the back of a book: instead of reading all 400 pages to find "photosynthesis", you look it up and get the page numbers 12, 87 and 203.',
    steps: [
      'Split every document into lower-case words and drop stop words such as "the" and "and".',
      'For every word, add (document, position) to its posting list; adding documents in id order keeps the lists sorted.',
      'Look up the posting list of each search word.',
      'AND: walk two sorted lists with two pointers; equal ids are kept, otherwise move the pointer at the smaller id. OR: keep every id once.',
      'Rank: score = Σ tf × idf, where tf counts the word in the document and idf = log10(N / df) rewards rare words.',
    ],
    example:
      'With 5 documents, dog → D2, D3, D5 and cat → D1, D2, D3. AND walks both lists and keeps D2 and D3 after 3 comparisons. idf = log10(5 / 3) = 0.222 for both words. D2 has "cat" twice: 1 × 0.222 + 2 × 0.222 = 0.666, D3 scores 0.444, so D2 comes first.',
    whenToUse: [
      'Full-text search: search engines, Elasticsearch, Lucene, site search',
      'Log search and code search',
      'Any "which items contain these words?" question over many items',
    ],
    pitfalls: [
      'AND should start with the shortest list – the result can never be longer',
      'Words must be normalised the same way in documents and queries (case, plurals)',
      'A word in every document has idf 0 and does not help ranking',
      'Updating the index on every single change is slow; real engines batch new documents',
    ],
  },
  'url-shortener': {
    topicId: 'url-shortener',
    concept:
      'A URL shortener gives every long address a short code and redirects whoever opens the code. Each new link gets a unique number, which is written in base 62 (0–9, a–z, A–Z) to keep it short. Links are clicked far more often than they are made, so the design is all about fast, cheap reads.',
    analogy:
      'A cloakroom: you hand in a big coat and get a small numbered ticket; showing the ticket brings the coat back. Popular coats hang right next to the counter.',
    steps: [
      'Shorten: take the next unique id (a database counter, or a block of ids reserved by each server).',
      'Encode the id in base 62: divide by 62 again and again; the remainders, read backwards, are the characters.',
      'Store code → long URL in the database and reply with the short link.',
      'Redirect: look in the cache first; on a miss read the database and keep the answer in the cache.',
      'Reply with a redirect (302 lets you count every click, 301 lets browsers remember it).',
      'To scale, put app servers behind a load balancer; each one hands out ids from its own range, so no shared counter is asked per link.',
    ],
    example:
      'id 125000 = 2016 × 62 + 8 → "8"; 2016 = 32 × 62 + 32 → "w"; 32 → "w". Read backwards: "ww8". With 4 clicks per new link and a cache of 2 links, 12 requests made 3 links and 9 redirects, of which the cache answered 6 – the database was read only 3 times.',
    whenToUse: [
      'Short links for messages, posters and QR codes',
      'Any read-heavy service that maps a key to a value',
      'A classic interview warm-up: ids, encoding, caching, scaling',
    ],
    pitfalls: [
      'Hashing the URL and cutting the hash short leads to collisions that must be checked',
      'Consecutive ids are easy to guess; shuffle them if links should not be enumerable',
      'One shared counter for every write becomes a bottleneck – hand out ranges',
      'A 301 redirect is cached by browsers, so later clicks are never counted',
    ],
  },
  'news-feed': {
    topicId: 'news-feed',
    concept:
      'A news feed shows each user the newest posts of the people they follow. Fan-out on write (push) copies every post into the feed cache of every follower, so reading is one lookup. Fan-out on read (pull) saves a post once and builds the feed when someone opens the app. Big sites mix both: celebrities are pulled, everybody else is pushed.',
    analogy:
      'Push is a newspaper delivered to every subscriber’s door; pull is everybody walking to the kiosk to read it. For a paper with 100 million readers, door-to-door delivery of every edition is not possible.',
    steps: [
      'Save every post once in its author’s post list.',
      'Push: write the post id into the feed cache of each follower – cost = number of followers.',
      'Pull: at read time, read the post lists of everyone the reader follows and merge them – cost = number of followees.',
      'Hybrid: authors with at least T followers are not pushed; their posts are pulled when a follower reads.',
      'Show the merged posts newest first.',
    ],
    example:
      'Everybody follows A, who has 6 followers. A post by A costs 1 + 6 = 7 writes with push but 1 write with hybrid (A is a celebrity from 4 followers). A reader who follows A then pays 1 read for the feed cache + 1 for A’s post list = 2 reads. The feeds look exactly the same in all three strategies.',
    whenToUse: [
      'Timelines and feeds in social apps',
      'Notifications and activity streams',
      'Any one-to-many delivery where reads and writes differ a lot',
    ],
    pitfalls: [
      'Pushing celebrity posts means millions of writes for a single post',
      'Pulling for every read is slow for users who follow hundreds of accounts',
      'Feed caches of inactive users waste memory – many systems only push to active users',
      'The feed must be merged by time, or a pulled post appears in the wrong place',
    ],
  },
  'chat-system': {
    topicId: 'chat-system',
    concept:
      'A chat app keeps an open WebSocket between every phone and a chat server, so servers can push messages at once. A presence store remembers which server each user is connected to. Messages are saved before they are delivered, and receipts move them from sent (✓) to delivered (✓✓) to read.',
    analogy:
      'A post office with a switchboard: the clerk first files your letter, then looks up which branch the receiver is at and phones it through; if the receiver is away, the letter waits in their pigeonhole.',
    steps: [
      'The sender’s app sends the message up its WebSocket to its chat server.',
      'The server saves the message first; the sender sees ✓ sent.',
      'The server looks the receiver up in the presence store.',
      'Online: forward to the receiver’s server, which pushes it down the socket; the app’s ack gives ✓✓ delivered.',
      'Offline or no ack: the message waits in the inbox and is delivered when the receiver connects.',
      'Apps send a heartbeat every few seconds; no heartbeat for the timeout means offline.',
    ],
    example:
      'ann is on C1, bob on C2. ann → C1 (saved, ✓) → presence says "bob on C2" → C2 → bob, whose ack gives ✓✓. Then bob loses signal silently: with heartbeats every 10 s and a 30 s timeout, bob is still shown online at 10 s and 20 s and switches to offline at 30 s.',
    whenToUse: [
      'Messaging, support chat and multiplayer lobbies',
      'Any app where the server must push updates the moment they happen',
      'Online indicators ("last seen")',
    ],
    pitfalls: [
      'A connection can die without a goodbye – only heartbeats reveal it',
      'Delivering before saving loses messages when a server crashes',
      'Without acks the sender cannot know whether a message arrived',
      'Polling every second instead of keeping a socket open wastes battery and servers',
    ],
  },
  'ride-hailing': {
    topicId: 'ride-hailing',
    concept:
      'Drivers send their position every few seconds; the positions go into a grid (or geohash) index, so each update only overwrites one entry. A ride request searches the rider’s cell and then rings of cells around it until the nearest free driver is certain. If that driver declines, the next nearest gets the offer.',
    analogy:
      'Looking for a lost friend at a festival: you search the area around you first, then a bit wider, and stop as soon as nobody farther out could be closer than the one you found.',
    steps: [
      'Each driver reports (x, y) every few seconds; the index files the driver under the cell ⌊x / size⌋, ⌊y / size⌋.',
      'A request starts with the rider’s own cell (ring 0).',
      'Skip drivers who are busy or whose last report is too old (stale).',
      'If the best driver is farther away than the edge of the searched cells, search the next ring.',
      'Offer the trip to the nearest; if they decline, offer it to the next nearest.',
    ],
    example:
      'Cells are 20 wide. The rider at (52, 47) is in cell (2, 2), whose nearest edge is 7 away (y = 40). D3 in the same cell is 2 away: 2 ≤ 7, so D3 gets the offer at once. D3 declines; D1 is next at 5.8, still within 7, so D1 is matched without searching further.',
    whenToUse: [
      'Taxi, delivery and courier matching',
      'Any "nearest available" search over moving things',
      'Live maps with many moving objects',
    ],
    pitfalls: [
      'Stopping at the first ring that has a driver can miss a closer one just across a border',
      'Old locations must be ignored, or riders are matched with drivers who are long gone',
      'Straight-line distance is not driving time; real systems re-rank by road distance',
      'Cell size matters: too big means many candidates, too small means many empty rings',
    ],
  },
  'video-streaming': {
    topicId: 'video-streaming',
    concept:
      'Streaming services cut a video into chunks of a few seconds and store every chunk in several qualities. The player keeps a buffer of downloaded seconds and chooses the quality of each next chunk from the measured network speed or the buffer level. Chunks are served from a CDN edge near the viewer.',
    analogy:
      'Filling a bath while the plug is out: water (video) runs out at a steady rate, so if the tap (network) slows down you switch to a thinner stream before the bath runs empty.',
    steps: [
      'Measure how fast the last chunk arrived (or look at the buffer level).',
      'Pick the best quality that fits safely: e.g. ≤ 80 % of the measured speed, or by buffer thresholds.',
      'Download the chunk: size = bitrate × chunk length; while it downloads, playback drains the buffer.',
      'If the buffer empties before the chunk arrives, the video stalls (rebuffering).',
      'Add the chunk to the buffer; when the buffer is full, wait before asking for the next one.',
    ],
    example:
      'Chunks of 4 s; 720p is 2.5 Mbit/s, so a chunk is 10 Mbit. At 6 Mbit/s it takes 10 ÷ 6 = 1.67 s + 0.03 s request delay = 1.7 s, while 4 s of video are added. Asking for 1080p (20 Mbit) at 1.5 Mbit/s would take 13.3 s – more than any small buffer holds, so the video freezes.',
    whenToUse: [
      'Video on demand and live streaming (HLS, DASH)',
      'Any download that must keep up with real-time playback',
      'Choosing between quality and smoothness on unreliable networks',
    ],
    pitfalls: [
      'Reacting to one fast chunk by jumping to the top quality causes stalls',
      'Switching quality too often is itself annoying to watch',
      'The first chunk has no measurement – start low',
      'Serving every viewer from one far-away origin makes every chunk slow',
    ],
  },
  'design-board': {
    topicId: 'design-board',
    concept:
      'A system is a chain of tiers – load balancer, app servers, cache, database – and every request passes through several of them. Each tier can handle a certain number of requests per second per machine. The whole system can only serve what its busiest tier allows: that tier is the bottleneck.',
    analogy:
      'A motorway with one lane closed: it does not matter how wide the road is before and after – the traffic moves at the speed of the narrowest point.',
    steps: [
      'Split the load: reads = load × read share, writes = the rest.',
      'Load balancers and app servers get every request, shared over their machines.',
      'Reads go to the cache; only misses (reads × (1 − hit rate)) reach the database.',
      'The leader takes the writes; each read replica shares the reads and also applies every write.',
      'Utilisation = load per machine ÷ capacity; the highest one is the bottleneck, and throughput = min(load, the load that tier can carry).',
    ],
    example:
      '2,000 req/s with 90 % reads on 4 app servers of 500 req/s each: 500 per server = 100 %. Without a cache the database leader gets 200 writes + 1,800 reads = 2,000 on a capacity of 1,000 = 200 % – it limits the system to 1,000 req/s. An 80 % cache leaves 1,800 × 20 % = 360 reads: 560 req/s, 56 %.',
    whenToUse: [
      'Back-of-the-envelope capacity planning',
      'System design interviews: "what breaks first if traffic grows 10×?"',
      'Deciding whether to add servers, a cache, replicas or shards',
    ],
    pitfalls: [
      'Adding machines to a tier that is not the bottleneck changes nothing',
      'Read replicas do not help with writes – every replica must apply all of them',
      'Fixing one bottleneck simply moves it to the next busiest tier',
      'Running at 100 % leaves no room for spikes; plan for well below it',
    ],
  },
};
