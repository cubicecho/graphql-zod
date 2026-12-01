import { Kind, type TypeNode } from 'graphql';

export type VariableInfo = {
  name: string;
  /** `false` when there is a `!` at any depth of the type. */
  nullable: boolean;
  /** Whether the type is a list, at any depth. */
  array: boolean;
  typeName: string;
};

/** What {@link resolveTypeInfo} reads, with the nullability of each level of the type. */
export type ResolvedTypeInfo = VariableInfo & {
  /** The lists around the named type, outermost first. Empty when the type is not a list. */
  lists: { nullable: boolean }[];
  /** Whether the named type itself is nullable: in a list, whether its items are. */
  itemNullable: boolean;
};

/**
 * Reads a variable's type into `info`.
 *
 * @param node - The type as the operation declares it.
 * @param info - Filled in and returned. Start it as
 * `{ name, nullable: true, array: false, typeName: '' }`.
 * @returns `info`, with `lists` and `itemNullable` added.
 */
export function resolveTypeInfo(node: TypeNode, info: VariableInfo): ResolvedTypeInfo {
  const lists: ResolvedTypeInfo['lists'] = [];
  let type = node;
  let nullable = true;

  while (type.kind !== Kind.NAMED_TYPE) {
    if (type.kind === Kind.NON_NULL_TYPE) {
      nullable = false;
      info.nullable = false;
    } else {
      lists.push({ nullable });
      nullable = true;
      info.array = true;
    }
    type = type.type;
  }

  info.typeName = type.name.value;
  return Object.assign(info, { lists, itemNullable: nullable });
}
