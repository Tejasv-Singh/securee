# Contributing to Secure Chat

## Development Setup

1. Fork the repository and clone locally
2. Install dependencies in both packages:
   ```bash
   cd secure-chat-backend && npm install
   cd ../headless-agent-client && npm install
   ```
3. Copy `.env.example` to `.env` and configure
4. Start development server: `npm start`

## Commit Convention

We follow [Conventional Commits](https://www.conventionalcommits.org/):

- `feat:` — new features
- `fix:` — bug fixes
- `chore:` — build/dependency updates
- `docs:` — documentation only changes
- `test:` — adding or fixing tests
- `refactor:` — code refactoring (no feature change)

## Code Style

- Use `const`/`let`, avoid `var`
- Prefer async/await over callbacks
- Add error handling for all async operations
- Log meaningful messages for debugging

## Security Guidelines

- Never log plaintext messages or private keys
- Always validate JWT tokens server-side
- Use libsodium for all cryptographic operations
- Sanitize all user inputs before processing

## Testing

Run connectivity tests before opening a PR:
```bash
cd headless-agent-client
node test.js
node test_no_sodium.js
```
