import { useState } from 'react'
import { withClient, submitTx } from '../utils/client.js'
import { formatAmount, isoToRippleEpoch } from '../utils/format.js'
import AmountInput from './AmountInput.jsx'
import { emptyAmount, parseAmount } from './amountUtils.js'
import TxStatus from './TxStatus.jsx'

export default function DEX({ wallet }) {
  const [tab, setTab] = useState('create')
  const [offers, setOffers] = useState([])
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [lastTx, setLastTx] = useState(null)

  // OfferCreate
  const [takerPays, setTakerPays] = useState(emptyAmount()) // what taker pays = what maker receives
  const [takerGets, setTakerGets] = useState(emptyAmount()) // what taker gets = what maker gives
  const [offerExpiry, setOfferExpiry] = useState('')
  const [offerSequence, setOfferSequence] = useState('')
  const [flagSell, setFlagSell] = useState(false)
  const [flagIoc, setFlagIoc] = useState(false)
  const [flagFok, setFlagFok] = useState(false)
  const [flagPassive, setFlagPassive] = useState(false)

  // OfferCancel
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

  async function loadOffers() {
    setLoading(true)
    setError('')
    try {
      const res = await withClient(client => client.request({
        command: 'account_offers', account: wallet.address,
      }))
      setOffers(res.result.offers)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function createOffer(e) {
    e.preventDefault()
    let flags = 0
    if (flagSell)    flags |= 0x00080000
    if (flagIoc)     flags |= 0x00040000
    if (flagFok)     flags |= 0x00020000
    if (flagPassive) flags |= 0x00010000
    await run('Creating offer', () => submitTx(wallet.seed, {
      TransactionType: 'OfferCreate',
      TakerPays: parseAmount(takerPays),
      TakerGets: parseAmount(takerGets),
      ...(offerExpiry   ? { Expiration: isoToRippleEpoch(offerExpiry) }   : {}),
      ...(offerSequence ? { OfferSequence: Number(offerSequence) }         : {}),
      ...(flags         ? { Flags: flags }                                  : {}),
    }))
  }

  async function cancelOffer(e) {
    e.preventDefault()
    await run('Cancelling offer', () => submitTx(wallet.seed, {
      TransactionType: 'OfferCancel',
      OfferSequence: Number(cancelSeq),
    }))
  }

  async function cancelOfferDirect(seq) {
    await run(`Cancelling offer #${seq}`, () => submitTx(wallet.seed, {
      TransactionType: 'OfferCancel',
      OfferSequence: seq,
    }))
    await loadOffers()
  }

  if (!wallet) return <p className="muted">Load a wallet to use the DEX.</p>

  return (
    <div>
      <div className="subtabs">
        <button className={tab === 'create' ? 'active' : ''} onClick={() => setTab('create')}>Create Offer</button>
        <button className={tab === 'cancel' ? 'active' : ''} onClick={() => setTab('cancel')}>Cancel Offer</button>
        <button className={tab === 'view' ? 'active' : ''} onClick={() => { setTab('view'); loadOffers() }}>My Offers</button>
      </div>

      {tab === 'create' && (
        <form onSubmit={createOffer} className="stack">
          <p className="muted">TakerPays = what you <strong>receive</strong> (buyer pays). TakerGets = what you <strong>give</strong>.</p>
          <AmountInput label="TakerPays — You Receive" value={takerPays} onChange={setTakerPays} />
          <AmountInput label="TakerGets — You Give" value={takerGets} onChange={setTakerGets} />
          <label>Expiration (optional)
            <input type="datetime-local" value={offerExpiry} onChange={e => setOfferExpiry(e.target.value)} />
          </label>
          <label>OfferSequence to replace (optional)
            <input type="number" min="1" value={offerSequence} onChange={e => setOfferSequence(e.target.value)} />
          </label>
          <fieldset>
            <legend>Flags</legend>
            <label className="checkbox-label"><input type="checkbox" checked={flagSell} onChange={e => setFlagSell(e.target.checked)} /> tfSell (sell all TakerGets)</label>
            <label className="checkbox-label"><input type="checkbox" checked={flagIoc} onChange={e => setFlagIoc(e.target.checked)} /> tfImmediateOrCancel</label>
            <label className="checkbox-label"><input type="checkbox" checked={flagFok} onChange={e => setFlagFok(e.target.checked)} /> tfFillOrKill</label>
            <label className="checkbox-label"><input type="checkbox" checked={flagPassive} onChange={e => setFlagPassive(e.target.checked)} /> tfPassive</label>
          </fieldset>
          <button type="submit">Create Offer</button>
        </form>
      )}

      {tab === 'cancel' && (
        <form onSubmit={cancelOffer} className="stack">
          <label>Offer Sequence Number
            <input type="number" min="1" value={cancelSeq}
              onChange={e => setCancelSeq(e.target.value)} required />
          </label>
          <button type="submit">Cancel Offer</button>
        </form>
      )}

      {tab === 'view' && (
        <div className="stack">
          <button type="button" onClick={loadOffers} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>
          {offers.length === 0 && !loading && <p className="muted">No open offers.</p>}
          <ul className="item-list">
            {offers.map((offer, i) => (
              <li key={i}>
                <p><strong>Seq #{offer.seq}</strong></p>
                <p>Pays: {formatAmount(offer.taker_pays)}</p>
                <p>Gets: {formatAmount(offer.taker_gets)}</p>
                {offer.expiration && <p className="muted">Expires: {offer.expiration}</p>}
                <button type="button" onClick={() => cancelOfferDirect(offer.seq)}>Cancel</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <TxStatus status={status} error={error} lastTx={lastTx} />
    </div>
  )
}
