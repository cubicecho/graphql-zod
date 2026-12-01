# TODO

## Deferred from initial spec

- **Input object types in runtime mode** — currently, non-scalar variables (e.g., `CreateUserInput`) fall back to `z.any()` with a warning, because runtime mode has no schema. The codegen plugin resolves them recursively, except a type that contains itself.

- **Enum support** — currently, enum variables and input fields fall back to `z.any()` with a warning in both modes, and enum result fields to `z.string()`. Future: generate `z.enum([...values])` using the enum definitions from the schema or codegen output.

- **Result/response type schemas in runtime mode** — currently, runtime mode is variables-only. Future: accept the full schema at runtime to also generate Zod schemas for query result shapes.
