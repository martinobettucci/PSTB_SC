const xrpl = require("xrpl");

const client = new xrpl.Client("wss://s.altnet.rippletest.net:51233");
var walletTestNet;

client.on("connected", () => {
  console.log("Connected to Testnet");

  // Create a new wallet
  walletTestNet = xrpl.Wallet.generate();
  console.log("New Wallet Address:", walletTestNet.classicAddress);
  console.log("New Wallet Secret:", walletTestNet.seed);
});

client.on("disconnected", () => {
  console.log("Disconnected from Testnet");
});

client.on("error", (error) => {
  console.error("Error:", error);
});

async function main() {
  try {
    await client.connect();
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
