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

A list gets one `.array()` at the end, however deep the list is. A `!` at any depth makes the items non-null.

| GraphQL | Zod |
|---|---|
| `[String!]!` | required array of strings |
| `[String]!` | required array of strings; `null` items rejected |
| `[String!]` | required array of strings |
| `[String]` | required array; `null` items accepted |
| `[[Int!]!]!` | flat array of numbers |

A `String` or `ID` list with a `!` applies `.min(1)` to its items. No list is ever optional. See [common mistakes](common-mistakes.md#leaving-out-a-nullable-list).

The plugin follows the same rules for an operation's own variables. Input object fields and results differ: see its [generated output](https://github.com/cubicecho/graphql-zod/blob/main/packages/graphql-zod-codegen/_agents/docs/generated-output.md#lists).

## Types that are not resolved

An input object, an enum, or a scalar that is not in the map is `z.any()`, with a `console.warn` line starting `[graphql-zod]`. Nothing throws. Nullability and lists still apply around `z.any()`.

`resolveTypeInfo` and its `VariableInfo` type are exported for the plugin. It fills in the object it is given and returns it; `info` must start as `{ name, nullable: true, array: false, typeName: '' }`.
