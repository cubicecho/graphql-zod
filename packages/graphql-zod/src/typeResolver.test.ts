import { parseType } from 'graphql';
import { describe, expect, it } from 'vitest';
import { resolveTypeInfo } from './typeResolver.js';

function resolve(type: string) {
  const info = { name: 'x', nullable: true, array: false, typeName: '' };
  const resolved = resolveTypeInfo(parseType(type), info);
  expect(resolved).toBe(info);
  return resolved;
}

describe('resolveTypeInfo', () => {
  it('keeps the flat flags: a ! or a list at any depth counts', () => {
    expect(resolve('Int')).toMatchObject({ nullable: true, array: false, typeName: 'Int' });
    expect(resolve('Int!')).toMatchObject({ nullable: false, array: false });
    expect(resolve('[Int]')).toMatchObject({ nullable: true, array: true });
    expect(resolve('[Int!]')).toMatchObject({ nullable: false, array: true });
    expect(resolve('[Int]!')).toMatchObject({ nullable: false, array: true });
  });

  it('adds the nullability of each level, outermost list first', () => {
    expect(resolve('Int!')).toMatchObject({ lists: [], itemNullable: false });
    expect(resolve('[Int!]')).toMatchObject({ lists: [{ nullable: true }], itemNullable: false });
    expect(resolve('[Int]!')).toMatchObject({ lists: [{ nullable: false }], itemNullable: true });
    expect(resolve('[[Int!]]!')).toMatchObject({
      lists: [{ nullable: false }, { nullable: true }],
      itemNullable: false,
    });
  });
});
