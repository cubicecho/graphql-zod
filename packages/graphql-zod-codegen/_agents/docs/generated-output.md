# Generated output

What the plugin writes for each operation: names, input objects, results, required strings, lists, and the types it does not resolve.

## Names

Each named query, mutation and subscription gets `{Name}{Type}VariablesSchema` and `{Name}{Type}ResultSchema`. For `query GetUser($id: ID!) { user(id: $id) { id name age } }` (indentation differs in the real file):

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

Anonymous operations are skipped. Both imports are always written, also when nothing in the file uses `numericString`.

## Variables and input objects

Scalars become what the runtime's [type mapping](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod/_agents/docs/type-mapping.md) says, or the [`scalars` entry](01-install.md#the-scalars-option). Input objects become nested `z.object`s.

A non-null `String` or `ID` variable or input field not named exactly `id` gets `.min(1)` with the message `<Field Name> is required`. A nullable type gets `.nullish()`. Default values are not read, so `$first: Int! = 10` is still required.

## Results

Result schemas cover plain fields of object types only, without `.min(1)`. Fragments, inline fragments and `__typename` are left out, an alias is written under the field's own name, and `@include` and `@skip` are not read. Keep those out of operations whose results you validate: see [common mistakes](common-mistakes.md#validating-results-that-use-aliases-fragments-or-include).

## Lists

A list gets one `.array()` at the end, however deep the list is.

| GraphQL | Variable | Input field or result field |
|---|---|---|
| `[String!]!` | required array of strings | required array of strings |
| `[String]!` | required array of strings; `null` items rejected | the same |
| `[String!]` | required array of strings | required array; `null` items accepted |
| `[String]` | required array; `null` items accepted | the same |
| `[[Int!]!]!` | flat array of numbers | the same |

In variables and input fields, `.min(1)` applies to the items of a `String` or `ID` list that counts as non-null: a `!` at any depth for a variable, an outer `!` for an input field. No list is ever optional.

## Types that are not resolved

| Type | Variable or input field | Result field |
|---|---|---|
| Enum | `z.any()`, warns | `z.string()` |
| Unmapped scalar | `z.any()`, warns | `z.any()`, warns |
| Union, interface | | `z.any()`, warns |

Warnings are `console.warn` lines starting `[graphql-zod]`. Nullability and lists still apply around `z.any()`.
