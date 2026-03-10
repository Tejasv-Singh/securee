require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const path = require("path");

const connectDB = require("./database");

const authRoutes = require("../routes/auth.routes");
const userRoutes = require("../routes/user.routes");
const messageRoutes = require("../routes/message.routes");
const mediaRoutes = require("../routes/media.routes");


const socketInit = require("../sockets/chat.socket");

const app = express();

app.use(cors());
app.use(express.json());

const { exec } = require("child_process");

// Serve the Visualization UI
app.use(express.static(path.join(__dirname, '../../public')));

// Demo Trigger Endpoint
app.post("/api/demo", (req, res) => {
    console.log("[Demo] Triggering Headless Agent Negotiation Burst...");

    // Path to the headless-agent-client directory relative to the src/config folder
    const runDemoCmd = 'npm run demo';
    const demoDir = path.join(__dirname, '../../../headless-agent-client');

    exec(runDemoCmd, { cwd: demoDir }, (error, stdout, stderr) => {
        if (error) {
            console.error(`[Demo] Exec error: ${error.message}`);
            return res.status(500).json({ error: 'Failed to run demo' });
        }
        if (stderr) {
            console.error(`[Demo] Stderr: ${stderr}`);
        }
        console.log(`[Demo] Script finished.`);
    });

    // Return success immediately; don't wait for execution to finish
    res.status(200).json({ status: "Demo triggered successfully." });
});

connectDB();
app.use("/api/media", mediaRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/messages", messageRoutes);

const server = http.createServer(app);

socketInit(server);

server.listen(process.env.PORT, () => {

    console.log("Server running on port", process.env.PORT);

});