import { useState } from 'react'
import * as xrpl from 'xrpl'
import { withClient, submitTx } from '../utils/client.js'
import { formatAmount, rippleDateToString, isoToRippleEpoch } from '../utils/format.js'
import TxStatus from './TxStatus.jsx'

export default function Escrow({ wallet }) {
  const [tab, setTab] = useState('create')
  const [escrows, setEscrows] = useState([])
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [lastTx, setLastTx] = useState(null)

  // EscrowCreate
  const [createDest, setCreateDest] = useState('')
  const [createDestTag, setCreateDestTag] = useState('')
  const [createAmount, setCreateAmount] = useState('')
  const [createFinishAfter, setCreateFinishAfter] = useState('')
  const [createCancelAfter, setCreateCancelAfter] = useState('')
  const [createCondition, setCreateCondition] = useState('')

  // EscrowFinish
  const [finishOwner, setFinishOwner] = useState('')
  const [finishSeq, setFinishSeq] = useState('')
  const [finishCondition, setFinishCondition] = useState('')
  const [finishFulfillment, setFinishFulfillment] = useState('')

  // EscrowCancel
  const [cancelOwner, setCancelOwner] = useState('')
  const [cancelSeq, setCancelSeq] = useState('')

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

  async function loadEscrows() {
    setLoading(true)
    setError('')
    try {
      const res = await withClient(client => client.request({
        command: 'account_objects', account: wallet.address, type: 'escrow',
      }))
      setEscrows(res.result.account_objects)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function createEscrow(e) {
    e.preventDefault()
    await run('Creating escrow', () => submitTx(wallet.seed, {
      TransactionType: 'EscrowCreate',
      Destination: createDest.trim(),
      Amount: xrpl.xrpToDrops(createAmount),
      ...(createDestTag    ? { DestinationTag: Number(createDestTag) }              : {}),
      ...(createFinishAfter ? { FinishAfter: isoToRippleEpoch(createFinishAfter) }  : {}),
      ...(createCancelAfter ? { CancelAfter: isoToRippleEpoch(createCancelAfter) }  : {}),
      ...(createCondition.trim() ? { Condition: createCondition.trim() }             : {}),
    }))
  }

  async function finishEscrow(e) {
    e.preventDefault()
    await run('Finishing escrow', () => submitTx(wallet.seed, {
      TransactionType: 'EscrowFinish',
      Owner: finishOwner.trim(),
      OfferSequence: Number(finishSeq),
      ...(finishCondition.trim()   ? { Condition:   finishCondition.trim()   } : {}),
      ...(finishFulfillment.trim() ? { Fulfillment: finishFulfillment.trim() } : {}),
    }))
  }

  async function cancelEscrow(e) {
    e.preventDefault()
    await run('Cancelling escrow', () => submitTx(wallet.seed, {
      TransactionType: 'EscrowCancel',
      Owner: cancelOwner.trim(),
      OfferSequence: Number(cancelSeq),
    }))
    await loadEscrows()
  }

  async function finishEscrowDirect(escrow) {
    setFinishOwner(escrow.Account)
    setFinishSeq(String(escrow.Sequence))
    setTab('finish')
  }

  async function cancelEscrowDirect(escrow) {
    setCancelOwner(escrow.Account)
    setCancelSeq(String(escrow.Sequence))
    setTab('cancel')
  }

  if (!wallet) return <p className="muted">Load a wallet to manage escrows.</p>

  return (
    <div>
      <div className="subtabs">
        <button className={tab === 'create' ? 'active' : ''} onClick={() => setTab('create')}>Create</button>
        <button className={tab === 'finish' ? 'active' : ''} onClick={() => setTab('finish')}>Finish</button>
        <button className={tab === 'cancel' ? 'active' : ''} onClick={() => setTab('cancel')}>Cancel</button>
        <button className={tab === 'view' ? 'active' : ''} onClick={() => { setTab('view'); loadEscrows() }}>My Escrows</button>
      </div>

      {tab === 'create' && (
        <form onSubmit={createEscrow} className="stack">
          <label>Destination
            <input value={createDest} onChange={e => setCreateDest(e.target.value)} placeholder="r…" required />
          </label>
          <label>Destination Tag (optional)
            <input type="number" min="0" value={createDestTag} onChange={e => setCreateDestTag(e.target.value)} />
          </label>
          <label>Amount (XRP)
            <input type="number" step="0.000001" min="0.000001" value={createAmount}
              onChange={e => setCreateAmount(e.target.value)} required />
          </label>
          <label>FinishAfter — funds release time (optional)
            <input type="datetime-local" value={createFinishAfter} onChange={e => setCreateFinishAfter(e.target.value)} />
          </label>
          <label>CancelAfter — expiry time (optional)
            <input type="datetime-local" value={createCancelAfter} onChange={e => setCreateCancelAfter(e.target.value)} />
          </label>
          <label>Condition — PREIMAGE-SHA-256 hex (optional)
            <input value={createCondition} onChange={e => setCreateCondition(e.target.value)} placeholder="A025…" />
          </label>
          <button type="submit">Create Escrow</button>
        </form>
      )}

      {tab === 'finish' && (
        <form onSubmit={finishEscrow} className="stack">
          <label>Owner (escrow creator address)
            <input value={finishOwner} onChange={e => setFinishOwner(e.target.value)} placeholder="r…" required />
          </label>
          <label>OfferSequence (escrow sequence number)
            <input type="number" min="1" value={finishSeq} onChange={e => setFinishSeq(e.target.value)} required />
          </label>
          <label>Condition hex (if crypto-condition escrow)
            <input value={finishCondition} onChange={e => setFinishCondition(e.target.value)} placeholder="A025…" />
          </label>
          <label>Fulfillment hex
            <input value={finishFulfillment} onChange={e => setFinishFulfillment(e.target.value)} placeholder="A020…" />
          </label>
          <button type="submit">Finish Escrow</button>
        </form>
      )}

      {tab === 'cancel' && (
        <form onSubmit={cancelEscrow} className="stack">
          <label>Owner (escrow creator address)
            <input value={cancelOwner} onChange={e => setCancelOwner(e.target.value)} placeholder="r…" required />
          </label>
          <label>OfferSequence (escrow sequence number)
            <input type="number" min="1" value={cancelSeq} onChange={e => setCancelSeq(e.target.value)} required />
          </label>
          <button type="submit">Cancel Escrow</button>
        </form>
      )}

      {tab === 'view' && (
        <div className="stack">
          <button type="button" onClick={loadEscrows} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>
          {escrows.length === 0 && !loading && <p className="muted">No escrows found.</p>}
          <ul className="item-list">
            {escrows.map((e, i) => (
              <li key={i}>
                <p><strong>Amount:</strong> {formatAmount(e.Amount)}</p>
                <p><strong>Destination:</strong> {e.Destination}</p>
                <p><strong>Sequence:</strong> {e.Sequence}</p>
                {e.FinishAfter && <p>FinishAfter: {rippleDateToString(e.FinishAfter)}</p>}
                {e.CancelAfter && <p>CancelAfter: {rippleDateToString(e.CancelAfter)}</p>}
                {e.Condition && <p className="muted">Condition: {e.Condition.slice(0, 20)}…</p>}
                <div className="row">
                  <button type="button" onClick={() => finishEscrowDirect(e)}>Finish</button>
                  <button type="button" onClick={() => cancelEscrowDirect(e)}>Cancel</button>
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
