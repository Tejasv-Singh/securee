const jwt = require("jsonwebtoken");
const socketIO = require("socket.io");
// const Message = require("../models/message.model");
// const User = require("../models/user.model");

module.exports = (server) => {

  const io = socketIO(server, {
    cors: { origin: "*" }
  });

  // A2A "Proof of Authorization" Handshake Verification
  io.use(async (socket, next) => {
    try {
      // Allow the Visualization Dashboard to connect without a token
      if (socket.handshake.query && socket.handshake.query.type === "observer") {
        socket.isObserver = true;
        return next();
      }

      const token = socket.handshake.auth.token;
      if (!token) {
        return next(new Error("Authentication error: Connection dropped. No token provided."));
      }

      // Decode without verification first to find the claiming Agent's ID
      const decoded = jwt.decode(token);
      if (!decoded || !decoded.agentId) {
        return next(new Error("Authentication error: Invalid token format."));
      }

      // Verify the signature against the Agent's registered public key (or symmetric secret fallback)
      jwt.verify(token, "demo_public_key_or_secret", (err, verified) => {
        if (err) {
          console.log(`[A2A layer] Connection dropped for agent ${decoded.agentId} due to bad signature.`);
          return next(new Error("Authentication error: Signature verification failed."));
        }
        socket.agent = verified;
        next();
      });

    } catch (error) {
      return next(new Error("Authentication error: Internal server error"));
    }
  });


  io.on("connection", (socket) => {

    if (socket.isObserver) {
      console.log(`[UI Dashboard / Mobile Node] Observer connected`);
      socket.join("observers");

      // Permit observers (Mobile Prototype) to relay encrypted messages
      socket.on("humanMessage", (data) => {
        io.to("observers").emit("observeMessage", {
          senderId: data.senderId,
          receiverId: data.receiverId,
          encryptedPayload: data.encryptedPayload,
          nonce: data.nonce,
          ttlSeconds: data.ttlSeconds,
          timestamp: Date.now()
        });
        console.log(`[Mobile Relay] Relayed encrypted human message from ${data.senderId}`);
      });
      return;
    }

    console.log(`[A2A Transport] Agent connected: ${socket.agent.agentId}`);

    // Join room for routing
    socket.join(socket.agent.agentId);

    // Broadcast connection to UI
    io.to("observers").emit("agentConnected", { agentId: socket.agent.agentId });

    socket.on("sendMessage", async (data) => {
      const timestamp = Date.now();

      // 1. High-frequency relay: Emit immediately to the recipient without blocking on DB write
      io.to(data.receiverId).emit("receiveMessage", {
        senderId: socket.agent.agentId,
        encryptedPayload: data.encryptedPayload, // Typed JSON/Protobuf payload goes here
        nonce: data.nonce,
        timestamp: timestamp
      });

      // 2. Broadcast to Visualization Dashboard "Observers"
      io.to("observers").emit("observeMessage", {
        senderId: socket.agent.agentId,
        receiverId: data.receiverId,
        encryptedPayload: data.encryptedPayload,
        timestamp: timestamp
      });

      // 3. Fire-and-forget log to Mongo mock.
      console.log(`[A2A Transport] Relayed rapid intent from ${socket.agent.agentId} to ${data.receiverId}`);
    });

    socket.on("disconnect", () => {
      console.log(`[A2A Transport] Agent disconnected: ${socket.agent.agentId}`);
      io.to("observers").emit("agentDisconnected", { agentId: socket.agent.agentId });
    });

  });

};