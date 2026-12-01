# Type mapping

What each GraphQL type becomes in Zod: scalars, required strings, nullability, lists, and the types that are not resolved.

## Scalars

| GraphQL | Zod |
|---|---|
| `String`, `ID` | `z.string()` |
| `Boolean` | `z.boolean()` |
| `Int` | `numericString(z.number().int().safe())` |
| `Float`, `Decimal` | `numericString(z.number().safe())` |
| `DateTime`, `DateTimeISO` | `z.date()` |
| `JSONObject` | `z.record(z.string(), z.unknown())` |
| `Upload` | `z.any()` |

Names match exactly: a scalar called `Date` or `JSON` is an unknown type. Override an entry, or add one, with the [`scalars` option](infer-zod-schema.md#options).

The table is exported twice: `defaultScalarMap` holds the Zod types, and `defaultScalarCodeMap` the same as code strings, which is the codegen plugin's starting point.

## Numbers

`numericString` turns a string into a number before the given number schema checks it, which suits form inputs. It is exported for your own schemas:

```ts
import { z } from 'zod';
import { numericString } from '@vantreeseba/graphql-zod';

const quantity = numericString(z.number().int().positive());
quantity.parse('42'); // 42
```

A blank string is `0`, not an error.

## Required strings

A non-null `String` or `ID` variable gets `.min(1)` with the message `<Variable Name> is required`, so `userId` gives `User Id is required`. A variable named exactly `id` doesn't. The rule doesn't trim, so `' '` passes.

## Nullability

A nullable type gets `.nullish()`: the value, `null` or nothing. A non-null type gets no wrapper. A variable's default value is not read, so `$first: Int! = 10` is still required.

## Lists

Each list in a type gets its own `.array()`, followed by `.nullish()` unless that list has a `!`. Items get `.nullish()` unless they have a `!`.

| GraphQL | Zod |
|---|---|
| `[String!]!` | required array of strings |
| `[String]!` | required array; `null` items accepted |
| `[String!]` | array of strings, `null` or nothing |
| `[String]` | array, `null` or nothing; `null` items accepted |
| `[[Int!]!]!` | required array of arrays of numbers |

A `String` or `ID` list applies `.min(1)` to its items when they are non-null, whether or not the list is, so `[String!]` accepts `null` and `[]` but not `['']`. The message is the variable's: `Tags is required`.

The plugin follows the same rules, except that it leaves out `.min(1)` for the items of an optional list in an input object: see its [generated output](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod-codegen/_agents/docs/generated-output.md#lists).

## Types that are not resolved

An input object, an enum, or a scalar that is not in the map is `z.any()`, with a `console.warn` line starting `[graphql-zod]`. Nothing throws. Nullability and lists still apply around `z.any()`.

`resolveTypeInfo` and its `VariableInfo` and `ResolvedTypeInfo` types are exported for the plugin. It fills in the object it is given and returns it; `info` must start as `{ name, nullable: true, array: false, typeName: '' }`. In a list, `nullable` is false when there is a `!` at any depth. `lists` and `itemNullable`, which are on the returned `ResolvedTypeInfo`, have each level: `lists` is the lists from the outermost in, and `itemNullable` is the named type's own.
