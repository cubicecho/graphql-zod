import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const PACKAGE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const GENERATED_DIR = join(PACKAGE_DIR, 'test/fixtures/__generated__');
const ZOD_DIR = join(PACKAGE_DIR, '../../node_modules/zod');

/** Where the types of each supported Zod major are. Zod 3.25 ships Zod 4 beside it. */
const ZOD_TYPES = {
  3: join(ZOD_DIR, 'index.d.ts'),
  4: join(ZOD_DIR, 'v4/index.d.ts'),
};

/**
 * Type-checks a generated file under `strict`, emitting declarations, as a project that uses it
 * would.
 *
 * @returns The errors in the generated file, empty when there are none.
 */
export function typecheck(source: string, zod: keyof typeof ZOD_TYPES): string[] {
  mkdirSync(GENERATED_DIR, { recursive: true });
  const dir = mkdtempSync(join(GENERATED_DIR, 'typecheck-'));
  const file = join(dir, 'schemas.ts');

  try {
    writeFileSync(file, source);
    const program = ts.createProgram([file], {
      strict: true,
      exactOptionalPropertyTypes: true,
      declaration: true,
      noEmit: true,
      skipLibCheck: true,
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      types: [],
      paths: {
        zod: [ZOD_TYPES[zod]],
        '@vantreeseba/graphql-zod': [join(PACKAGE_DIR, '../graphql-zod/src/index.ts')],
      },
    });
    const sourceFile = program.getSourceFile(file);
    return ts
      .getPreEmitDiagnostics(program, sourceFile)
      .map(
        ({ code, messageText }) =>
          `TS${code}: ${ts.flattenDiagnosticMessageText(messageText, '\n')}`,
      );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
