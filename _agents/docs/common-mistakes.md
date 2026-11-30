# Common mistakes

Mistakes that are easy to make with this package, most of them silent, each with what happens and the fix.

- [Passing a document whose first definition is not the operation](#passing-a-document-whose-first-definition-is-not-the-operation)
- [Treating a blank number field as missing](#treating-a-blank-number-field-as-missing)
- [Expecting `$id` to reject an empty string](#expecting-id-to-reject-an-empty-string)
- [Expecting enums to be checked](#expecting-enums-to-be-checked)
- [Expecting the runtime mode to check input objects](#expecting-the-runtime-mode-to-check-input-objects)
- [Leaving out a nullable list](#leaving-out-a-nullable-list)
- [Passing ISO strings for DateTime](#passing-iso-strings-for-datetime)
- [Putting the package name in codegen plugins](#putting-the-package-name-in-codegen-plugins)
- [Validating results that use aliases or fragments](#validating-results-that-use-aliases-or-fragments)
- [Using a self-referencing input in codegen](#using-a-self-referencing-input-in-codegen)
- [Leaving an operation anonymous in codegen](#leaving-an-operation-anonymous-in-codegen)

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

Required strings get `.min(1)`, except one named exactly `id`. At run time, override it:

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

An enum variable is `z.any()` in both modes, and an enum result field is `z.string()`. Give the enum a `scalars` entry, a Zod type at run time or a code string in codegen. That covers variables and input fields, not results.

## Expecting the runtime mode to check input objects

A variable such as `$input: CreateUserInput!` is `z.any()` with a warning, because the document alone doesn't say what the input holds. Use [the plugin](codegen.md), which does resolve inputs, or give the type a schema:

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

`[String]` and `[String!]` become required arrays, so a missing or `null` list is rejected although GraphQL accepts it. This also rejects a `null` list in a codegen result. At run time, override the variable; in codegen, extend the generated schema.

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

`DateTime` and `DateTimeISO` are `z.date()`, which rejects strings, so JSON variables and responses fail. Map the scalar to the form you have: `z.string().datetime()` for strings, `z.coerce.date()` to get a `Date`. In codegen, write it as a string.

## Putting the package name in codegen plugins

`plugins: ['@vantreeseba/graphql-zod']` fails with `No "exports" main defined`. Load it through a local file, as in [setup](codegen.md#setup).

## Validating results that use aliases or fragments

The result schema uses field names, not aliases, and skips fragments. Fragment fields are stripped from what `parse` returns. An aliased nullable field is stripped too, and an aliased non-null field makes a correct response fail. Select the fields directly, without an alias, in operations whose results you validate.

## Using a self-referencing input in codegen

An input type that contains itself, directly or through another input, fails with `Maximum call stack size exceeded`. When it is the variable's own type, map it in `scalars` (`UserFilter: 'z.any()'`); nested in another input, map the outer one.

## Leaving an operation anonymous in codegen

`query { users { id } }` gets no schemas and no warning. Name the operation.
