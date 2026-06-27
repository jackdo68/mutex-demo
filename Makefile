.PHONY: all python go node go-race

all: python go node

python:
	@echo "=== PYTHON (threading.Lock) ==="
	@python3 python/demo.py

go:
	@echo "=== GO (sync.Mutex) ==="
	@cd go && go run .

go-race:
	@echo "=== GO (race detector) ==="
	@cd go && go run -race .

node:
	@echo "=== NODE (custom async Mutex, TypeScript) ==="
	@node node/demo.ts
