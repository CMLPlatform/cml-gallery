default:
    @just --list

# Check licenses, lint, validate gallery entries, run all tests, build the Pages site and check search.
check:
    pnpm run licenses
    pnpm run lint
    pnpm run check
    pnpm test
    pnpm run build
    node scripts/search-eval.mjs --check

# Check repository files and workflow definitions without installing Git hooks.
hooks:
    pnpm exec prek run -a
