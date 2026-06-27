-- Postgres transaction: the database as your mutex
-- ================================================
--
-- The same "decrement a shared counter" problem the demos show, but here the
-- shared state lives in a database row that many connections touch at once.
-- This is NOT a runnable demo — it's the snippet referenced in the article.
--
-- Imagine selling the last ticket. Two requests both read "1 ticket left" and
-- both sell it -> oversold. We need the read-check-write to be atomic.

-- Setup (for context):
--   CREATE TABLE inventory (id int PRIMARY KEY, tickets int NOT NULL);
--   INSERT INTO inventory VALUES (1, 1);

-- ---------------------------------------------------------------------------
-- Option A: pessimistic lock — SELECT ... FOR UPDATE
-- ---------------------------------------------------------------------------
-- FOR UPDATE locks the matched rows. A second transaction that tries to lock
-- the same row blocks until this one COMMITs or ROLLBACKs. That serializes
-- the critical section across connections — Postgres is the mutex.

BEGIN;

SELECT tickets
FROM inventory
WHERE id = 1
FOR UPDATE;            -- row is now locked for the life of this transaction

-- Application checks: tickets > 0 ? then:
UPDATE inventory
SET tickets = tickets - 1
WHERE id = 1;

COMMIT;               -- lock released, the next waiter proceeds

-- ---------------------------------------------------------------------------
-- Option B: optimistic concurrency — no locks, check-and-retry
-- ---------------------------------------------------------------------------
-- Read freely, then only commit if nothing changed underneath us. The WHERE
-- guard makes the UPDATE a no-op (0 rows) if another tx already took a ticket;
-- the app retries on a 0-row result. Cheaper when conflicts are rare.

UPDATE inventory
SET tickets = tickets - 1
WHERE id = 1
  AND tickets > 0;     -- guard: only succeeds if a ticket is still available
-- Check the affected row count: 1 = sold, 0 = sold out / lost the race.

-- ---------------------------------------------------------------------------
-- Option C: let a single atomic statement do it
-- ---------------------------------------------------------------------------
-- For a plain counter, one statement is already atomic — no explicit
-- transaction block needed. Postgres handles the read-modify-write internally.

UPDATE inventory SET tickets = tickets + 1 WHERE id = 1;
