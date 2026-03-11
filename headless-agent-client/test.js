const { io } = require("socket.io-client");
console.log("Starting test...");
const socket = io("http://localhost:5000");
socket.on("connect", () => {
    console.log("Connected!");
    process.exit(0);
});
socket.on("connect_error", (err) => {
    console.error("Connection error:", err.message);
    process.exit(1);
});
setTimeout(() => {
    console.log("Timeout.");
    process.exit(1);
}, 2000);
