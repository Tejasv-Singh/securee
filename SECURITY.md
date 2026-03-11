# Security Policy

## Supported Versions

| Version | Supported |
|---------|-----------|
| latest (main) | ✅ |

## Reporting a Vulnerability

If you discover a security vulnerability in this project, please **do not** open a public GitHub issue. Instead:

1. Email the maintainer directly with details of the vulnerability.
2. Include steps to reproduce, potential impact, and any suggested fix.
3. Allow up to 48 hours for an initial response.

We take all security reports seriously and will work to patch and disclose responsibly.

## Cryptographic Guarantees

This application uses **libsodium** for all cryptographic operations:

- **Key Exchange**: X25519 elliptic-curve Diffie-Hellman
- **Symmetric Encryption**: XSalsa20-Poly1305 (authenticated encryption)
- **Random Number Generation**: OS-level CSPRNG

Private keys are **never transmitted** to the server. All encryption and decryption happens entirely client-side in the browser.

## Known Limitations

- Message metadata (timing, participants) is visible to the server
- No forward secrecy on sessions (keys persist for session duration)
- No message deletion / ephemerality guarantees
