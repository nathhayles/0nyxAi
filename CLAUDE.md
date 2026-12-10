# Commit/push authorization (Nathan, 2026-09-26)

This repo works through PR branches, not direct commits to `main`: commit
and push freely to the active PR branch — no need to wait for a separate
"commit and push" confirmation once a change is ready.

Nathan reviews the raw PR diff on GitHub before merging. Never merge a PR
without his explicit OK — pushing to the branch is not the same as
approval to merge.

# Builds are deploys (Nathan, 2026-12-10)

Never run npm run build in /srv/onyx/frontend/onyx-frontend/frontend except as part of an approved deploy. Compile-check into a scratch folder (vite build --outDir /tmp/...).

(Why: nginx serves this repo's dist/ directly as production, so any build here goes live. On 2026-12-10 a feature-branch compile check was live for about 2 minutes.)
