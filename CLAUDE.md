# Working on CareerOS

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before changing the app. It has the layers, the feature folder contract and where things go.

## Track work in GitHub Issues

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before changing the app. It has the layers, the feature folder contract and where things go.

All tasks, features, fixes and follow-ups live in [GitHub Issues](https://github.com/kmanicka/CareerOS/issues). Don't keep a separate task list or ledger.

1. Before you start, find the issue for the work, or open one.
2. Branch from `main` and put the issue number in the branch name, for example `fix/42-pdf-font`.
3. In the PR description, write `Closes #42` so merging the PR closes the issue.
4. If you find something out of scope while you work, open a new issue for it instead of fixing it in the same PR.
5. Merge only when the owner approves.

Labels: `owner-action` (the owner does it by hand), `roadmap` (a planned feature), `from-review` (deferred from a code review), `tech-debt`, `honesty` (the fact checks), plus the standard `bug`, `enhancement`, `accessibility` and `documentation`.

## CI

CircleCI runs on every push (`.circleci/config.yml`). On `main` it runs every unit test. On other branches it runs only the tests affected by the change.
