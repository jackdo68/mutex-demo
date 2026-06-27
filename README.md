# Mutex Demos

Hands-on companion to the article *The Shared State Problem — How Real World
Systems Actually Solve It*.

Each demo runs the **same experiment**: many concurrent tasks do a
read-modify-write on one shared counter. Without protection, tasks interleave
and clobber each other's writes (**lost updates**). A mutex makes the
read-modify-write a single critical section, so the total comes out right.

Every demo prints both runs side by side so you can see the difference:

```
    without lock:   700277 / 800000  [LOST UPDATES]
     with Lock():   800000 / 800000  [OK]
```

> The "without lock" number is non-deterministic — it changes every run, which
> is the whole point of a race condition.

## Run all three at once

```bash
make all          # or: ./run-all.sh
make go-race      # bonus: Go race detector on the unsafe counter
```

Individual targets also exist: `make python`, `make go`, `make node`.

```
.
├── python/demo.py        # threading.Lock()
├── go/demo.go            # sync.Mutex
├── node/demo.ts          # custom async Mutex (promise chain), TypeScript
└── postgres/transaction.sql  # snippet only — the DB as your mutex
```

## Python — `threading.Lock()`

Eight OS threads each increment a counter 100,000 times. CPython's GIL does
**not** save you here: `counter += 1` is multiple bytecodes and threads switch
between them.

```bash
python3 python/demo.py
```

## Go — `sync.Mutex`

Eight goroutines, same workload. Bonus: Go's built-in race detector can *prove*
the unsafe version has a data race.

```bash
cd go
go run .

# see the race detector flag the unsafe counter:
go run -race .
```

## Node.js — custom async lock (TypeScript)

Node is single-threaded, so the race is more subtle: the event loop interleaves
tasks at every `await`. A critical section that spans an `await`
(read → await → write) can be interrupted by another task. TS has no built-in
mutex, so `demo.ts` builds one from a promise chain.

Node 23.6+ runs TypeScript directly via native type stripping — no build step:

```bash
node node/demo.ts
```

Optional type-check (requires TypeScript installed):

```bash
cd node && npx tsc --noEmit
```

## Postgres — the database as your mutex (snippet)

[postgres/transaction.sql](postgres/transaction.sql) is **not** a runnable demo
— it's the reference snippet from the article. It shows three ways the database
serializes shared-state access:

- **`SELECT ... FOR UPDATE`** — pessimistic row lock; other transactions block.
- **Optimistic concurrency** — a `WHERE` guard + retry, no locks.
- **A single atomic statement** — for plain counters, Postgres handles it.

## Requirements

- Python 3.x
- Go 1.21+
- Node.js (any recent version)
