# 04-walletApp

XRPL web wallet for PSTB with:

- wallet import and faucet-backed wallet generation
- endpoint selection for Testnet, Devnet, Mainnet, or a custom WebSocket server
- dedicated feature tabs for payments, trust lines, DEX, AMM, escrow, checks, NFTs, DID, payment channels, and account management
- WalletConnect wallet mode
- a transaction studio with templates covering the XRPL transaction reference
- an API explorer covering the XRPL public HTTP / WebSocket API methods

The advanced coverage is based on the XRPL docs pages for:

- `https://xrpl.org/docs/references/protocol/transactions/types`
- `https://xrpl.org/docs/references/http-websocket-apis/public-api-methods`

## Install

```bash
cd demo/04-walletApp
npm install
```

## Environment

WalletConnect needs a project id:

```bash
cp .env.example .env
```

Then set:

```bash
VITE_WALLETCONNECT_PROJECT_ID=YOUR_REAL_PROJECT_ID
```

## Run

```bash
npm run dev
```

## Verification

```bash
npm run build
npm run lint
```
