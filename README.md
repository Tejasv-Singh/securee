# Secure Chat — End-to-End Encrypted Messaging Platform

A real-time, end-to-end encrypted chat application built with Node.js, Socket.IO, and libsodium. Features a headless agent client for programmatic access and a mobile-first web UI.

## Architecture

```
secure_hack/
├── secure-chat-backend/     # Express + Socket.IO server
│   ├── src/
│   │   ├── controllers/     # Auth & user management
│   │   ├── sockets/        # Real-time message routing
│   │   ├── routes/         # REST API endpoints
│   │   └── config/         # DB & server config
│   └── public/             # Browser client UI
│       ├── mobile.html     # Mobile-first chat interface
│       ├── mobile.js       # E2E crypto logic (libsodium)
│       └── mobile.css      # Dark theme responsive styles
└── headless-agent-client/   # Programmatic chat client
    ├── demo.js             # Full agent negotiation demo
    ├── test.js             # Basic connectivity tests
    └── test_no_sodium.js   # Sodium-free connection test
```

## Features

- 🔐 **End-to-end encryption** using libsodium (X25519 + XSalsa20-Poly1305)
- 📱 **Mobile-first UI** with dark theme and responsive design
- 🤖 **Headless agent client** for automated/programmatic chat sessions
- 🔑 **JWT authentication** with secure token validation
- ⚡ **Real-time messaging** via Socket.IO with room support

## Getting Started

### Backend Server

```bash
cd secure-chat-backend
npm install
npm start
```

### Headless Agent Client

```bash
cd headless-agent-client
npm install
node demo.js        # Full negotiation demo
node test.js        # Basic connectivity test
node test_no_sodium.js  # Test without libsodium
```

## Cryptography

All messages are encrypted client-side using [libsodium](https://libsodium.org/):
- Key exchange: **X25519** (Curve25519 Diffie-Hellman)
- Encryption: **XSalsa20-Poly1305** authenticated encryption
- Keys never leave the client device

## API

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register new user |
| POST | `/api/auth/login` | Login and get JWT |
| GET | `/api/demo/run` | Trigger headless agent demo |

## License

MIT
