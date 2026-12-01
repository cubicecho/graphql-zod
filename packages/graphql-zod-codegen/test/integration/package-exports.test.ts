/**
 * graphql-codegen finds a plugin with `createRequire().resolve(name)`, and a CommonJS build of
 * the generated file `require`s the runtime. Both need `exports` to match under the `require`
 * condition. Each package's real package.json is installed with a stub build, so this needs no
 * `npm run build`.
 */

import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const PACKAGES_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../..');

let projectDir: string;
let projectRequire: NodeRequire;

beforeAll(() => {
  projectDir = realpathSync(mkdtempSync(join(tmpdir(), 'graphql-zod-exports-')));
  projectRequire = createRequire(join(projectDir, 'noop.js'));
});

afterAll(() => {
  rmSync(projectDir, { recursive: true, force: true });
});

describe.each(['graphql-zod', 'graphql-zod-codegen'])('@vantreeseba/%s', (name) => {
  it('can be resolved and loaded by name from CommonJS', () => {
    const packageDir = join(projectDir, 'node_modules/@vantreeseba', name);
    mkdirSync(join(packageDir, 'dist'), { recursive: true });
    cpSync(join(PACKAGES_DIR, name, 'package.json'), join(packageDir, 'package.json'));
    writeFileSync(join(packageDir, 'dist/index.js'), `export const loaded = '${name}';\n`);

    const resolved = projectRequire.resolve(`@vantreeseba/${name}`);
    expect(resolved).toBe(join(packageDir, 'dist/index.js'));
    expect(projectRequire(resolved)).toMatchObject({ loaded: name });
  });
});
