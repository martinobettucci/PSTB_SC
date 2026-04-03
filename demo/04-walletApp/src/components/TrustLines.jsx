import { useState } from 'react'
import { withClient, submitTx } from '../utils/client.js'
import TxStatus from './TxStatus.jsx'

export default function TrustLines({ wallet }) {
  const [tab, setTab] = useState('view')
  const [lines, setLines] = useState([])
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [lastTx, setLastTx] = useState(null)

  // TrustSet fields
  const [currency, setCurrency] = useState('')
  const [issuer, setIssuer] = useState('')
  const [limit, setLimit] = useState('1000000000')
  const [qualityIn, setQualityIn] = useState('')
  const [qualityOut, setQualityOut] = useState('')
  const [noRipple, setNoRipple] = useState(false)
  const [clearNoRipple, setClearNoRipple] = useState(false)
  const [freeze, setFreeze] = useState(false)
  const [clearFreeze, setClearFreeze] = useState(false)

  async function loadLines() {
    setLoading(true)
    setError('')
    try {
      const res = await withClient(client => client.request({
        command: 'account_lines', account: wallet.address,
      }))
      setLines(res.result.lines)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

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

  async function setTrustLine(e) {
    e.preventDefault()
    let flags = 0
    if (noRipple)      flags |= 0x00020000
    if (clearNoRipple) flags |= 0x00040000
    if (freeze)        flags |= 0x00100000
    if (clearFreeze)   flags |= 0x00200000
    await run('Setting trust line', () => submitTx(wallet.seed, {
      TransactionType: 'TrustSet',
      LimitAmount: { currency: currency.trim().toUpperCase(), issuer: issuer.trim(), value: limit },
      ...(qualityIn  ? { QualityIn:  Number(qualityIn)  } : {}),
      ...(qualityOut ? { QualityOut: Number(qualityOut) } : {}),
      ...(flags      ? { Flags: flags }                  : {}),
    }))
  }

  async function removeLine(line) {
    await run(`Removing ${line.currency} trust line`, () => submitTx(wallet.seed, {
      TransactionType: 'TrustSet',
      LimitAmount: { currency: line.currency, issuer: line.account, value: '0' },
    }))
    await loadLines()
  }

  async function freezeLine(line, doFreeze) {
    await run(`${doFreeze ? 'Freezing' : 'Unfreezing'} ${line.currency} trust line`, () => submitTx(wallet.seed, {
      TransactionType: 'TrustSet',
      LimitAmount: { currency: line.currency, issuer: line.account, value: line.limit },
      Flags: doFreeze ? 0x00100000 : 0x00200000,
    }))
    await loadLines()
  }

  if (!wallet) return <p className="muted">Load a wallet to manage trust lines.</p>

  return (
    <div>
      <div className="subtabs">
        <button className={tab === 'view' ? 'active' : ''} onClick={() => { setTab('view'); loadLines() }}>My Trust Lines</button>
        <button className={tab === 'set' ? 'active' : ''} onClick={() => setTab('set')}>Set Trust Line</button>
      </div>

      {tab === 'view' && (
        <div className="stack">
          <button type="button" onClick={loadLines} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>
          {lines.length === 0 && !loading && <p className="muted">No trust lines found.</p>}
          <ul className="item-list">
            {lines.map((line, i) => (
              <li key={i}>
                <p><strong>{line.currency}</strong> — Balance: {line.balance} / Limit: {line.limit}</p>
                <p className="muted">Issuer: {line.account}</p>
                <p className="muted">
                  NoRipple: {line.no_ripple ? 'yes' : 'no'} |
                  Freeze: {line.freeze ? 'yes' : 'no'} |
                  Auth: {line.authorized ? 'yes' : 'no'}
                </p>
                <div className="row">
                  {Number(line.balance) === 0 && (
                    <button type="button" onClick={() => removeLine(line)}>Remove (set limit 0)</button>
                  )}
                  {!line.freeze && (
                    <button type="button" onClick={() => freezeLine(line, true)}>Freeze</button>
                  )}
                  {line.freeze && (
                    <button type="button" onClick={() => freezeLine(line, false)}>Unfreeze</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === 'set' && (
        <form onSubmit={setTrustLine} className="stack">
          <label>Currency Code
            <input value={currency} onChange={e => setCurrency(e.target.value)}
              placeholder="USD" maxLength={40} required />
          </label>
          <label>Issuer Address
            <input value={issuer} onChange={e => setIssuer(e.target.value)} placeholder="r…" required />
          </label>
          <label>Limit
            <input type="number" step="any" min="0" value={limit}
              onChange={e => setLimit(e.target.value)} required />
          </label>
          <label>QualityIn (optional, per billion)
            <input type="number" min="0" value={qualityIn} onChange={e => setQualityIn(e.target.value)} />
          </label>
          <label>QualityOut (optional, per billion)
            <input type="number" min="0" value={qualityOut} onChange={e => setQualityOut(e.target.value)} />
          </label>
          <fieldset>
            <legend>Flags</legend>
            <label className="checkbox-label"><input type="checkbox" checked={noRipple} onChange={e => setNoRipple(e.target.checked)} /> Set No Ripple</label>
            <label className="checkbox-label"><input type="checkbox" checked={clearNoRipple} onChange={e => setClearNoRipple(e.target.checked)} /> Clear No Ripple</label>
            <label className="checkbox-label"><input type="checkbox" checked={freeze} onChange={e => setFreeze(e.target.checked)} /> Freeze</label>
            <label className="checkbox-label"><input type="checkbox" checked={clearFreeze} onChange={e => setClearFreeze(e.target.checked)} /> Clear Freeze</label>
          </fieldset>
          <button type="submit">Set Trust Line</button>
        </form>
      )}

      <TxStatus status={status} error={error} lastTx={lastTx} />
    </div>
  )
}
