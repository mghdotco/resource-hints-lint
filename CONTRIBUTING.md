# Contributing to resource-hints-lint

Thank you for contributing to `resource-hints-lint`!

## Setup

Requirements: Node.js 18+ (zero external dependencies).

```bash
git clone https://github.com/mghdotco/resource-hints-lint.git
cd resource-hints-lint
npm run lint
npm test
```

## Guidelines

1. Keep the package zero-dependency and ESM-compatible.
2. Update `index.d.ts` whenever public API shapes change.
3. Add tests in `test/lint.test.js` for new rules or parser edge cases.
