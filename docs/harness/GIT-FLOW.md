# Git flow

```
task branches (one per subagent task, worktree)  ──merge──▶  kilo/<milestone-slug>  (feature branch, pushed)
kilo/<milestone-slug>  ──merge after /test green──▶  claude/vibrant-rubin-wv6b4n  (working branch, pushed)
working branch  ──merge after reviewer APPROVE──▶  main  (pushed; triggers the release builds)
```

- Subagents commit on their task branch, one commit per task `K-<MODULE>-<NNN>: <summary>`. They never push.
- The orchestrator merges task branches into the feature branch with `--no-ff`, runs the verify job, pushes the feature branch.
- After `/test` is green the feature branch is merged into the working branch and pushed (CI runs on it).
- The reviewer (opus) reviews the working branch against `main`. CHANGES_REQUESTED loops through fix tasks on the feature branch (max three rounds). On APPROVE the orchestrator fast-forwards or merges `main` and pushes it, which triggers the desktop, web and mobile builds.
- No force-push, no history rewrite on shared branches.
