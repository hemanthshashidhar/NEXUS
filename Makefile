.PHONY: check browser benchmark run
check:
	./scripts/check
browser:
	node tests/browser.mjs
benchmark:
	python3 -m benchmarks.run --approve-fixture-actions
run:
	python3 -m nexus serve
