# 04-walletApp

Demo XRPL wallet (import/generation + send/receive XRP) with WalletConnect Wallet SDK integration.

## Installation

```bash
cd demo/04-walletApp
npm install
```

Packages added from WalletConnect docs:

```bash
npm install @reown/walletkit @walletconnect/utils @walletconnect/core
```

## Environment variable

Create a local env file and set your WalletConnect Cloud Project ID:

```bash
cp .env.example .env
```

Then edit `.env` and set:

```bash
VITE_WALLETCONNECT_PROJECT_ID=YOUR_REAL_PROJECT_ID
```

Get the Project ID from: https://dashboard.walletconnect.com

## Run

```bash
npm run dev
```

## WalletConnect usage in the UI

- Paste a `wc:...` URI into the WalletConnect section and click `Pair URI`.
- Or open the wallet with `?uri=wc:...` in the URL to auto-pair.
- Approve/reject proposals in the wallet panel.
- Active sessions can be disconnected from the same panel.
