const socket = io({
    query: { type: "observer" }
});

const networkStream = document.getElementById("network-stream");
const statusA = document.getElementById("status-a");
const statusB = document.getElementById("status-b");
const logA = document.getElementById("log-a");
const logB = document.getElementById("log-b");

// Syntax Highlighting for JSON
function syntaxHighlight(json) {
    if (typeof json != 'string') {
        json = JSON.stringify(json, undefined, 2);
    }
    json = json.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return json.replace(/("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g, function (match) {
        var cls = 'json-number';
        if (/^"/.test(match)) {
            if (/:$/.test(match)) {
                cls = 'json-key';
            } else {
                cls = 'json-string';
            }
        } else if (/true|false/.test(match)) {
            cls = 'json-boolean';
        } else if (/null/.test(match)) {
            cls = 'json-null';
        }
        return '<span class="' + cls + '">' + match + '</span>';
    });
}

// Format the Encrypted Stream
function addNetworkPacket(data) {
    const packet = document.createElement("div");

    // Determine direction for styling
    if (data.senderId === "Agent_A_Buyer") {
        packet.className = "packet from-a";
    } else {
        packet.className = "packet from-b";
    }

    const time = new Date(data.timestamp).toISOString().split('T')[1].slice(0, 12);

    packet.innerHTML = `
        <div class="packet-meta">
            <span>[${time}] ${data.senderId} → ${data.receiverId}</span>
            <span>Bytes: ${new Blob([data.encryptedPayload]).size}</span>
        </div>
        <div class="encrypted-data">${data.encryptedPayload.substring(0, 60)}...[ENCRYPTED]</div>
    `;

    networkStream.appendChild(packet);
    networkStream.scrollTop = networkStream.scrollHeight;
}

// Agent Connections
socket.on("agentConnected", (data) => {
    if (data.agentId === "Agent_A_Buyer") {
        statusA.className = "badge online";
        statusA.textContent = "Online";
        logA.innerHTML = "Agent connected. Awaiting intents...";
    } else if (data.agentId === "Agent_B_Seller") {
        statusB.className = "badge online";
        statusB.textContent = "Online";
        logB.innerHTML = "Agent connected. Awaiting intents...";
    }
});

socket.on("agentDisconnected", (data) => {
    if (data.agentId === "Agent_A_Buyer") {
        statusA.className = "badge offline";
        statusA.textContent = "Offline";
    } else if (data.agentId === "Agent_B_Seller") {
        statusB.className = "badge offline";
        statusB.textContent = "Offline";
    }
});

// Observe Traffic
socket.on("observeMessage", (data) => {
    // 1. Add to Network Stream
    addNetworkPacket(data);

    // 2. Decode and display in the appropriate Agent's window
    // Simulate decryption for the UI (since the payload is actually just JSON stringified in our demo!)
    setTimeout(() => {
        try {
            const parsed = JSON.parse(data.encryptedPayload);
            const coloredJSON = syntaxHighlight(parsed);

            if (data.senderId === "Agent_A_Buyer") {
                logA.innerHTML = coloredJSON;
            } else if (data.senderId === "Agent_B_Seller") {
                logB.innerHTML = coloredJSON;
            }
        } catch (e) {
            console.error("Could not parse payload for UI display.");
        }
    }, 500); // Artificial delay to watch the packet fly first
});

// Demo Button Logic
document.addEventListener("DOMContentLoaded", () => {
    const demoBtn = document.getElementById("run-demo-btn");

    if (demoBtn) {
        demoBtn.addEventListener("click", async () => {
            try {
                // Disable button quickly to prevent spam
                demoBtn.disabled = true;
                demoBtn.textContent = "Running...";
                demoBtn.classList.add("running");

                const response = await fetch("/api/demo", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    }
                });

                if (response.ok) {
                    console.log("Demo triggered successfully from UI.");
                } else {
                    console.error("Failed to trigger demo from UI.");
                }

                // Re-enable after a short delay (demo takes ~1-2 seconds)
                setTimeout(() => {
                    demoBtn.disabled = false;
                    demoBtn.textContent = "Run Demo";
                    demoBtn.classList.remove("running");
                }, 3000);

            } catch (error) {
                console.error("Error triggering demo:", error);
                demoBtn.disabled = false;
                demoBtn.textContent = "Run Demo";
                demoBtn.classList.remove("running");
            }
        });
    }
});
