import { useState } from 'react'
import {
  Networks,
  XRPLClient,
  useCreateAndFundWallet,
  useIsConnected,
  useXRPLClient,
} from '@nice-xrpl/react-xrpl'
import './App.css'

function dropsToXrp(drops) {
  const xrpValue = Number(drops) / 1_000_000

  if (Number.isNaN(xrpValue)) {
    return '0'
  }

  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 6,
  }).format(xrpValue)
}

async function fetchBalanceFromAccountInfo(client, address) {
  const response = await client.request({
    command: 'account_info',
    account: address,
  })

  return dropsToXrp(response.result.account_data.Balance)
}

function WalletDemoScreen() {
  const client = useXRPLClient()
  const isConnected = useIsConnected()
  const createAndFundWallet = useCreateAndFundWallet()

  const [existingAddress, setExistingAddress] = useState('')
  const [wallet, setWallet] = useState(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  async function handleRegisterExistingWallet(event) {
    event.preventDefault()
    const address = existingAddress.trim()

    if (!address) {
      setError('Enter a wallet address.')
      return
    }

    setStatus('Loading existing wallet balance...')
    setError('')

    try {
      const balanceXrp = await fetchBalanceFromAccountInfo(client, address)

      setWallet({
        type: 'existing',
        address,
        balanceXrp,
      })
      setStatus('Existing wallet loaded.')
    } catch (err) {
      setWallet(null)
      setStatus('')
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  async function handleGenerateWallet() {
    setStatus('Generating and funding wallet from Testnet faucet...')
    setError('')

    try {
      const generatedWallet = await createAndFundWallet('1000')
      const address = generatedWallet.address ?? generatedWallet.classicAddress

      if (!address) {
        throw new Error('Could not read generated wallet address.')
      }

      const balanceXrp = await fetchBalanceFromAccountInfo(client, address)

      setWallet({
        type: 'new',
        address,
        seed: generatedWallet.seed,
        balanceXrp,
      })
      setStatus('New wallet ready.')
    } catch (err) {
      setWallet(null)
      setStatus('')
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <main className="app">
      <h1>05-walletAppNiceXrpl</h1>
      <p className="subtitle">
        Register an existing wallet or generate a new one, then show its XRP balance.
      </p>

      <p className="network-state">
        XRPL Testnet connection: <strong>{isConnected ? 'connected' : 'connecting...'}</strong>
      </p>

      <section className="panel">
        <h2>Register Existing Wallet</h2>
        <form onSubmit={handleRegisterExistingWallet} className="row">
          <input
            type="text"
            value={existingAddress}
            onChange={(event) => setExistingAddress(event.target.value)}
            placeholder="r..."
          />
          <button type="submit">Register</button>
        </form>
      </section>

      <section className="panel">
        <h2>Generate New Wallet</h2>
        <button type="button" onClick={handleGenerateWallet}>
          Generate + Fund Wallet
        </button>
      </section>

      {status ? <p className="status">{status}</p> : null}
      {error ? <p className="error">{error}</p> : null}

      {wallet ? (
        <section className="panel result">
          <h2>Wallet</h2>
          <p>
            <strong>Type:</strong> {wallet.type}
          </p>
          <p>
            <strong>Address:</strong> {wallet.address}
          </p>
          {'seed' in wallet ? (
            <p>
              <strong>Seed:</strong> {wallet.seed}
            </p>
          ) : null}
          <p>
            <strong>Balance:</strong> {wallet.balanceXrp} XRP
          </p>
        </section>
      ) : null}
    </main>
  )
}

function App() {
  return (
    <XRPLClient network={Networks.Testnet}>
      <WalletDemoScreen />
    </XRPLClient>
  )
}

export default App
