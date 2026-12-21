import { CODE_LANG_LABELS, CodeLang, CodeSampleDto } from '../models/code-sample';

/**
 * Parses a listing whose lines start with `N|` (implements pseudocode line N) or `-|` (no
 * pseudocode counterpart). Keeps the code readable here and the mapping next to each line.
 */
function sample(lang: CodeLang, listing: string): CodeSampleDto {
  const lines = listing
    .replace(/^\n/, '')
    .replace(/\n\s*$/, '')
    .split('\n')
    .map((raw) => {
      const bar = raw.indexOf('|');
      const tag = raw.slice(0, bar).trim();
      const text = raw.slice(bar + 1);
      return tag === '-' ? { text } : { text, step: Number(tag) };
    });
  return { lang, label: CODE_LANG_LABELS[lang], lines };
}

// ── Bubble sort ─────────────────────────────────────────────
// 0 for i · 1 swapped ← false · 2 for j · 3 if a[j] > a[j+1] · 4 swap · 5 final place · 6 break
const BUBBLE = [
  sample(
    'python',
    `
-|def bubble_sort(a):
-|    n = len(a)
0|    for i in range(n - 1):
1|        swapped = False
2|        for j in range(n - i - 1):
3|            if a[j] > a[j + 1]:
4|                a[j], a[j + 1] = a[j + 1], a[j]
4|                swapped = True
6|        if not swapped:
6|            break
-|    return a
`,
  ),
  sample(
    'javascript',
    `
-|function bubbleSort(a) {
0|  for (let i = 0; i < a.length - 1; i++) {
1|    let swapped = false;
2|    for (let j = 0; j < a.length - i - 1; j++) {
3|      if (a[j] > a[j + 1]) {
4|        [a[j], a[j + 1]] = [a[j + 1], a[j]];
4|        swapped = true;
-|      }
-|    }
6|    if (!swapped) break;
-|  }
-|  return a;
-|}
`,
  ),
  sample(
    'java',
    `
-|static void bubbleSort(int[] a) {
0|    for (int i = 0; i < a.length - 1; i++) {
1|        boolean swapped = false;
2|        for (int j = 0; j < a.length - i - 1; j++) {
3|            if (a[j] > a[j + 1]) {
4|                int tmp = a[j]; a[j] = a[j + 1]; a[j + 1] = tmp;
4|                swapped = true;
-|            }
-|        }
6|        if (!swapped) break;
-|    }
-|}
`,
  ),
  sample(
    'cpp',
    `
-|void bubbleSort(std::vector<int>& a) {
0|    for (size_t i = 0; i + 1 < a.size(); i++) {
1|        bool swapped = false;
2|        for (size_t j = 0; j + 1 < a.size() - i; j++) {
3|            if (a[j] > a[j + 1]) {
4|                std::swap(a[j], a[j + 1]);
4|                swapped = true;
-|            }
-|        }
6|        if (!swapped) break;
-|    }
-|}
`,
  ),
];

// ── Selection sort ──────────────────────────────────────────
// 0 for i · 1 min ← i · 2 for j · 3 if a[j] < a[min] · 4 min ← j · 5 swap · 6 final place
const SELECTION = [
  sample(
    'python',
    `
-|def selection_sort(a):
-|    n = len(a)
0|    for i in range(n - 1):
1|        min_i = i
2|        for j in range(i + 1, n):
3|            if a[j] < a[min_i]:
4|                min_i = j
5|        a[i], a[min_i] = a[min_i], a[i]
-|    return a
`,
  ),
  sample(
    'javascript',
    `
-|function selectionSort(a) {
0|  for (let i = 0; i < a.length - 1; i++) {
1|    let min = i;
2|    for (let j = i + 1; j < a.length; j++) {
3|      if (a[j] < a[min]) {
4|        min = j;
-|      }
-|    }
5|    [a[i], a[min]] = [a[min], a[i]];
-|  }
-|  return a;
-|}
`,
  ),
  sample(
    'java',
    `
-|static void selectionSort(int[] a) {
0|    for (int i = 0; i < a.length - 1; i++) {
1|        int min = i;
2|        for (int j = i + 1; j < a.length; j++) {
3|            if (a[j] < a[min]) {
4|                min = j;
-|            }
-|        }
5|        int tmp = a[i]; a[i] = a[min]; a[min] = tmp;
-|    }
-|}
`,
  ),
  sample(
    'cpp',
    `
-|void selectionSort(std::vector<int>& a) {
0|    for (size_t i = 0; i + 1 < a.size(); i++) {
1|        size_t min = i;
2|        for (size_t j = i + 1; j < a.size(); j++) {
3|            if (a[j] < a[min]) {
4|                min = j;
-|            }
-|        }
5|        std::swap(a[i], a[min]);
-|    }
-|}
`,
  ),
];

// ── Insertion sort ──────────────────────────────────────────
// 0 for i · 1 key, j · 2 while j ≥ 0 and a[j] > key · 3 shift · 4 a[j+1] ← key
const INSERTION = [
  sample(
    'python',
    `
-|def insertion_sort(a):
0|    for i in range(1, len(a)):
1|        key = a[i]
1|        j = i - 1
2|        while j >= 0 and a[j] > key:
3|            a[j + 1] = a[j]
3|            j -= 1
4|        a[j + 1] = key
-|    return a
`,
  ),
  sample(
    'javascript',
    `
-|function insertionSort(a) {
0|  for (let i = 1; i < a.length; i++) {
1|    const key = a[i];
1|    let j = i - 1;
2|    while (j >= 0 && a[j] > key) {
3|      a[j + 1] = a[j];
3|      j--;
-|    }
4|    a[j + 1] = key;
-|  }
-|  return a;
-|}
`,
  ),
  sample(
    'java',
    `
-|static void insertionSort(int[] a) {
0|    for (int i = 1; i < a.length; i++) {
1|        int key = a[i];
1|        int j = i - 1;
2|        while (j >= 0 && a[j] > key) {
3|            a[j + 1] = a[j];
3|            j--;
-|        }
4|        a[j + 1] = key;
-|    }
-|}
`,
  ),
  sample(
    'cpp',
    `
-|void insertionSort(std::vector<int>& a) {
0|    for (int i = 1; i < (int)a.size(); i++) {
1|        int key = a[i];
1|        int j = i - 1;
2|        while (j >= 0 && a[j] > key) {
3|            a[j + 1] = a[j];
3|            j--;
-|        }
4|        a[j + 1] = key;
-|    }
-|}
`,
  ),
];

// ── Merge sort ──────────────────────────────────────────────
// 0 mergeSort(a, lo, hi) · 1 base case · 2 mid · 3 recurse · 4 copy halves · 5 while · 6 take smaller · 7 leftovers
const MERGE = [
  sample(
    'python',
    `
0|def merge_sort(a, lo=0, hi=None):
-|    if hi is None:
-|        hi = len(a) - 1
1|    if lo >= hi:
1|        return a
2|    mid = (lo + hi) // 2
3|    merge_sort(a, lo, mid)
3|    merge_sort(a, mid + 1, hi)
4|    left, right = a[lo:mid + 1], a[mid + 1:hi + 1]
-|    i = j = 0
-|    k = lo
5|    while i < len(left) and j < len(right):
6|        if left[i] <= right[j]:
6|            a[k] = left[i]; i += 1
6|        else:
6|            a[k] = right[j]; j += 1
6|        k += 1
7|    for x in left[i:] + right[j:]:
7|        a[k] = x; k += 1
-|    return a
`,
  ),
  sample(
    'javascript',
    `
0|function mergeSort(a, lo = 0, hi = a.length - 1) {
1|  if (lo >= hi) return a;
2|  const mid = Math.floor((lo + hi) / 2);
3|  mergeSort(a, lo, mid);
3|  mergeSort(a, mid + 1, hi);
4|  const L = a.slice(lo, mid + 1);
4|  const R = a.slice(mid + 1, hi + 1);
-|  let i = 0, j = 0, k = lo;
5|  while (i < L.length && j < R.length) {
6|    a[k++] = L[i] <= R[j] ? L[i++] : R[j++];
-|  }
7|  while (i < L.length) a[k++] = L[i++];
7|  while (j < R.length) a[k++] = R[j++];
-|  return a;
-|}
`,
  ),
  sample(
    'java',
    `
0|static void mergeSort(int[] a, int lo, int hi) {
1|    if (lo >= hi) return;
2|    int mid = (lo + hi) / 2;
3|    mergeSort(a, lo, mid);
3|    mergeSort(a, mid + 1, hi);
4|    int[] L = Arrays.copyOfRange(a, lo, mid + 1);
4|    int[] R = Arrays.copyOfRange(a, mid + 1, hi + 1);
-|    int i = 0, j = 0, k = lo;
5|    while (i < L.length && j < R.length) {
6|        a[k++] = L[i] <= R[j] ? L[i++] : R[j++];
-|    }
7|    while (i < L.length) a[k++] = L[i++];
7|    while (j < R.length) a[k++] = R[j++];
-|}
`,
  ),
  sample(
    'cpp',
    `
0|void mergeSort(std::vector<int>& a, int lo, int hi) {
1|    if (lo >= hi) return;
2|    int mid = (lo + hi) / 2;
3|    mergeSort(a, lo, mid);
3|    mergeSort(a, mid + 1, hi);
4|    std::vector<int> L(a.begin() + lo, a.begin() + mid + 1);
4|    std::vector<int> R(a.begin() + mid + 1, a.begin() + hi + 1);
-|    size_t i = 0, j = 0;
-|    int k = lo;
5|    while (i < L.size() && j < R.size()) {
6|        a[k++] = L[i] <= R[j] ? L[i++] : R[j++];
-|    }
7|    while (i < L.size()) a[k++] = L[i++];
7|    while (j < R.size()) a[k++] = R[j++];
-|}
`,
  ),
];

// ── Quick sort (Lomuto) ─────────────────────────────────────
// 0 quickSort · 1 if lo < hi · 2 pivot, i · 3 for j · 4 if a[j] < pivot · 5 i++, swap · 6 place pivot · 7, 8 recurse
const QUICK = [
  sample(
    'python',
    `
0|def quick_sort(a, lo=0, hi=None):
-|    if hi is None:
-|        hi = len(a) - 1
1|    if lo < hi:
2|        pivot = a[hi]
2|        i = lo - 1
3|        for j in range(lo, hi):
4|            if a[j] < pivot:
5|                i += 1
5|                a[i], a[j] = a[j], a[i]
6|        a[i + 1], a[hi] = a[hi], a[i + 1]
6|        p = i + 1
7|        quick_sort(a, lo, p - 1)
8|        quick_sort(a, p + 1, hi)
-|    return a
`,
  ),
  sample(
    'javascript',
    `
0|function quickSort(a, lo = 0, hi = a.length - 1) {
1|  if (lo < hi) {
2|    const pivot = a[hi];
2|    let i = lo - 1;
3|    for (let j = lo; j < hi; j++) {
4|      if (a[j] < pivot) {
5|        i++;
5|        [a[i], a[j]] = [a[j], a[i]];
-|      }
-|    }
6|    [a[i + 1], a[hi]] = [a[hi], a[i + 1]];
6|    const p = i + 1;
7|    quickSort(a, lo, p - 1);
8|    quickSort(a, p + 1, hi);
-|  }
-|  return a;
-|}
`,
  ),
  sample(
    'java',
    `
0|static void quickSort(int[] a, int lo, int hi) {
1|    if (lo < hi) {
2|        int pivot = a[hi];
2|        int i = lo - 1;
3|        for (int j = lo; j < hi; j++) {
4|            if (a[j] < pivot) {
5|                i++;
5|                int tmp = a[i]; a[i] = a[j]; a[j] = tmp;
-|            }
-|        }
6|        int tmp = a[i + 1]; a[i + 1] = a[hi]; a[hi] = tmp;
6|        int p = i + 1;
7|        quickSort(a, lo, p - 1);
8|        quickSort(a, p + 1, hi);
-|    }
-|}
`,
  ),
  sample(
    'cpp',
    `
0|void quickSort(std::vector<int>& a, int lo, int hi) {
1|    if (lo < hi) {
2|        int pivot = a[hi];
2|        int i = lo - 1;
3|        for (int j = lo; j < hi; j++) {
4|            if (a[j] < pivot) {
5|                i++;
5|                std::swap(a[i], a[j]);
-|            }
-|        }
6|        std::swap(a[i + 1], a[hi]);
6|        int p = i + 1;
7|        quickSort(a, lo, p - 1);
8|        quickSort(a, p + 1, hi);
-|    }
-|}
`,
  ),
];

// ── Linear search ───────────────────────────────────────────
// 0 for i · 1 if a[i] = target · 2 return i · 3 return −1
const LINEAR = [
  sample(
    'python',
    `
-|def linear_search(a, target):
0|    for i in range(len(a)):
1|        if a[i] == target:
2|            return i
3|    return -1
`,
  ),
  sample(
    'javascript',
    `
-|function linearSearch(a, target) {
0|  for (let i = 0; i < a.length; i++) {
1|    if (a[i] === target) {
2|      return i;
-|    }
-|  }
3|  return -1;
-|}
`,
  ),
  sample(
    'java',
    `
-|static int linearSearch(int[] a, int target) {
0|    for (int i = 0; i < a.length; i++) {
1|        if (a[i] == target) {
2|            return i;
-|        }
-|    }
3|    return -1;
-|}
`,
  ),
  sample(
    'cpp',
    `
-|int linearSearch(const std::vector<int>& a, int target) {
0|    for (int i = 0; i < (int)a.size(); i++) {
1|        if (a[i] == target) {
2|            return i;
-|        }
-|    }
3|    return -1;
-|}
`,
  ),
];

// ── Binary search ───────────────────────────────────────────
// 0 lo, hi · 1 while · 2 mid · 3 found · 4 go right · 5 go left · 6 return −1
const BINARY = [
  sample(
    'python',
    `
-|def binary_search(a, target):
0|    lo, hi = 0, len(a) - 1
1|    while lo <= hi:
2|        mid = (lo + hi) // 2
3|        if a[mid] == target:
3|            return mid
4|        elif a[mid] < target:
4|            lo = mid + 1
5|        else:
5|            hi = mid - 1
6|    return -1
`,
  ),
  sample(
    'javascript',
    `
-|function binarySearch(a, target) {
0|  let lo = 0, hi = a.length - 1;
1|  while (lo <= hi) {
2|    const mid = Math.floor((lo + hi) / 2);
3|    if (a[mid] === target) return mid;
4|    else if (a[mid] < target) lo = mid + 1;
5|    else hi = mid - 1;
-|  }
6|  return -1;
-|}
`,
  ),
  sample(
    'java',
    `
-|static int binarySearch(int[] a, int target) {
0|    int lo = 0, hi = a.length - 1;
1|    while (lo <= hi) {
2|        int mid = lo + (hi - lo) / 2; // avoids int overflow
3|        if (a[mid] == target) return mid;
4|        else if (a[mid] < target) lo = mid + 1;
5|        else hi = mid - 1;
-|    }
6|    return -1;
-|}
`,
  ),
  sample(
    'cpp',
    `
-|int binarySearch(const std::vector<int>& a, int target) {
0|    int lo = 0, hi = (int)a.size() - 1;
1|    while (lo <= hi) {
2|        int mid = lo + (hi - lo) / 2; // avoids int overflow
3|        if (a[mid] == target) return mid;
4|        else if (a[mid] < target) lo = mid + 1;
5|        else hi = mid - 1;
-|    }
6|    return -1;
-|}
`,
  ),
];

/** Real-code implementations, keyed by topic id (see catalog.ts). */
export const CODE_SAMPLES: Readonly<Record<string, readonly CodeSampleDto[]>> = {
  bubble: BUBBLE,
  selection: SELECTION,
  insertion: INSERTION,
  merge: MERGE,
  quick: QUICK,
  'linear-search': LINEAR,
  'binary-search': BINARY,
};
