<!-- AI agents: each package under packages/ has its own _agents/docs/ and ships an llms.txt; AGENTS.md is for work in this repo. -->

# graphql-zod

Builds [Zod](https://zod.dev) schemas from GraphQL operations, so the rules an operation already states (which variables are required, which are numbers, which may be null) don't have to be written again by hand.

## Packages

| Package | What it does |
|---|---|
| [`@vantreeseba/graphql-zod`](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod/README.md) | At run time: `inferZodSchema(document)` gives a schema for an operation's variables. It needs only the document, not the GraphQL schema. |
| [`@vantreeseba/graphql-zod-codegen`](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod-codegen/README.md) | At build time: a [graphql-codegen](https://the-guild.dev/graphql/codegen) plugin that writes a variables schema and a result schema for every named operation. Its output needs the package above when it runs. |

Each README has the install steps and a quick start.

## Documentation

- [Runtime pages](https://github.com/cubicecho/graphql-zod/tree/main/packages/graphql-zod/_agents/docs), one per task
- [Codegen pages](https://github.com/cubicecho/graphql-zod/tree/main/packages/graphql-zod-codegen/_agents/docs)

## Development

An npm-workspaces monorepo. Build first: the codegen package type-checks against the runtime's `dist/`.

```sh
npm ci
npm run build
npm test
npm run check
```

[AGENTS.md](https://github.com/cubicecho/graphql-zod/blob/main/AGENTS.md) has every command, and [TODO.md](https://github.com/cubicecho/graphql-zod/blob/main/TODO.md) the planned work.

## License

[MIT](https://github.com/cubicecho/graphql-zod/blob/main/LICENSE)
