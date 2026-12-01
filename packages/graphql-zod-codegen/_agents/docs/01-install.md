# Install and configure

How to add the plugin and its runtime package to a project, load it in graphql-codegen, and set `scalars`.

## Install

The packages are not on npm. Pack both from a clone, then install the tarballs:

```sh
git clone https://github.com/cubicecho/graphql-zod ../graphql-zod
(cd ../graphql-zod && npm ci && npm pack --workspaces)
npm install ../graphql-zod/vantreeseba-graphql-zod-[0-9]*.tgz graphql zod
npm install --save-dev ../graphql-zod/vantreeseba-graphql-zod-codegen-*.tgz @graphql-codegen/cli
```

Install the runtime, `@vantreeseba/graphql-zod`, first: it is a peer dependency of the plugin, and npm can't fetch it. Keep it in `dependencies`, because the generated file imports `numericString` from it when it runs. The plugin belongs in `devDependencies`, and it is ESM only.

## Load the plugin

Load it through a local file. The package name alone doesn't work in `plugins`: graphql-codegen's CLI resolves it with a condition the package's `exports` doesn't have, and fails with `No "exports" main defined`.

```js
// zod-plugin.mjs
export { plugin } from '@vantreeseba/graphql-zod-codegen';
```

```ts
// codegen.ts
import type { CodegenConfig } from '@graphql-codegen/cli';

const config: CodegenConfig = {
  schema: 'schema.graphql',
  documents: 'src/**/*.graphql',
  generates: {
    'src/__generated__/zod-schemas.ts': {
      plugins: ['./zod-plugin.mjs'],
      config: {
        scalars: { DateTime: 'z.string().datetime()' },
      },
    },
  },
};

export default config;
```

The path is relative to the directory the CLI runs in. Then run `npx graphql-codegen --config codegen.ts`. [Generated output](generated-output.md) has what it writes.

## The `scalars` option

It is the only option. `scalars` maps a GraphQL type name to a Zod **code string**, merged over [the runtime's defaults](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod/_agents/docs/type-mapping.md#scalars) (in an install, `node_modules/@vantreeseba/graphql-zod/_agents/docs/type-mapping.md`). The strings can use only `z` and `numericString`, which the file imports.

- An enum name types its variables and input fields: `Role: "z.enum(['ADMIN', 'USER'])"`. Result fields of an enum stay `z.string()`.
- An input object name replaces that type where it is a variable's own type, not where it is nested in another input.
- A string for `String` or `ID` must give a Zod string, because `.min(1, …)` is appended to it for required values.

There is no per-field override. Extend the generated schema instead:

```ts
import { z } from 'zod';

// Import this one from the generated file.
const InviteMutationVariablesSchema = z.object({ email: z.string(), note: z.string().nullish() });

export const inviteVariables = InviteMutationVariablesSchema.extend({ email: z.string().email() });
```
