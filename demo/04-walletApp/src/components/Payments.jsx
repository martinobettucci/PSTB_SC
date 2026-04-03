import { useState } from 'react'
import * as xrpl from 'xrpl'
import { withClient, submitTx } from '../utils/client.js'
import { formatAmount, rippleDateToString } from '../utils/format.js'
import TxStatus from './TxStatus.jsx'

export default function Payments({ wallet }) {
  const [tab, setTab] = useState('xrp')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [lastTx, setLastTx] = useState(null)

  // XRP payment
  const [xrpDest, setXrpDest] = useState('')
  const [xrpAmount, setXrpAmount] = useState('')
  const [xrpDestTag, setXrpDestTag] = useState('')
  const [xrpInvoiceId, setXrpInvoiceId] = useState('')

  // Token payment
  const [tDest, setTDest] = useState('')
  const [tDestTag, setTDestTag] = useState('')
  const [tCurrency, setTCurrency] = useState('')
  const [tIssuer, setTIssuer] = useState('')
  const [tAmount, setTAmount] = useState('')
  const [tSendMax, setTSendMax] = useState('')
  const [tDeliverMin, setTDeliverMin] = useState('')
  const [tPartial, setTPartial] = useState(false)

  // Incoming
  const [incoming, setIncoming] = useState([])
  const [loadingIncoming, setLoadingIncoming] = useState(false)

  async function run(label, fn) {
    setStatus(`${label}…`)
    setError('')
    setLastTx(null)
    try {
      const result = await fn()
      setLastTx(result)
      setStatus(`${label}: success`)
    } catch (err) {
      setError(err.message)
      setStatus('')
    }
  }

  async function sendXrp(e) {
    e.preventDefault()
    await run('Sending XRP payment', () => submitTx(wallet.seed, {
      TransactionType: 'Payment',
      Destination: xrpDest.trim(),
      Amount: xrpl.xrpToDrops(xrpAmount),
      ...(xrpDestTag ? { DestinationTag: Number(xrpDestTag) } : {}),
      ...(xrpInvoiceId ? { InvoiceID: xrpInvoiceId.trim() } : {}),
    }))
  }

  async function sendToken(e) {
    e.preventDefault()
    const currency = tCurrency.trim().toUpperCase()
    const issuer = tIssuer.trim()
    const flags = tPartial ? { Flags: xrpl.PaymentFlags.tfPartialPayment } : {}
    await run('Sending token payment', () => submitTx(wallet.seed, {
      TransactionType: 'Payment',
      Destination: tDest.trim(),
      Amount: { currency, issuer, value: tAmount },
      SendMax: tSendMax ? { currency, issuer, value: tSendMax } : { currency, issuer, value: tAmount },
      ...(tDeliverMin ? { DeliverMin: { currency, issuer, value: tDeliverMin } } : {}),
      ...(tDestTag ? { DestinationTag: Number(tDestTag) } : {}),
      ...flags,
    }))
  }

  async function loadIncoming() {
    if (!wallet) return
    setLoadingIncoming(true)
    setError('')
    try {
      const list = await withClient(async (client) => {
        const res = await client.request({
          command: 'account_tx',
          account: wallet.address,
          ledger_index_min: -1,
          ledger_index_max: -1,
          limit: 50,
          forward: false,
        })
        return res.result.transactions
          .filter(e => e.validated && e.meta?.TransactionResult === 'tesSUCCESS')
          .map(e => e.tx ?? e.tx_json)
          .filter(tx => tx?.TransactionType === 'Payment' && tx?.Destination === wallet.address)
          .map(tx => ({
            hash: tx.hash,
            from: tx.Account,
            amount: formatAmount(tx.DeliverMax ?? tx.Amount),
            date: rippleDateToString(tx.date),
          }))
      })
      setIncoming(list)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoadingIncoming(false)
    }
  }

  if (!wallet) return <p className="muted">Load a wallet to use payments.</p>

  return (
    <div>
      <div className="subtabs">
        {['xrp', 'token', 'receive'].map(t => (
          <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
            {t === 'xrp' ? 'Send XRP' : t === 'token' ? 'Send Token' : 'Receive'}
          </button>
        ))}
      </div>

      {tab === 'xrp' && (
        <form onSubmit={sendXrp} className="stack">
          <label>Destination
            <input value={xrpDest} onChange={e => setXrpDest(e.target.value)} placeholder="r…" required />
          </label>
          <label>Amount (XRP)
            <input type="number" step="0.000001" min="0.000001" value={xrpAmount}
              onChange={e => setXrpAmount(e.target.value)} placeholder="10" required />
          </label>
          <label>Destination Tag (optional)
            <input type="number" min="0" value={xrpDestTag} onChange={e => setXrpDestTag(e.target.value)} />
          </label>
          <label>Invoice ID (optional, 64-hex chars)
            <input value={xrpInvoiceId} onChange={e => setXrpInvoiceId(e.target.value)} placeholder="0000…" maxLength={64} />
          </label>
          <button type="submit">Send XRP</button>
        </form>
      )}

      {tab === 'token' && (
        <form onSubmit={sendToken} className="stack">
          <label>Destination
            <input value={tDest} onChange={e => setTDest(e.target.value)} placeholder="r…" required />
          </label>
          <label>Destination Tag (optional)
            <input type="number" min="0" value={tDestTag} onChange={e => setTDestTag(e.target.value)} />
          </label>
          <label>Currency Code
            <input value={tCurrency} onChange={e => setTCurrency(e.target.value)} placeholder="USD" maxLength={40} required />
          </label>
          <label>Issuer Address
            <input value={tIssuer} onChange={e => setTIssuer(e.target.value)} placeholder="r…" required />
          </label>
          <label>Amount
            <input type="number" step="any" min="0" value={tAmount}
              onChange={e => setTAmount(e.target.value)} required />
          </label>
          <label>SendMax (optional — for cross-currency or slippage)
            <input type="number" step="any" min="0" value={tSendMax}
              onChange={e => setTSendMax(e.target.value)} placeholder="leave empty = same as amount" />
          </label>
          <label>DeliverMin (optional — minimum to deliver)
            <input type="number" step="any" min="0" value={tDeliverMin}
              onChange={e => setTDeliverMin(e.target.value)} />
          </label>
          <label className="checkbox-label">
            <input type="checkbox" checked={tPartial} onChange={e => setTPartial(e.target.checked)} />
            Partial Payment (tfPartialPayment)
          </label>
          <button type="submit">Send Token</button>
        </form>
      )}

      {tab === 'receive' && (
        <div className="stack">
          <p>Your receiving address:</p>
          <code className="address-block">{wallet.address}</code>
          <button type="button" onClick={loadIncoming} disabled={loadingIncoming}>
            {loadingIncoming ? 'Loading…' : 'Load Incoming Payments'}
          </button>
          {incoming.length > 0 ? (
            <ul className="item-list">
              {incoming.map(p => (
                <li key={p.hash}>
                  <p><strong>From:</strong> {p.from}</p>
                  <p><strong>Amount:</strong> {p.amount}</p>
                  <p><strong>Date:</strong> {p.date}</p>
                  <p className="hash">{p.hash}</p>
                </li>
              ))}
            </ul>
          ) : !loadingIncoming && <p className="muted">No incoming payments loaded yet.</p>}
        </div>
      )}

      <TxStatus status={status} error={error} lastTx={lastTx} />
    </div>
  )
}
