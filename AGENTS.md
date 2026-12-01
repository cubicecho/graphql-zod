# AGENTS.md

An npm-workspaces monorepo for the `@vantreeseba/graphql-zod` toolkit: Zod validation schemas from GraphQL typed documents, inferred at run time or written by a graphql-codegen plugin.

## Commands

Run from the root. Each fans out across the packages; add `-w packages/<name>` to a package's own script to scope it (`npm run test -w packages/graphql-zod-codegen`).

```bash
npm ci
npm run build            # compile each package to its dist/; run it before typecheck
npm run typecheck        # sources; the codegen package reads the runtime's types from its dist/
npm run typecheck:tests  # sources and tests
npm test                 # vitest, all packages; needs no build
npm run coverage         # vitest with v8 coverage
npm run check            # biome lint + format check, whole repo
npm run lint             # biome lint alone
npm run format           # biome, writing its formatting
npm run llms             # write each package's llms.txt from its pages and exports; gitignored
npm run docs:check       # page sizes, links, README pointers, what ships; run llms first
```

Each package's `prepack` runs `build` and `llms`, so a packed `llms.txt` always matches. The plugin's `build` compiles the runtime first, whose types it reads, so either package packs from a clean clone.

## Specifications

All feature requirements and API contracts are in [specifications.md](./specifications.md).
Deferred work is tracked in [TODO.md](./TODO.md).

## Stack

- **Language:** TypeScript 5, strict mode, ESM only; import paths use the `.js` extension
- **Monorepo:** npm workspaces, shared tooling in the root `package.json`
- **Tests:** Vitest
- **Formatting/linting:** Biome, one root config
- **Build:** `tsc` per package
- **graphql-zod peer deps:** `graphql >=16`, `zod >=3`
- **graphql-zod-codegen peer deps:** `@graphql-codegen/plugin-helpers >=7`, `graphql >=16`, and `@vantreeseba/graphql-zod`, which both the plugin and its generated code import
- **No lodash** — inline any string utilities needed

## Layout

| Path | Holds |
| --- | --- |
| `packages/graphql-zod/` | the runtime, and the scalar maps and type reading the plugin shares |
| `packages/graphql-zod-codegen/` | the graphql-codegen plugin |
| `packages/*/src/index.ts` | that package's public API; unit tests sit beside their modules |
| `packages/graphql-zod-codegen/test/` | integration test through `@graphql-codegen/core`, and its fixtures |
| `packages/*/vitest.config.ts` | dedupes and inlines `graphql` so it loads once; the plugin's aliases the runtime to its source |
| `packages/*/_agents/docs/` | pages for agents using that package; they ship with it |
| `.github/workflows/`, `release.config.mjs` | CI, and releases from `main` |

## Key conventions

- Each package's exports go through its `src/index.ts`
- The runtime exports the building blocks the plugin reuses; don't duplicate them in the plugin
- Unknown GraphQL types fall back to `z.any()` and emit `console.warn`
- Nullable fields get `.nullish()`; each list gets `.array()`, with its own `.nullish()`
- Non-null string/ID fields with a name other than `id` get `.min(1)`
- User scalar overrides merge over the default map (user wins)
- User field overrides (runtime) replace generated types wholesale
- Tests live alongside source as `*.test.ts`; integration tests go under `test/integration/`

## Releases

`release.yml` runs semantic-release at the root after Test passes on `main`. One repo-wide version, from the `v*` tags: any release bumps and publishes both packages, sets the plugin's peer on the runtime to that version or later, and commits `CHANGELOG.md`, the lockfile and the package versions.

- Commit types decide it: `feat` is a minor, `fix` and `perf` a patch. A breaking change (`feat!:`, or a `BREAKING CHANGE:` footer) is a minor before 1.0.0 and a major after; 1.0.0 itself is published and tagged by hand. The rest release nothing.
- npm authenticates by OIDC trusted publishing. Each package needs an entry on npm that names `release.yml`; there is no token.
- The job is skipped until the repository variable `RELEASES_ENABLED` is `true`, and semantic-release stops before changing anything without a `v*` tag and both packages on npm. The first version is published and tagged by hand.

## Always

- Run `npm run check`, `npm run build`, `npm run typecheck:tests` and `npm test` before a commit.
- Keep the two scalar maps in `packages/graphql-zod/src/scalars.ts` in step.
- Update the package's `_agents/docs/` with an API or behaviour change, then run `npm run llms` and `npm run docs:check`.
- Keep reference material out of the READMEs, and their links absolute.

## Ask first

- A new dependency, or a public API change.
- Release setup, or a license change.

## Never

- Edit a package's version or `CHANGELOG.md`; releases write those.
- Hand-edit or commit `llms.txt`, `_agents/docs/exports/`, `dist/` or `test/fixtures/__generated__/`.
- Write a package's version in prose.
- Use graphql's `instanceof`-based predicates on schema types in the plugin: they fail when CJS and ESM copies of `graphql` share a process. Use the helpers at the top of its `src/index.ts`.
