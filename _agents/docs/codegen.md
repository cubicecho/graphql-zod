# Generate schemas with graphql-codegen

How to run the plugin, what it writes for each operation, and what its `scalars` config takes.

## Setup

Load the plugin through a local file. The package name alone doesn't work in `plugins`: graphql-codegen's CLI resolves it with a condition the package's `exports` doesn't have, and fails with `No "exports" main defined`.

```js
// zod-plugin.mjs
export { plugin } from '@vantreeseba/graphql-zod';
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

The path is relative to the directory the CLI runs in.

## Output

Each named operation gets `{Name}{Type}VariablesSchema` and `{Name}{Type}ResultSchema`. For `query GetUser($id: ID!) { user(id: $id) { id name age } }`:

```ts
import { z } from 'zod';
import { numericString } from '@vantreeseba/graphql-zod';

export const GetUserQueryVariablesSchema = z.object({
  id: z.string(),
});

export const GetUserQueryResultSchema = z.object({
  user: z.object({
    id: z.string(),
    name: z.string(),
    age: numericString(z.number().int().safe()).nullish(),
  }).nullish(),
});
```

(Indentation differs in the real file.) Anonymous operations are skipped. Input objects become nested `z.object`s.

Result schemas cover plain fields of object types only. Fragments, inline fragments and `__typename` are left out, and an alias is written under the field's own name. Keep those out of operations whose results you validate: see [common mistakes](common-mistakes.md#validating-results-that-use-aliases-or-fragments).

## Config

`scalars` maps a GraphQL type name to a Zod **code string**, merged over the defaults. The strings can use only `z` and `numericString`, which the file imports.

- An enum name types its variables and input fields: `Role: "z.enum(['ADMIN', 'USER'])"`. Result fields of an enum stay `z.string()`.
- An input object name replaces that type where it is a variable's own type, not where it is nested in another input.
- A string for `String` or `ID` must give a Zod string, because `.min(1, …)` is appended to it for required values.

There is no per-field override. Extend the generated schema instead:

```ts
import { z } from 'zod';

const InviteMutationVariablesSchema = z.object({ email: z.string(), note: z.string().nullish() });

export const inviteVariables = InviteMutationVariablesSchema.extend({ email: z.string().email() });
```
