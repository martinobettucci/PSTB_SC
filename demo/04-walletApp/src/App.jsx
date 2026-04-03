import { useEffect, useRef, useState } from 'react'
import { Core } from '@walletconnect/core'
import { WalletKit } from '@reown/walletkit'
import { buildApprovedNamespaces, getSdkError } from '@walletconnect/utils'
import * as xrpl from 'xrpl'
import './App.css'

const TESTNET_URL = 'wss://s.altnet.rippletest.net:51233'
const WALLET_STORAGE_KEY = 'demo04.persistedWallet'
const WALLETCONNECT_PROJECT_ID = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID

function formatXrpAmountFromDrops(drops) {
  if (typeof drops !== 'string') {
    return '0'
  }

  return xrpl.dropsToXrp(drops)
}

function formatTimestampFromRippleDate(rippleDate) {
  if (typeof rippleDate !== 'number') {
    return 'Unknown date'
  }

  const unixMillis = xrpl.rippleTimeToUnixTime(rippleDate)
  return new Date(unixMillis).toLocaleString()
}

function formatExpiryFromUnixSeconds(unixSeconds) {
  if (typeof unixSeconds !== 'number') {
    return 'Unknown'
  }

  return new Date(unixSeconds * 1000).toLocaleString()
}

function getActiveSessionsFromWalletKit(walletKit) {
  return Object.values(walletKit.getActiveSessions())
}

function buildSupportedNamespacesForWallet(proposal, walletAddress) {
  const requestedNamespaces = {
    ...(proposal.requiredNamespaces ?? {}),
    ...(proposal.optionalNamespaces ?? {}),
  }

  const supportedNamespaces = {}

  for (const [namespaceKey, namespaceValue] of Object.entries(requestedNamespaces)) {
    const chains = Array.isArray(namespaceValue.chains) ? namespaceValue.chains : []
    const methods = Array.isArray(namespaceValue.methods) ? namespaceValue.methods : []
    const events = Array.isArray(namespaceValue.events) ? namespaceValue.events : []

    if (!chains.length) {
      continue
    }

    supportedNamespaces[namespaceKey] = {
      chains,
      methods,
      events,
      accounts: chains.map((chain) => `${chain}:${walletAddress}`),
    }
  }

  return supportedNamespaces
}

async function withClient(task) {
  const client = new xrpl.Client(TESTNET_URL)

  try {
    await client.connect()
    return await task(client)
  } finally {
    if (client.isConnected()) {
      await client.disconnect()
    }
  }
}

async function fetchAccountBalanceXrp(address) {
  return withClient(async (client) => {
    const response = await client.request({
      command: 'account_info',
      account: address,
    })

    return formatXrpAmountFromDrops(response.result.account_data.Balance)
  })
}

async function fetchIncomingPayments(address) {
  return withClient(async (client) => {
    const response = await client.request({
      command: 'account_tx',
      account: address,
      ledger_index_min: -1,
      ledger_index_max: -1,
      limit: 20,
      forward: false,
    })

    const incomingPayments = response.result.transactions
      .filter((entry) => entry.validated && entry.meta?.TransactionResult === 'tesSUCCESS')
      .map((entry) => entry.tx ?? entry.tx_json)
      .filter(
        (tx) =>
          tx &&
          typeof tx === 'object' &&
          tx.TransactionType === 'Payment' &&
          tx.Destination === address,
      )
      .map((tx) => {
        const amount =
          typeof tx.Amount === 'string'
            ? `${formatXrpAmountFromDrops(tx.Amount)} XRP`
            : typeof tx.DeliverMax === 'string'
              ? `${formatXrpAmountFromDrops(tx.DeliverMax)} XRP`
              : 'Token payment'

        return {
          hash: tx.hash,
          from: tx.Account,
          amount,
          dateLabel: formatTimestampFromRippleDate(tx.date),
        }
      })

    return incomingPayments
  })
}

async function createAndFundWallet() {
  return withClient(async (client) => {
    const wallet = (await client.fundWallet()).wallet
    const accountInfo = await client.request({
      command: 'account_info',
      account: wallet.classicAddress,
    })
    const balanceXrp = formatXrpAmountFromDrops(accountInfo.result.account_data.Balance)

    return {
      type: 'new',
      address: wallet.classicAddress,
      seed: wallet.seed,
      balanceXrp,
    }
  })
}

async function submitXrpPayment({ seed, destination, amountXrp }) {
  const wallet = xrpl.Wallet.fromSeed(seed)

  return withClient(async (client) => {
    const prepared = await client.autofill({
      TransactionType: 'Payment',
      Account: wallet.classicAddress,
      Destination: destination,
      Amount: xrpl.xrpToDrops(amountXrp),
    })

    const signed = wallet.sign(prepared)
    const txResult = await client.submitAndWait(signed.tx_blob)

    return {
      hash: signed.hash,
      resultCode: txResult.result.meta?.TransactionResult ?? 'unknown',
    }
  })
}

function loadPersistedWallet() {
  try {
    const rawWallet = window.localStorage.getItem(WALLET_STORAGE_KEY)

    if (!rawWallet) {
      return null
    }

    const parsedWallet = JSON.parse(rawWallet)

    if (!parsedWallet || typeof parsedWallet.seed !== 'string' || !parsedWallet.seed.startsWith('s')) {
      return null
    }

    const walletFromSeed = xrpl.Wallet.fromSeed(parsedWallet.seed)

    return {
      type: parsedWallet.type === 'new' ? 'new' : 'imported',
      address: walletFromSeed.classicAddress,
      seed: parsedWallet.seed,
      balanceXrp: '0',
    }
  } catch {
    return null
  }
}

function App() {
  const hasWalletConnectProjectId = typeof WALLETCONNECT_PROJECT_ID === 'string' && WALLETCONNECT_PROJECT_ID.length > 0

  const [seedInput, setSeedInput] = useState('')
  const [wallet, setWallet] = useState(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  const [destinationAddress, setDestinationAddress] = useState('')
  const [sendAmountXrp, setSendAmountXrp] = useState('')
  const [lastSentPayment, setLastSentPayment] = useState(null)

  const [incomingPayments, setIncomingPayments] = useState([])

  const [walletKit, setWalletKit] = useState(null)
  const [walletConnectUriInput, setWalletConnectUriInput] = useState('')
  const [walletConnectStatus, setWalletConnectStatus] = useState('')
  const [walletConnectError, setWalletConnectError] = useState('')
  const [walletConnectPendingProposal, setWalletConnectPendingProposal] = useState(null)
  const [walletConnectLastRequest, setWalletConnectLastRequest] = useState(null)
  const [walletConnectSessions, setWalletConnectSessions] = useState([])

  const hasAutoPairedFromQueryRef = useRef(false)

  useEffect(() => {
    const persistedWallet = loadPersistedWallet()

    if (!persistedWallet) {
      return
    }

    let isCancelled = false

    async function restorePersistedWallet() {
      setStatus('Restoring persisted wallet...')
      setError('')
      setWallet(persistedWallet)

      try {
        const [balanceXrp, payments] = await Promise.all([
          fetchAccountBalanceXrp(persistedWallet.address),
          fetchIncomingPayments(persistedWallet.address),
        ])

        if (isCancelled) {
          return
        }

        setWallet((currentWallet) =>
          currentWallet
            ? {
                ...currentWallet,
                balanceXrp,
              }
            : currentWallet,
        )
        setIncomingPayments(payments)
        setStatus('Persisted wallet restored.')
      } catch (err) {
        if (isCancelled) {
          return
        }

        setStatus('Persisted wallet restored (network refresh failed).')
        setError(err instanceof Error ? err.message : String(err))
      }
    }

    restorePersistedWallet()

    return () => {
      isCancelled = true
    }
  }, [])

  useEffect(() => {
    if (!wallet?.seed) {
      window.localStorage.removeItem(WALLET_STORAGE_KEY)
      return
    }

    window.localStorage.setItem(
      WALLET_STORAGE_KEY,
      JSON.stringify({
        type: wallet.type,
        address: wallet.address,
        seed: wallet.seed,
      }),
    )
  }, [wallet])

  useEffect(() => {
    if (!hasWalletConnectProjectId) {
      setWalletConnectError(
        'WalletConnect disabled: missing VITE_WALLETCONNECT_PROJECT_ID in demo/04-walletApp/.env',
      )
      return
    }

    let isCancelled = false

    async function initWalletConnect() {
      setWalletConnectStatus('Initializing WalletConnect...')
      setWalletConnectError('')

      try {
        const core = new Core({ projectId: WALLETCONNECT_PROJECT_ID })
        const initializedWalletKit = await WalletKit.init({
          core,
          metadata: {
            name: 'PSTB XRPL Demo Wallet',
            description: 'XRPL test wallet demo with WalletConnect integration',
            url: window.location.origin,
            icons: [`${window.location.origin}/favicon.svg`],
          },
        })

        if (isCancelled) {
          return
        }

        setWalletKit(initializedWalletKit)
        setWalletConnectSessions(getActiveSessionsFromWalletKit(initializedWalletKit))
        setWalletConnectStatus('WalletConnect ready.')
      } catch (err) {
        if (isCancelled) {
          return
        }

        setWalletConnectStatus('')
        setWalletConnectError(err instanceof Error ? err.message : String(err))
      }
    }

    initWalletConnect()

    return () => {
      isCancelled = true
    }
  }, [hasWalletConnectProjectId])

  useEffect(() => {
    if (!walletKit) {
      return
    }

    function handleSessionProposal(proposalEvent) {
      setWalletConnectPendingProposal(proposalEvent)
      setWalletConnectStatus(
        `Session proposal received from ${proposalEvent.params?.proposer?.metadata?.name ?? 'dApp'}.`,
      )
      setWalletConnectError('')
    }

    async function handleSessionRequest(requestEvent) {
      const method = requestEvent.params?.request?.method ?? 'unknown_method'

      setWalletConnectLastRequest({
        method,
        topic: requestEvent.topic,
        requestId: requestEvent.id,
      })

      try {
        await walletKit.respondSessionRequest({
          topic: requestEvent.topic,
          response: {
            id: requestEvent.id,
            jsonrpc: '2.0',
            error: {
              code: 4200,
              message: `Unsupported method in demo wallet: ${method}`,
            },
          },
        })

        setWalletConnectStatus(`Session request rejected (unsupported): ${method}`)
      } catch (err) {
        setWalletConnectError(err instanceof Error ? err.message : String(err))
      }
    }

    function handleSessionDelete() {
      setWalletConnectSessions(getActiveSessionsFromWalletKit(walletKit))
      setWalletConnectStatus('WalletConnect session disconnected.')
    }

    walletKit.on('session_proposal', handleSessionProposal)
    walletKit.on('session_request', handleSessionRequest)
    walletKit.on('session_delete', handleSessionDelete)

    return () => {
      walletKit.off('session_proposal', handleSessionProposal)
      walletKit.off('session_request', handleSessionRequest)
      walletKit.off('session_delete', handleSessionDelete)
    }
  }, [walletKit])

  useEffect(() => {
    if (!walletKit || hasAutoPairedFromQueryRef.current) {
      return
    }

    const queryUri = new URLSearchParams(window.location.search).get('uri')

    if (!queryUri) {
      return
    }

    hasAutoPairedFromQueryRef.current = true
    setWalletConnectUriInput(queryUri)

    walletKit
      .pair({ uri: queryUri })
      .then(() => {
        setWalletConnectStatus('WalletConnect URI detected from URL and paired.')
        setWalletConnectError('')
      })
      .catch((err) => {
        setWalletConnectStatus('')
        setWalletConnectError(err instanceof Error ? err.message : String(err))
      })
  }, [walletKit])

  async function importWalletFromSeed(event) {
    event.preventDefault()
    const seed = seedInput.trim()

    if (!seed) {
      setError('Enter a family seed (starts with s...).')
      return
    }
    if (!seed.startsWith('s')) {
      setError('Family seed must start with s.')
      return
    }

    setStatus('Importing wallet from family seed...')
    setError('')

    try {
      const importedWallet = xrpl.Wallet.fromSeed(seed)
      const balanceXrp = await fetchAccountBalanceXrp(importedWallet.classicAddress)
      const payments = await fetchIncomingPayments(importedWallet.classicAddress)

      setWallet({
        type: 'imported',
        address: importedWallet.classicAddress,
        seed,
        balanceXrp,
      })
      setIncomingPayments(payments)
      setLastSentPayment(null)
      setStatus('Wallet imported.')
    } catch (err) {
      setWallet(null)
      setIncomingPayments([])
      setLastSentPayment(null)
      setStatus('')
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  async function generateWallet() {
    setStatus('Generating and funding wallet...')
    setError('')

    try {
      const newWallet = await createAndFundWallet()
      const payments = await fetchIncomingPayments(newWallet.address)

      setWallet(newWallet)
      setIncomingPayments(payments)
      setLastSentPayment(null)
      setStatus('New wallet ready.')
    } catch (err) {
      setWallet(null)
      setIncomingPayments([])
      setLastSentPayment(null)
      setStatus('')
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  async function refreshWalletState() {
    if (!wallet) {
      return
    }

    setStatus('Refreshing balance and incoming payments...')
    setError('')

    try {
      const [balanceXrp, payments] = await Promise.all([
        fetchAccountBalanceXrp(wallet.address),
        fetchIncomingPayments(wallet.address),
      ])

      setWallet((currentWallet) =>
        currentWallet
          ? {
              ...currentWallet,
              balanceXrp,
            }
          : currentWallet,
      )
      setIncomingPayments(payments)
      setStatus('Wallet state refreshed.')
    } catch (err) {
      setStatus('')
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  async function sendPayment(event) {
    event.preventDefault()

    if (!wallet?.seed) {
      setError('Import or generate a wallet first.')
      return
    }

    const destination = destinationAddress.trim()
    const amount = sendAmountXrp.trim()
    const amountNumber = Number(amount)

    if (!destination) {
      setError('Enter a destination address.')
      return
    }
    if (!xrpl.isValidClassicAddress(destination)) {
      setError('Destination must be a valid classic address (r...).')
      return
    }

    if (!amount || Number.isNaN(amountNumber) || amountNumber <= 0) {
      setError('Enter an XRP amount greater than 0.')
      return
    }

    setStatus('Submitting payment transaction...')
    setError('')

    try {
      const tx = await submitXrpPayment({
        seed: wallet.seed,
        destination,
        amountXrp: amount,
      })

      if (tx.resultCode !== 'tesSUCCESS') {
        throw new Error(`Payment failed with result ${tx.resultCode}.`)
      }

      setLastSentPayment(tx)
      setSendAmountXrp('')
      await refreshWalletState()
      setStatus(`Payment validated (${tx.hash}).`)
    } catch (err) {
      setStatus('')
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  async function pairWalletConnectUri(event) {
    event.preventDefault()

    if (!walletKit) {
      setWalletConnectError('WalletConnect is not initialized yet.')
      return
    }

    const uri = walletConnectUriInput.trim()

    if (!uri) {
      setWalletConnectError('Paste a WalletConnect URI (wc:...).')
      return
    }

    setWalletConnectStatus('Pairing WalletConnect URI...')
    setWalletConnectError('')

    try {
      await walletKit.pair({ uri })
      setWalletConnectStatus('Pairing request sent. Review the proposal below to approve or reject.')
      setWalletConnectSessions(getActiveSessionsFromWalletKit(walletKit))
    } catch (err) {
      setWalletConnectStatus('')
      setWalletConnectError(err instanceof Error ? err.message : String(err))
    }
  }

  async function approveWalletConnectProposal() {
    if (!walletConnectPendingProposal || !walletKit) {
      return
    }

    if (!wallet?.address) {
      setWalletConnectError('Load a wallet first (import or generate) before approving a session.')
      return
    }

    setWalletConnectStatus('Approving WalletConnect session...')
    setWalletConnectError('')

    try {
      const supportedNamespaces = buildSupportedNamespacesForWallet(
        walletConnectPendingProposal.params,
        wallet.address,
      )

      if (!Object.keys(supportedNamespaces).length) {
        throw new Error('Proposal has no compatible chains to approve for this wallet.')
      }

      await walletKit.approveSession({
        id: walletConnectPendingProposal.id,
        namespaces: buildApprovedNamespaces({
          proposal: walletConnectPendingProposal.params,
          supportedNamespaces,
        }),
      })

      setWalletConnectPendingProposal(null)
      setWalletConnectSessions(getActiveSessionsFromWalletKit(walletKit))
      setWalletConnectStatus('WalletConnect session approved.')
    } catch (err) {
      setWalletConnectStatus('')
      setWalletConnectError(err instanceof Error ? err.message : String(err))
    }
  }

  async function rejectWalletConnectProposal() {
    if (!walletConnectPendingProposal || !walletKit) {
      return
    }

    setWalletConnectStatus('Rejecting WalletConnect session proposal...')
    setWalletConnectError('')

    try {
      await walletKit.rejectSession({
        id: walletConnectPendingProposal.id,
        reason: getSdkError('USER_REJECTED'),
      })

      setWalletConnectPendingProposal(null)
      setWalletConnectStatus('WalletConnect proposal rejected.')
    } catch (err) {
      setWalletConnectStatus('')
      setWalletConnectError(err instanceof Error ? err.message : String(err))
    }
  }

  async function disconnectWalletConnectSession(topic) {
    if (!walletKit) {
      return
    }

    try {
      await walletKit.disconnectSession({
        topic,
        reason: getSdkError('USER_DISCONNECTED'),
      })

      setWalletConnectSessions(getActiveSessionsFromWalletKit(walletKit))
      setWalletConnectStatus('WalletConnect session disconnected by wallet.')
      setWalletConnectError('')
    } catch (err) {
      setWalletConnectError(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <main className="app">
      <h1>XRPL Wallet Demo</h1>
      <p className="subtitle">
        Import by family seed or generate a Testnet wallet, then send and receive XRP payments.
      </p>

      <section className="panel">
        <h2>Import Wallet (Family Seed)</h2>
        <form onSubmit={importWalletFromSeed} className="row">
          <input
            type="text"
            value={seedInput}
            onChange={(event) => setSeedInput(event.target.value)}
            placeholder="s..."
          />
          <button type="submit">Import</button>
        </form>
      </section>

      <section className="panel">
        <h2>Or Generate New Wallet</h2>
        <button type="button" onClick={generateWallet}>
          Generate + Fund Wallet
        </button>
      </section>

      {status ? <p className="status">{status}</p> : null}
      {error ? <p className="error">{error}</p> : null}

      {wallet ? (
        <>
          <section className="panel result">
            <h2>Wallet</h2>
            <p>
              <strong>Type:</strong> {wallet.type}
            </p>
            <p>
              <strong>Address:</strong> {wallet.address}
            </p>
            <p>
              <strong>Seed:</strong> {wallet.seed}
            </p>
            <p>
              <strong>Balance:</strong> {wallet.balanceXrp} XRP
            </p>
            <button type="button" onClick={refreshWalletState}>
              Refresh Wallet Data
            </button>
          </section>

          <section className="panel">
            <h2>Send XRP Payment</h2>
            <form onSubmit={sendPayment} className="stack">
              <label>
                Destination
                <input
                  type="text"
                  value={destinationAddress}
                  onChange={(event) => setDestinationAddress(event.target.value)}
                  placeholder="r..."
                />
              </label>
              <label>
                Amount (XRP)
                <input
                  type="number"
                  step="0.000001"
                  min="0"
                  value={sendAmountXrp}
                  onChange={(event) => setSendAmountXrp(event.target.value)}
                  placeholder="10"
                />
              </label>
              <button type="submit">Send Payment</button>
            </form>

            {lastSentPayment ? (
              <p className="tx-result">
                <strong>Last transaction:</strong> {lastSentPayment.hash} ({lastSentPayment.resultCode})
              </p>
            ) : null}
          </section>

          <section className="panel">
            <h2>Receive Payments</h2>
            <p>
              Share this receiving address: <strong>{wallet.address}</strong>
            </p>
            <p className="subtitle-small">
              Incoming validated payments (latest 20 account transactions):
            </p>

            {incomingPayments.length ? (
              <ul className="payment-list">
                {incomingPayments.map((payment) => (
                  <li key={payment.hash}>
                    <p>
                      <strong>From:</strong> {payment.from}
                    </p>
                    <p>
                      <strong>Amount:</strong> {payment.amount}
                    </p>
                    <p>
                      <strong>Date:</strong> {payment.dateLabel}
                    </p>
                    <p>
                      <strong>Hash:</strong> {payment.hash}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No incoming payments found yet.</p>
            )}
          </section>
        </>
      ) : null}

      <section className="panel">
        <h2>WalletConnect</h2>
        <p>
          <strong>Project ID configured:</strong> {hasWalletConnectProjectId ? 'yes' : 'no'}
        </p>
        {!hasWalletConnectProjectId ? (
          <p className="error">
            Add <code>VITE_WALLETCONNECT_PROJECT_ID</code> in{' '}
            <code>demo/04-walletApp/.env</code> (see <code>.env.example</code>).
          </p>
        ) : null}

        <form onSubmit={pairWalletConnectUri} className="stack">
          <label>
            WalletConnect URI
            <input
              type="text"
              value={walletConnectUriInput}
              onChange={(event) => setWalletConnectUriInput(event.target.value)}
              placeholder="wc:..."
            />
          </label>
          <button type="submit" disabled={!walletKit}>
            Pair URI
          </button>
        </form>

        {walletConnectStatus ? <p className="status">{walletConnectStatus}</p> : null}
        {walletConnectError ? <p className="error">{walletConnectError}</p> : null}

        {walletConnectPendingProposal ? (
          <div className="wc-block">
            <h3>Pending Proposal</h3>
            <p>
              <strong>From:</strong>{' '}
              {walletConnectPendingProposal.params?.proposer?.metadata?.name ?? 'Unknown dApp'}
            </p>
            <p>
              <strong>URL:</strong>{' '}
              {walletConnectPendingProposal.params?.proposer?.metadata?.url ?? 'Unknown'}
            </p>
            <p>
              <strong>Wallet Address Used:</strong> {wallet?.address ?? 'No wallet loaded'}
            </p>
            <div className="row">
              <button type="button" onClick={approveWalletConnectProposal}>
                Approve
              </button>
              <button type="button" onClick={rejectWalletConnectProposal}>
                Reject
              </button>
            </div>
          </div>
        ) : null}

        {walletConnectLastRequest ? (
          <div className="wc-block">
            <h3>Last Session Request</h3>
            <p>
              <strong>Method:</strong> {walletConnectLastRequest.method}
            </p>
            <p>
              <strong>Topic:</strong> {walletConnectLastRequest.topic}
            </p>
            <p>
              <strong>Request ID:</strong> {walletConnectLastRequest.requestId}
            </p>
          </div>
        ) : null}

        <div className="wc-block">
          <h3>Active Sessions ({walletConnectSessions.length})</h3>
          {walletConnectSessions.length ? (
            <ul className="payment-list">
              {walletConnectSessions.map((session) => (
                <li key={session.topic}>
                  <p>
                    <strong>Peer:</strong> {session.peer?.metadata?.name ?? 'Unknown dApp'}
                  </p>
                  <p>
                    <strong>Topic:</strong> {session.topic}
                  </p>
                  <p>
                    <strong>Expiry:</strong> {formatExpiryFromUnixSeconds(session.expiry)}
                  </p>
                  <button type="button" onClick={() => disconnectWalletConnectSession(session.topic)}>
                    Disconnect Session
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>No active WalletConnect sessions.</p>
          )}
        </div>
      </section>
    </main>
  )
}

export default App
