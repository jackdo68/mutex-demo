/*
 * Custom async lock (Mutex) demo — TypeScript
 * ===========================================
 *
 * Node is single-threaded, so you might think you can't have a race. But the
 * event loop interleaves async tasks at every `await`. If a critical section
 * spans an await (read -> await -> write), another task can slip in between
 * the read and the write and you lose updates — the exact same bug as threads.
 *
 * JS/TS has no built-in mutex, so we build our own (see ./mutex.ts) and use it
 * to serialize the read-modify-write below.
 */

import { Mutex } from "./mutex.ts";

interface Account {
  balance: number;
}

const N_TASKS = 3;

function makeAccount(): Account {
  return { balance: 0 };
}

// Read current value, then write value + 1, with an await in between
// (e.g. a DB round-trip).
async function readModifyWrite(account: Account): Promise<void> {
  const current = account.balance; // READ
  await sleep(1000); // <-- yields to the event loop; other tasks run here
  account.balance = current + 1; // WRITE (based on a possibly-stale read)
}

// Yield control back to the event loop.
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
    Array.from({ length: N_TASKS }, () =>
      // runExclusive acquires the lock, runs the body, and auto-releases.
      mutex.runExclusive(() => readModifyWrite(account))
    )
  );
  return account.balance;
}
function format(label: string, value: number): string {
  return `${label.padStart(16)}: ${String(value).padStart(2)} / ${N_TASKS}  [${value === N_TASKS ? "OK" : "LOST UPDATES"
    }]`;
}

async function main(): Promise<void> {
  console.log(`${N_TASKS} concurrent async read-modify-write tasks\n`);

  // No lock: tasks interleave at `await` and clobber each other's writes.
  const unsafe = await runUnsafe();
  console.log(format("without lock", unsafe));

  // With the mutex: watch the [mutex] logs show the lock being granted,
  // queued, and handed off one caller at a time.
  console.log("\n--- with Mutex (logs below) ---");
  const safe = await runSafe();
  console.log(format("with Mutex", safe));
}

main();
