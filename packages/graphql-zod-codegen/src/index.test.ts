import type { Types } from '@graphql-codegen/plugin-helpers';
import { type FragmentDefinitionNode, buildSchema, parse } from 'graphql';
import { describe, expect, it, vi } from 'vitest';
import { evaluate } from '../test/evaluate.js';
import { plugin } from './index.js';

// ---------------------------------------------------------------------------
// Test schema
// ---------------------------------------------------------------------------
const TEST_SCHEMA_SDL = `
  scalar DateTime
  scalar JSONObject
  scalar Upload
  scalar Decimal

  enum UserRole {
    ADMIN
    USER
    GUEST
  }

  union SearchResult = User | Post

  type Query {
    user(id: ID!): User
    users(active: Boolean): [User!]!
    post(id: ID!, includeDeleted: Boolean): Post
    search(term: String!): [SearchResult!]!
    usersByMeta(filter: JSONObject!): [User!]!
  }

  type Mutation {
    createUser(input: CreateUserInput!): User!
    updateUser(id: ID!, name: String, age: Int): User
    deleteUser(id: ID!): Boolean!
    uploadAvatar(userId: ID!, file: Upload!): User
    updateUserProfile(id: ID!, profile: UpdateProfileInput): User
    createUsers(inputs: [CreateUserInput!]!): [User!]!
    updateUserFull(input: UpdateUserInput!): User
  }

  type Subscription {
    userUpdated(id: ID!): User
  }

  interface Node {
    id: ID!
  }

  type User implements Node {
    id: ID!
    name: String!
    email: String!
    age: Int
    active: Boolean!
    createdAt: DateTime
    metadata: JSONObject
    posts: [Post!]!
    address: Address
    role: UserRole!
    lists: Lists
  }

  type Lists {
    nullableItems: [String]!
    nullableList: [String!]
    allNullable: [String]
    grid: [[Int!]!]!
    posts: [Post!]
  }

  type Post implements Node {
    id: ID!
    title: String!
    body: String
    author: User!
    tags: [String!]!
  }

  type Address {
    street: String!
    city: String!
    country: String!
    zip: String
  }

  input CreateUserInput {
    name: String!
    email: String!
    age: Int
    address: AddressInput
  }

  input UpdateProfileInput {
    bio: String
    website: String!
    address: AddressInput
  }

  input AddressInput {
    street: String!
    city: String!
    country: String!
  }

  input UpdateUserInput {
    id: ID!
    name: String
  }

  input ListsInput {
    requiredItems: [String!]!
    nullableItems: [String]!
    nullableList: [String!]
    allNullable: [String]
    grid: [[Int!]!]
    addresses: [AddressInput!]
  }
`;

const schema = buildSchema(TEST_SCHEMA_SDL);

function makeDoc(sdl: string): Types.DocumentFile {
  return { document: parse(sdl), location: 'test.graphql' };
}

type SyncPluginOutput = string | { content: string; prepend?: string[]; append?: string[] };

function runPlugin(sdl: string, config: Record<string, unknown> = {}): string {
  const result = plugin(schema, [makeDoc(sdl)], config) as SyncPluginOutput;
  if (typeof result === 'string') return result;
  const parts = [...(result.prepend ?? []), result.content, ...(result.append ?? [])];
  return parts.join('\n');
}

// ---------------------------------------------------------------------------
// Plugin output structure
// ---------------------------------------------------------------------------
describe('plugin — output structure', () => {
  it('includes zod import in prepend', () => {
    const result = plugin(schema, [], {}) as SyncPluginOutput;
    expect(typeof result).toBe('object');
    const obj = result as { prepend?: string[] };
    expect(obj.prepend).toContain("import { z } from 'zod';");
  });

  it('includes numericString import in prepend', () => {
    const result = plugin(schema, [], {}) as SyncPluginOutput;
    const obj = result as { prepend?: string[] };
    expect(obj.prepend?.join('\n')).toContain('numericString');
  });

  it('skips anonymous operations', () => {
    const output = runPlugin('query { users { id } }');
    expect(output).not.toContain('Schema =');
  });
});

// ---------------------------------------------------------------------------
// Variables schemas — queries
// ---------------------------------------------------------------------------
describe('plugin — query variables', () => {
  it('generates a variables schema for a query', () => {
    const output = runPlugin('query GetUser($id: ID!) { user(id: $id) { id name } }');
    expect(output).toContain('GetUserQueryVariablesSchema');
    expect(output).toContain('z.string()');
  });

  it('non-null String variable gets min(1)', () => {
    const output = runPlugin('query Search($term: String!) { users { id } }');
    expect(output).toContain('SearchQueryVariablesSchema');
    expect(output).toContain('.min(1');
  });

  it('nullable variable gets .nullish()', () => {
    const output = runPlugin('query ListUsers($active: Boolean) { users { id } }');
    expect(output).toContain('nullish()');
  });

  it('array variable gets .array()', () => {
    const output = runPlugin('query Bulk($ids: [ID!]!) { users { id } }');
    expect(output).toContain('.array()');
  });

  it('Int variable uses numericString', () => {
    const output = runPlugin(
      'mutation UpdateAge($id: ID!, $age: Int) { updateUser(id: $id, age: $age) { id } }',
    );
    expect(output).toContain('numericString(z.number().int().safe())');
  });

  it('Float variable uses numericString', () => {
    const output = runPlugin('query Q($price: Float!) { users { id } }');
    expect(output).toContain('numericString(z.number().safe())');
  });

  it('Boolean variable maps to z.boolean()', () => {
    const output = runPlugin('query ListUsers($active: Boolean) { users { id } }');
    expect(output).toContain('z.boolean()');
  });

  it('DateTime variable maps to z.date()', () => {
    const output = runPlugin('query Q($at: DateTime!) { users { id } }');
    expect(output).toContain('z.date()');
  });

  it('Decimal variable uses numericString', () => {
    const output = runPlugin('query Q($price: Decimal!) { users { id } }');
    expect(output).toContain('numericString(z.number().safe())');
  });

  it('no variables produces z.object({})', () => {
    const output = runPlugin('query GetAllUsers { users { id } }');
    expect(output).toContain('z.object({})');
  });
});

// ---------------------------------------------------------------------------
// Variables schemas — mutations
// ---------------------------------------------------------------------------
describe('plugin — mutation variables', () => {
  it('generates a variables schema for a mutation', () => {
    const output = runPlugin(
      'mutation CreateUser($input: CreateUserInput!) { createUser(input: $input) { id } }',
    );
    expect(output).toContain('CreateUserMutationVariablesSchema');
  });

  it('truly unknown input type falls back to z.any() with a warning', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const output = runPlugin(
      'mutation DeleteUser($id: ID!, $reason: UnknownReasonInput!) { deleteUser(id: $id) }',
    );
    expect(output).toContain('z.any()');
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('UnknownReasonInput'));
    warnSpy.mockRestore();
  });

  it('non-null String variable gets min(1)', () => {
    const output = runPlugin(
      'mutation DeleteUser($id: ID!, $reason: String!) { deleteUser(id: $id) }',
    );
    expect(output).toContain("min(1, { message: 'Reason is required' })");
  });

  it('generates both variables and result schemas', () => {
    const output = runPlugin('mutation DeleteUser($id: ID!) { deleteUser(id: $id) }');
    expect(output).toContain('DeleteUserMutationVariablesSchema');
    expect(output).toContain('DeleteUserMutationResultSchema');
  });
});

// ---------------------------------------------------------------------------
// Variables schemas — subscriptions
// ---------------------------------------------------------------------------
describe('plugin — subscription variables', () => {
  it('generates schemas for subscription operations', () => {
    const output = runPlugin(
      'subscription OnUserUpdated($id: ID!) { userUpdated(id: $id) { id name } }',
    );
    expect(output).toContain('OnUserUpdatedSubscriptionVariablesSchema');
    expect(output).toContain('OnUserUpdatedSubscriptionResultSchema');
  });
});

// ---------------------------------------------------------------------------
// Result schemas — scalar fields
// ---------------------------------------------------------------------------
describe('plugin — result schemas (scalars)', () => {
  it('maps String result field', () => {
    const output = runPlugin('query GetUser($id: ID!) { user(id: $id) { name } }');
    expect(output).toContain('GetUserQueryResultSchema');
    expect(output).toContain('z.string()');
  });

  it('maps Int result field', () => {
    const output = runPlugin('query GetUser($id: ID!) { user(id: $id) { age } }');
    expect(output).toContain('numericString(z.number().int().safe())');
  });

  it('maps Boolean result field', () => {
    const output = runPlugin('query GetUser($id: ID!) { user(id: $id) { active } }');
    expect(output).toContain('z.boolean()');
  });

  it('maps DateTime result field', () => {
    const output = runPlugin('query GetUser($id: ID!) { user(id: $id) { createdAt } }');
    expect(output).toContain('z.date()');
  });

  it('nullable result field gets .nullish()', () => {
    const output = runPlugin('query GetUser($id: ID!) { user(id: $id) { age } }');
    // age is Int (nullable), user itself is User (nullable)
    expect(output).toContain('.nullish()');
  });

  it('non-null result field has no nullish', () => {
    const output = runPlugin('query GetUser($id: ID!) { user(id: $id) { name active } }');
    // name and active are non-null — their lines should not have .nullish()
    expect(output).toContain('name: z.string()');
    expect(output).toContain('active: z.boolean()');
  });
});

// ---------------------------------------------------------------------------
// Result schemas — nested object types
// ---------------------------------------------------------------------------
describe('plugin — result schemas (nested objects)', () => {
  it('generates a nested z.object for a nested type', () => {
    const output = runPlugin(
      'query GetUser($id: ID!) { user(id: $id) { address { street city country zip } } }',
    );
    expect(output).toContain('address: z.object(');
    expect(output).toContain('street: z.string()');
    expect(output).toContain('city: z.string()');
    expect(output).toContain('zip: z.string().nullish()');
  });

  it('generates a deeply nested schema (post.author.name)', () => {
    const output = runPlugin(
      'query GetPost($id: ID!) { post(id: $id) { title author { name email } } }',
    );
    expect(output).toContain('author: z.object(');
    expect(output).toContain('name: z.string()');
    expect(output).toContain('email: z.string()');
  });

  it('marks nullable nested object as nullish', () => {
    const output = runPlugin('query GetUser($id: ID!) { user(id: $id) { address { city } } }');
    // address on User is Address (nullable)
    expect(output).toContain('.nullish()');
  });

  it('marks the top-level result as nullish when nullable', () => {
    const output = runPlugin('query GetUser($id: ID!) { user(id: $id) { id } }');
    // user on Query is User (nullable)
    expect(output).toContain('.nullish()');
  });

  it('marks list result fields as .array()', () => {
    const output = runPlugin('query GetUser($id: ID!) { user(id: $id) { posts { id title } } }');
    expect(output).toContain('.array()');
  });

  it('non-null list of object types generates z.object().array() without nullish', () => {
    const output = runPlugin('query GetUser($id: ID!) { user(id: $id) { posts { id title } } }');
    // posts: [Post!]! — non-null list of non-null objects; closes with .array() not .nullish()
    expect(output).toContain('posts: z.object(');
    expect(output).toMatch(/posts: z\.object\([\s\S]*?\)\.array\(\)/);
  });
});

// ---------------------------------------------------------------------------
// Result schemas — mutation results
// ---------------------------------------------------------------------------
describe('plugin — result schemas (mutations)', () => {
  it('generates result schema for a mutation with object result', () => {
    const output = runPlugin(
      'mutation CreateUser($input: CreateUserInput!) { createUser(input: $input) { id name email } }',
    );
    expect(output).toContain('CreateUserMutationResultSchema');
    expect(output).toContain('z.object(');
    expect(output).toContain('id: z.string()');
    expect(output).toContain('name: z.string()');
    expect(output).toContain('email: z.string()');
  });

  it('generates result schema for a mutation returning a scalar', () => {
    const output = runPlugin('mutation DeleteUser($id: ID!) { deleteUser(id: $id) }');
    expect(output).toContain('DeleteUserMutationResultSchema');
    expect(output).toContain('z.boolean()');
  });

  it('non-null mutation result has no top-level nullish', () => {
    const output = runPlugin(
      'mutation CreateUser($input: CreateUserInput!) { createUser(input: $input) { id } }',
    );
    // createUser returns User! (non-null) — the result object itself is not nullish
    // id is ID! — no nullish
    expect(output).toContain('id: z.string()');
  });
});

// ---------------------------------------------------------------------------
// JSONObject scalar
// ---------------------------------------------------------------------------
describe('plugin — JSONObject scalar', () => {
  it('JSONObject variable maps to z.record(z.string(), z.unknown())', () => {
    const output = runPlugin(
      'query FilterUsers($filter: JSONObject!) { usersByMeta(filter: $filter) { id } }',
    );
    expect(output).toContain('z.record(z.string(), z.unknown())');
  });

  it('JSONObject result field maps to z.record(z.string(), z.unknown())', () => {
    const output = runPlugin('query GetUser($id: ID!) { user(id: $id) { metadata } }');
    expect(output).toContain('z.record(z.string(), z.unknown())');
  });
});

// ---------------------------------------------------------------------------
// Result schemas — response keys
// ---------------------------------------------------------------------------
function resultSchema(selection: string) {
  return evaluate(runPlugin(`query Q($id: ID!, $a: Boolean!, $b: Boolean!) { ${selection} }`))
    .QQueryResultSchema;
}

describe('plugin — result schemas (aliases)', () => {
  it('keys a field by its alias', () => {
    const schema = resultSchema('user(id: $id) { label: name }');
    expect(schema.parse({ user: { label: 'Ada' } })).toEqual({ user: { label: 'Ada' } });
    expect(() => schema.parse({ user: { name: 'Ada' } })).toThrow();
  });

  it('keys a root field by its alias', () => {
    const schema = resultSchema('me: user(id: $id) { name }');
    expect(schema.parse({ me: { name: 'Ada' } })).toEqual({ me: { name: 'Ada' } });
    expect(() => schema.parse({ me: {} })).toThrow();
  });

  it('keeps two aliases of one field apart', () => {
    const schema = resultSchema('a: user(id: $id) { name } b: user(id: $id) { email }');
    const data = { a: { name: 'Ada' }, b: { email: 'ada@example.com' } };
    expect(schema.parse(data)).toEqual(data);
  });
});

describe('plugin — result schemas (@include and @skip)', () => {
  it('makes the field optional, and still checks it when it is there', () => {
    const schema = resultSchema(
      'user(id: $id) { id name @include(if: $a) posts @skip(if: $b) { id } }',
    );
    expect(schema.parse({ user: { id: '1' } })).toEqual({ user: { id: '1' } });
    const full = { user: { id: '1', name: 'Ada', posts: [{ id: '2' }] } };
    expect(schema.parse(full)).toEqual(full);
    expect(() => schema.parse({ user: { id: '1', name: null } })).toThrow();
    expect(() => schema.parse({ user: { id: '1', posts: [{}] } })).toThrow();
  });

  it('leaves the subfields of a conditional field required', () => {
    const schema = resultSchema('users @include(if: $a) { id }');
    expect(schema.parse({})).toEqual({});
    expect(() => schema.parse({ users: [{}] })).toThrow();
  });
});

describe('plugin — result schemas (the same response key twice)', () => {
  it('merges the selection sets', () => {
    const schema = resultSchema(
      'user(id: $id) { name address { city } } user(id: $id) { email address { zip } }',
    );
    const data = { user: { name: 'Ada', email: 'a@b.c', address: { city: 'X', zip: null } } };
    expect(schema.parse(data)).toEqual(data);
    expect(() => schema.parse({ user: { name: 'Ada', address: { city: 'X' } } })).toThrow();
    expect(() => schema.parse({ user: { email: 'a@b.c', address: { city: 'X' } } })).toThrow();
  });

  it('is required when any selection is unconditional', () => {
    const schema = resultSchema(
      'users { name @include(if: $a) name id @skip(if: $a) id @skip(if: $b) }',
    );
    expect(schema.parse({ users: [{ name: 'Ada' }] })).toEqual({ users: [{ name: 'Ada' }] });
    expect(() => schema.parse({ users: [{ id: '1' }] })).toThrow();
  });

  it('makes the subfields only a conditional selection has optional', () => {
    const schema = resultSchema('users { id } users @include(if: $a) { id name }');
    expect(schema.parse({ users: [{ id: '1' }] })).toEqual({ users: [{ id: '1' }] });
    const full = { users: [{ id: '1', name: 'Ada' }] };
    expect(schema.parse(full)).toEqual(full);
    expect(() => schema.parse({ users: [{ name: 'Ada' }] })).toThrow();
  });

  it('makes the subfields optional when every selection is conditional', () => {
    const schema = resultSchema('users @include(if: $a) { id } users @include(if: $b) { name }');
    for (const data of [{}, { users: [{ id: '1' }] }, { users: [{ name: 'Ada' }] }]) {
      expect(schema.parse(data)).toEqual(data);
    }
  });
});

// ---------------------------------------------------------------------------
// Result schemas — fragments
// ---------------------------------------------------------------------------
describe('plugin — result schemas (fragments)', () => {
  it('expands an inline fragment, with and without a type condition', () => {
    const schema = resultSchema('users { ... on User { id } ... { name } }');
    const data = { users: [{ id: '1', name: 'Ada' }] };
    expect(schema.parse(data)).toEqual(data);
    expect(() => schema.parse({ users: [{ id: '1' }] })).toThrow();
    expect(() => schema.parse({ users: [{ name: 'Ada' }] })).toThrow();
  });

  it('expands nested fragments from other document files', () => {
    const docs = [
      makeDoc('query Q { users { ...UserCard } }'),
      makeDoc('fragment Where on Address { city }'),
      makeDoc('fragment UserCard on User { id ...UserName address { ...Where } }'),
      makeDoc('fragment UserName on User { name }'),
    ];
    const output = plugin(schema, docs, {}) as { content: string; prepend: string[] };
    const { QQueryResultSchema } = evaluate([...output.prepend, output.content].join('\n'));
    const data = { users: [{ id: '1', name: 'Ada', address: { city: 'X' } }] };
    expect(QQueryResultSchema.parse(data)).toEqual(data);
    expect(() =>
      QQueryResultSchema.parse({ users: [{ id: '1', name: 'Ada', address: {} }] }),
    ).toThrow();
  });

  it('expands a fragment on the root type', () => {
    const schema = resultSchema('... on Query { users { id } }');
    expect(schema.parse({ users: [{ id: '1' }] })).toEqual({ users: [{ id: '1' }] });
    expect(() => schema.parse({})).toThrow();
  });

  it('requires the fields of a fragment on an interface or union of the object', () => {
    const schema = resultSchema(
      'users { ... on Node { id } ... on SearchResult { ... on User { name } } }',
    );
    const data = { users: [{ id: '1', name: 'Ada' }] };
    expect(schema.parse(data)).toEqual(data);
    expect(() => schema.parse({ users: [{ name: 'Ada' }] })).toThrow();
    expect(() => schema.parse({ users: [{ id: '1' }] })).toThrow();
  });

  it('leaves out a fragment that can not apply to the object', () => {
    const schema = resultSchema('users { id ... on Node { ... on Post { title } } }');
    expect(schema.parse({ users: [{ id: '1' }] })).toEqual({ users: [{ id: '1' }] });
  });

  it.each(['@include(if: $a)', '@skip(if: $a)', '@defer'])(
    'makes the fields of a fragment with %s optional',
    (directive) => {
      for (const selection of [
        `users { id ... on User ${directive} { name address { city } } }`,
        `users { id ...F ${directive} }`,
        'users { id ...G }',
      ]) {
        const { QQueryResultSchema } = evaluate(
          runPlugin(`
            query Q($a: Boolean!) { ${selection} }
            fragment F on User { name address { city } }
            fragment G on User { ...F ${directive} }
          `),
        );
        const full = { users: [{ id: '1', name: 'Ada', address: { city: 'X' } }] };
        expect(QQueryResultSchema.parse(full)).toEqual(full);
        expect(QQueryResultSchema.parse({ users: [{ id: '1' }] })).toEqual({
          users: [{ id: '1' }],
        });
        expect(() => QQueryResultSchema.parse({ users: [{ name: 'Ada' }] })).toThrow();
        expect(() =>
          QQueryResultSchema.parse({ users: [{ id: '1', name: 'Ada', address: {} }] }),
        ).toThrow();
      }
    },
  );

  it('merges a fragment with the fields beside it', () => {
    const { QQueryResultSchema } = evaluate(
      runPlugin(`
        query Q($a: Boolean!) { users { address { city } ...F @include(if: $a) name } }
        fragment F on User { name address { zip street } }
      `),
    );
    const data = { users: [{ name: 'Ada', address: { city: 'X' } }] };
    expect(QQueryResultSchema.parse(data)).toEqual(data);
    const full = { users: [{ name: 'Ada', address: { city: 'X', zip: null, street: 'Y' } }] };
    expect(QQueryResultSchema.parse(full)).toEqual(full);
    expect(() => QQueryResultSchema.parse({ users: [{ address: { city: 'X' } }] })).toThrow();
  });

  describe('from externalFragments, as near-operation-file passes other files', () => {
    function externalFragments(...fragments: string[]) {
      return fragments.map((sdl, level) => {
        const node = parse(sdl).definitions[0] as FragmentDefinitionNode;
        const onType = node.typeCondition.name.value;
        return { level, isExternal: true, name: node.name.value, onType, node };
      });
    }

    it('expands them, nested ones included', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { QQueryResultSchema } = evaluate(
        runPlugin('query Q { users { id ...UserBits } }', {
          externalFragments: externalFragments(
            'fragment UserBits on User { label: name address { ...Where } }',
            'fragment Where on Address { city }',
          ),
        }),
      );
      const data = { users: [{ id: '1', label: 'Ada', address: { city: 'X' } }] };
      expect(QQueryResultSchema.parse(data)).toEqual(data);
      expect(() => QQueryResultSchema.parse({ users: [{ id: '1' }] })).toThrow();
      expect(warnSpy).not.toHaveBeenCalled();
      warnSpy.mockRestore();
    });

    it('prefers the fragment in a document', () => {
      const { QQueryResultSchema } = evaluate(
        runPlugin('query Q { users { ...F } } fragment F on User { name }', {
          externalFragments: externalFragments('fragment F on User { email }'),
        }),
      );
      expect(QQueryResultSchema.parse({ users: [{ name: 'Ada' }] })).toEqual({
        users: [{ name: 'Ada' }],
      });
    });
  });

  it('warns about a fragment that no document defines', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const output = runPlugin('query Q { users { id ...Missing } }');
    expect(output).toContain('id: z.string()');
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Unknown fragment "Missing"'));
    warnSpy.mockRestore();
  });

  it('warns about a fragment that spreads itself, and does not overflow the stack', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    runPlugin(`
      query Q { users { ...A } }
      fragment A on User { id posts { author { ...B } } }
      fragment B on User { name ...A }
    `);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Fragment "A" spreads itself'));
    warnSpy.mockRestore();
  });
});

// ---------------------------------------------------------------------------
// Result schemas — enum and union types
// ---------------------------------------------------------------------------
describe('plugin — result schemas (enum and union)', () => {
  it('enum result field maps to z.string()', () => {
    const output = runPlugin('query GetUser($id: ID!) { user(id: $id) { role } }');
    expect(output).toContain('role: z.string()');
  });

  it('union result type falls back to z.any() with a warning', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const output = runPlugin('query Search($term: String!) { search(term: $term) { __typename } }');
    expect(output).toContain('z.any()');
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('SearchResult'));
    warnSpy.mockRestore();
  });
});

// ---------------------------------------------------------------------------
// Multiple operations in one document
// ---------------------------------------------------------------------------
describe('plugin — multiple operations', () => {
  it('generates schemas for each named operation', () => {
    const output = runPlugin(`
      query GetUser($id: ID!) { user(id: $id) { name } }
      mutation DeleteUser($id: ID!) { deleteUser(id: $id) }
    `);
    expect(output).toContain('GetUserQueryVariablesSchema');
    expect(output).toContain('GetUserQueryResultSchema');
    expect(output).toContain('DeleteUserMutationVariablesSchema');
    expect(output).toContain('DeleteUserMutationResultSchema');
  });
});

// ---------------------------------------------------------------------------
// Custom scalar overrides via config
// ---------------------------------------------------------------------------
describe('plugin — custom scalar config', () => {
  it('replaces a built-in scalar with a user-provided code string', () => {
    const output = runPlugin('query Q($at: DateTime!) { users { id } }', {
      scalars: { DateTime: 'z.string().datetime()' },
    });
    expect(output).toContain('z.string().datetime()');
    expect(output).not.toContain('z.date()');
  });

  it('adds a custom scalar not in the default map', () => {
    const output = runPlugin('query Q($point: LatLng!) { users { id } }', {
      scalars: { LatLng: 'z.object({ lat: z.number(), lng: z.number() })' },
    });
    expect(output).toContain('z.object({ lat: z.number(), lng: z.number() })');
  });

  it('custom scalar override applies to result fields', () => {
    const output = runPlugin('query GetUser($id: ID!) { user(id: $id) { createdAt } }', {
      scalars: { DateTime: 'z.string().datetime()' },
    });
    expect(output).toContain('z.string().datetime()');
    expect(output).not.toContain('z.date()');
  });
});

// ---------------------------------------------------------------------------
// Multiple document files
// ---------------------------------------------------------------------------
describe('plugin — multiple document files', () => {
  it('processes all document files', () => {
    const docs: Types.DocumentFile[] = [
      makeDoc('query GetUser($id: ID!) { user(id: $id) { name } }'),
      makeDoc('mutation DeleteUser($id: ID!) { deleteUser(id: $id) }'),
    ];
    const result = plugin(schema, docs, {}) as SyncPluginOutput;
    const content = typeof result === 'string' ? result : result.content;
    expect(content).toContain('GetUserQueryVariablesSchema');
    expect(content).toContain('DeleteUserMutationVariablesSchema');
  });
});

// ---------------------------------------------------------------------------
// Lists
// ---------------------------------------------------------------------------
describe('plugin — list variables', () => {
  function variables(type: string) {
    return evaluate(runPlugin(`query Q($tags: ${type}) { users { id } }`)).QQueryVariablesSchema;
  }

  it('[String!] is optional, and its items are not', () => {
    const schema = variables('[String!]');
    expect(schema.parse({ tags: null })).toEqual({ tags: null });
    expect(schema.parse({})).toEqual({});
    expect(schema.parse({ tags: ['a'] })).toEqual({ tags: ['a'] });
    expect(() => schema.parse({ tags: [null] })).toThrow();
  });

  it('[String]! accepts null items', () => {
    const schema = variables('[String]!');
    expect(schema.parse({ tags: ['a', null] })).toEqual({ tags: ['a', null] });
    expect(() => schema.parse({})).toThrow();
  });

  it('[[Int!]!]! is a list of lists', () => {
    const schema = variables('[[Int!]!]!');
    expect(schema.parse({ tags: [[1, '2'], []] })).toEqual({ tags: [[1, 2], []] });
    expect(() => schema.parse({ tags: [1] })).toThrow();
    expect(() => schema.parse({ tags: null })).toThrow();
  });

  it('non-null String items get min(1), nullable items do not', () => {
    expect(() => variables('[String!]!').parse({ tags: [''] })).toThrow('Tags is required');
    expect(() => variables('[String!]').parse({ tags: [''] })).toThrow('Tags is required');
    expect(variables('[String]!').parse({ tags: [''] })).toEqual({ tags: [''] });
  });
});

describe('plugin — list input fields', () => {
  const { QQueryVariablesSchema: schema } = evaluate(
    runPlugin('query Q($input: ListsInput!) { users { id } }'),
  );
  const required = { requiredItems: ['a'], nullableItems: ['a', null] };

  it('lists without an outer ! are optional', () => {
    expect(schema.parse({ input: required })).toEqual({ input: required });
    const nulls = {
      ...required,
      nullableList: null,
      allNullable: null,
      grid: null,
      addresses: null,
    };
    expect(schema.parse({ input: nulls })).toEqual({ input: nulls });
    expect(() => schema.parse({ input: { nullableItems: [] } })).toThrow();
  });

  it('items without a ! accept null, and items with one do not', () => {
    const input = { ...required, allNullable: [null] };
    expect(schema.parse({ input })).toEqual({ input });
    expect(() => schema.parse({ input: { ...required, requiredItems: [null] } })).toThrow();
    expect(() => schema.parse({ input: { ...required, nullableList: [null] } })).toThrow();
    expect(() => schema.parse({ input: { ...required, addresses: [null] } })).toThrow();
  });

  it('nests lists', () => {
    const input = { ...required, grid: [[1], []] };
    expect(schema.parse({ input })).toEqual({ input });
    expect(() => schema.parse({ input: { ...required, grid: [1] } })).toThrow();
    expect(() => schema.parse({ input: { ...required, grid: [null] } })).toThrow();
  });

  it('min(1) applies to non-null items of a non-null list only', () => {
    const input = { requiredItems: ['a'], nullableItems: [''], nullableList: [''] };
    expect(schema.parse({ input })).toEqual({ input });
    expect(() => schema.parse({ input: { ...required, requiredItems: [''] } })).toThrow(
      'Required Items is required',
    );
  });
});

describe('plugin — list result fields', () => {
  const { QQueryResultSchema: schema } = evaluate(
    runPlugin(`query Q($id: ID!) {
      user(id: $id) { lists { nullableItems nullableList allNullable grid posts { id } } }
    }`),
  );
  const lists = {
    nullableItems: ['a', null],
    nullableList: null,
    allNullable: [null],
    grid: [[1, 2]],
    posts: null,
  };

  it('tracks the list and its items separately', () => {
    expect(schema.parse({ user: { lists } })).toEqual({ user: { lists } });
    const filled = { ...lists, nullableList: ['a'], posts: [{ id: '1' }] };
    expect(schema.parse({ user: { lists: filled } })).toEqual({ user: { lists: filled } });
  });

  it('rejects null where the schema has a !', () => {
    for (const change of [
      { nullableItems: null },
      { nullableList: [null] },
      { grid: [1] },
      { grid: [null] },
      { posts: [null] },
    ]) {
      expect(() => schema.parse({ user: { lists: { ...lists, ...change } } })).toThrow();
    }
  });
});

// ---------------------------------------------------------------------------
// Input type variables
// ---------------------------------------------------------------------------
describe('plugin — input type variables', () => {
  it('resolves a non-null input type to a z.object() with its fields', () => {
    const output = runPlugin(
      'mutation CreateUser($input: CreateUserInput!) { createUser(input: $input) { id } }',
    );
    expect(output).toContain('const CreateUserInputObjectSchema = z.object(');
    expect(output).toContain('input: CreateUserInputObjectSchema,');
    expect(output).toContain('name:');
    expect(output).toContain('email:');
    expect(output).toContain('age:');
  });

  it('required String fields inside an input type get .min(1)', () => {
    const output = runPlugin(
      'mutation CreateUser($input: CreateUserInput!) { createUser(input: $input) { id } }',
    );
    expect(output).toContain("min(1, { message: 'Name is required' })");
    expect(output).toContain("min(1, { message: 'Email is required' })");
  });

  it('nullable field inside an input type gets .nullish()', () => {
    const output = runPlugin(
      'mutation CreateUser($input: CreateUserInput!) { createUser(input: $input) { id } }',
    );
    // age: Int (nullable) → numericString(z.number().int().safe()).nullish()
    expect(output).toContain('numericString(z.number().int().safe()).nullish()');
  });

  it('non-null input type variable has no outer .nullish()', () => {
    const output = runPlugin(
      'mutation CreateUser($input: CreateUserInput!) { createUser(input: $input) { id } }',
    );
    expect(output).toContain('const CreateUserInputObjectSchema = z.object(');
    expect(output).toContain('input: CreateUserInputObjectSchema,');
  });

  it('nullable input type variable wraps the z.object() with .nullish()', () => {
    const output = runPlugin(
      'mutation UpdateProfile($id: ID!, $profile: UpdateProfileInput) { updateUserProfile(id: $id, profile: $profile) { id } }',
    );
    expect(output).toContain('profile: UpdateProfileInputObjectSchema.nullish()');
  });

  it('list of input types generates .array()', () => {
    const output = runPlugin(
      'mutation CreateUsers($inputs: [CreateUserInput!]!) { createUsers(inputs: $inputs) { id } }',
    );
    expect(output).toContain('inputs: CreateUserInputObjectSchema.array(),');
  });

  it('resolves a nested input type inside a user input type', () => {
    const output = runPlugin(
      'mutation CreateUser($input: CreateUserInput!) { createUser(input: $input) { id } }',
    );
    // CreateUserInput has address: AddressInput (nullable)
    expect(output).toContain('const AddressInputObjectSchema = z.object(');
    expect(output).toContain('address: AddressInputObjectSchema');
    expect(output).toContain('street: z.string()');
    expect(output).toContain('city: z.string()');
    expect(output).toContain('country: z.string()');
  });

  it('resolves nested input types recursively', () => {
    const output = runPlugin(
      'mutation UpdateProfile($id: ID!, $profile: UpdateProfileInput) { updateUserProfile(id: $id, profile: $profile) { id } }',
    );
    // UpdateProfileInput has an AddressInput field
    expect(output).toContain('address: AddressInputObjectSchema');
    expect(output).toContain('street:');
    expect(output).toContain('city:');
    expect(output).toContain('country:');
  });

  it('nullable nested input type field gets .nullish()', () => {
    const output = runPlugin(
      'mutation UpdateProfile($id: ID!, $profile: UpdateProfileInput) { updateUserProfile(id: $id, profile: $profile) { id } }',
    );
    expect(output).toContain('address: AddressInputObjectSchema.nullish()');
  });

  it('field named "id" inside an input type skips min(1)', () => {
    const output = runPlugin(
      'mutation UpdateUser($input: UpdateUserInput!) { updateUserFull(input: $input) { id } }',
    );
    // id: ID! — named "id" so min(1) should be skipped
    expect(output).toContain('id: z.string()');
    expect(output).not.toContain("min(1, { message: 'Id is required' })");
  });

  it('does not emit a warning for a known input type', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    runPlugin('mutation CreateUser($input: CreateUserInput!) { createUser(input: $input) { id } }');
    expect(warnSpy).not.toHaveBeenCalledWith(expect.stringContaining('CreateUserInput'));
    warnSpy.mockRestore();
  });
});
