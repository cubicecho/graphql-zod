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

Scalars become what the runtime's [type mapping](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod/_agents/docs/type-mapping.md) says, or the [`scalars` entry](01-install.md#the-scalars-option).

Each input object type the operations use gets one `z.object`, `{Type}ObjectSchema`, above the operations. It is not exported: reach it through a variables schema, such as `CreateUserMutationVariablesSchema.shape.input`.

A type that contains itself, directly or through another input, gets the fields that close the cycle as `z.lazy`, and a TypeScript type to go with it. For `input Filter { name: String and: [Filter!] }`:

```ts
import { z } from 'zod';

const FilterObjectBaseSchema = z.object({
  name: z.string().nullish(),
});
type FilterObjectOutput = z.infer<typeof FilterObjectBaseSchema> & {
  and?: Array<FilterObjectOutput> | null | undefined;
};
const FilterObjectSchema = FilterObjectBaseSchema.extend({
  and: z.lazy((): z.ZodType<FilterObjectOutput> => FilterObjectSchema as any).array().nullish(),
});
```

`z.infer` is exact at any depth. Such a file is TypeScript only, so `generates` must name a `.ts` file.

A non-null `String` or `ID` variable or input field not named exactly `id` gets `.min(1)` with the message `<Field Name> is required`. A nullable type gets `.nullish()`. Default values are not read, so `$first: Int! = 10` is still required.

## Results

Result schemas cover fields of object types, without `.min(1)`, under the key each has in the response: its alias, or its name.

A field with `@include` or `@skip` gets `.optional()`, whatever the directive's argument is. A key selected more than once is merged, as GraphQL does: the selection sets combine, and the key is required when any of the selections is unconditional. Where an object is selected more than once, the subfields of a conditional selection are optional.

Fragment spreads and inline fragments are expanded in place, including fragments in other files under `documents` and, with the `near-operation-file` preset, those it passes as `externalFragments`, and fields of one with `@include`, `@skip` or `@defer` are optional. A fragment on an interface or union the object belongs to applies to it, and one on another object type is left out. A fragment no document defines is left out with a warning, so its fields are stripped from what `parse` returns.

`__typename` is left out.

## Lists

Each list in a type gets its own `.array()`, followed by `.nullish()` unless that list has a `!`. Items get `.nullish()` unless they have a `!`. The same holds in variables, input fields and results.

| GraphQL | Zod |
|---|---|
| `[String!]!` | required array of strings |
| `[String]!` | required array; `null` items accepted |
| `[String!]` | array of strings, `null` or nothing |
| `[String]` | array, `null` or nothing; `null` items accepted |
| `[[Int!]!]!` | required array of arrays of numbers |

In variables and input fields, `.min(1)` applies to the non-null items of a `String` or `ID` list. In an input field the list must be non-null too: items of an optional list are not checked, so `tags: [String!]` accepts `['']` as an input field and not as a variable.

## Types that are not resolved

| Type | Variable or input field | Result field |
|---|---|---|
| Enum | `z.any()`, warns | `z.string()` |
| Unmapped scalar | `z.any()`, warns | `z.any()`, warns |
| Union, interface | | `z.any()`, warns |

Warnings are `console.warn` lines starting `[graphql-zod]`. Nullability and lists still apply around `z.any()`.
