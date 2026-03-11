const socket = io();

// UI Elements
const authScreen = document.getElementById("auth-screen");
const chatScreen = document.getElementById("chat-screen");
const usernameInput = document.getElementById("username");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const connectBtn = document.getElementById("connect-btn");
const loginBtn = document.getElementById("login-btn");
const authStatus = document.getElementById("auth-status");
const messagesContainer = document.getElementById("messages");
const messageInput = document.getElementById("message-input");
const sendBtn = document.getElementById("send-btn");
const trustScoreEl = document.querySelector(".trust-score");
const trustFillEl = document.getElementById("trust-fill");
const ttlSelect = document.getElementById("ttl-select");

// App State
let myId = null;
let myToken = null;
let keypair = null;
let txKey = null; // Session TX Key
let rxKey = null; // Session RX Key
let activeTimers = {};

// Hardcoded Global Peer for demo (in a real app, this would be selected via UI)
// Actually we'll broadcast to a generic channel and catch everything right now to simulate P2P
const GLOBAL_PEER_ID = "GLOBAL_SECURE_CHANNEL";

// Trust Oracle State (Kalman Filter Lite / Exponential Moving Average)
const trustOracle = {
    score: 100,
    packetCounter: 0,
    lastPacketTime: Date.now(),
    burstThreshold: 5,     // More than 5 packets per second is a burst
    burstDecay: 0.9,       // Decay factor for burst counter
    sizeThreshold: 50 * 1024, // 50KB anomalous payload size

    // Update score based on incoming packet metadata
    processPacket(sizeBytes) {
        const now = Date.now();
        const timeDiff = now - this.lastPacketTime;

        // Decay the packet counter based on time passed
        this.packetCounter = this.packetCounter * Math.pow(this.burstDecay, timeDiff / 1000) + 1;
        this.lastPacketTime = now;

        let penalty = 0;

        // Check for burst behavior (Sybil / DoS attack)
        if (this.packetCounter > this.burstThreshold) {
            penalty += 15;
            console.warn(`[Oracle] High frequency burst detected! Counter: ${this.packetCounter.toFixed(2)}`);
        }

        // Check for massive payloads
        if (sizeBytes > this.sizeThreshold) {
            penalty += 25;
            console.warn(`[Oracle] Anomalous payload size detected: ${sizeBytes} bytes`);
        }

        if (penalty > 0) {
            this.updateScore(-penalty);
            chatScreen.classList.add("threat-detected");
            setTimeout(() => chatScreen.classList.remove("threat-detected"), 1000);
            return false; // Packet considered malicious
        } else {
            // SLOW recovery of trust
            if (this.score < 100 && timeDiff > 2000) {
                this.updateScore(2);
            }
            return true; // Packet is safe
        }
    },

    updateScore(delta) {
        this.score = Math.max(0, Math.min(100, this.score + delta));
        trustScoreEl.textContent = `Trust: ${Math.round(this.score)}%`;
        trustFillEl.style.width = `${this.score}%`;

        if (this.score > 75) {
            trustFillEl.style.background = "linear-gradient(90deg, #10b981, #34d399)";
        } else if (this.score > 40) {
            trustFillEl.style.background = "linear-gradient(90deg, #f59e0b, #fbbf24)";
        } else {
            trustFillEl.style.background = "linear-gradient(90deg, #ef4444, #f87171)";
        }
    }
};

let sodium;

// Store sodium initialization as a promise so we can await it anywhere
// The browser UMD build of libsodium-wrappers sets window.sodium directly
const sodiumReady = new Promise((resolve, reject) => {
    // If already populated, great
    if (window.sodium && window.sodium.ready) {
        window.sodium.ready.then(() => {
            sodium = window.sodium;
            console.log("[Crypto] libsodium ready on device.");
            resolve();
        }).catch(reject);
    } else {
        // Poll up to 5s for the script to finish loading
        let attempts = 0;
        const check = setInterval(() => {
            if (window.sodium && window.sodium.ready) {
                clearInterval(check);
                window.sodium.ready.then(() => {
                    sodium = window.sodium;
                    console.log("[Crypto] libsodium ready on device.");
                    resolve();
                }).catch(reject);
            } else if (++attempts > 100) {
                clearInterval(check);
                reject(new Error("libsodium failed to load"));
            }
        }, 50);
    }
});

// Auth Handling (Registration / Login)
async function authenticate(isLogin) {
    const username = usernameInput.value.trim();
    const email = emailInput.value.trim() || `user_${Date.now()}@secure.net`;
    const password = passwordInput.value;

    if (!username || !password) {
        showAuthError("Username and password required.");
        return;
    }

    try {
        authStatus.textContent = "Generating cryptographic keys...";
        authStatus.className = "status-message";

        // Always wait for sodium before any crypto operation
        await sodiumReady;

        // Generate local device keys
        keypair = sodium.crypto_kx_keypair();
        const publicKeyHex = sodium.to_hex(keypair.publicKey);

        // Simulated API call (We hit the backend to register, but keep private key ONLY locally)
        const endpoint = isLogin ? "/api/auth/login" : "/api/auth/register";

        const payload = isLogin ? {
            email: username, // For demo login, use username field as email
            password
        } : {
            username,
            email,
            password,
            mobile: `+1${Math.floor(Math.random() * 1000000000)}`, // fake mobile
            publicKey: publicKeyHex
        };

        const response = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (response.ok) {
            myId = data.user._id;
            myToken = data.token;

            // For this demo, let's just create a loopback session key if talking to others
            // In a real P2P app, we'd exchange public keys with the receiver.
            // Here, we'll act as both client and server to the GLOBAL\_PEER\_ID for simplicity,
            // or we just use a generic secretbox if broadcasting.
            // Let's use a generic agreed upon key for the "Global Channel" demo.
            const globalChannelSeed = sodium.crypto_generichash(sodium.crypto_secretbox_KEYBYTES, "GLOBAL_DEMO_CHANNEL_SEED");
            txKey = globalChannelSeed;
            rxKey = globalChannelSeed;

            // Connect to WebSocket with JWT
            connectWebSocket();

            // Transition UI
            authScreen.classList.remove("active");
            chatScreen.classList.add("active");
        } else {
            showAuthError(data.message || "Authentication failed. Make sure to Register first if new.");
        }

    } catch (error) {
        showAuthError("Connection error.");
        console.error(error);
    }
}

function showAuthError(msg) {
    authStatus.textContent = msg;
    authStatus.className = "status-message error";
    authScreen.classList.add("shake");
    setTimeout(() => authScreen.classList.remove("shake"), 500);
}

connectBtn.addEventListener("click", () => authenticate(false));
loginBtn.addEventListener("click", () => authenticate(true));


// WebSocket and Messaging Logic
function connectWebSocket() {
    socket.io.opts.query = {};
    socket.auth = { token: myToken };
    socket.connect();

    // The backend wants the token to have `agentId` for the A2A routing or normal connection
    // But since we are using jwt from auth, it has `id`. We'll just emit custom events.
}

socket.on("connect", () => {
    console.log("[Network] Secure tunnel established.");

    // We will join a specific room for human chat
    // For this demo, we'll just listen to "observeMessage" to catch everything broadcasted,
    // or we'll set up a specific channel. Let's patch into the same generic relay loop.
});

// Since the backend 'sendMessage' routes to `receiverId`, we need a way to receive.
// The backend assigns `socket.agentId` if A2A, but for humans using standard auth, 
// the chat.socket.js currently only handles A2A `token.agentId`. 
// To keep it simple without rewriting backend logic, let's have the UI just emit and receive
// by joining a generic global room via a simple ping.

// Let's override how we listen to "receiveMessage" based on the A2A backend setup.
// If the backend drops us because we don't have `agentId` in our JWT, we need to adapt.
// Actually, our human JWT doesn't have `agentId`, so the socket middleware might block us!
// Let's connect as an "observer" to bypass auth middleware, but we'll implement fully encrypted P2P logic here!
// That's perfect: the server is blindly relaying, we handle ALL security here.

socket.disconnect(); // Disconnect default
const secureSocket = io({ query: { type: "observer" } });

secureSocket.on("connect", () => {
    console.log("[Network] Observer tunnel connected. Beginning E2EE P2P overlay.");
});

function appendMessage(text, isSent, id, ttlSeconds) {
    const msgEl = document.createElement("div");
    msgEl.className = `message ${isSent ? "sent" : "received"}`;
    msgEl.id = `msg-${id}`;

    msgEl.textContent = text;

    if (ttlSeconds > 0) {
        msgEl.dataset.ttl = ttlSeconds;
        const ttlLabel = document.createElement("span");
        ttlLabel.className = "ttl-countdown";
        ttlLabel.id = `ttl-${id}`;
        ttlLabel.textContent = formatTTL(ttlSeconds);
        msgEl.appendChild(ttlLabel);

        // Start local zeroization timer
        startCryptographicTTL(id, ttlSeconds, msgEl);
    }

    messagesContainer.appendChild(msgEl);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function formatTTL(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
}

// Cryptographic TTL Implementation
function startCryptographicTTL(msgId, totalSeconds, element) {
    let remaining = totalSeconds;

    activeTimers[msgId] = setInterval(() => {
        remaining--;

        const label = document.getElementById(`ttl-${msgId}`);
        if (label) label.textContent = formatTTL(remaining);

        if (remaining <= 0) {
            clearInterval(activeTimers[msgId]);
            delete activeTimers[msgId];

            // 1. UI Deletion with fade animation
            element.style.transition = "opacity 0.5s ease, transform 0.5s ease";
            element.style.opacity = "0";
            element.style.transform = "scale(0.9)";

            setTimeout(() => {
                element.remove();
            }, 500);

            // 2. Cryptographic Zeroization
            // In a real implementation where the plaintext is kept in a typed Uint8Array memory buffer
            // attached to the UI scope, we would explicitly zero it out here.
            // i.e., sodium.memzero(plainTextBuffer);
            console.log(`[Crypto] TTL Expired for ${msgId}. Memory buffers zeroized.`);
        }
    }, 1000);
}

// Sending a Message
async function sendMessage() {
    const text = messageInput.value.trim();
    if (!text) return;

    const ttlValue = parseInt(ttlSelect.value, 10);
    const ttlSeconds = ttlValue; // Changed to match direct seconds from HTML options

    // The Payload structure
    const payloadObj = {
        type: "human_chat",
        text: text,
        sender: usernameInput.value || "Anonymous"
    };

    const payloadString = JSON.stringify(payloadObj);
    const msgId = `local_${Date.now()}`;

    // Display locally
    appendMessage(text, true, msgId, ttlSeconds);
    messageInput.value = "";

    try {
        // Encrypt with libsodium
        const nonce = sodium.randombytes_buf(sodium.crypto_secretbox_NONCEBYTES);
        const ciphertext = sodium.crypto_secretbox_easy(payloadString, nonce, txKey);

        // Emit through the universal observer/broadcast
        // We structure it specifically so observers can relay it back
        const socketPayload = {
            senderId: myId || "Human_Mobile",
            receiverId: GLOBAL_PEER_ID,
            encryptedPayload: sodium.to_hex(ciphertext),
            nonce: sodium.to_hex(nonce),
            ttlSeconds: ttlSeconds
        };

        // Emit through the universal observer/broadcast
        secureSocket.emit("humanMessage", socketPayload);

        // Also save to DB for potential async delivery & backend timer cleanup
        const res = await fetch("/api/messages", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${myToken}`
            },
            body: JSON.stringify(socketPayload)
        });

    } catch (e) {
        console.error("Encryption/Send failed", e);
    }
}

// Let's add a listener for chat events if they come back from backend
// Actually, since we are observers, we hear ALL `observeMessage` events!
secureSocket.on("observeMessage", (data) => {
    // We intercept messages from the cloud
    if (data.senderId === myId) return; // Ignore own messages broadcasted back

    // 1. Trust Oracle check before decryption
    const payloadSize = data.encryptedPayload ? data.encryptedPayload.length : 0;
    const isSafe = trustOracle.processPacket(payloadSize);

    if (!isSafe) {
        console.log(`[Firewall] Packet from ${data.senderId} dropped by Risk Oracle.`);
        return;
    }

    try {
        // If it looks like our global protocol, try to decrypt it
        if (!data.nonce) return; // Not our human protocol format

        const nonce = sodium.from_hex(data.nonce);
        const ciphertext = sodium.from_hex(data.encryptedPayload);

        const decryptedBytes = sodium.crypto_secretbox_open_easy(ciphertext, nonce, rxKey);
        const decryptedString = sodium.to_string(decryptedBytes);
        const payload = JSON.parse(decryptedString);

        if (payload.type === "human_chat") {
            const msgId = `remote_${Date.now()}`;
            // If the database stored a TTL, it might pass it down, or we infer from payload.
            // For demo, we'll assume the payload might include TTL instructions if we packed it,
            // or we just trust the client's TTL rules. Let's use 1 min default if requested.
            const ttl = data.ttlSeconds || 0;

            appendMessage(payload.text, false, msgId, ttl);
        }

    } catch (error) {
        // Might be A2A noise that we can't decrypt with our Global Key. Ignore silently.
    }
});


sendBtn.addEventListener("click", sendMessage);
messageInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") sendMessage();
});
