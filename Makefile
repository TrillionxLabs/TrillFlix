.PHONY: check syntax schema test checksums

JS_FILES := server.mjs mcp/server.mjs lib/launcher.mjs lib/scoring.mjs lib/storage.mjs lib/tmdb.mjs public/app.js public/qr.js scripts/verify-schema.mjs tests/unit.test.mjs tests/http-smoke.test.mjs tests/mcp.test.mjs tests/launcher.test.mjs

# Fast (< 5s) zero-dependency verification gate
check: syntax schema test
	@echo "✓ TrillFlix make check passed"

syntax:
	@for f in $(JS_FILES); do node --check "$$f" || exit 1; done
	@echo "✓ Syntax check passed ($(words $(JS_FILES)) files)"

schema:
	@node scripts/verify-schema.mjs

test:
	@node --test tests/unit.test.mjs tests/http-smoke.test.mjs tests/mcp.test.mjs tests/launcher.test.mjs

checksums:
	@sh scripts/release-checksums.sh
