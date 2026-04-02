const xrpl = require("xrpl");

const client = new xrpl.Client("wss://s.altnet.rippletest.net:51233");

client.on("connected", () => {
  console.log("Connected to Testnet");
});

client.on("disconnected", () => {
  console.log("Disconnected from Testnet");
});

client.on("error", (error) => {
  console.error("Error:", error);
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  try {
    await client.connect();
    await sleep(5000);
  } finally {
    if (client.isConnected()) {
      await client.disconnect();
    }
  }
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
