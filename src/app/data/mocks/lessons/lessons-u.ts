import { LessonDto } from '../../models/lesson';

/** Lessons for: networks and cryptography. */
export const LESSONS_U: Readonly<Record<string, LessonDto>> = {
  'tcp-sliding-window': {
    topicId: 'tcp-sliding-window',
    concept:
      'Waiting for an acknowledgement after every packet wastes a whole round trip each time. A sliding window lets the sender have up to W packets on the way; every ACK slides the window forward. Lost packets are found by a timer and sent again – go-back-N resends everything after the gap, selective repeat only the missing packet.',
    analogy:
      'Posting numbered parcels: you do not wait for each "arrived" card before sending the next, but you never have more than W parcels travelling at once, and you resend any parcel whose card never comes.',
    steps: [
      'Send packets while next < base + W.',
      'The receiver answers every packet with an ACK (go-back-N: "all up to k arrived"; selective repeat: "k arrived").',
      'An ACK for the oldest packet moves base forward – the window slides and new packets may go out.',
      'When a timer runs out, the packet is presumed lost.',
      'Go-back-N resends that packet and every packet after it; selective repeat resends only that packet and keeps the early arrivals.',
    ],
    example:
      '8 packets, W = 4, timeout 4 ticks, P3 lost. Go-back-N: the receiver drops P4, its timer for P3 runs out on tick 5 and P3–P6 are sent again – 12 sends in 11 ticks. Selective repeat keeps P4 and resends only P3: 9 sends.',
    whenToUse: [
      'Any reliable transfer over a network with long round trips (TCP uses a window)',
      'Go-back-N when the receiver should stay simple and keep no buffer',
      'Selective repeat when losses are frequent or resending is expensive',
    ],
    pitfalls: [
      'A timeout shorter than the round trip resends packets that were never lost',
      'W = 1 is stop-and-wait: correct, but at most one packet per round trip',
      'With selective repeat the sequence numbers must cover at least twice the window, or old and new packets get mixed up',
      'A lost ACK looks the same as a lost packet to the sender',
    ],
  },
  'tcp-congestion': {
    topicId: 'tcp-congestion',
    concept:
      'TCP does not know how much spare capacity the routers on its path have, so it probes. The congestion window cwnd (segments per round trip) doubles every round trip during slow start, then grows by one in congestion avoidance. A lost segment means a queue overflowed: TCP lowers ssthresh to half the window and slows down.',
    analogy:
      'Merging into traffic in the fog: speed up quickly at first, then carefully, and brake hard the moment you hear a horn.',
    steps: [
      'Start with cwnd = 1 and a threshold ssthresh.',
      'Slow start: while cwnd < ssthresh, double cwnd every round trip (one more segment per ACK).',
      'Congestion avoidance: once cwnd ≥ ssthresh, add 1 per round trip.',
      'Timeout: ssthresh = cwnd / 2 and cwnd = 1 – slow start again.',
      'Three duplicate ACKs: resend the missing segment at once; Reno sets cwnd = ssthresh = cwnd / 2, Tahoe goes back to 1.',
    ],
    example:
      'Reno with ssthresh 16: cwnd 1, 2, 4, 8, 16, then 17 … 22. Three duplicate ACKs in round 11 (cwnd 22) give ssthresh = 11 and cwnd = 11. A timeout in round 15 (cwnd 14) gives ssthresh = 7 and cwnd = 1, and slow start begins again.',
    whenToUse: [
      'Understanding why downloads start slowly and then speed up',
      'Explaining the saw-tooth shape of a TCP connection’s speed',
      'Comparing TCP variants (Tahoe, Reno, and later CUBIC or BBR)',
    ],
    pitfalls: [
      'Slow start is not slow: it grows exponentially',
      'Treating every loss as congestion hurts on wireless links that drop packets for other reasons',
      'Forgetting that ssthresh, not cwnd, decides when doubling stops',
      'cwnd only limits the sender; the receiver window limits it too',
    ],
  },
  'crc-hamming': {
    topicId: 'crc-hamming',
    concept:
      'Bits can flip on a wire or in memory. A CRC treats the data as a polynomial, divides it by a fixed generator using XOR and sends the remainder along; the receiver repeats the division and a non-zero remainder reveals damage. A Hamming code goes further: parity bits at the positions 1, 2, 4, 8 … point to the exact bit that flipped, so it can be repaired.',
    analogy:
      'A CRC is like the check digit on a bank account number – it tells you a digit is wrong. A Hamming code is like a crossword: the across and down clues that disagree point to the one wrong square.',
    steps: [
      'CRC: append r zeros (r = length of the generator − 1).',
      'Walk from the left; wherever the leading bit is 1, XOR the generator underneath.',
      'The last r bits are the CRC; send the data followed by it.',
      'The receiver divides the whole frame again: remainder 0 means accept.',
      'Hamming: parity bit p makes its group even – the positions whose number contains p.',
      'The receiver adds up the numbers of the failing groups: this syndrome is the position of the flipped bit.',
    ],
    example:
      'Data 11010011101100 with generator 1011: the division leaves 100, so 11010011101100 100 is sent. Hamming (7,4) turns 1011 into 0110011; if bit 6 flips, the groups 2 and 4 fail, syndrome 2 + 4 = 6, and bit 6 is flipped back.',
    whenToUse: [
      'CRC: Ethernet frames, ZIP and PNG files, disks – wherever data can be sent again',
      'Hamming / ECC: memory chips and links where resending is impossible',
      'Choosing between detecting errors (cheap) and correcting them (more extra bits)',
    ],
    pitfalls: [
      'A CRC detects errors but cannot say which bit was wrong',
      'Hamming corrects only one flipped bit; two flips give a wrong "repair"',
      'A CRC is not a security check: anyone can change the data and recompute it',
      'The generator must start and end with 1, or some errors slip through',
    ],
  },
  'diffie-hellman-rsa': {
    topicId: 'diffie-hellman-rsa',
    concept:
      'Public-key cryptography rests on operations that are easy one way and hard the other. Diffie-Hellman lets two people build a shared secret over a public channel from modular powers, which are hard to undo. RSA gives everyone a public key (e, n) to lock a message, while only the owner of the private key d – computed from the secret primes behind n – can unlock it.',
    analogy:
      'Diffie-Hellman is mixing paint: both add their secret colour to a shared one and swap the mixtures; un-mixing is practically impossible. RSA is a padlock you hand out freely while keeping the only key.',
    steps: [
      'Diffie-Hellman: agree on a public prime p and base g.',
      'Alice sends A = g^a mod p, Bob sends B = g^b mod p; a and b stay secret.',
      'Both compute the same secret: B^a = A^b = g^(ab) mod p.',
      'RSA: n = p · q, φ = (p − 1)(q − 1), choose e with gcd(e, φ) = 1.',
      'Find d = e⁻¹ mod φ with the extended Euclidean algorithm.',
      'Encrypt c = m^e mod n, decrypt m = c^d mod n – both by square and multiply.',
    ],
    example:
      'p = 23, g = 5, a = 6, b = 15: A = 8, B = 19, and both get s = 2. RSA with p = 61, q = 53: n = 3233, φ = 3120, e = 17, d = 2753; the message 65 becomes 2790 and decrypts back to 65.',
    whenToUse: [
      'Starting a secure connection (TLS, SSH, VPNs)',
      'Digital signatures: sign with the private key, check with the public one',
      'Understanding why key sizes must be thousands of bits',
    ],
    pitfalls: [
      'Plain Diffie-Hellman does not prove who you are talking to (man in the middle)',
      'Textbook RSA without padding leaks patterns: equal messages give equal ciphertexts',
      'Small numbers are for learning only – they are broken instantly',
      'e must share no factor with φ, or d does not exist',
    ],
  },
  'sha-256': {
    topicId: 'sha-256',
    concept:
      'SHA-256 turns any message into a 256-bit fingerprint. The message is padded into 64-byte blocks, every block is stretched into 64 words, and 64 rounds of rotations, XORs and additions stir them into eight 32-bit registers. Changing one input bit changes about half of the output bits, and nobody knows how to run it backwards or find two messages with the same hash.',
    analogy:
      'A blender: the same fruit always gives the same smoothie, but you cannot get the fruit back – and one extra strawberry changes the colour of the whole glass.',
    steps: [
      'Turn the text into bytes and append 0x80, zeros and the length in bits, up to a multiple of 64 bytes.',
      'Split a block into 16 words W[0…15] and compute W[16…63] from earlier words.',
      'Load the registers a … h with fixed start values.',
      'Each of 64 rounds computes T1 and T2 and shifts the registers: a = T1 + T2, e = d + T1.',
      'Add the registers to the start values; the eight words in hex are the hash.',
    ],
    example:
      '"abc" is the bytes 61 62 63; padding adds 80, 52 zero bytes and the length 24 (0x18). After 64 rounds the hash is ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad.',
    whenToUse: [
      'Checking that a download or a file was not changed',
      'Content addressing: Git commits, Bitcoin blocks, deduplication',
      'Building blocks for signatures, HMAC and password hashing schemes',
    ],
    pitfalls: [
      'A fast hash alone is a poor password store – use salt and a slow scheme such as bcrypt or Argon2',
      'Hashing is not encryption: there is no key and no way back',
      'Plain SHA-256(key + message) is open to length extension; use HMAC',
      'All additions are modulo 2³² – forgetting that gives wrong results',
    ],
  },
};
