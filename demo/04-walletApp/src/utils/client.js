import * as xrpl from 'xrpl'

export const NETWORK_PRESETS = [
  {
    key: 'testnet',
    label: 'XRPL Testnet',
    url: 'wss://s.altnet.rippletest.net:51233',
    supportsFaucet: true,
  },
  {
    key: 'devnet',
    label: 'XRPL Devnet',
    url: 'wss://s.devnet.rippletest.net:51233',
    supportsFaucet: true,
  },
  {
    key: 'mainnet',
    label: 'XRPL Mainnet',
    url: 'wss://xrplcluster.com',
    supportsFaucet: false,
  },
]

export const DEFAULT_NETWORK_KEY = 'testnet'
export const DEFAULT_RPC_URL =
  NETWORK_PRESETS.find((network) => network.key === DEFAULT_NETWORK_KEY)?.url ??
  NETWORK_PRESETS[0].url

export const RPC_URL_STORAGE_KEY = 'pstb.xrplRpcUrl'
export const NETWORK_KEY_STORAGE_KEY = 'pstb.xrplNetworkKey'

export function normalizeRpcUrl(url) {
  if (typeof url !== 'string') {
    return DEFAULT_RPC_URL
  }

  const trimmed = url.trim()
  return trimmed || DEFAULT_RPC_URL
}

export function getRpcUrl() {
  if (typeof window === 'undefined') {
    return DEFAULT_RPC_URL
  }

  return normalizeRpcUrl(window.localStorage.getItem(RPC_URL_STORAGE_KEY))
}

export function getStoredNetworkKey() {
  if (typeof window === 'undefined') {
    return DEFAULT_NETWORK_KEY
  }

  const stored = window.localStorage.getItem(NETWORK_KEY_STORAGE_KEY)
  return stored || DEFAULT_NETWORK_KEY
}

export function persistRpcUrl(url, networkKey = 'custom') {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.setItem(RPC_URL_STORAGE_KEY, normalizeRpcUrl(url))
  window.localStorage.setItem(NETWORK_KEY_STORAGE_KEY, networkKey)
}

export async function withClient(task, options = {}) {
  const rpcUrl = normalizeRpcUrl(options.rpcUrl ?? getRpcUrl())
  const client = new xrpl.Client(rpcUrl)

  try {
    await client.connect()
    return await task(client)
  } finally {
    if (client.isConnected()) {
      await client.disconnect()
    }
  }
}

function normalizeSignedResult(signed) {
  const txBlob =
    signed?.tx_blob ??
    signed?.signedTransaction ??
    signed?.signed_transaction ??
    null

  if (!txBlob || typeof txBlob !== 'string') {
    throw new Error('Signing failed: missing signed transaction blob.')
  }

  const hash = signed?.hash ?? signed?.txHash ?? xrpl.hashes.hashSignedTx(txBlob)
  const decoded = xrpl.decode(txBlob)

  return {
    hash,
    txHash: hash,
    tx_blob: txBlob,
    signedTransaction: txBlob,
    signed_transaction: txBlob,
    tx_json: {
      ...decoded,
      hash,
    },
  }
}

function withDefaultAccount(wallet, txData) {
  return {
    ...txData,
    Account: txData.Account ?? wallet.classicAddress,
  }
}

export async function signTransaction(seed, txData, options = {}) {
  const wallet = xrpl.Wallet.fromSeed(seed)

  return withClient(async (client) => {
    const txWithAccount = withDefaultAccount(wallet, txData)
    const prepared =
      options.autofill === false ? txWithAccount : await client.autofill(txWithAccount)
    const signed = wallet.sign(prepared)

    return {
      ...normalizeSignedResult(signed),
      preparedTx: prepared,
    }
  }, options)
}

export async function submitSignedTransaction(txBlob, options = {}) {
  return withClient(async (client) => {
    const response = await client.submitAndWait(txBlob)
    const resultCode = response.result.meta?.TransactionResult ?? 'unknown'

    return {
      result: resultCode,
      resultCode,
      validated: response.result.validated ?? true,
      ledgerIndex: response.result.ledger_index ?? null,
      meta: response.result.meta ?? null,
      response: response.result,
    }
  }, options)
}

export async function signAndSubmitTransaction(seed, txData, options = {}) {
  const wallet = xrpl.Wallet.fromSeed(seed)

  return withClient(async (client) => {
    const txWithAccount = withDefaultAccount(wallet, txData)
    const prepared =
      options.autofill === false ? txWithAccount : await client.autofill(txWithAccount)
    const signed = wallet.sign(prepared)
    const normalizedSigned = normalizeSignedResult(signed)
    const response = await client.submitAndWait(normalizedSigned.tx_blob)
    const resultCode = response.result.meta?.TransactionResult ?? 'unknown'

    return {
      ...normalizedSigned,
      preparedTx: prepared,
      result: resultCode,
      resultCode,
      validated: response.result.validated ?? true,
      ledgerIndex: response.result.ledger_index ?? null,
      meta: response.result.meta ?? null,
      response: response.result,
    }
  }, options)
}

export async function submitTx(seed, txData, options = {}) {
  const result = await signAndSubmitTransaction(seed, txData, options)

  if (result.resultCode !== 'tesSUCCESS') {
    throw new Error(`Transaction failed: ${result.resultCode}`)
  }

  return {
    hash: result.hash,
    result: result.resultCode,
    response: result.response,
  }
}

export function walletFromSeed(seed) {
  return xrpl.Wallet.fromSeed(seed)
}
