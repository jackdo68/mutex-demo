// sync.Mutex demo
// ===============
//
// Same shared-state problem as the Python demo, but in Go. Many goroutines
// increment one counter. `counter++` is a read-modify-write, not atomic, so
// without a lock goroutines stomp on each other and we lose updates.
//
// Go's race detector can prove the unsafe version is broken:
//
//	go run -race .
//
// sync.Mutex makes the increment a critical section that only one goroutine
// enters at a time.
package main

import (
	"fmt"
	"sync"
)

const (
	nGoroutines = 8
	incrEach    = 100_000
	expected    = nGoroutines * incrEach
)

// UnsafeCounter has no synchronization — a data race.
type UnsafeCounter struct {
	value int
}

func (c *UnsafeCounter) Increment() {
	c.value++ // load -> add -> store, unprotected
}

// SafeCounter guards its value with a mutex.
type SafeCounter struct {
	mu    sync.Mutex
	value int
}

func (c *SafeCounter) Increment() {
	c.mu.Lock()         // block until we hold the lock
	defer c.mu.Unlock() // release even if the body panics
	c.value++
}

type counter interface{ Increment() }

func run(c counter, value func() int, label string) {
	var wg sync.WaitGroup
	for i := 0; i < nGoroutines; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for j := 0; j < incrEach; j++ {
				c.Increment()
			}
		}()
	}
	wg.Wait()

	status := "LOST UPDATES"
	if value() == expected {
		status = "OK"
	}
	fmt.Printf("%16s: %8d / %d  [%s]\n", label, value(), expected, status)
}

func main() {
	fmt.Printf("%d goroutines x %d increments each\n\n", nGoroutines, incrEach)

	unsafe := &UnsafeCounter{}
	run(unsafe, func() int { return unsafe.value }, "without mutex")

	safe := &SafeCounter{}
	run(safe, func() int { return safe.value }, "with Mutex")
}
