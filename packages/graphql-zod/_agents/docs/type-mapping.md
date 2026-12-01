# Type mapping

What each GraphQL type becomes in Zod, in both modes: scalars, required strings, nullability, lists, and the types that are not resolved.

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

Names match exactly: a scalar called `Date` or `JSON` is an unknown type. Override an entry, or add one, with `scalars`: Zod types in [`inferZodSchema`](infer-zod-schema.md#options), code strings in [the plugin](codegen.md#config).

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

A non-null `String` or `ID` variable gets `.min(1)` with the message `<Variable Name> is required`, so `userId` gives `User Id is required`. A variable named exactly `id` doesn't. The rule doesn't trim, so `' '` passes. In codegen it also covers input object fields, and never result fields.

## Nullability

A nullable type gets `.nullish()`: the value, `null` or nothing. A non-null type gets no wrapper. A variable's default value is not read, so `$first: Int! = 10` is still required.

## Lists

A list gets one `.array()` at the end, however deep the list is.

| GraphQL | Variable, in both modes | Input field or result field, in codegen |
|---|---|---|
| `[String!]!` | required array of strings | required array of strings |
| `[String]!` | required array of strings; `null` items rejected | the same |
| `[String!]` | required array of strings | required array; `null` items accepted |
| `[String]` | required array; `null` items accepted | the same |
| `[[Int!]!]!` | flat array of numbers | the same |

A non-null `String` or `ID` list applies `.min(1)` to its items, except in result fields. No list is ever optional. See [common mistakes](common-mistakes.md#leaving-out-a-nullable-list).

## Types that are not resolved

| Type | Runtime variable | Codegen variable or input field | Codegen result field |
|---|---|---|---|
| Input object | `z.any()`, warns | nested `z.object` | |
| Enum | `z.any()`, warns | `z.any()`, warns | `z.string()` |
| Unmapped scalar | `z.any()`, warns | `z.any()`, warns | `z.any()`, warns |
| Union, interface | | | `z.any()`, warns |

Warnings are `console.warn` lines starting `[graphql-zod]`. Nothing throws. Nullability and lists still apply around `z.any()`.
