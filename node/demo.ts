/*
 * Custom async lock (Mutex) demo — TypeScript
 * ===========================================
 *
 * Node is single-threaded, so you might think you can't have a race. But the
 * event loop interleaves async tasks at every `await`. If a critical section
 * spans an await (read -> await -> write), another task can slip in between
 * the read and the write and you lose updates — the exact same bug as threads.
 *
 * JS/TS has no built-in mutex, so we build one out of a promise chain: each
 * acquire() waits for the previous holder's release() before resolving.
 */

type Release = () => void;

// A minimal mutex: serialize callers by chaining promises.
class Mutex {
  // The tail of the queue. Resolves when the lock is free.
  private chain: Promise<void> = Promise.resolve();

  // Returns a release() function. Await it to enter the critical section.
  acquire(): Promise<Release> {
    let release!: Release;
    // The next caller will await `next` before it can proceed.
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    // We get to run once the current tail settles.
    const ours = this.chain.then(() => release);
    // Future callers queue behind us.
    this.chain = this.chain.then(() => next);
    return ours;
  }
}

interface Account {
  balance: number;
}

const N_TASKS = 1000;

function makeAccount(): Account {
  return { balance: 0 };
}

// Read current value, then write value + 1, with an await in between
// (e.g. a DB round-trip).
async function readModifyWrite(account: Account): Promise<void> {
  const current = account.balance; // READ
  await tick(); // <-- yields to the event loop; other tasks run here
  account.balance = current + 1; // WRITE (based on a possibly-stale read)
}

// Yield control back to the event loop.
function tick(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

async function runUnsafe(): Promise<number> {
  const account = makeAccount();
  await Promise.all(
    Array.from({ length: N_TASKS }, () => readModifyWrite(account))
  );
  return account.balance;
}

async function runSafe(): Promise<number> {
  const account = makeAccount();
  const mutex = new Mutex();
  await Promise.all(
    Array.from({ length: N_TASKS }, async () => {
      const release = await mutex.acquire(); // wait our turn
      try {
        await readModifyWrite(account); // critical section, no interleaving
      } finally {
        release(); // hand the lock to the next waiter
      }
    })
  );
  return account.balance;
}

async function main(): Promise<void> {
  console.log(`${N_TASKS} concurrent async read-modify-write tasks\n`);

  const unsafe = await runUnsafe();
  const safe = await runSafe();

  const fmt = (label: string, value: number): string =>
    `${label.padStart(16)}: ${String(value).padStart(8)} / ${N_TASKS}  [${
      value === N_TASKS ? "OK" : "LOST UPDATES"
    }]`;

  console.log(fmt("without lock", unsafe));
  console.log(fmt("with Mutex", safe));
}

main();
