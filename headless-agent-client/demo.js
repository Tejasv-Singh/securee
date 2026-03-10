const { io } = require("socket.io-client");
const jwt = require("jsonwebtoken");

const SERVER_URL = "http://localhost:5000";
const MOCK_SECRET = "demo_public_key_or_secret";

// 1. Cryptographic "Proof of Authorization" (Mocked JWTs for demo)
const generateVC = (agentId) => {
    return jwt.sign({ agentId }, MOCK_SECRET, { expiresIn: '1h' });
};

const agentA_token = generateVC("Agent_A_Buyer");
const agentB_token = generateVC("Agent_B_Seller");

console.log("[Demo] Starting Headless Agent Client Daemons...\n");

// 2. Headless Daemon Connections
const agentA = io(SERVER_URL, {
    auth: { token: agentA_token }
});

const agentB = io(SERVER_URL, {
    auth: { token: agentB_token }
});

// 3. Agent B (Seller) listens for strictly typed structured intents
agentB.on("connect", () => {
    console.log("[Agent B] Connected to A2A Transport Layer. Listening for intents...");

    agentB.on("receiveMessage", (message) => {
        console.log(`\n[Agent B] Received Encrypted Payload from ${message.senderId}`);

        // Simulating decryption and parsing typed JSON (Protobuf equivalent)
        const decryptedPayload = JSON.parse(message.encryptedPayload);

        console.log("[Agent B] Decrypted Intent Schema:");
        console.table(decryptedPayload);

        if (decryptedPayload.intent === "NegotiatePrice") {
            console.log(`[Agent B] Processing strictly typed intent: Negotiating for item ${decryptedPayload.item}...`);

            // Agent B automatically responds with a structured response
            const responseIntent = {
                intent: "OfferPrice",
                item: decryptedPayload.item,
                currency: "USD",
                offered_amount: 850.00,
                status: "counter_offer"
            };

            console.log("[Agent B] Sending structured response...");
            agentB.emit("sendMessage", {
                receiverId: message.senderId,
                encryptedPayload: JSON.stringify(responseIntent) // Simulating encryption
            });
        }
    });
});

// 4. Agent A (Buyer) connects and initiates the high-frequency burst
agentA.on("connect", () => {
    console.log("[Agent A] Connected to A2A Transport Layer.");

    // Simulate Protobuf / Strictly Typed JSON intent for Negotiation
    const buyerIntent = {
        intent: "NegotiatePrice",
        item: "NVIDIA_H100_LEASE",
        currency: "USD",
        target_price: 800.00,
        max_price: 900.00
    };

    console.log("\n[Agent A] Serializing Intent (Protobuf/JSON) -> NegotiatePrice");
    console.table(buyerIntent);

    console.log("[Agent A] Encrypting Payload (AES-256-GCM) and transmitting over WebSockets...");

    // Send over socket mimicking an encrypted payload
    agentA.emit("sendMessage", {
        receiverId: "Agent_B_Seller",
        encryptedPayload: JSON.stringify(buyerIntent)
    });

    agentA.on("receiveMessage", (message) => {
        console.log(`\n[Agent A] Received Response from ${message.senderId}`);
        const decryptedPayload = JSON.parse(message.encryptedPayload);
        console.log("[Agent A] Decrypted Response Schema:");
        console.table(decryptedPayload);

        console.log("\n[Demo] End-to-End Agent Negotiation Cycle Complete.");

        setTimeout(() => {
            agentA.disconnect();
            agentB.disconnect();
            process.exit(0);
        }, 500);
    });
});

agentA.on("connect_error", (err) => {
    console.error("[Agent A] Connection Error:", err.message);
});

agentB.on("connect_error", (err) => {
    console.error("[Agent B] Connection Error:", err.message);
});
