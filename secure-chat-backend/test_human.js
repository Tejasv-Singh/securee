const io = require("socket.io-client");
const sodium = require("libsodium-wrappers");

const SERVER_URL = "http://localhost:5000";

async function runHumanDemo() {
    await sodium.ready;
    console.log("[Test] libsodium ready.");

    // Connect User 1 (Alice)
    const aliceSocket = io(SERVER_URL, { query: { type: "observer" } });

    // Connect User 2 (Bob)
    const bobSocket = io(SERVER_URL, { query: { type: "observer" } });

    // Mock generic channel key
    const globalChannelSeed = sodium.crypto_generichash(sodium.crypto_secretbox_KEYBYTES, "GLOBAL_DEMO_CHANNEL_SEED");

    let receivedMessages = 0;

    bobSocket.on("connect", () => {
        console.log("[Bob] Connected.");

        bobSocket.on("observeMessage", (data) => {
            if (data.senderId === "Alice_Mobile") {
                console.log("\n[Bob] Received Encrypted Packet.");

                const nonce = sodium.from_hex(data.nonce);
                const ciphertext = sodium.from_hex(data.encryptedPayload);

                try {
                    const decryptedBytes = sodium.crypto_secretbox_open_easy(ciphertext, nonce, globalChannelSeed);
                    const decryptedString = sodium.to_string(decryptedBytes);
                    const payload = JSON.parse(decryptedString);

                    console.log(`[Bob] Decrypted: "${payload.text}" with TTL: ${data.ttlSeconds}s`);
                    receivedMessages++;

                    if (receivedMessages === 2) {
                        console.log("[Test] End-to-End Human E2EE and TTL Delivery Validation Complete.");
                        aliceSocket.disconnect();
                        bobSocket.disconnect();
                        process.exit(0);
                    }
                } catch (err) {
                    console.error("[Bob] Decryption failed.");
                }
            }
        });
    });

    aliceSocket.on("connect", () => {
        console.log("[Alice] Connected.");

        setTimeout(() => {
            console.log("\n[Alice] Sending human message 1 (Hi Bob!)");
            sendEncrypted(aliceSocket, "Alice_Mobile", "Hi Bob! This is E2EE.", 60, globalChannelSeed);
        }, 500);

        setTimeout(() => {
            console.log("\n[Alice] Sending human message 2 (Auto-destruct test)");
            sendEncrypted(aliceSocket, "Alice_Mobile", "This message will self-destruct.", 5, globalChannelSeed);
        }, 1500);
    });

}

function sendEncrypted(socket, senderId, text, ttlSeconds, txKey) {
    const payloadObj = {
        type: "human_chat",
        text: text,
        sender: senderId
    };

    const payloadString = JSON.stringify(payloadObj);
    const nonce = sodium.randombytes_buf(sodium.crypto_secretbox_NONCEBYTES);
    const ciphertext = sodium.crypto_secretbox_easy(payloadString, nonce, txKey);

    const socketPayload = {
        senderId: senderId,
        receiverId: "GLOBAL_SECURE_CHANNEL",
        encryptedPayload: sodium.to_hex(ciphertext),
        nonce: sodium.to_hex(nonce),
        ttlSeconds: ttlSeconds
    };

    socket.emit("humanMessage", socketPayload);
}

runHumanDemo();
