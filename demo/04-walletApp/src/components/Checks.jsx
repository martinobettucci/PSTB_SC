import { useState } from 'react'
import * as xrpl from 'xrpl'
import { withClient, submitTx } from '../utils/client.js'
import { formatAmount, rippleDateToString, isoToRippleEpoch } from '../utils/format.js'
import TxStatus from './TxStatus.jsx'

export default function Checks({ wallet }) {
  const [tab, setTab] = useState('create')
  const [checks, setChecks] = useState([])
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [lastTx, setLastTx] = useState(null)

  // CheckCreate
  const [createDest, setCreateDest] = useState('')
  const [createDestTag, setCreateDestTag] = useState('')
  const [sendMaxXrp, setSendMaxXrp] = useState('')
  const [sendMaxCurrency, setSendMaxCurrency] = useState('')
  const [sendMaxIssuer, setSendMaxIssuer] = useState('')
  const [sendMaxValue, setSendMaxValue] = useState('')
  const [sendMaxType, setSendMaxType] = useState('xrp')
  const [createExpiry, setCreateExpiry] = useState('')
  const [createInvoiceId, setCreateInvoiceId] = useState('')

  // CheckCash
  const [cashCheckId, setCashCheckId] = useState('')
  const [cashXrp, setCashXrp] = useState('')
  const [cashDeliverMin, setCashDeliverMin] = useState('')
  const [cashType, setCashType] = useState('exact') // exact or min

  // CheckCancel
  const [cancelCheckId, setCancelCheckId] = useState('')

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

  async function loadChecks() {
    setLoading(true)
    setError('')
    try {
      const res = await withClient(client => client.request({
        command: 'account_objects', account: wallet.address, type: 'check',
      }))
      setChecks(res.result.account_objects)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function createCheck(e) {
    e.preventDefault()
    const sendMax = sendMaxType === 'xrp'
      ? xrpl.xrpToDrops(sendMaxXrp)
      : { currency: sendMaxCurrency.trim().toUpperCase(), issuer: sendMaxIssuer.trim(), value: sendMaxValue }
    await run('Creating check', () => submitTx(wallet.seed, {
      TransactionType: 'CheckCreate',
      Destination: createDest.trim(),
      SendMax: sendMax,
      ...(createDestTag   ? { DestinationTag: Number(createDestTag) }         : {}),
      ...(createExpiry    ? { Expiration: isoToRippleEpoch(createExpiry) }    : {}),
      ...(createInvoiceId.trim() ? { InvoiceID: createInvoiceId.trim() }      : {}),
    }))
  }

  async function cashCheck(e) {
    e.preventDefault()
    // Either exact Amount or DeliverMin
    const amount = cashType === 'exact'
      ? xrpl.xrpToDrops(cashXrp)
      : undefined
    const deliverMin = cashType === 'min'
      ? xrpl.xrpToDrops(cashDeliverMin)
      : undefined
    await run('Cashing check', () => submitTx(wallet.seed, {
      TransactionType: 'CheckCash',
      CheckID: cashCheckId.trim(),
      ...(amount     ? { Amount:     amount     } : {}),
      ...(deliverMin ? { DeliverMin: deliverMin } : {}),
    }))
  }

  async function cancelCheck(e) {
    e.preventDefault()
    await run('Cancelling check', () => submitTx(wallet.seed, {
      TransactionType: 'CheckCancel',
      CheckID: cancelCheckId.trim(),
    }))
    await loadChecks()
  }

  async function cashCheckDirect(check) {
    setCashCheckId(check.index ?? '')
    setTab('cash')
  }

  async function cancelCheckDirect(check) {
    setCancelCheckId(check.index ?? '')
    await run(`Cancelling check ${check.index}`, () => submitTx(wallet.seed, {
      TransactionType: 'CheckCancel',
      CheckID: check.index,
    }))
    await loadChecks()
  }

  if (!wallet) return <p className="muted">Load a wallet to manage checks.</p>

  return (
    <div>
      <div className="subtabs">
        <button className={tab === 'create' ? 'active' : ''} onClick={() => setTab('create')}>Create Check</button>
        <button className={tab === 'cash'   ? 'active' : ''} onClick={() => setTab('cash')}>Cash Check</button>
        <button className={tab === 'cancel' ? 'active' : ''} onClick={() => setTab('cancel')}>Cancel Check</button>
        <button className={tab === 'view'   ? 'active' : ''} onClick={() => { setTab('view'); loadChecks() }}>My Checks</button>
      </div>

      {tab === 'create' && (
        <form onSubmit={createCheck} className="stack">
          <label>Destination
            <input value={createDest} onChange={e => setCreateDest(e.target.value)} placeholder="r…" required />
          </label>
          <label>Destination Tag (optional)
            <input type="number" min="0" value={createDestTag} onChange={e => setCreateDestTag(e.target.value)} />
          </label>
          <label>SendMax Type
            <select value={sendMaxType} onChange={e => setSendMaxType(e.target.value)}>
              <option value="xrp">XRP</option>
              <option value="token">Token (IOU)</option>
            </select>
          </label>
          {sendMaxType === 'xrp' ? (
            <label>SendMax (XRP)
              <input type="number" step="0.000001" min="0" value={sendMaxXrp}
                onChange={e => setSendMaxXrp(e.target.value)} required />
            </label>
          ) : (
            <>
              <label>Currency <input value={sendMaxCurrency} onChange={e => setSendMaxCurrency(e.target.value)} placeholder="USD" required /></label>
              <label>Issuer <input value={sendMaxIssuer} onChange={e => setSendMaxIssuer(e.target.value)} placeholder="r…" required /></label>
              <label>Amount <input type="number" step="any" min="0" value={sendMaxValue} onChange={e => setSendMaxValue(e.target.value)} required /></label>
            </>
          )}
          <label>Expiration (optional)
            <input type="datetime-local" value={createExpiry} onChange={e => setCreateExpiry(e.target.value)} />
          </label>
          <label>Invoice ID (optional, 64-hex)
            <input value={createInvoiceId} onChange={e => setCreateInvoiceId(e.target.value)} maxLength={64} />
          </label>
          <button type="submit">Create Check</button>
        </form>
      )}

      {tab === 'cash' && (
        <form onSubmit={cashCheck} className="stack">
          <label>Check ID (ledger object index)
            <input value={cashCheckId} onChange={e => setCashCheckId(e.target.value)} placeholder="hex…" required />
          </label>
          <label>Cash Mode
            <select value={cashType} onChange={e => setCashType(e.target.value)}>
              <option value="exact">Exact Amount</option>
              <option value="min">DeliverMin (flexible)</option>
            </select>
          </label>
          {cashType === 'exact' ? (
            <label>Amount (XRP)
              <input type="number" step="0.000001" min="0" value={cashXrp}
                onChange={e => setCashXrp(e.target.value)} required />
            </label>
          ) : (
            <label>DeliverMin (XRP)
              <input type="number" step="0.000001" min="0" value={cashDeliverMin}
                onChange={e => setCashDeliverMin(e.target.value)} required />
            </label>
          )}
          <button type="submit">Cash Check</button>
        </form>
      )}

      {tab === 'cancel' && (
        <form onSubmit={cancelCheck} className="stack">
          <label>Check ID
            <input value={cancelCheckId} onChange={e => setCancelCheckId(e.target.value)} placeholder="hex…" required />
          </label>
          <button type="submit">Cancel Check</button>
        </form>
      )}

      {tab === 'view' && (
        <div className="stack">
          <button type="button" onClick={loadChecks} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>
          {checks.length === 0 && !loading && <p className="muted">No checks found.</p>}
          <ul className="item-list">
            {checks.map((c, i) => (
              <li key={i}>
                <p><strong>SendMax:</strong> {formatAmount(c.SendMax)}</p>
                <p><strong>Destination:</strong> {c.Destination}</p>
                <p className="hash">{c.index}</p>
                {c.Expiration && <p>Expires: {rippleDateToString(c.Expiration)}</p>}
                <div className="row">
                  {c.Destination === wallet.address && (
                    <button type="button" onClick={() => cashCheckDirect(c)}>Cash</button>
                  )}
                  <button type="button" onClick={() => cancelCheckDirect(c)}>Cancel</button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <TxStatus status={status} error={error} lastTx={lastTx} />
    </div>
  )
}
