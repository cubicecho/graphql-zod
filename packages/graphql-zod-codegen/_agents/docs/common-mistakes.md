# Common mistakes

Mistakes that are easy to make with the plugin and the schemas it writes, many of them silent, each with what happens and the fix.

- [Putting the package name in `plugins`](#putting-the-package-name-in-plugins)
- [Installing the runtime as a dev dependency](#installing-the-runtime-as-a-dev-dependency)
- [Validating results that use aliases, fragments or `@include`](#validating-results-that-use-aliases-fragments-or-include)
- [Expecting enums to be checked](#expecting-enums-to-be-checked)
- [Leaving out a nullable list](#leaving-out-a-nullable-list)
- [Passing ISO strings for DateTime](#passing-iso-strings-for-datetime)
- [Passing Zod types in `scalars`](#passing-zod-types-in-scalars)
- [Using a self-referencing input](#using-a-self-referencing-input)
- [Leaving an operation anonymous](#leaving-an-operation-anonymous)
- [Trusting blank numbers and empty ids](#trusting-blank-numbers-and-empty-ids)

## Putting the package name in `plugins`

`plugins: ['@vantreeseba/graphql-zod-codegen']` fails with `No "exports" main defined`. Load it through a local file:

```js
// zod-plugin.mjs, listed as plugins: ['./zod-plugin.mjs']
export { plugin } from '@vantreeseba/graphql-zod-codegen';
```

## Installing the runtime as a dev dependency

The generated file starts with `import { numericString } from '@vantreeseba/graphql-zod'`, even when nothing uses it, so an install without dev dependencies can't load it. Put `@vantreeseba/graphql-zod` and `zod` in `dependencies`. Only `@vantreeseba/graphql-zod-codegen` is a dev dependency. The plugin comes from the codegen package; the runtime package doesn't export it.

## Validating results that use aliases, fragments or `@include`

The result schema uses field names, not aliases, and skips fragments. Fragment fields are stripped from what `parse` returns. An aliased nullable field is stripped too, and an aliased non-null field makes a correct response fail. So does a non-null field that `@include` or `@skip` left out. Select the fields directly, in operations whose results you validate.

## Expecting enums to be checked

An enum variable or input field is `z.any()` with a warning, and an enum result field is `z.string()`. Give the enum a `scalars` entry, `Role: "z.enum(['ADMIN', 'USER'])"`. That covers variables and input fields, not results.

## Leaving out a nullable list

`[String]` and `[String!]` become required arrays, so a missing or `null` list is rejected although GraphQL accepts it, in variables and in results. Extend the generated schema:

```ts
import { z } from 'zod';

// Import this one from the generated file.
const PostsQueryVariablesSchema = z.object({ tags: z.string().array() });

export const postsVariables = PostsQueryVariablesSchema.extend({
  tags: z.string().array().nullish(),
});
```

## Passing ISO strings for DateTime

`DateTime` and `DateTimeISO` are `z.date()`, which rejects strings, so JSON variables and responses fail. Map the scalar to the form you have: `DateTime: 'z.string().datetime()'` for strings, `DateTime: 'z.coerce.date()'` to get a `Date`.

## Passing Zod types in `scalars`

The plugin's `scalars` takes code strings, unlike `inferZodSchema`'s, which takes Zod types. A Zod type is written as `[object Object]`, and the generated file doesn't parse. Write `DateTime: 'z.string()'`, not `DateTime: z.string()`.

## Using a self-referencing input

An input type that contains itself, directly or through another input, fails with `Maximum call stack size exceeded`. When it is the variable's own type, map it in `scalars` (`UserFilter: 'z.any()'`); nested in another input, map the outer one.

## Leaving an operation anonymous

`query { users { id } }` gets no schemas and no warning. Name the operation.

## Trusting blank numbers and empty ids

In generated schemas `''` and `'  '` become `0` for `Int`, `Float` and `Decimal`, in variables and results. A required `$id: ID!`, or an input field named `id`, accepts `''`. Turn blank form fields into `undefined` before parsing, and extend the schema when an id must not be empty.
