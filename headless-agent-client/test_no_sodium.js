console.log("Starting test without sodium");
const { io } = require("socket.io-client");
const jwt = require("jsonwebtoken");

const SERVER_URL = "http://localhost:5000";
const MOCK_SECRET = "demo_public_key_or_secret";

const generateVC = (agentId) => {
    return jwt.sign({ agentId }, MOCK_SECRET, { expiresIn: '1h' });
};

const agentA_token = generateVC("Agent_A_Buyer");
const agentA = io(SERVER_URL, {
    auth: { token: agentA_token }
});

agentA.on("connect", () => {
    console.log("Agent A Connected without Sodium");
    setTimeout(() => process.exit(0), 1000);
});

agentA.on("connect_error", (err) => {
    console.log("Error:", err.message);
    process.exit(1);
});
