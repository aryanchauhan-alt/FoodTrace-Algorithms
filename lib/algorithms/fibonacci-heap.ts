/**
 * Priority queue implementations built from scratch for Unit I (Amortized Analysis)
 * & Unit V (Fibonacci Heaps).
 *
 * Tracks exact tree count t(H), marked node count m(H), potential Phi(H) = t(H) + 2*m(H),
 * and structural operations (pointer links, cuts, cascading cuts, heapify swaps) so the UI
 * can prove O(1) amortized decreaseKey vs O(log V) Binary Heap decreaseKey.
 */

export interface MinPriorityQueue<T> {
  readonly size: number;
  insert(key: number, value: T): HeapHandle<T>;
  extractMin(): { key: number; value: T } | null;
  decreaseKey(handle: HeapHandle<T>, newKey: number): void;
  isEmpty(): boolean;
  stats(): HeapStats;
}

export interface HeapHandle<T> {
  key: number;
  value: T;
}

export type HeapStats = {
  kind: "fibonacci" | "binary";
  size: number;
  trees: number;
  marked: number;
  potential: number; // Phi(H) = t(H) + 2*m(H)
  comparisons: number;
  structuralOps: number;
  cascadingCuts: number;
  amortizedTrace: { op: string; actual: number; deltaPhi: number; amortized: number; potential: number }[];
};

class FibNode<T> implements HeapHandle<T> {
  key: number;
  value: T;
  degree = 0;
  marked = false;
  parent: FibNode<T> | null = null;
  child: FibNode<T> | null = null;
  left: FibNode<T>;
  right: FibNode<T>;
  removed = false;

  constructor(key: number, value: T) {
    this.key = key;
    this.value = value;
    this.left = this;
    this.right = this;
  }
}

/**
 * Fibonacci Heap supporting O(1) amortized insert & decreaseKey,
 * and O(log n) amortized extractMin.
 */
export class FibonacciHeap<T> implements MinPriorityQueue<T> {
  private min: FibNode<T> | null = null;
  private _size = 0;
  private _trees = 0;
  private _marked = 0;
  private _comparisons = 0;
  private _structuralOps = 0;
  private _cascadingCuts = 0;
  private _trace: HeapStats["amortizedTrace"] = [];
  private recordTrace: boolean;

  constructor(recordTrace = false) {
    this.recordTrace = recordTrace;
  }

  get size(): number {
    return this._size;
  }

  isEmpty(): boolean {
    return this._size === 0;
  }

  private potential(): number {
    return this._trees + 2 * this._marked;
  }

  private pushTrace(op: string, actual: number, prevPhi: number) {
    if (!this.recordTrace || this._trace.length >= 180) return;
    const nextPhi = this.potential();
    const deltaPhi = nextPhi - prevPhi;
    this._trace.push({ op, actual, deltaPhi, amortized: actual + deltaPhi, potential: nextPhi });
  }

  private spliceIntoRootList(node: FibNode<T>) {
    node.parent = null;
    if (!this.min) {
      node.left = node;
      node.right = node;
      this.min = node;
    } else {
      node.left = this.min;
      node.right = this.min.right;
      this.min.right.left = node;
      this.min.right = node;
      this._comparisons++;
      if (node.key < this.min.key) this.min = node;
    }
    this._trees++;
    this._structuralOps++;
  }

  insert(key: number, value: T): HeapHandle<T> {
    const prevPhi = this.potential();
    const opsBefore = this._structuralOps + this._comparisons;
    const node = new FibNode(key, value);
    this.spliceIntoRootList(node);
    this._size++;
    this.pushTrace("insert", this._structuralOps + this._comparisons - opsBefore, prevPhi);
    return node;
  }

  /** Merge another Fibonacci heap into this one in O(1) actual & amortized time. */
  merge(other: FibonacciHeap<T>): void {
    if (!other.min) return;
    if (!this.min) {
      this.min = other.min;
      this._size = other._size;
      this._trees = other._trees;
      this._marked = other._marked;
    } else {
      const aRight = this.min.right;
      const bLeft = other.min.left;
      this.min.right = other.min;
      other.min.left = this.min;
      aRight.left = bLeft;
      bLeft.right = aRight;
      this._comparisons++;
      if (other.min.key < this.min.key) this.min = other.min;
      this._size += other._size;
      this._trees += other._trees;
      this._marked += other._marked;
      this._structuralOps += 4;
    }
    other.min = null;
    other._size = 0;
    other._trees = 0;
    other._marked = 0;
  }

  extractMin(): { key: number; value: T } | null {
    const z = this.min;
    if (!z) return null;
    const prevPhi = this.potential();
    const opsBefore = this._structuralOps + this._comparisons;

    // Promote all children of z into the root list
    if (z.child) {
      const children: FibNode<T>[] = [];
      let cur = z.child;
      do {
        children.push(cur);
        cur = cur.right;
      } while (cur !== z.child);
      for (const c of children) {
        if (c.marked) {
          c.marked = false;
          this._marked--;
        }
        this.spliceIntoRootList(c);
      }
      z.child = null;
    }

    // Remove z from root list
    if (z === z.right) {
      this.min = null;
      this._trees = 0;
    } else {
      z.left.right = z.right;
      z.right.left = z.left;
      this.min = z.right;
      this._trees--;
      this._structuralOps += 2;
      this.consolidate();
    }

    z.removed = true;
    this._size--;
    this.pushTrace("extractMin", this._structuralOps + this._comparisons - opsBefore, prevPhi);
    return { key: z.key, value: z.value };
  }

  private consolidate() {
    // Upper bound D(n) <= floor(log_phi(n)) + 2
    const maxDeg = Math.floor(Math.log(Math.max(this._size, 2)) / Math.log((1 + Math.sqrt(5)) / 2)) + 3;
    const A: (FibNode<T> | null)[] = new Array(maxDeg).fill(null);

    const roots: FibNode<T>[] = [];
    if (this.min) {
      let cur = this.min;
      do {
        roots.push(cur);
        cur = cur.right;
      } while (cur !== this.min);
    }

    for (let w of roots) {
      let d = w.degree;
      while (A[d] !== null) {
        let y = A[d]!;
        this._comparisons++;
        if (w.key > y.key) {
          const tmp = w;
          w = y;
          y = tmp;
        }
        this.link(y, w);
        A[d] = null;
        d++;
        if (d >= A.length) A.push(null);
      }
      A[d] = w;
    }

    this.min = null;
    this._trees = 0;
    for (const node of A) {
      if (node) {
        node.left = node;
        node.right = node;
        this.spliceIntoRootList(node);
      }
    }
  }

  private link(y: FibNode<T>, x: FibNode<T>) {
    y.left.right = y.right;
    y.right.left = y.left;
    y.parent = x;
    if (!x.child) {
      x.child = y;
      y.left = y;
      y.right = y;
    } else {
      y.left = x.child;
      y.right = x.child.right;
      x.child.right.left = y;
      x.child.right = y;
    }
    x.degree++;
    if (y.marked) {
      y.marked = false;
      this._marked--;
    }
    this._trees--;
    this._structuralOps += 3;
  }

  decreaseKey(handle: HeapHandle<T>, newKey: number): void {
    const x = handle as FibNode<T>;
    if (x.removed) return;
    if (newKey > x.key) throw new Error("New key is greater than current key");
    const prevPhi = this.potential();
    const opsBefore = this._structuralOps + this._comparisons;

    x.key = newKey;
    const y = x.parent;
    this._comparisons++;
    if (y && x.key < y.key) {
      this.cut(x, y);
      this.cascadingCut(y);
    }
    this._comparisons++;
    if (this.min && x.key < this.min.key) {
      this.min = x;
    }
    this.pushTrace("decreaseKey", this._structuralOps + this._comparisons - opsBefore, prevPhi);
  }

  private cut(x: FibNode<T>, y: FibNode<T>) {
    if (x.right === x) {
      y.child = null;
    } else {
      x.left.right = x.right;
      x.right.left = x.left;
      if (y.child === x) y.child = x.right;
    }
    y.degree--;
    if (x.marked) {
      x.marked = false;
      this._marked--;
    }
    this.spliceIntoRootList(x);
  }

  private cascadingCut(y: FibNode<T>) {
    const z = y.parent;
    if (z) {
      if (!y.marked) {
        y.marked = true;
        this._marked++;
      } else {
        this._cascadingCuts++;
        this.cut(y, z);
        this.cascadingCut(z);
      }
    }
  }

  stats(): HeapStats {
    return {
      kind: "fibonacci",
      size: this._size,
      trees: this._trees,
      marked: this._marked,
      potential: this.potential(),
      comparisons: this._comparisons,
      structuralOps: this._structuralOps,
      cascadingCuts: this._cascadingCuts,
      amortizedTrace: this._trace,
    };
  }
}

class BinaryHandle<T> implements HeapHandle<T> {
  key: number;
  value: T;
  index: number;
  constructor(key: number, value: T, index: number) {
    this.key = key;
    this.value = value;
    this.index = index;
  }
}

/** Standard Binary Min-Heap with index tracking for O(log n) decreaseKey benchmarking. */
export class BinaryMinHeap<T> implements MinPriorityQueue<T> {
  private arr: BinaryHandle<T>[] = [];
  private _comparisons = 0;
  private _structuralOps = 0;

  get size(): number {
    return this.arr.length;
  }

  isEmpty(): boolean {
    return this.arr.length === 0;
  }

  insert(key: number, value: T): HeapHandle<T> {
    const h = new BinaryHandle(key, value, this.arr.length);
    this.arr.push(h);
    this._structuralOps++;
    this.siftUp(h.index);
    return h;
  }

  extractMin(): { key: number; value: T } | null {
    if (!this.arr.length) return null;
    const min = this.arr[0];
    const last = this.arr.pop()!;
    this._structuralOps++;
    if (this.arr.length > 0) {
      this.arr[0] = last;
      last.index = 0;
      this.siftDown(0);
    }
    return { key: min.key, value: min.value };
  }

  decreaseKey(handle: HeapHandle<T>, newKey: number): void {
    const h = handle as BinaryHandle<T>;
    if (h.index < 0 || h.index >= this.arr.length) return;
    h.key = newKey;
    this.siftUp(h.index);
  }

  private siftUp(i: number) {
    while (i > 0) {
      const p = (i - 1) >> 1;
      this._comparisons++;
      if (this.arr[i].key >= this.arr[p].key) break;
      this.swap(i, p);
      i = p;
    }
  }

  private siftDown(i: number) {
    const n = this.arr.length;
    while (true) {
      let smallest = i;
      const l = 2 * i + 1;
      const r = 2 * i + 2;
      if (l < n) {
        this._comparisons++;
        if (this.arr[l].key < this.arr[smallest].key) smallest = l;
      }
      if (r < n) {
        this._comparisons++;
        if (this.arr[r].key < this.arr[smallest].key) smallest = r;
      }
      if (smallest === i) break;
      this.swap(i, smallest);
      i = smallest;
    }
  }

  private swap(i: number, j: number) {
    const tmp = this.arr[i];
    this.arr[i] = this.arr[j];
    this.arr[j] = tmp;
    this.arr[i].index = i;
    this.arr[j].index = j;
    this._structuralOps++;
  }

  stats(): HeapStats {
    return {
      kind: "binary",
      size: this.arr.length,
      trees: this.arr.length > 0 ? 1 : 0,
      marked: 0,
      potential: 0,
      comparisons: this._comparisons,
      structuralOps: this._structuralOps,
      cascadingCuts: 0,
      amortizedTrace: [],
    };
  }
}
