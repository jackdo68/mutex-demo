# Mutex Demo — Node.js (Promise-based async lock)

Hands-on companion to the article *The Shared State Problem — How Real World
Systems Actually Solve It*, focused on **Node.js**.

The demo runs the **same experiment** twice: a few concurrent tasks each do a
read-modify-write on one shared counter. Without protection, tasks interleave at
`await` and clobber each other's writes (**lost updates**). A mutex makes the
read-modify-write a single critical section, so the total comes out right.

## Why Node needs a mutex at all

Node is single-threaded, so the race is subtle: the event loop interleaves tasks
at every `await`. A critical section that spans an `await`
(read → await → write) can be interrupted by another task in between the read
and the write. JS/TS has no built-in mutex, so [mutex.ts](mutex.ts)
builds one from a **promise-based queue**: callers wait their turn and the lock
is handed off to the next waiter on release.

## Run it

Node 23.6+ runs TypeScript directly via native type stripping — no build step:

```bash
npm install      # first time only
npm run demo
```

You'll see the unsafe run lose updates, then a `[mutex]` log trace of the lock
being granted, queued, and handed off one caller at a time:

```
3 concurrent async read-modify-write tasks

    without lock:  1 / 3  [LOST UPDATES]

--- with Mutex (logs below) ---
[mutex] acquire #1: free → lock granted immediately
[mutex] acquire #2: locked → queued (waiting: 1)
[mutex] acquire #3: locked → queued (waiting: 2)
[mutex] release → handing lock to next waiter (remaining: 1)
[mutex] acquire #2: woken → lock granted
[mutex] release → handing lock to next waiter (remaining: 0)
[mutex] acquire #3: woken → lock granted
[mutex] release → queue empty, unlocked
      with Mutex:  3 / 3  [OK]
```

> The "without lock" number is non-deterministic — that's the whole point of a
> race condition.

Optional type-check:

```bash
npm run typecheck
```

## Files

```
.
├── demo.ts          # the experiment: unsafe vs. mutex-protected counter
├── mutex.ts         # the custom Promise-based async Mutex
└── walkthrough.md   # step-by-step trace of 3 callers through the mutex
```

See [walkthrough.md](walkthrough.md) for a line-by-line trace of how three
callers (A, B, C) move through `acquire → critical section → release`.

## Requirements

- Node.js 23.6+ (for native TypeScript execution)
- Optional: TypeScript (`npx tsc`) for type-checking
