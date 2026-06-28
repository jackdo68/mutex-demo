export class Mutex {
  private queue: Array<() => void> = [];
  private locked = false;
  private nextId = 1; // labels each acquire() so the logs are easy to follow

  constructor() {
    // Bind once so `handoff` can be passed around as a bare reference
    // without losing `this`.
    this.handoff = this.handoff.bind(this);
  }

  /** Acquire the lock. Resolves with a release() function you must call when done. */
  async acquire(): Promise<() => void> {
    const id = this.nextId++;

    // locked -> queue a release function for when it's our turn
    if (this.locked) {
      console.log(`[mutex] acquire() #${id}: locked → queued (waiting: ${this.queue.length + 1})`);
      return new Promise<() => void>((resolve) => {
        this.queue.push(() => {
          console.log(`[mutex] acquire() #${id}: resolve of handoff`);
          resolve(this.handoff);
        });
      });
    }

    // not locked -> set to locked and return the release function
    this.locked = true;
    console.log(`[mutex] acquire() #${id}: free → lock granted immediately`);
    return this.handoff;
  }

  /**
   * if the queue has item -> resolve the item from the front
   * if the queue is empty -> set locked to false
   */
  // `this` is bound once in the constructor.
  private handoff(): void {
    const next = this.queue.shift();
    if (next) {
      console.log(`[mutex] release → next waiter unlock will be resolved (remaining: ${this.queue.length})`);
      next(); // calling the `resolve` on line 20
    } else {
      this.locked = false;
      console.log(`[mutex] release → queue empty, unlocked`);
    }
  }

  /** Convenience wrapper: run a function with the lock held, auto-releases. */
  async runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    const unlock = await this.acquire();
    try {
      return await fn();
    } finally {
      unlock();
    }
  }
}
