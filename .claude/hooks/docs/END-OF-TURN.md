# End-of-turn hooks

`format.sh`, `lint.sh` and `typecheck.sh` run on `Stop` and `SubagentStop`, at the end of every turn and
every subagent.

All three act only on **changed files**: tracked modifications against `HEAD` plus untracked files, read
NUL-delimited so Hebrew and spaced filenames survive. `typecheck.sh` triggers on a changed `.ts`/`.tsx`
under `src/` or `tests/` (what `tsconfig.json` includes) but then checks the whole project, because `tsc`
has no meaningful per-file mode; a full run takes a few seconds, so it keeps no cache.

**The format baseline.** `format.sh` sweeps the whole repo the first time it runs in a tree and drops
`.claude/.format-baseline` (git-ignored). Without that one-time pass, every later edit to a never-formatted
file would arrive as a whole-file reformat diff.

**Pinned tools.** Prettier, eslint and tsc run only from the repo's `node_modules/.bin`, pinned by the
lockfile: a global prettier of another version formats some files differently. Without the repo's copy, as
when an install failed, each hook skips and says so, and `format.sh` writes no baseline marker.

**Lint level.** `eslint.config.js` holds bug-catching rules only (unused symbols, rules of hooks, obvious
mistakes), never style; `--quiet` keeps warnings such as `exhaustive-deps` out of the block. Style is
prettier's alone (`.prettierrc`: no semicolons and single quotes, except `api/`, which keeps both).
