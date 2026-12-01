import { numericString } from '@vantreeseba/graphql-zod';
import { ModuleKind, ScriptTarget, transpileModule } from 'typescript';
import { type ZodTypeAny, z } from 'zod';

/** Runs a generated file and returns the schemas it exports, by name. */
export function evaluate(source: string): Record<string, ZodTypeAny> {
  const { outputText } = transpileModule(source, {
    compilerOptions: { module: ModuleKind.CommonJS, target: ScriptTarget.ES2022 },
  });
  const modules: Record<string, unknown> = {
    zod: { z },
    '@vantreeseba/graphql-zod': { numericString },
  };
  const exports: Record<string, ZodTypeAny> = {};
  new Function('require', 'exports', outputText)((name: string) => modules[name], exports);
  return exports;
}
