/**
 * Input types that contain themselves: the generated file has to load, parse, and type-check.
 */

import { buildSchema, parse } from 'graphql';
import { describe, expect, it } from 'vitest';
import { plugin } from '../../src/index.js';
import { evaluate } from '../evaluate.js';
import { typecheck } from '../typecheck.js';

function generate(inputs: string, operations: string): string {
  const schema = buildSchema(`type Query { ok: Boolean } ${inputs}`);
  const output = plugin(schema, [{ document: parse(operations), location: 'q.graphql' }], {}) as {
    prepend: string[];
    content: string;
  };
  return [...output.prepend, output.content].join('\n');
}

const INPUTS = `
  input Filter { name: String! count: Int and: [Filter!] not: Filter range: Range grid: [[Filter]!] }
  input Range { from: Int! to: Int }
  input Ping { pong: Pong! label: String }
  input Pong { ping: Ping pings: [Ping]! }
  input Outer { filter: Filter! ping: Ping range: Range }
  input Loop { loop: Loop }
`;
const OPERATIONS = `
  query Q($filter: Filter, $filters: [Filter!]!, $outer: Outer!, $loop: Loop!) { ok }
  query Again($filter: Filter!) { ok }
`;

describe('input types that contain themselves', () => {
  const source = generate(INPUTS, OPERATIONS);
  const { QQueryVariablesSchema: schema } = evaluate(source);
  const base = { filters: [], outer: { filter: { name: 'a' } }, loop: {} };

  it('parses at any depth', () => {
    const value = {
      ...base,
      filter: {
        name: 'a',
        and: [{ name: 'b', not: { name: 'c', range: { from: 1 } } }],
        not: null,
        grid: [[null, { name: 'd', and: null }]],
      },
      outer: {
        filter: { name: 'a' },
        ping: { pong: { pings: [null, { pong: { pings: [] }, label: 'x' }] } },
      },
      loop: { loop: { loop: { loop: null } } },
    };
    expect(schema.parse(value)).toEqual(value);
    expect(schema.parse(base)).toEqual(base);
  });

  it('checks and converts at any depth', () => {
    expect(
      schema.parse({ ...base, filter: { name: 'a', not: { name: 'b', count: '2', x: 1 } } }),
    ).toEqual({ ...base, filter: { name: 'a', not: { name: 'b', count: 2 } } });
    for (const filter of [
      { name: 'a', not: {} },
      { name: 'a', and: [null] },
      { name: 'a', and: [{ name: '' }] },
      { name: 'a', not: { name: 'b', range: {} } },
      { name: 'a', grid: [null] },
    ]) {
      expect(() => schema.parse({ ...base, filter })).toThrow();
    }
    const outer = { filter: { name: 'a' }, ping: { pong: { pings: [{}] } } };
    expect(() => schema.parse({ ...base, outer })).toThrow();
  });

  it('writes one schema for each input type, and exports only the operations', () => {
    for (const name of ['Filter', 'Range', 'Ping', 'Pong', 'Outer', 'Loop']) {
      expect(source.match(new RegExp(`^const ${name}ObjectSchema\\b`, 'gm'))).toHaveLength(1);
    }
    expect(source.match(/^export /gm)).toHaveLength(4);
  });

  it('uses z.lazy for cycles only', () => {
    expect(source).toContain('=> FilterObjectSchema as any)');
    expect(source).not.toContain('=> RangeObjectSchema');
    expect(source).toContain('filter: FilterObjectSchema,');
  });

  it.each([3, 4] as const)('type-checks under strict with Zod %i', { timeout: 60_000 }, (zod) => {
    const usage = `
      type Variables = z.infer<typeof QQueryVariablesSchema>;
      export const ok: Variables['filter'] = { name: 'a', and: [{ name: 'b', not: null }] };
      export const nested: number | null | undefined = ok?.and?.[0]?.not?.range?.to;
      // Every field of Loop and Pong is in a cycle.
      export const loop: Variables['loop'] = { loop: { loop: null } };
      export const ping: Variables['outer']['ping'] = { label: 'x', pong: { pings: [null] } };
      // @ts-expect-error: loop is a Loop
      export const notLoop: Variables['loop'] = { loop: { loop: 1 } };
      // @ts-expect-error: the nested name is a string
      export const bad: Variables['filter'] = { name: 'a', and: [{ name: 1 }] };
      // @ts-expect-error: the nested pong is required
      export const missing: Variables['outer']['ping'] = { pong: { pings: [{}] } };
    `;
    expect(typecheck(source + usage, zod)).toEqual([]);
  });
});

describe('names of input schemas', () => {
  const source = generate(
    `
      input QQueryVariables { a: Int }
      input QQueryResult { a: Int }
      input Filter { self: Filter }
      input FilterInput { self: FilterInput }
      input FilterObject { a: Int }
      input FilterObjectBase { a: Int }
      input FilterObjectOutput { a: Int }
    `,
    `query Q(
      $a: QQueryVariables, $b: QQueryResult, $c: Filter, $d: FilterInput, $e: FilterObject,
      $f: FilterObjectBase, $g: FilterObjectOutput
    ) { ok }`,
  );

  it.each([3, 4] as const)('never collide (Zod %i)', { timeout: 60_000 }, (zod) => {
    expect(typecheck(source, zod)).toEqual([]);
    expect(
      evaluate(source).QQueryVariablesSchema.parse({ a: { a: '1' }, c: { self: {} } }),
    ).toEqual({
      a: { a: 1 },
      c: { self: {} },
    });
  });
});
