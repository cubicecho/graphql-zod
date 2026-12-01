# Validate variables at run time

How to call `inferZodSchema`: which documents it takes, what its options do, and how the result is typed.

## Documents

Pass a query, mutation or subscription document. The schema comes from the variable definitions of the **first definition** in it; everything after that is ignored. An operation without variables gives `z.object({})`.

The parameter type is graphql's `TypedQueryDocumentNode`. Neither graphql-codegen's `TypedDocumentNode` nor a plain `DocumentNode` is assignable to it, so cast:

```ts
import type { TypedQueryDocumentNode } from 'graphql';
import { parse } from 'graphql';
import { inferZodSchema } from '@vantreeseba/graphql-zod';

type Data = { updateUser: { id: string } | null };
type Variables = { id: string; name: string };

const document = parse(`
  mutation UpdateUser($id: ID!, $name: String!) {
    updateUser(id: $id, name: $name) { id }
  }
`) as TypedQueryDocumentNode<Data, Variables>;

const schema = inferZodSchema(document);
```

For a document from graphql-codegen's `typed-document-node`, the same cast with the generated types: `GetUserDocument as TypedQueryDocumentNode<GetUserQuery, GetUserQueryVariables>`.

Codegen's `documentMode: 'string'` gives strings, which have no `definitions` to read.

## The result

It returns `z.ZodObject<ZodRawShape>`: the variable types type the `overrides` keys, not the parsed value. Cast what you parsed:

```ts
import type { TypedQueryDocumentNode } from 'graphql';
import { inferZodSchema } from '@vantreeseba/graphql-zod';

export function parseVariables<TData, TVariables>(
  document: TypedQueryDocumentNode<TData, TVariables>,
  input: unknown,
): TVariables {
  return inferZodSchema(document).parse(input) as TVariables;
}
```

It is a plain Zod object, so keys that aren't variables are stripped, and `.strict()`, `.extend()` and `.partial()` work on it.

## Options

`scalars` maps a GraphQL type name to a Zod type, merged over the defaults. It takes any named type, so it is also how an enum or an input object gets a schema. `overrides` replaces the whole schema of one variable, by variable name.

```ts
import type { TypedQueryDocumentNode } from 'graphql';
import { parse } from 'graphql';
import { z } from 'zod';
import { inferZodSchema } from '@vantreeseba/graphql-zod';

type Variables = { email: string; role: 'ADMIN' | 'USER'; at: string };

const document = parse(`
  mutation Invite($email: String!, $role: Role!, $at: DateTime!) {
    invite(email: $email, role: $role, at: $at)
  }
`) as TypedQueryDocumentNode<unknown, Variables>;

const schema = inferZodSchema(document, {
  scalars: {
    Role: z.enum(['ADMIN', 'USER']),
    DateTime: z.string().datetime(),
  },
  overrides: {
    email: z.string().email(),
  },
});
```

A `scalars` entry still gets the variable's nullability, list and `.min(1)` rules. An `overrides` entry is used exactly as written, so add `.nullish()`, `.array()` or `.min(1)` yourself.

Overriding a variable of an unknown type still logs the unknown-type warning. A `scalars` entry for that type doesn't.
