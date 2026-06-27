"""
threading.Lock() demo
=====================

The classic shared-state problem: many threads do read-modify-write on the
same counter. `counter += 1` looks atomic but is really three steps
(load, add, store). Threads can interleave between those steps and clobber
each other's writes — that's a lost update.

Run it and compare the two totals. The unsafe one is almost never correct.
"""

import threading

N_THREADS = 8
INCREMENTS_PER_THREAD = 100_000
EXPECTED = N_THREADS * INCREMENTS_PER_THREAD


class UnsafeCounter:
    def __init__(self):
        self.value = 0

    def increment(self):
        # read -> modify -> write, with NO protection.
        # Another thread can run between these steps.
        self.value += 1


class SafeCounter:
    def __init__(self):
        self.value = 0
        self.lock = threading.Lock()

    def increment(self):
        # Only one thread can hold the lock at a time, so the
        # read-modify-write becomes a single indivisible critical section.
        with self.lock:
            self.value += 1


def hammer(counter):
    for _ in range(INCREMENTS_PER_THREAD):
        counter.increment()


def run(counter, label):
    threads = [threading.Thread(target=hammer, args=(counter,)) for _ in range(N_THREADS)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    status = "OK" if counter.value == EXPECTED else "LOST UPDATES"
    print(f"{label:>16}: {counter.value:>8} / {EXPECTED}  [{status}]")


if __name__ == "__main__":
    print(f"{N_THREADS} threads x {INCREMENTS_PER_THREAD:,} increments each\n")
    run(UnsafeCounter(), "without lock")
    run(SafeCounter(), "with Lock()")
