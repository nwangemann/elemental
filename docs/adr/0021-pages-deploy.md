# 21. Deploying releases to GitHub Pages

- Status: accepted
- Date: 2026-11-26

## Context

The app is a static build (Vite, no server, no runtime API calls; element and compound data ship in the bundle), and the repository is public on GitHub. It needs a public URL so people can try it without cloning. `main` carries features in progress between releases (combine mode was reachable but unfinished for several steps), so what goes live should be a release, not every push.

## Options

- **GitHub Pages from a workflow.** Free for a public repository, same account as the code, no extra secrets. Serves under `/<repo>/`, so the build needs a base path. No custom headers.
- **A third-party static host (Netlify, Cloudflare Pages, Vercel).** Preview deploys and custom headers, but another account, another integration and its own terms.
- **Deploy every push to `main`.** Always fresh, but publishes half-built features.

## Decision

GitHub Pages, deployed by `.github/workflows/deploy.yml`:

- Pushing a `v*` tag builds that tag and deploys it. A manual run (`workflow_dispatch`) deploys the ref it is given, or the latest `v*` tag when empty, which covers redeploying and the first deploy of a tag made before the workflow existed.
- The release is checked before it is built (amended 2026-12-08). The workflow calls `.github/workflows/check.yml` on the commit it is about to publish, and the build waits for it: `npm run check` and the browser tests must both pass. Before this a tag deployed whatever it pointed at, and 0.8.0 went live while a browser test was red (a flaky test, since fixed). The same commit, named once at the start of the run, is the one checked and the one built.
- The build runs `npm run build -- --base "/<repo>/"`. The base is set only there, so local dev, `vite preview` and the browser tests keep `/`.
- Deep links are hash-based (`#/Au?lens=density`, ADR 0007), so Pages needs no 404 fallback for routes.
- The Pages source is "GitHub Actions" (set once in the repository settings).

## Consequences

- The live site is the latest release: https://nwangemann.github.io/elemental/. Work on `main` goes live only when a tag is pushed.
- A release is: update `CHANGELOG.md`, tag `vX.Y.Z`, push the tag.
- A deploy takes as long as the browser tests (several minutes on CI's software GPU) plus the build. A red check stops it: fix and tag again, or rerun the failed jobs if the failure was not the code's. Redeploying an old tag runs that tag's own tests.
- Any new absolute URL in the app must go through Vite (imports, `import.meta.env.BASE_URL`), or it breaks under `/elemental/`.
- Pages sets its own cache headers (short `max-age`); Vite's hashed file names keep updates safe.
