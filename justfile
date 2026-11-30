default:
    @just --list

# Validate gallery entries, lint, run the unit tests and build the Pages site.
check:
    pnpm run lint
    pnpm run check
    pnpm test
    pnpm run build

# Check repository files and workflow definitions without installing Git hooks.
hooks:
    pnpm exec prek run -a
