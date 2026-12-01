<!-- AI agents: read llms.txt and _agents/docs/ for the full, version-matched API. -->

# @vantreeseba/graphql-zod-codegen

A [graphql-codegen](https://the-guild.dev/graphql/codegen) plugin that writes [Zod](https://zod.dev) schemas for every named operation: one for its variables, with nested input objects resolved, and one for its result.

The generated file imports a helper from the runtime package, [`@vantreeseba/graphql-zod`](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod/README.md), so a project installs both.

## Install

The packages are not on npm, so pack them from a clone beside your project:

```sh
git clone https://github.com/cubicecho/graphql-zod ../graphql-zod
(cd ../graphql-zod && npm ci && npm pack --workspaces)
npm install ../graphql-zod/vantreeseba-graphql-zod-[0-9]*.tgz graphql zod
npm install --save-dev ../graphql-zod/vantreeseba-graphql-zod-codegen-*.tgz @graphql-codegen/cli
```

## Quick start

Create these files in your project. The CLI can't load the plugin by its package name, so a one-line local file passes it on:

```js
// zod-plugin.mjs
export { plugin } from '@vantreeseba/graphql-zod-codegen';
```

```graphql
# schema.graphql
type User { id: ID! name: String! age: Int }
type Query { user(id: ID!): User }
```

```graphql
# src/get-user.graphql
query GetUser($id: ID!) { user(id: $id) { id name age } }
```

```ts
// codegen.ts
import type { CodegenConfig } from '@graphql-codegen/cli';

const config: CodegenConfig = {
  schema: 'schema.graphql',
  documents: 'src/**/*.graphql',
  generates: {
    'src/__generated__/zod-schemas.ts': { plugins: ['./zod-plugin.mjs'] },
  },
};

export default config;
```

```js
// src/quick-start.mjs
import { GetUserQueryResultSchema } from './__generated__/zod-schemas.ts';

console.log(GetUserQueryResultSchema.parse({ user: { id: '1', name: 'Ada', age: '36' } }));
// { user: { id: '1', name: 'Ada', age: 36 } }
```

Then generate the schemas and use one. Node 22.18 or later runs the generated TypeScript as it is:

```sh
npx graphql-codegen --config codegen.ts
node src/quick-start.mjs
```

## Documentation

- [Install and configure](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod-codegen/_agents/docs/01-install.md): setup and the `scalars` option
- [Generated output](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod-codegen/_agents/docs/generated-output.md): names, inputs, results, lists, and what is not resolved
- [Common mistakes](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod-codegen/_agents/docs/common-mistakes.md)

The installed package has these pages too, with an index of every export in its `llms.txt`.

## Roadmap

Planned work is in [TODO.md](https://github.com/cubicecho/graphql-zod/blob/main/TODO.md).

## License

[MIT](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod-codegen/LICENSE)
