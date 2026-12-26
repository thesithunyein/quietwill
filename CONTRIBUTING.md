# Contributing to Quietwill

Thank you for helping improve Quietwill.

## Local Checks Before Opening a PR

1. Keep the policy engine and serverless backend zero-dependency.
2. Never commit `.env` files, API keys, or private keys.
3. Run syntax checks and the full test suite:

```bash
node --check src/policy.mjs && node --check src/agent.mjs && node --check src/server.mjs
npm test
```

All `28` tests must pass before submitting a pull request.
