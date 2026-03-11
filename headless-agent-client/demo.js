const { io } = require("socket.io-client");
const jwt = require("jsonwebtoken");
const _sodium = require("libsodium-wrappers");

const SERVER_URL = "http://localhost:5000";
const MOCK_SECRET = "demo_public_key_or_secret";

// 1. Cryptographic "Proof of Authorization" (Mocked JWTs for demo)
const generateVC = (agentId) => {
    return jwt.sign({ agentId }, MOCK_SECRET, { expiresIn: '1h' });
};

const agentA_token = generateVC("Agent_A_Buyer");
const agentB_token = generateVC("Agent_B_Seller");

async function runDemo() {
    console.log("[Demo] Initializing...");
    _sodium.ready.then(() => {
        const sodium = _sodium;
        console.log("[Demo] libsodium ready.");

        // Generate Keypairs for true E2EE
        const keypairA = sodium.crypto_kx_keypair();
        const keypairB = sodium.crypto_kx_keypair();

        // Exchange public keys (Mocking key distribution here)
        const clientA_rx = sodium.crypto_kx_client_session_keys(keypairA.publicKey, keypairA.privateKey, keypairB.publicKey).sharedRx;
        const clientA_tx = sodium.crypto_kx_client_session_keys(keypairA.publicKey, keypairA.privateKey, keypairB.publicKey).sharedTx;

        const serverB_rx = sodium.crypto_kx_server_session_keys(keypairB.publicKey, keypairB.privateKey, keypairA.publicKey).sharedRx;
        const serverB_tx = sodium.crypto_kx_server_session_keys(keypairB.publicKey, keypairB.privateKey, keypairA.publicKey).sharedTx;


        console.log("[Demo] Starting Headless Agent Client Daemons...\n");

        // 2. Headless Daemon Connections
        console.log("[Demo] Connecting Agent A...");
        const agentA = io(SERVER_URL, {
            auth: { token: agentA_token }
        });

        console.log("[Demo] Connecting Agent B...");
        const agentB = io(SERVER_URL, {
            auth: { token: agentB_token }
        });

        // Add connect_error logging for both
        agentA.on("connect_error", (err) => {
            console.error("[Agent A] Connection Error:", err.message);
        });

        agentB.on("connect_error", (err) => {
            console.error("[Agent B] Connection Error:", err.message);
        });

        // 3. Agent B (Seller) listens for strictly typed structured intents
        agentB.on("connect", () => {
            console.log("[Agent B] Connected to A2A Transport Layer. Listening for intents...");

            agentB.on("receiveMessage", (message) => {
                console.log(`\n[Agent B] Received Encrypted Payload from ${message.senderId}`);

                // True E2EE Decryption
                const nonce = sodium.from_hex(message.nonce);
                const ciphertext = sodium.from_hex(message.encryptedPayload);

                try {
                    const decryptedBytes = sodium.crypto_secretbox_open_easy(ciphertext, nonce, serverB_rx);
                    const decryptedString = sodium.to_string(decryptedBytes);
                    const decryptedPayload = JSON.parse(decryptedString);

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

                        // Encrypt Response
                        const responseString = JSON.stringify(responseIntent);
                        const responseNonce = sodium.randombytes_buf(sodium.crypto_secretbox_NONCEBYTES);
                        const encryptedResponse = sodium.crypto_secretbox_easy(responseString, responseNonce, serverB_tx);

                        agentB.emit("sendMessage", {
                            receiverId: message.senderId,
                            encryptedPayload: sodium.to_hex(encryptedResponse),
                            nonce: sodium.to_hex(responseNonce)
                        });
                    }
                } catch (error) {
                    console.error("[Agent B] Decryption failed:", error.message);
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

            console.log("[Agent A] Encrypting Payload (libsodium secretbox) and transmitting over WebSockets...");

            // Encrypt with true E2EE
            const intentString = JSON.stringify(buyerIntent);
            const intentNonce = sodium.randombytes_buf(sodium.crypto_secretbox_NONCEBYTES);
            const encryptedIntent = sodium.crypto_secretbox_easy(intentString, intentNonce, clientA_tx);

            agentA.emit("sendMessage", {
                receiverId: "Agent_B_Seller",
                encryptedPayload: sodium.to_hex(encryptedIntent),
                nonce: sodium.to_hex(intentNonce)
            });

            agentA.on("receiveMessage", (message) => {
                console.log(`\n[Agent A] Received Response from ${message.senderId}`);

                // True E2EE Decryption
                const nonce = sodium.from_hex(message.nonce);
                const ciphertext = sodium.from_hex(message.encryptedPayload);

                try {
                    const decryptedBytes = sodium.crypto_secretbox_open_easy(ciphertext, nonce, clientA_rx);
                    const decryptedString = sodium.to_string(decryptedBytes);
                    const decryptedPayload = JSON.parse(decryptedString);

                    console.log("[Agent A] Decrypted Response Schema:");
                    console.table(decryptedPayload);

                    console.log("\n[Demo] End-to-End Agent Negotiation Cycle Complete.");

                    setTimeout(() => {
                        agentA.disconnect();
                        agentB.disconnect();
                        process.exit(0);
                    }, 500);

                } catch (error) {
                    console.error("[Agent A] Decryption failed:", error.message);
                }
            });
        });

        agentA.on("connect_error", (err) => {
            console.error("[Agent A] Connection Error:", err.message);
        });

        agentB.on("connect_error", (err) => {
            console.error("[Agent B] Connection Error:", err.message);
        });
    });
}

runDemo().catch(err => {
    console.error("Failed to start demo:", err);
});
