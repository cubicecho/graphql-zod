# AGENTS.md

`@vantreeseba/graphql-zod` — auto Zod validation schema builder from GraphQL typed documents.

## Commands

```bash
npm install
mkdir -p test/fixtures/__generated__  # once per clone; the integration test writes there
npm test             # run vitest
npm run build        # compile to dist/ (tsc, so it also typechecks src)
npm run check        # biome lint + format check
npm run lint         # biome lint alone; what CI runs
npm run format       # biome, writing its formatting
npm run llms         # write llms.txt from _agents/docs/ and the exports; gitignored
npm run docs:check   # page sizes, links, the README pointer, what ships; run llms first
```

`prepack` runs `build` and `llms`, so a packed `llms.txt` always matches.

## Specifications

All feature requirements and API contracts are in [specifications.md](./specifications.md).
Deferred work is tracked in [TODO.md](./TODO.md).

## Stack

- **Language:** TypeScript 5, strict mode, ESM only; import paths use the `.js` extension
- **Tests:** Vitest
- **Formatting/linting:** Biome
- **Build:** `tsc`, outputs to `dist/`
- **Peer deps:** `graphql >=16`, `zod >=3`
- **No lodash** — inline any string utilities needed

## Layout

| Path | Holds |
| --- | --- |
| `src/index.ts` | public API entry point |
| `src/inferZodSchema.ts` | runtime mode |
| `src/codegen/` | the graphql-codegen plugin |
| `src/scalars.ts` | default scalar maps: Zod instances, and code strings for codegen |
| `src/typeResolver.ts` | reading a variable's type node; shared by both modes |
| `src/helpers.ts` | utility helpers |
| `test/` | integration test through `@graphql-codegen/core`, and its fixtures |
| `_agents/docs/` | pages for agents using the package; they ship with it |
| `.github/workflows/` | CI; nothing publishes |

## Key conventions

- All exports go through `src/index.ts`
- Unknown GraphQL types fall back to `z.any()` and emit `console.warn`
- Nullable fields get `.nullish()`; list fields get `.array()`
- Non-null string/ID fields with a name other than `id` get `.min(1)`
- User scalar overrides merge over the default map (user wins)
- User field overrides replace generated types wholesale
- Tests live alongside source as `*.test.ts` files

## Always

- Run `npm run check`, `npm test` and `npm run build` before a commit.
- Keep the two scalar maps in `src/scalars.ts` in step.
- Update `_agents/docs/` with an API or behaviour change, then run `npm run llms` and `npm run docs:check`.
- Keep reference material out of the README, and its links absolute.

## Ask first

- A new dependency, or a public API change.
- Release setup, or a license.

## Never

- Hand-edit or commit `llms.txt`, `_agents/docs/exports/`, `dist/` or `test/fixtures/__generated__/`.
- Write the package's version in prose.
- Use graphql's `instanceof`-based predicates on schema types in `src/codegen/`: they fail when CJS and ESM copies of `graphql` share a process. Use the helpers at the top of `plugin.ts`.
