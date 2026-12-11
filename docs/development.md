# Development

How to check and release elemental. To run it, see the [README](../README.md#run-it).

## Check it

```bash
npm run check      # types, lint, formatting, unit tests, docs, bundle size
npm run test:e2e   # production build in headless Chromium, incl. an accessibility audit
npm run perf       # time to first move and frame work, see performance.md
```

CI runs `check` and the browser tests on every push and pull request (`.github/workflows/check.yml`), and again on a release before it is deployed.

`check` also reads the README and fails on development detail there (commands like these, CI, release steps, agent files): that belongs in this file.

## Release it

Move the changelog's Unreleased entries under a new version heading, set `version` in `package.json`, then tag and push, for example `git tag v0.3.1 && git push origin v0.3.1`. The tag deploys itself to GitHub Pages once it passes the check and the browser tests (`.github/workflows/deploy.yml`, [ADR 21](adr/0021-pages-deploy.md)); `main` alone never goes live.
