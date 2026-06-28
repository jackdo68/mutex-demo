# Walkthrough — 3 callers through the Promise-based Mutex

A step-by-step trace of three callers (A, B, C) calling
`mutex.runExclusive(...)` concurrently. This mirrors what
[demo.ts](demo.ts) does in its safe run, and what the `[mutex]` logs
print at runtime.

## The code under trace

From [mutex.ts](mutex.ts) (logging omitted here for clarity):

```ts
async acquire() {
  if (this.locked) {                          // (busy) → wait in line
    return new Promise((resolve) => {
      this.queue.push(() => resolve(this.handoff));
    });
  }
  this.locked = true;                         // (free) → take it
  return this.handoff;
}

private handoff() {                           // release logic
  const next = this.queue.shift();
  if (next) next();                           // pass lock straight to next waiter
  else this.locked = false;                   // nobody waiting → unlock
}

async runExclusive(fn) {
  const release = await this.acquire();       // (1) wait turn
  try { return await fn(); }                  // (2) critical section
  finally { release(); }                      // (3) hand off
}
```

The shared work, from [demo.ts](demo.ts):

```ts
async function readModifyWrite(account) {
  const current = account.balance; // READ
  await tick();                    // yields to the event loop
  account.balance = current + 1;   // WRITE (based on a possibly-stale read)
}
```

Start state: `locked = false`, `queue = []`, `balance = 0`.

---

## Phase 1 — A, B, C each call `acquire()` (synchronous, in order)

`Promise.all` calls `runExclusive` for A, then B, then C, before any `await`
resolves. Each runs synchronously up to `await this.acquire()`, then suspends.

| Caller | `if (this.locked)` | What happens | State after |
|--------|--------------------|--------------|-------------|
| **A** | `false` → skip the `if` | falls through: `locked = true`, returns `handoff`. A suspends at `await acquire()`. | `locked=true`, `queue=[]` |
| **B** | `true` → enter `if` | pushes `qB = () => resolve(handoff)`, returns a **pending** promise. B suspends. | `locked=true`, `queue=[qB]` |
| **C** | `true` → enter `if` | pushes `qC`, pending. C suspends. | `locked=true`, `queue=[qB, qC]` |

Only A's acquire promise is *resolved*; B and C hold *pending* promises → they're
stuck. The order A→B→C is now fixed (the queue is FIFO).

Logs:

```
[mutex] acquire #1: free → lock granted immediately
[mutex] acquire #2: locked → queued (waiting: 1)
[mutex] acquire #3: locked → queued (waiting: 2)
```

---

## Phase 2 — A runs its critical section

- **A resumes** from `await acquire()`: `release = handoff`.
- Calls `fn()` = `readModifyWrite`:
  - **READ** `current = balance` → `0`
  - `await tick()` → A yields to the event loop, **paused mid-section**.
  - B and C are still parked on pending promises, so **they cannot enter** — the
    lock holds. ✅
- **tick fires:** **WRITE** `balance = 1`. `fn()` returns.
- `finally` → `release()` → `handoff()`:
  - `next = queue.shift()` → `qB` (exists) → `qB()` resolves **B's** promise with
    `handoff`.
  - `locked` stays `true` → lock passes **A → B directly** (never goes free).
- A done. State: `locked=true`, `queue=[qC]`, `balance=1`

Logs:

```
[mutex] release → handing lock to next waiter (remaining: 1)
[mutex] acquire #2: woken → lock granted
```

---

## Phase 3 — B runs its critical section

- **B resumes** (its promise just resolved): `release = handoff`.
- `fn()`: **READ** `current = balance` → `1` (sees A's write), `await tick()`
  (C still parked ✅), **WRITE** `balance = 2`.
- `finally` → `release()` → `handoff()`:
  - `next = queue.shift()` → `qC` → `qC()` resolves **C's** promise. `locked`
    stays `true`.
- B done. State: `locked=true`, `queue=[]`, `balance=2`

Logs:

```
[mutex] release → handing lock to next waiter (remaining: 0)
[mutex] acquire #3: woken → lock granted
```

---

## Phase 4 — C runs its critical section

- **C resumes:** `fn()`: **READ** `current = 2`, `await tick()`,
  **WRITE** `balance = 3`.
- `finally` → `release()` → `handoff()`:
  - `next = queue.shift()` → `undefined` (queue empty) → `else` → `locked = false`. 🔓
- C done. State: `locked=false`, `queue=[]`, **`balance=3`**

Logs:

```
[mutex] release → queue empty, unlocked
```

---

## Result

Final balance **3** — chained reads `0→1→2→3`, no lost updates, callers served in
arrival order A→B→C.

Two properties make this correct:

1. **`queue` is FIFO** — `push` at the back, `shift` from the front, so callers
   enter in arrival order.
2. **Direct handoff** — `handoff()` only sets `locked = false` when the queue is
   *empty*; otherwise it passes the lock straight to the next waiter, so no one
   can slip into the gap.

Compare to the **unsafe** path (no lock): A, B, and C all READ `0` during their
overlapping `await tick()`, then all WRITE `1` → final balance `1`, two updates
lost.

## How `release` relates to the next waiter's `resolve`

When A calls `release()` (which *is* `handoff`):

1. A's `release()` → runs `handoff()`.
2. `handoff()` does `next = queue.shift()` → pulls out **B's closure**
   `() => resolve(this.handoff)`.
3. `handoff()` calls `next()` → which runs B's `resolve(this.handoff)` →
   **resolves B's pending `acquire()` promise**, handing B the same `handoff`.

So a single shared `handoff` keeps relaying the lock down the queue: each
holder's `release()` triggers the *next* waiter's `resolve()`, one at a time.
