/**
 * A GraphQL Code Generator plugin that emits Zod validation schemas
 * (`<Op>VariablesSchema` / `<Op>ResultSchema`) for every named operation in your
 * typed documents. The generated file imports `numericString` from the runtime
 * library `@vantreeseba/graphql-zod`.
 *
 * @packageDocumentation
 */

import type { PluginFunction } from '@graphql-codegen/plugin-helpers';
import {
  type ResolvedTypeInfo,
  type VariableInfo,
  defaultScalarCodeMap,
  resolveTypeInfo,
} from '@vantreeseba/graphql-zod';
import {
  type FieldNode,
  type GraphQLEnumType,
  type GraphQLInputObjectType,
  type GraphQLInputType,
  type GraphQLList,
  type GraphQLNamedType,
  type GraphQLNonNull,
  type GraphQLObjectType,
  type GraphQLOutputType,
  type GraphQLSchema,
  type GraphQLUnionType,
  Kind,
  type OperationDefinitionNode,
  type SelectionSetNode,
} from 'graphql';

// Cross-realm-safe helpers: graphql's built-in predicates and getNamedType use
// instanceof internally, which fails when CJS and ESM instances of the graphql
// package coexist in the same process (e.g. vitest transform + @graphql-codegen/core).
function isGqlNonNull(t: GraphQLOutputType): t is GraphQLNonNull<GraphQLOutputType> {
  return t.constructor.name === 'GraphQLNonNull';
}
function isGqlList(t: GraphQLOutputType): t is GraphQLList<GraphQLOutputType> {
  return t.constructor.name === 'GraphQLList';
}
function isGqlObjectType(t: GraphQLNamedType): t is GraphQLObjectType {
  return t.constructor.name === 'GraphQLObjectType';
}
function isGqlEnumType(t: GraphQLNamedType): t is GraphQLEnumType {
  return t.constructor.name === 'GraphQLEnumType';
}
function isGqlUnionType(t: GraphQLNamedType): t is GraphQLUnionType {
  return t.constructor.name === 'GraphQLUnionType';
}
function isGqlInputObjectType(t: GraphQLNamedType): t is GraphQLInputObjectType {
  return t.constructor.name === 'GraphQLInputObjectType';
}
function getGqlNamedType(type: GraphQLOutputType): GraphQLNamedType {
  let t: GraphQLOutputType = type;
  while (isGqlNonNull(t) || isGqlList(t)) {
    t = (t as GraphQLNonNull<GraphQLOutputType> | GraphQLList<GraphQLOutputType>).ofType;
  }
  return t as GraphQLNamedType;
}

type PluginConfig = {
  scalars?: Record<string, string>;
};

function toStartCase(str: string): string {
  return str
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (s) => s.toUpperCase())
    .trim();
}

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

type TypeLevels = Pick<ResolvedTypeInfo, 'lists' | 'itemNullable'>;

/**
 * Reads the nullability of each level of a schema type, as `resolveTypeInfo` does for the type a
 * variable is declared with.
 */
function readTypeLevels(type: GraphQLOutputType): TypeLevels {
  const lists: TypeLevels['lists'] = [];
  let t = type;
  let nullable = true;

  while (isGqlNonNull(t) || isGqlList(t)) {
    if (isGqlNonNull(t)) {
      nullable = false;
    } else {
      lists.push({ nullable });
      nullable = true;
    }
    t = t.ofType;
  }

  return { lists, itemNullable: nullable };
}

/** Wraps the code of a named type in the lists and the nullability of the whole type. */
function wrapTypeLevels(code: string, { lists, itemNullable }: TypeLevels): string {
  const item = itemNullable ? `${code}.nullish()` : code;
  return lists.reduceRight(
    (inner, list) => `${inner}.array()${list.nullable ? '.nullish()' : ''}`,
    item,
  );
}

function resolveInputFieldCode(
  fieldName: string,
  fieldType: GraphQLInputType,
  scalarCodeMap: Record<string, string>,
  schema: GraphQLSchema,
): string {
  const asOut = fieldType as unknown as GraphQLOutputType;
  const levels = readTypeLevels(asOut);
  const namedType = getGqlNamedType(asOut);

  let code: string;

  if (isGqlInputObjectType(namedType)) {
    code = buildInputTypeCode(namedType, scalarCodeMap, schema);
  } else if (namedType.name in scalarCodeMap) {
    code = scalarCodeMap[namedType.name];
    // Unlike a variable's, an input field's items are only checked when the list is required.
    if (
      isGqlNonNull(asOut) &&
      !levels.itemNullable &&
      fieldName !== 'id' &&
      (namedType.name === 'String' || namedType.name === 'ID')
    ) {
      code = `${code}.min(1, { message: '${toStartCase(fieldName)} is required' })`;
    }
  } else {
    console.warn(
      `[graphql-zod] Unknown type "${namedType.name}" for field "${fieldName}" — falling back to z.any()`,
    );
    code = 'z.any()';
  }

  return wrapTypeLevels(code, levels);
}

function buildInputTypeCode(
  inputType: GraphQLInputObjectType,
  scalarCodeMap: Record<string, string>,
  schema: GraphQLSchema,
): string {
  const fields = inputType.getFields();
  const lines = Object.entries(fields).map(([fieldName, field]) => {
    const code = resolveInputFieldCode(fieldName, field.type, scalarCodeMap, schema);
    return `  ${fieldName}: ${code}`;
  });
  return `z.object({\n${lines.join(',\n')},\n})`;
}

function buildVariableCode(
  info: ResolvedTypeInfo,
  scalarCodeMap: Record<string, string>,
  schema?: GraphQLSchema,
): string {
  let code: string;

  if (info.typeName in scalarCodeMap) {
    code = scalarCodeMap[info.typeName];

    if (
      !info.itemNullable &&
      info.name !== 'id' &&
      (info.typeName === 'String' || info.typeName === 'ID')
    ) {
      code = `${code}.min(1, { message: '${toStartCase(info.name)} is required' })`;
    }
  } else if (schema) {
    const gqlType = schema.getType(info.typeName);
    if (gqlType && isGqlInputObjectType(gqlType)) {
      code = buildInputTypeCode(gqlType, scalarCodeMap, schema);
    } else {
      console.warn(
        `[graphql-zod] Unknown type "${info.typeName}" for field "${info.name}" — falling back to z.any()`,
      );
      code = 'z.any()';
    }
  } else {
    console.warn(
      `[graphql-zod] Unknown type "${info.typeName}" for field "${info.name}" — falling back to z.any()`,
    );
    code = 'z.any()';
  }

  return wrapTypeLevels(code, info);
}

function buildVariablesSchema(
  op: OperationDefinitionNode,
  scalarCodeMap: Record<string, string>,
  schema?: GraphQLSchema,
): string {
  const defs = op.variableDefinitions ?? [];
  if (defs.length === 0) return 'z.object({})';

  const fields = defs.map((varDef) => {
    const info: VariableInfo = {
      name: varDef.variable.name.value,
      nullable: true,
      array: false,
      typeName: '',
    };
    const resolved = resolveTypeInfo(varDef.type, info);
    return `  ${info.name}: ${buildVariableCode(resolved, scalarCodeMap, schema)}`;
  });

  return `z.object({\n${fields.join(',\n')},\n})`;
}

/** One selection of a response key, and whether a directive can leave it out of the response. */
type FieldSelection = { node: FieldNode; conditional: boolean };

/** A selection set that applies to an object, and whether a directive can leave it out. */
type AppliedSelectionSet = { selectionSet: SelectionSetNode; conditional: boolean };

/** Directives that can leave what they are on out of a response. */
const CONDITIONAL_DIRECTIVES = ['include', 'skip'];

function isConditional(node: FieldNode): boolean {
  return (node.directives ?? []).some((d) => CONDITIONAL_DIRECTIVES.includes(d.name.value));
}

/**
 * Builds the code of one response key. The key's selections are merged: it is optional when every
 * one of them is conditional.
 */
function buildFieldCode(
  responseKey: string,
  selections: FieldSelection[],
  parentType: GraphQLObjectType,
  scalarCodeMap: Record<string, string>,
): string | null {
  const fieldDef = parentType.getFields()[selections[0].node.name.value];
  if (!fieldDef) return null;

  const rawType = fieldDef.type as GraphQLOutputType;
  const namedType: GraphQLNamedType = getGqlNamedType(rawType);

  // When the object is there because of its only selection, so is everything in that selection.
  const isMerged = selections.length > 1;
  const subselections = selections.flatMap(({ node: { selectionSet }, conditional }) =>
    selectionSet ? [{ selectionSet, conditional: isMerged && conditional }] : [],
  );

  let code: string;

  if (isGqlObjectType(namedType) && subselections.length > 0) {
    const inner = buildSelectionSetCode(subselections, namedType, scalarCodeMap);
    code = `z.object({\n${inner}\n})`;
  } else if (isGqlEnumType(namedType)) {
    // TODO: generate z.enum([...values]) instead of z.string()
    code = 'z.string()';
  } else if (isGqlUnionType(namedType)) {
    console.warn(
      `[graphql-zod] Union type "${namedType.name}" is not yet supported — falling back to z.any()`,
    );
    code = 'z.any()';
  } else if (namedType.name in scalarCodeMap) {
    code = scalarCodeMap[namedType.name];
  } else {
    console.warn(`[graphql-zod] Unknown type "${namedType.name}" — falling back to z.any()`);
    code = 'z.any()';
  }

  code = wrapTypeLevels(code, readTypeLevels(rawType));

  const isOptional = selections.every(({ conditional }) => conditional);
  if (isOptional && isGqlNonNull(rawType)) code = `${code}.optional()`;

  return `  ${responseKey}: ${code}`;
}

function buildSelectionSetCode(
  selectionSets: AppliedSelectionSet[],
  parentType: GraphQLObjectType,
  scalarCodeMap: Record<string, string>,
): string {
  const fields = new Map<string, FieldSelection[]>();

  for (const { selectionSet, conditional } of selectionSets) {
    for (const node of selectionSet.selections) {
      if (node.kind !== Kind.FIELD) continue; // TODO: handle fragments
      const responseKey = node.alias?.value ?? node.name.value;
      const selections = fields.get(responseKey) ?? [];
      selections.push({ node, conditional: conditional || isConditional(node) });
      fields.set(responseKey, selections);
    }
  }

  const lines: string[] = [];

  for (const [responseKey, selections] of fields) {
    const line = buildFieldCode(responseKey, selections, parentType, scalarCodeMap);
    if (line) lines.push(line);
  }

  return lines.join(',\n');
}

function buildResultSchema(
  op: OperationDefinitionNode,
  schema: GraphQLSchema,
  scalarCodeMap: Record<string, string>,
): string {
  let rootType: GraphQLObjectType | null | undefined;

  if (op.operation === 'query') rootType = schema.getQueryType();
  else if (op.operation === 'mutation') rootType = schema.getMutationType();
  else if (op.operation === 'subscription') rootType = schema.getSubscriptionType();

  if (!rootType || !op.selectionSet) return 'z.object({})';

  const root = { selectionSet: op.selectionSet, conditional: false };
  const inner = buildSelectionSetCode([root], rootType, scalarCodeMap);
  return `z.object({\n${inner}\n})`;
}

export const plugin: PluginFunction<PluginConfig> = (schema: GraphQLSchema, documents, config) => {
  const scalarCodeMap: Record<string, string> = {
    ...defaultScalarCodeMap,
    ...config.scalars,
  };

  const blocks: string[] = [];

  for (const docFile of documents) {
    if (!docFile.document) continue;

    for (const def of docFile.document.definitions) {
      if (def.kind !== Kind.OPERATION_DEFINITION || !def.name) continue;

      const opName = def.name.value;
      const opType = capitalize(def.operation);
      const prefix = `${opName}${opType}`;

      const variablesSchema = buildVariablesSchema(def, scalarCodeMap, schema);
      blocks.push(`export const ${prefix}VariablesSchema = ${variablesSchema};`);

      const resultSchema = buildResultSchema(def, schema, scalarCodeMap);
      blocks.push(`export const ${prefix}ResultSchema = ${resultSchema};`);

      blocks.push('');
    }
  }

  return {
    prepend: [
      "import { z } from 'zod';",
      "import { numericString } from '@vantreeseba/graphql-zod';",
      '',
    ],
    content: blocks.join('\n'),
  };
};
