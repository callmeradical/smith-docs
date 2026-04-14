# smith-docs

Standalone documentation site for the Smith platform.

## Source Layout

- `docs/` source markdown and assets
- `site/` generated static site output
- `scripts/docs/` docs validation/build helpers
- `infra/docker/docs.Dockerfile` containerized zensical build image
- `zensical.toml` docs site configuration

## Local Workflow

Prerequisites: `mise`, `docker`

```bash
mise install
mise run docs:check
```

`docs:check` runs lifecycle/link validation and both source/public docs builds.

## CI

GitHub Actions workflow `.github/workflows/docs-pages.yml` runs docs validation/build on pull requests and deploys `site/` to GitHub Pages on pushes to `main`.

Repository: https://github.com/callmeradical/smith-docs
