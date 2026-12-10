// Conventional Commits: <type>(optional scope): <subject>
// e.g. "feat(sorting): add bucket sort", "fix(ui): keep dropdown inside the viewport"

module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'subject-case': [0],
    'body-max-line-length': [1, 'always', 120],
    'type-enum': [
      2,
      'always',
      [
        'build',
        'chore',
        'ci',
        'cd',
        'docs',
        'feat',
        'fix',
        'perf',
        'refactor',
        'revert',
        'style',
        'test',
      ],
    ],
  },
};
