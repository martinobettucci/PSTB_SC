import { useEffect, useMemo, useState } from 'react'
import * as xrpl from 'xrpl'
import './App.css'
import AccountMgmt from './components/AccountMgmt.jsx'
import AMM from './components/AMM.jsx'
import ApiExplorer from './components/ApiExplorer.jsx'
import Checks from './components/Checks.jsx'
import DEX from './components/DEX.jsx'
import DID from './components/DID.jsx'
import Escrow from './components/Escrow.jsx'
import NFTs from './components/NFTs.jsx'
import PaymentChannels from './components/PaymentChannels.jsx'
import Payments from './components/Payments.jsx'
import TransactionStudio from './components/TransactionStudio.jsx'
import TrustLines from './components/TrustLines.jsx'
import WalletConnectPanel from './components/WalletConnectPanel.jsx'
import {
  XRPL_API_METHOD_COUNT,
  XRPL_TRANSACTION_TYPE_COUNT,
} from './data/xrplCatalog.js'
import { useWalletConnect } from './hooks/useWalletConnect.js'
import {
  DEFAULT_RPC_URL,
  DEFAULT_NETWORK_KEY,
  NETWORK_PRESETS,
  RPC_URL_STORAGE_KEY,
  getStoredNetworkKey,
  normalizeRpcUrl,
  persistRpcUrl,
  walletFromSeed,
  withClient,
} from './utils/client.js'
import { shortAddr } from './utils/format.js'

const WALLET_STORAGE_KEY = 'pstb.xrplWallet'

const APP_TABS = [
  ['overview', 'Overview'],
  ['payments', 'Payments'],
  ['trust', 'Trust Lines'],
  ['dex', 'DEX'],
  ['amm', 'AMM'],
  ['escrow', 'Escrow'],
  ['checks', 'Checks'],
  ['nfts', 'NFTs'],
  ['did', 'DID'],
  ['channels', 'Channels'],
  ['account', 'Account'],
  ['tx-studio', 'Transaction Studio'],
  ['api', 'API Explorer'],
  ['walletconnect', 'WalletConnect'],
]

function loadStoredRpcUrl() {
  if (typeof window === 'undefined') {
    return DEFAULT_RPC_URL
  }

  return normalizeRpcUrl(window.localStorage.getItem(RPC_URL_STORAGE_KEY))
}

function loadPersistedWallet() {
  if (typeof window === 'undefined') {
    return null
  }

  try {
    const raw = window.localStorage.getItem(WALLET_STORAGE_KEY)

    if (!raw) {
      return null
    }

    const parsed = JSON.parse(raw)

    if (typeof parsed?.seed !== 'string') {
      return null
    }

    const derivedWallet = walletFromSeed(parsed.seed)

    return {
      type: parsed.type === 'new' ? 'new' : 'imported',
      address: derivedWallet.classicAddress,
      seed: parsed.seed,
      balanceXrp: '0',
    }
  } catch {
    return null
  }
}

function normalizeIncomingPayment(entry, address) {
  const tx = entry.tx ?? entry.tx_json

  if (!entry.validated || entry.meta?.TransactionResult !== 'tesSUCCESS') {
    return null
  }

  if (tx?.TransactionType !== 'Payment' || tx?.Destination !== address) {
    return null
  }

  const amount =
    typeof tx.Amount === 'string'
      ? `${xrpl.dropsToXrp(tx.Amount)} XRP`
      : tx?.Amount?.value
        ? `${tx.Amount.value} ${tx.Amount.currency}`
        : 'Token payment'

  return {
    hash: tx.hash,
    from: tx.Account,
    amount,
    date: typeof tx.date === 'number'
      ? new Date(xrpl.rippleTimeToUnixTime(tx.date)).toLocaleString()
      : 'Unknown date',
  }
}

async function fetchWalletSnapshot(address, rpcUrl) {
  return withClient(async (client) => {
    const [accountInfoResult, accountTxResult] = await Promise.allSettled([
      client.request({
        command: 'account_info',
        account: address,
        ledger_index: 'validated',
      }),
      client.request({
        command: 'account_tx',
        account: address,
        ledger_index_min: -1,
        ledger_index_max: -1,
        limit: 20,
        forward: false,
      }),
    ])

    let accountData = null

    if (accountInfoResult.status === 'fulfilled') {
      accountData = accountInfoResult.value.result.account_data
    } else {
      const message = accountInfoResult.reason?.message ?? String(accountInfoResult.reason)
      if (!message.includes('actNotFound')) {
        throw accountInfoResult.reason
      }
    }

    const incomingPayments =
      accountTxResult.status === 'fulfilled'
        ? accountTxResult.value.result.transactions
            .map((entry) => normalizeIncomingPayment(entry, address))
            .filter(Boolean)
        : []

    return {
      accountData,
      incomingPayments,
    }
  }, { rpcUrl })
}

async function fetchServerInfo(rpcUrl) {
  return withClient(async (client) => {
    const response = await client.request({ command: 'server_info', counters: false })
    return response.result.info
  }, { rpcUrl })
}

function WalletOverview({ wallet, snapshot, snapshotStatus, snapshotError, onRefresh, rpcLabel }) {
  if (!wallet) {
    return (
      <div className="stack">
        <p className="muted">
          Import a family seed or generate a faucet-funded wallet to unlock the feature tabs.
        </p>
        <p className="muted">
          The advanced explorers are still available without a loaded wallet, but wallet-aware
          placeholders and signing require one.
        </p>
      </div>
    )
  }

  return (
    <div className="stack">
      <div className="row wrap">
        <button type="button" onClick={onRefresh}>
          Refresh Snapshot
        </button>
        <p className="muted small">Endpoint: {rpcLabel}</p>
      </div>

      {snapshotStatus ? <p className="status">{snapshotStatus}</p> : null}
      {snapshotError ? <p className="error">{snapshotError}</p> : null}

      <div className="overview-grid">
        <div className="result-box">
          <p><strong>Address</strong></p>
          <code className="address-block">{wallet.address}</code>
          <p className="muted small">Wallet type: {wallet.type}</p>
        </div>
        <div className="result-box">
          <p><strong>Balance</strong></p>
          <p className="metric">{wallet.balanceXrp} XRP</p>
          <p className="muted small">
            Sequence: {snapshot?.accountData?.Sequence ?? '—'} · OwnerCount:{' '}
            {snapshot?.accountData?.OwnerCount ?? '—'}
          </p>
        </div>
        <div className="result-box">
          <p><strong>Ledger Flags</strong></p>
          <p className="metric">{snapshot?.accountData?.Flags ?? '—'}</p>
          <p className="muted small">
            Reserve-sensitive objects and account settings are visible in the dedicated tabs.
          </p>
        </div>
      </div>

      <div className="result-box">
        <p><strong>Seed</strong></p>
        <code className="address-block">{wallet.seed}</code>
      </div>

      <div className="stack">
        <h3>Incoming Payments</h3>
        {snapshot?.incomingPayments?.length ? (
          <ul className="item-list">
            {snapshot.incomingPayments.map((payment) => (
              <li key={payment.hash}>
                <p><strong>From:</strong> {payment.from}</p>
                <p><strong>Amount:</strong> {payment.amount}</p>
                <p><strong>Date:</strong> {payment.date}</p>
                <p className="hash">{payment.hash}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No incoming payments found for the latest 20 transactions.</p>
        )}
      </div>
    </div>
  )
}

function App() {
  const initialNetworkKey = getStoredNetworkKey() || DEFAULT_NETWORK_KEY
  const initialPreset = NETWORK_PRESETS.find((network) => network.key === initialNetworkKey)
  const initialRpcUrl = initialNetworkKey === 'custom'
    ? loadStoredRpcUrl()
    : initialPreset?.url ?? DEFAULT_RPC_URL

  const [activeTab, setActiveTab] = useState('overview')
  const [networkKey, setNetworkKey] = useState(initialNetworkKey)
  const [rpcUrl, setRpcUrl] = useState(initialRpcUrl)
  const [customRpcUrlDraft, setCustomRpcUrlDraft] = useState(
    initialNetworkKey === 'custom' ? initialRpcUrl : '',
  )

  const [wallet, setWallet] = useState(loadPersistedWallet)
  const [seedInput, setSeedInput] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  const [snapshot, setSnapshot] = useState(null)
  const [snapshotStatus, setSnapshotStatus] = useState('')
  const [snapshotError, setSnapshotError] = useState('')

  const [serverInfo, setServerInfo] = useState(null)
  const [serverStatus, setServerStatus] = useState('')
  const [serverError, setServerError] = useState('')

  const selectedNetwork = useMemo(
    () => NETWORK_PRESETS.find((network) => network.key === networkKey) ?? null,
    [networkKey],
  )

  const rpcLabel = useMemo(
    () =>
      selectedNetwork
        ? `${selectedNetwork.label} (${rpcUrl})`
        : `Custom endpoint (${rpcUrl})`,
    [rpcUrl, selectedNetwork],
  )

  const walletConnect = useWalletConnect({
    walletAddress: wallet?.address ?? '',
    walletSeed: wallet?.seed ?? '',
  })

  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    if (!wallet?.seed) {
      window.localStorage.removeItem(WALLET_STORAGE_KEY)
      return
    }

    window.localStorage.setItem(
      WALLET_STORAGE_KEY,
      JSON.stringify({
        type: wallet.type,
        seed: wallet.seed,
      }),
    )
  }, [wallet])

  useEffect(() => {
    persistRpcUrl(rpcUrl, networkKey)
  }, [networkKey, rpcUrl])

  useEffect(() => {
    let cancelled = false

    async function loadServerState() {
      setServerStatus('Connecting to XRPL endpoint…')
      setServerError('')

      try {
        const info = await fetchServerInfo(rpcUrl)

        if (cancelled) {
          return
        }

        setServerInfo(info)
        setServerStatus('Endpoint connected.')
      } catch (nextError) {
        if (cancelled) {
          return
        }

        setServerInfo(null)
        setServerStatus('')
        setServerError(nextError.message)
      }
    }

    loadServerState()

    return () => {
      cancelled = true
    }
  }, [rpcUrl])

  useEffect(() => {
    if (!wallet?.address) {
      return
    }

    let cancelled = false

    async function refreshForCurrentWallet() {
      setSnapshotStatus('Refreshing wallet snapshot…')
      setSnapshotError('')

      try {
        const nextSnapshot = await fetchWalletSnapshot(wallet.address, rpcUrl)

        if (cancelled) {
          return
        }

        setSnapshot(nextSnapshot)
        setWallet((currentWallet) =>
          currentWallet
            ? {
                ...currentWallet,
                balanceXrp: nextSnapshot.accountData
                  ? xrpl.dropsToXrp(nextSnapshot.accountData.Balance)
                  : '0',
              }
            : currentWallet,
        )
        setSnapshotStatus('Wallet snapshot refreshed.')
      } catch (nextError) {
        if (cancelled) {
          return
        }

        setSnapshotStatus('')
        setSnapshotError(nextError.message)
      }
    }

    refreshForCurrentWallet()

    return () => {
      cancelled = true
    }
  }, [rpcUrl, wallet?.address])

  async function importWalletFromSeed(event) {
    event.preventDefault()
    const seed = seedInput.trim()

    if (!seed.startsWith('s')) {
      setError('Enter a valid XRPL family seed that starts with "s".')
      return
    }

    setStatus('Importing wallet…')
    setError('')

    try {
      const nextWallet = walletFromSeed(seed)

      setWallet({
        type: 'imported',
        address: nextWallet.classicAddress,
        seed,
        balanceXrp: '0',
      })
      setSeedInput('')
      setStatus('Wallet imported.')
    } catch (nextError) {
      setStatus('')
      setError(nextError.message)
    }
  }

  async function generateWallet() {
    if (!selectedNetwork?.supportsFaucet) {
      setError('Faucet funding is only enabled for the built-in Testnet and Devnet presets.')
      return
    }

    setStatus('Generating and funding wallet…')
    setError('')

    try {
      const nextWallet = await withClient(async (client) => {
        const funded = await client.fundWallet()
        return funded.wallet
      }, { rpcUrl })

      setWallet({
        type: 'new',
        address: nextWallet.classicAddress,
        seed: nextWallet.seed,
        balanceXrp: '0',
      })
      setStatus('New faucet-funded wallet created.')
    } catch (nextError) {
      setStatus('')
      setError(nextError.message)
    }
  }

  async function refreshWalletSnapshot() {
    if (!wallet?.address) {
      return
    }

    setSnapshotStatus('Refreshing wallet snapshot…')
    setSnapshotError('')

    try {
      const nextSnapshot = await fetchWalletSnapshot(wallet.address, rpcUrl)
      setSnapshot(nextSnapshot)
      setWallet((currentWallet) =>
        currentWallet
          ? {
              ...currentWallet,
              balanceXrp: nextSnapshot.accountData
                ? xrpl.dropsToXrp(nextSnapshot.accountData.Balance)
                : '0',
            }
          : currentWallet,
      )
      setSnapshotStatus('Wallet snapshot refreshed.')
    } catch (nextError) {
      setSnapshotStatus('')
      setSnapshotError(nextError.message)
    }
  }

  function clearWallet() {
    setWallet(null)
    setSnapshot(null)
    setSnapshotStatus('')
    setSnapshotError('')
    setStatus('Wallet cleared from local state.')
    setError('')
  }

  function handleNetworkPresetChange(nextNetworkKey) {
    setNetworkKey(nextNetworkKey)
    setStatus('')
    setError('')

    if (nextNetworkKey === 'custom') {
      setCustomRpcUrlDraft((currentValue) => currentValue || rpcUrl)
      return
    }

    const nextPreset = NETWORK_PRESETS.find((network) => network.key === nextNetworkKey)
    if (nextPreset) {
      setRpcUrl(nextPreset.url)
    }
  }

  function applyCustomEndpoint(event) {
    event.preventDefault()
    setRpcUrl(normalizeRpcUrl(customRpcUrlDraft))
    setStatus('Custom XRPL endpoint applied.')
    setError('')
  }

  function renderActiveTab() {
    switch (activeTab) {
      case 'payments':
        return <Payments wallet={wallet} />
      case 'trust':
        return <TrustLines wallet={wallet} />
      case 'dex':
        return <DEX wallet={wallet} />
      case 'amm':
        return <AMM wallet={wallet} />
      case 'escrow':
        return <Escrow wallet={wallet} />
      case 'checks':
        return <Checks wallet={wallet} />
      case 'nfts':
        return <NFTs wallet={wallet} />
      case 'did':
        return <DID wallet={wallet} />
      case 'channels':
        return <PaymentChannels wallet={wallet} />
      case 'account':
        return <AccountMgmt wallet={wallet} />
      case 'tx-studio':
        return <TransactionStudio wallet={wallet} rpcLabel={rpcLabel} />
      case 'api':
        return <ApiExplorer key={rpcUrl} rpcUrl={rpcUrl} rpcLabel={rpcLabel} wallet={wallet} />
      case 'walletconnect':
        return (
          <WalletConnectPanel
            {...walletConnect}
            walletAddress={wallet?.address ?? ''}
          />
        )
      case 'overview':
      default:
        return (
          <WalletOverview
            wallet={wallet}
            snapshot={snapshot}
            snapshotStatus={snapshotStatus}
            snapshotError={snapshotError}
            onRefresh={refreshWalletSnapshot}
            rpcLabel={rpcLabel}
          />
        )
    }
  }

  return (
    <main className="app">
      <section className="hero">
        <div>
          <p className="eyebrow">XRPL Web Wallet</p>
          <h1>Docs-driven wallet coverage for the XRPL reference surface.</h1>
          <p className="subtitle">
            Core wallet flows are exposed as dedicated tabs, and the advanced workbenches extend
            coverage to all {XRPL_TRANSACTION_TYPE_COUNT} documented transaction types plus{' '}
            {XRPL_API_METHOD_COUNT} public API methods from XRPL docs.
          </p>
        </div>
        <div className="hero-metrics">
          <div className="hero-card">
            <span className="hero-label">Transactions</span>
            <strong>{XRPL_TRANSACTION_TYPE_COUNT}</strong>
          </div>
          <div className="hero-card">
            <span className="hero-label">API Methods</span>
            <strong>{XRPL_API_METHOD_COUNT}</strong>
          </div>
          <div className="hero-card">
            <span className="hero-label">Endpoint</span>
            <strong>{selectedNetwork?.label ?? 'Custom'}</strong>
          </div>
        </div>
      </section>

      <div className="shell">
        <aside className="shell-sidebar">
          <section className="panel">
            <h2>Network</h2>
            <div className="stack">
              <label>
                XRPL Endpoint
                <select
                  value={networkKey}
                  onChange={(event) => handleNetworkPresetChange(event.target.value)}
                >
                  {NETWORK_PRESETS.map((network) => (
                    <option key={network.key} value={network.key}>
                      {network.label}
                    </option>
                  ))}
                  <option value="custom">Custom</option>
                </select>
              </label>

              {networkKey === 'custom' ? (
                <form onSubmit={applyCustomEndpoint} className="stack">
                  <label>
                    Custom WebSocket URL
                    <input
                      value={customRpcUrlDraft}
                      onChange={(event) => setCustomRpcUrlDraft(event.target.value)}
                      placeholder="wss://your-rippled.example"
                    />
                  </label>
                  <button type="submit">Apply Custom Endpoint</button>
                </form>
              ) : null}

              <div className="result-box">
                <p><strong>Active URL</strong></p>
                <code className="address-block">{rpcUrl}</code>
              </div>
            </div>
          </section>

          <section className="panel">
            <h2>Server</h2>
            {serverStatus ? <p className="status">{serverStatus}</p> : null}
            {serverError ? <p className="error">{serverError}</p> : null}
            {serverInfo ? (
              <ul className="account-info-list">
                <li><strong>Build:</strong> {serverInfo.build_version}</li>
                <li><strong>State:</strong> {serverInfo.server_state}</li>
                <li><strong>Pubkey:</strong> {shortAddr(serverInfo.pubkey_node)}</li>
                <li>
                  <strong>Validated Ledger:</strong>{' '}
                  {serverInfo.validated_ledger?.seq ?? serverInfo.complete_ledgers ?? '—'}
                </li>
                <li><strong>Host ID:</strong> {serverInfo.hostid ?? '—'}</li>
              </ul>
            ) : (
              <p className="muted">No server info loaded yet.</p>
            )}
          </section>

          <section className="panel">
            <h2>Wallet Access</h2>
            <form onSubmit={importWalletFromSeed} className="stack">
              <label>
                Family Seed
                <input
                  value={seedInput}
                  onChange={(event) => setSeedInput(event.target.value)}
                  placeholder="s████████████████"
                />
              </label>
              <button type="submit">Import Wallet</button>
            </form>
            <div className="row wrap">
              <button
                type="button"
                onClick={generateWallet}
                disabled={!selectedNetwork?.supportsFaucet}
              >
                Generate + Fund
              </button>
              <button type="button" onClick={clearWallet} disabled={!wallet}>
                Clear Wallet
              </button>
            </div>
            {!selectedNetwork?.supportsFaucet ? (
              <p className="muted small">
                Faucet generation is disabled on this endpoint. Import an existing seed instead.
              </p>
            ) : null}
          </section>

          <section className="panel">
            <h2>Loaded Wallet</h2>
            {wallet ? (
              <div className="stack">
                <p><strong>Address</strong></p>
                <code className="address-block">{wallet.address}</code>
                <p className="muted small">
                  Type: {wallet.type} · Balance: {wallet.balanceXrp} XRP
                </p>
              </div>
            ) : (
              <p className="muted">No wallet currently loaded.</p>
            )}
          </section>

          {status ? <p className="status">{status}</p> : null}
          {error ? <p className="error">{error}</p> : null}
        </aside>

        <section className="shell-main">
          <div className="panel">
            <div className="row wrap tab-bar">
              {APP_TABS.map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  className={activeTab === tabKey ? 'active' : ''}
                  onClick={() => setActiveTab(tabKey)}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="muted small tab-note">
              Dedicated tabs cover common wallet flows. Transaction Studio and API Explorer handle
              the rest of the XRPL docs surface directly.
            </p>
          </div>

          <div className="panel panel-main">
            {renderActiveTab()}
          </div>
        </section>
      </div>
    </main>
  )
}

export default App
