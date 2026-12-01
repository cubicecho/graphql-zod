import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('packages/graphql-zod/package.json', 'utf8'));

// Before 1.0.0 a breaking change is a minor. 1.0.0 itself is published and tagged by hand, and the
// default rules apply from there.
const releaseRules = version.startsWith('0.') ? [{ breaking: true, release: 'minor' }] : [];

// The default preset reads a BREAKING CHANGE footer only, and takes `feat!:` for no type at all.
const parserOpts = {
  headerPattern: /^(\w*)(?:\((.*)\))?!?: (.*)$/,
  breakingHeaderPattern: /^(\w*)(?:\((.*)\))?!: (.*)$/,
};

const verifyConditionsCmd = [
  'git describe --tags --abbrev=0 --match "v*"',
  'npm view @vantreeseba/graphql-zod name',
  'npm view @vantreeseba/graphql-zod-codegen name',
].join(' && ');

// semantic-release fills these in, not JavaScript.
const nextVersion = '$' + '{nextRelease.version}';
const nextNotes = '$' + '{nextRelease.notes}';

const prepareCmd = [
  `npm pkg set "peerDependencies.@vantreeseba/graphql-zod=>=${nextVersion}" -w packages/graphql-zod-codegen`,
  `npm version ${nextVersion} --workspaces --no-git-tag-version --allow-same-version`,
  'npx biome format --write packages/*/package.json',
].join(' && ');

const publishCmd =
  'npm publish -w packages/graphql-zod && npm publish -w packages/graphql-zod-codegen';

export default {
  branches: ['main'],
  plugins: [
    ['@semantic-release/commit-analyzer', { releaseRules, parserOpts }],
    ['@semantic-release/release-notes-generator', { parserOpts }],
    '@semantic-release/changelog',
    ['@semantic-release/exec', { verifyConditionsCmd, prepareCmd, publishCmd }],
    [
      '@semantic-release/git',
      {
        assets: ['CHANGELOG.md', 'package-lock.json', 'packages/*/package.json'],
        message: `chore(release): ${nextVersion} [skip ci]\n\n${nextNotes}`,
      },
    ],
    [
      '@semantic-release/github',
      { successComment: false, failComment: false, releasedLabels: false },
    ],
  ],
};
