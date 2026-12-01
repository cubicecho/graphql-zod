# Common mistakes

Mistakes that are easy to make with this package, most of them silent, each with what happens and the fix.

- [Passing a document whose first definition is not the operation](#passing-a-document-whose-first-definition-is-not-the-operation)
- [Treating a blank number field as missing](#treating-a-blank-number-field-as-missing)
- [Expecting `$id` to reject an empty string](#expecting-id-to-reject-an-empty-string)
- [Expecting enums to be checked](#expecting-enums-to-be-checked)
- [Expecting input objects to be checked](#expecting-input-objects-to-be-checked)
- [Leaving out a nullable list](#leaving-out-a-nullable-list)
- [Passing ISO strings for DateTime](#passing-iso-strings-for-datetime)

## Passing a document whose first definition is not the operation

`inferZodSchema` reads `definitions[0]` only. With a fragment first it returns `z.object({})`, which accepts any object, strips every key, and ignores `overrides`. With two operations, the second is ignored. Put the operation first:

```graphql
query GetUser($id: ID!) {
  user(id: $id) { ...UserFields }
}

fragment UserFields on User { id name }
```

## Treating a blank number field as missing

`''` and `'  '` become `0` for `Int`, `Float` and `Decimal`, nullable or not. Turn a blank field into `undefined` before parsing:

```ts
const age = (raw: string) => (raw.trim() === '' ? undefined : raw);
```

## Expecting `$id` to reject an empty string

Required strings get `.min(1)`, except one named exactly `id`. Override it:

```ts
import type { TypedQueryDocumentNode } from 'graphql';
import { parse } from 'graphql';
import { z } from 'zod';
import { inferZodSchema } from '@vantreeseba/graphql-zod';

const document = parse('query GetUser($id: ID!) { user(id: $id) { id } }') as TypedQueryDocumentNode<
  unknown,
  { id: string }
>;

const schema = inferZodSchema(document, { overrides: { id: z.string().min(1) } });
```

## Expecting enums to be checked

An enum variable is `z.any()` with a warning, because the document doesn't list the values. Give the enum a `scalars` entry:

```ts
import type { TypedQueryDocumentNode } from 'graphql';
import { parse } from 'graphql';
import { z } from 'zod';
import { inferZodSchema } from '@vantreeseba/graphql-zod';

const document = parse('query Users($role: Role!) { users(role: $role) { id } }') as TypedQueryDocumentNode<
  unknown,
  { role: 'ADMIN' | 'USER' }
>;

const schema = inferZodSchema(document, { scalars: { Role: z.enum(['ADMIN', 'USER']) } });
```

## Expecting input objects to be checked

A variable such as `$input: CreateUserInput!` is `z.any()` with a warning, because the document alone doesn't say what the input holds. Use [the codegen plugin](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod-codegen/_agents/docs/01-install.md), which does resolve inputs, or give the type a schema:

```ts
import type { TypedQueryDocumentNode } from 'graphql';
import { parse } from 'graphql';
import { z } from 'zod';
import { inferZodSchema } from '@vantreeseba/graphql-zod';

const document = parse(
  'mutation CreateUser($input: CreateUserInput!) { createUser(input: $input) { id } }',
) as TypedQueryDocumentNode<unknown, { input: { name: string } }>;

const schema = inferZodSchema(document, {
  scalars: { CreateUserInput: z.object({ name: z.string().min(1) }) },
});
```

## Leaving out a nullable list

`[String]` and `[String!]` become required arrays, so a missing or `null` list is rejected although GraphQL accepts it. Override the variable:

```ts
import type { TypedQueryDocumentNode } from 'graphql';
import { parse } from 'graphql';
import { z } from 'zod';
import { inferZodSchema } from '@vantreeseba/graphql-zod';

const document = parse(
  'query Posts($tags: [String!]) { posts(tags: $tags) { id } }',
) as TypedQueryDocumentNode<unknown, { tags?: string[] | null }>;

const schema = inferZodSchema(document, { overrides: { tags: z.string().array().nullish() } });
```

## Passing ISO strings for DateTime

`DateTime` and `DateTimeISO` are `z.date()`, which rejects strings, so JSON variables fail. Map the scalar to the form you have: `z.string().datetime()` for strings, `z.coerce.date()` to get a `Date`.

```ts
import type { TypedQueryDocumentNode } from 'graphql';
import { parse } from 'graphql';
import { z } from 'zod';
import { inferZodSchema } from '@vantreeseba/graphql-zod';

const document = parse('query Since($at: DateTime!) { since(at: $at) }') as TypedQueryDocumentNode<
  unknown,
  { at: string }
>;

const schema = inferZodSchema(document, { scalars: { DateTime: z.string().datetime() } });
```
