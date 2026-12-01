# Install and a first schema

How to add the package to a project, which of its two modes to use, and the smallest working example of the runtime mode.

The package is not on npm. Pack it from a clone, then install the tarball with its peers:

```sh
git clone https://github.com/cubicecho/graphql-zod
(cd graphql-zod && npm ci && npm pack)
```

```sh
npm install ./path/to/graphql-zod/vantreeseba-graphql-zod-*.tgz graphql zod
```

Import it as `@vantreeseba/graphql-zod`. The package is ESM only. `graphql` and `zod` are peer dependencies.

Keep it in `dependencies` in both modes. A file the codegen plugin writes imports `numericString` from this package when it runs.

## Pick a mode

| You have | Use | You get |
|---|---|---|
| A parsed document and no schema at run time | [`inferZodSchema`](infer-zod-schema.md) | A schema for the operation's variables. Input objects and enums are not resolved. |
| graphql-codegen and the schema at build time | [`plugin`](codegen.md) | A variables schema, with nested input objects resolved, and a result schema, for every named operation |

Neither mode resolves enums by itself. [Type mapping](type-mapping.md) covers what each GraphQL type becomes in both.

## First schema

```js
import { inferZodSchema } from '@vantreeseba/graphql-zod';
import { parse } from 'graphql';

const document = parse(`
  mutation UpdateUser($id: ID!, $name: String!, $age: Int) {
    updateUser(id: $id, name: $name, age: $age) { id }
  }
`);

const schema = inferZodSchema(document);

console.log(schema.parse({ id: '1', name: 'Ada', age: '36' }));
// { id: '1', name: 'Ada', age: 36 }

console.log(schema.safeParse({ id: '1', name: '' }).error?.issues[0].message);
// Name is required
```

In TypeScript the document needs a cast first: see [Documents](infer-zod-schema.md#documents).
