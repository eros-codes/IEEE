// Commit messages: Conventional Commits (https://www.conventionalcommits.org) — CONTRIBUTING.md has examples.
// Checked in CI for every pull request; the old history before this rule isn't rewritten.
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'scope-enum': [
      1,
      'always',
      ['backend', 'frontend', 'admin', 'e2e', 'db', 'auth', 'payments', 'events', 'courses', 'elections', 'security', 'ops', 'ci', 'deps', 'docs', 'lint', 'tests'],
    ],
    'subject-case': [0], // subjects may start with a name, an acronym or a Persian word
    'body-max-line-length': [1, 'always', 120],
    'header-max-length': [2, 'always', 100],
  },
};
