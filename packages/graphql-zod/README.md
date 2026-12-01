<!-- AI agents: read llms.txt and _agents/docs/ for the full, version-matched API. -->

# @vantreeseba/graphql-zod

Builds a [Zod](https://zod.dev) schema for the variables of a GraphQL operation, so the rules an operation already states (which variables are required, which are numbers, which may be null) don't have to be written again by hand for a form or an endpoint.

`inferZodSchema(document)` needs only the document, not the GraphQL schema. To resolve nested inputs, or to validate results, generate the schemas at build time with [`@vantreeseba/graphql-zod-codegen`](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod-codegen/README.md).

## Install

The package is not on npm, so pack it from a clone beside your project:

```sh
git clone https://github.com/cubicecho/graphql-zod ../graphql-zod
(cd ../graphql-zod && npm ci && npm pack -w packages/graphql-zod)
npm install ../graphql-zod/vantreeseba-graphql-zod-[0-9]*.tgz graphql zod
```

It is ESM only. `graphql` (16 or later) and `zod` (3 or later) are peer dependencies.

## Quick start

Save this as `quick-start.mjs` and run `node quick-start.mjs`.

```js
import { inferZodSchema } from '@vantreeseba/graphql-zod';
import { parse } from 'graphql';

const document = parse(`
  mutation UpdateUser($id: ID!, $name: String!, $age: Int) {
    updateUser(id: $id, name: $name, age: $age) { id }
  }
`);

const schema = inferZodSchema(document);

// Numeric strings, such as form values, become numbers.
console.log(schema.parse({ id: '1', name: 'Ada', age: '36' }));
// { id: '1', name: 'Ada', age: 36 }

console.log(schema.safeParse({ id: '1', name: '' }).error.issues[0].message);
// Name is required
```

In TypeScript the document needs a cast, which [Validate variables at run time](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod/_agents/docs/infer-zod-schema.md#documents) shows.

## Documentation

- [Install and a first schema](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod/_agents/docs/01-install.md)
- [Validate variables at run time](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod/_agents/docs/infer-zod-schema.md): `scalars` and `overrides`
- [Type mapping](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod/_agents/docs/type-mapping.md): scalars, required strings, nullability, lists
- [Common mistakes](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod/_agents/docs/common-mistakes.md)

The installed package has these pages too, with an index of every export in its `llms.txt`.

## Roadmap

Planned work is in [TODO.md](https://github.com/cubicecho/graphql-zod/blob/main/TODO.md).

## License

[MIT](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod/LICENSE)
