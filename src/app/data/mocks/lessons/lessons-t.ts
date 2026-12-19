import { LessonDto } from '../../models/lesson';

/** Lessons for: machine learning basics. */
export const LESSONS_T: Readonly<Record<string, LessonDto>> = {
  'k-means': {
    topicId: 'k-means',
    concept:
      'k-means splits points into k groups (clusters) without being told any answers. It keeps k centres and repeats two steps: every point joins its nearest centre, then every centre moves to the average of its points. When no point changes its group any more, the clusters are found.',
    analogy:
      'Placing k ice-cream vans on a beach: each sunbather walks to the nearest van, then each van drives to the middle of its customers – and the sunbathers choose again.',
    steps: [
      'Pick k starting centres: k random points, or k-means++ (each new centre is chosen far from the ones already picked).',
      'Assign: every point joins the centre nearest to it.',
      'Update: every centre moves to the mean of the points that joined it.',
      'Measure the inertia: the sum of the squared distances from the points to their centres.',
      'Repeat until no point changes its cluster; the inertia never goes up along the way.',
    ],
    example:
      'Points (2,2), (4,2), (10,10), (12,10), k = 2, centres start at (2,2) and (4,2). Assign: only (2,2) joins C1; the other three join C2. Update: C1 = (2,2), C2 = (26/3, 22/3) ≈ (8.7, 7.3). Assign again: (4,2) is 2 from C1 but 7.1 from C2, so it switches. Update: C1 = (3,2), C2 = (11,10). Nothing changes any more; the inertia is 1 + 1 + 1 + 1 = 4.',
    whenToUse: [
      'Grouping customers, documents or colours when the groups are roughly round and similar in size',
      'Compressing data: replace each point by its centre (colour quantisation)',
      'A quick first look at data before a more careful method',
    ],
    pitfalls: [
      'k must be chosen in advance; try several and compare the inertia (the "elbow")',
      'A bad start ends in a worse local minimum – use k-means++ or several restarts',
      'Long, curved or very unequal groups are split wrongly: k-means only sees distance to a centre',
      'Features on different scales (metres and euros) must be rescaled first',
    ],
  },
  'gradient-descent': {
    topicId: 'gradient-descent',
    concept:
      'Gradient descent finds the lowest point of a function by walking downhill. At the current spot it measures the slope (the gradient) and takes a small step the other way; the step size is the learning rate η. Nearly all machine learning, from a straight-line fit to huge neural networks, is trained this way.',
    analogy:
      'Walking down a hill in thick fog: you cannot see the valley, but you can feel which way the ground tilts under your feet, so you keep stepping downhill.',
    steps: [
      'Start with a guess for the parameters (x, or w and b).',
      'Compute the slope of the loss at the current guess.',
      'Move against the slope: x = x − η · slope.',
      'With momentum, keep part of the last step: v = β·v − η·slope, x = x + v.',
      'Repeat until the steps become tiny; a too large η jumps over the bottom and can fly off.',
    ],
    example:
      'f(x) = (x − 2)² + 1, slope 2(x − 2), start x = −3, η = 0.1. Step 1: slope −10, so x = −3 − 0.1·(−10) = −2 and f = 17. Step 2: slope −8, x = −1.2. Each step shrinks the distance to 2 by the factor 1 − 2η = 0.8; after 30 steps x = 1.994. With η = 1.05 the factor is −1.1: the ball overshoots further every time and diverges.',
    whenToUse: [
      'Training models whose loss has a slope you can compute (regression, neural networks)',
      'Problems with too many parameters to solve by a formula',
      'Stochastic (mini-batch) versions for huge data sets',
    ],
    pitfalls: [
      'Too small a learning rate crawls; too large a one oscillates or diverges',
      'It stops in the nearest valley, which may be only a local minimum',
      'Long narrow valleys make plain steps zig-zag – momentum or rescaled features help',
      'Momentum with a big learning rate overshoots even more',
    ],
  },
  'neural-network': {
    topicId: 'neural-network',
    concept:
      'An artificial neuron multiplies its inputs by weights, adds a bias and squashes the sum. A single neuron, the perceptron, can only draw one straight line, so it learns AND and OR but never XOR. Put two neurons in a hidden layer and a third on top, and the network can learn XOR; backpropagation tells every weight how to change to shrink the error.',
    analogy:
      'A committee: each hidden neuron gives its own yes/no opinion on one simple question, and the chair (the output neuron) weighs those opinions into the final answer. Backpropagation is the feedback telling each member how much their vote was to blame.',
    steps: [
      'Perceptron: out = 1 if w₁x₁ + w₂x₂ + b > 0; on a mistake add η·(target − out)·input to each weight.',
      'Network forward pass: each hidden neuron computes h = σ(w·x + b), then out = σ(v·h + c).',
      'Output error: δ = (out − target) · out · (1 − out).',
      'Hidden errors: δᵢ = δ · vᵢ · hᵢ · (1 − hᵢ) – the blame flows backwards through the weights.',
      'Update every weight by −η · δ · (its input) and repeat for many passes over the examples.',
    ],
    example:
      'Perceptron learning AND (η = 0.5, start seed 1): after 10 passes and 19 updates it has w₁ = 1.25, w₂ = 0.51, b = −1.45, so only (1,1) gives a positive sum. On XOR it is still wrong after 30 passes. The 2-2-1 network with η = 0.5 learns XOR in 2000 passes: (0,1) → 0.94, (1,0) → 0.94, (0,0) → 0.07, (1,1) → 0.06.',
    whenToUse: [
      'Patterns too complicated for a straight line: images, sound, text',
      'The perceptron to understand what one neuron can and cannot do',
      'Small networks to see backpropagation before using a library',
    ],
    pitfalls: [
      'One neuron cannot learn XOR: no single straight line separates its classes',
      'An unlucky random start can get stuck in a flat spot – try another seed',
      'A very sure neuron (output near 0 or 1) has a tiny slope and learns slowly',
      'Starting all weights at the same value makes the hidden neurons learn the same thing',
    ],
  },
  'decision-tree': {
    topicId: 'decision-tree',
    concept:
      'A decision tree is a flow chart of questions learnt from examples. At every node it tries each possible question and keeps the one whose answers split the rows into the purest groups, measured with Gini impurity or entropy. It repeats on each branch until a group is pure or the depth limit is reached.',
    analogy:
      'The game "Guess who?": a good first question ("Does your person wear glasses?") rules out about half of the faces, a bad one ("Is your person called Anne?") almost none.',
    steps: [
      'Measure the impurity of the rows: Gini = 1 − Σ p², entropy = −Σ p · log₂ p.',
      'For every attribute, split the rows by its value and compute the weighted impurity of the parts.',
      'Gain = impurity before − weighted impurity after; ask the question with the largest gain.',
      'Make one branch per answer and repeat on each branch.',
      'Stop at a pure group, at the depth limit, or when no question helps: the leaf predicts the majority class.',
    ],
    example:
      'Play tennis, 14 days: 9 yes, 5 no, Gini = 1 − (9/14)² − (5/14)² = 0.459. Outlook splits into sunny 2 yes / 3 no (0.48), overcast 4 yes (0) and rain 3 yes / 2 no (0.48): weighted 0.343, gain 0.116. Humidity gains 0.092, wind 0.031, so the root asks about the outlook. The finished tree has 3 questions and 5 leaves and gets all 14 days right.',
    whenToUse: [
      'Decisions that must be explained: loans, medical triage, rules of thumb',
      'Mixed categorical data without much preparation',
      'As the building block of random forests and gradient-boosted trees',
    ],
    pitfalls: [
      'A deep tree learns the noise of its training rows (overfitting) – limit the depth',
      '100 % right on the training rows says little about new rows',
      'A small change in the data can produce a very different tree',
      'Attributes with many values (like a row id) look best but predict nothing',
    ],
  },
};
