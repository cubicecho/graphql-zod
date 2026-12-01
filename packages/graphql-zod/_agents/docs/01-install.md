# Install and a first schema

How to add the runtime package to a project, when to use the codegen plugin instead, and the smallest working example.

The package is not on npm. Pack it from a clone, then install the tarball with its peers:

```sh
git clone https://github.com/cubicecho/graphql-zod ../graphql-zod
(cd ../graphql-zod && npm ci && npm pack -w packages/graphql-zod)
npm install ../graphql-zod/vantreeseba-graphql-zod-[0-9]*.tgz graphql zod
```

It is ESM only; on Node 20.19, 22.12 or later, `require` loads it too. `graphql` and `zod` are peer dependencies.

## Runtime or codegen

| You have | Use | You get |
|---|---|---|
| A parsed document and no schema at run time | `inferZodSchema`, from this package | A schema for the operation's variables. Input objects and enums are not resolved. |
| graphql-codegen and the schema at build time | `plugin`, from [`@vantreeseba/graphql-zod-codegen`](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod-codegen/_agents/docs/01-install.md) | A variables schema, with nested input objects resolved, and a result schema, for every named operation |

Generated files import `numericString` from this package when they run, so a project that uses the plugin keeps this package in `dependencies`. Neither mode resolves enums by itself.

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

In TypeScript the document needs a cast first: see [Documents](infer-zod-schema.md#documents). [Type mapping](type-mapping.md) has what each GraphQL type becomes.
