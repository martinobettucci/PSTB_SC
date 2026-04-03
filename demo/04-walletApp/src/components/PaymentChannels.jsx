import { useState } from 'react'
import * as xrpl from 'xrpl'
import { withClient, submitTx, walletFromSeed } from '../utils/client.js'
import { formatAmount, rippleDateToString, isoToRippleEpoch } from '../utils/format.js'
import TxStatus from './TxStatus.jsx'

export default function PaymentChannels({ wallet }) {
  const [tab, setTab] = useState('create')
  const [channels, setChannels] = useState([])
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [lastTx, setLastTx] = useState(null)

  // PaymentChannelCreate
  const [createDest, setCreateDest] = useState('')
  const [createDestTag, setCreateDestTag] = useState('')
  const [createAmount, setCreateAmount] = useState('')
  const [createSettleDelay, setCreateSettleDelay] = useState('86400')
  const [createCancelAfter, setCreateCancelAfter] = useState('')

  // PaymentChannelFund
  const [fundChannelId, setFundChannelId] = useState('')
  const [fundAmount, setFundAmount] = useState('')
  const [fundExpiry, setFundExpiry] = useState('')

  // PaymentChannelClaim
  const [claimChannelId, setClaimChannelId] = useState('')
  const [claimBalance, setClaimBalance] = useState('')
  const [claimAmount, setClaimAmount] = useState('')
  const [claimSignature, setClaimSignature] = useState('')
  const [claimPublicKey, setClaimPublicKey] = useState('')
  const [claimClose, setClaimClose] = useState(false)
  const [claimRenew, setClaimRenew] = useState(false)

  // Sign a claim
  const [signChannelId, setSignChannelId] = useState('')
  const [signAmount, setSignAmount] = useState('')
  const [signedClaim, setSignedClaim] = useState('')

  // Verify a claim
  const [verifyChannelId, setVerifyChannelId] = useState('')
  const [verifyAmount, setVerifyAmount] = useState('')
  const [verifySignature, setVerifySignature] = useState('')
  const [verifyPublicKey, setVerifyPublicKey] = useState('')
  const [verifyResult, setVerifyResult] = useState(null)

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

  async function loadChannels() {
    setLoading(true)
    setError('')
    try {
      const res = await withClient(client => client.request({
        command: 'account_channels', account: wallet.address,
      }))
      setChannels(res.result.channels)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function createChannel(e) {
    e.preventDefault()
    const w = walletFromSeed(wallet.seed)
    await run('Creating payment channel', () => submitTx(wallet.seed, {
      TransactionType: 'PaymentChannelCreate',
      Destination: createDest.trim(),
      Amount: xrpl.xrpToDrops(createAmount),
      SettleDelay: Number(createSettleDelay),
      PublicKey: w.publicKey,
      ...(createDestTag    ? { DestinationTag: Number(createDestTag) }             : {}),
      ...(createCancelAfter ? { CancelAfter: isoToRippleEpoch(createCancelAfter) } : {}),
    }))
    await loadChannels()
  }

  async function fundChannel(e) {
    e.preventDefault()
    await run('Funding payment channel', () => submitTx(wallet.seed, {
      TransactionType: 'PaymentChannelFund',
      Channel: fundChannelId.trim(),
      Amount: xrpl.xrpToDrops(fundAmount),
      ...(fundExpiry ? { Expiration: isoToRippleEpoch(fundExpiry) } : {}),
    }))
  }

  async function claimChannel(e) {
    e.preventDefault()
    let flags = 0
    if (claimRenew) flags |= 0x00010000
    if (claimClose) flags |= 0x00020000
    await run('Claiming from payment channel', () => submitTx(wallet.seed, {
      TransactionType: 'PaymentChannelClaim',
      Channel: claimChannelId.trim(),
      ...(claimBalance.trim()   ? { Balance:   xrpl.xrpToDrops(claimBalance)   } : {}),
      ...(claimAmount.trim()    ? { Amount:    xrpl.xrpToDrops(claimAmount)    } : {}),
      ...(claimSignature.trim() ? { Signature: claimSignature.trim()            } : {}),
      ...(claimPublicKey.trim() ? { PublicKey: claimPublicKey.trim()            } : {}),
      ...(flags                 ? { Flags: flags }                               : {}),
    }))
  }

  function signClaim(e) {
    e.preventDefault()
    try {
      setError('')
      const w = walletFromSeed(wallet.seed)
      const sig = xrpl.signPaymentChannelClaim(signChannelId.trim(), signAmount.trim(), w.privateKey)
      setSignedClaim(sig)
      setClaimSignature(sig)
      setClaimPublicKey(w.publicKey)
      setVerifyChannelId(signChannelId.trim())
      setVerifyAmount(signAmount.trim())
      setVerifySignature(sig)
      setVerifyPublicKey(w.publicKey)
      setStatus('Claim signed. Share signature + public key with recipient.')
    } catch (err) {
      setError(err.message)
    }
  }

  function verifyClaim(e) {
    e.preventDefault()
    try {
      setError('')
      const isValid = xrpl.verifyPaymentChannelClaim(
        verifyChannelId.trim(),
        verifyAmount.trim(),
        verifySignature.trim(),
        verifyPublicKey.trim(),
      )
      setVerifyResult(isValid)
      setStatus(isValid ? 'Claim signature verified.' : 'Claim signature is invalid.')
    } catch (err) {
      setVerifyResult(null)
      setError(err.message)
    }
  }

  if (!wallet) return <p className="muted">Load a wallet to manage payment channels.</p>

  return (
    <div>
      <div className="subtabs">
        <button className={tab === 'create' ? 'active' : ''} onClick={() => setTab('create')}>Create</button>
        <button className={tab === 'fund'   ? 'active' : ''} onClick={() => setTab('fund')}>Fund</button>
        <button className={tab === 'claim'  ? 'active' : ''} onClick={() => setTab('claim')}>Claim</button>
        <button className={tab === 'sign'   ? 'active' : ''} onClick={() => setTab('sign')}>Sign Claim</button>
        <button className={tab === 'verify' ? 'active' : ''} onClick={() => setTab('verify')}>Verify Claim</button>
        <button className={tab === 'view'   ? 'active' : ''} onClick={() => { setTab('view'); loadChannels() }}>My Channels</button>
      </div>

      {tab === 'create' && (
        <form onSubmit={createChannel} className="stack">
          <label>Destination
            <input value={createDest} onChange={e => setCreateDest(e.target.value)} placeholder="r…" required />
          </label>
          <label>Destination Tag (optional)
            <input type="number" min="0" value={createDestTag} onChange={e => setCreateDestTag(e.target.value)} />
          </label>
          <label>Initial Amount (XRP)
            <input type="number" step="0.000001" min="0.000001" value={createAmount}
              onChange={e => setCreateAmount(e.target.value)} required />
          </label>
          <label>Settle Delay (seconds)
            <input type="number" min="0" value={createSettleDelay}
              onChange={e => setCreateSettleDelay(e.target.value)} required />
          </label>
          <label>Cancel After (optional)
            <input type="datetime-local" value={createCancelAfter} onChange={e => setCreateCancelAfter(e.target.value)} />
          </label>
          <p className="muted">PublicKey is automatically derived from your wallet seed.</p>
          <button type="submit">Create Channel</button>
        </form>
      )}

      {tab === 'fund' && (
        <form onSubmit={fundChannel} className="stack">
          <label>Channel ID
            <input value={fundChannelId} onChange={e => setFundChannelId(e.target.value)} placeholder="hex…" required />
          </label>
          <label>Additional Amount (XRP)
            <input type="number" step="0.000001" min="0.000001" value={fundAmount}
              onChange={e => setFundAmount(e.target.value)} required />
          </label>
          <label>New Expiration (optional)
            <input type="datetime-local" value={fundExpiry} onChange={e => setFundExpiry(e.target.value)} />
          </label>
          <button type="submit">Fund Channel</button>
        </form>
      )}

      {tab === 'claim' && (
        <form onSubmit={claimChannel} className="stack">
          <label>Channel ID
            <input value={claimChannelId} onChange={e => setClaimChannelId(e.target.value)} placeholder="hex…" required />
          </label>
          <label>Balance (total XRP delivered so far, drops as XRP)
            <input type="number" step="0.000001" min="0" value={claimBalance}
              onChange={e => setClaimBalance(e.target.value)} />
          </label>
          <label>Amount to claim now (XRP)
            <input type="number" step="0.000001" min="0" value={claimAmount}
              onChange={e => setClaimAmount(e.target.value)} />
          </label>
          <label>Signature (from signed claim)
            <input value={claimSignature} onChange={e => setClaimSignature(e.target.value)} />
          </label>
          <label>Source Public Key
            <input value={claimPublicKey} onChange={e => setClaimPublicKey(e.target.value)} />
          </label>
          <fieldset>
            <legend>Flags</legend>
            <label className="checkbox-label"><input type="checkbox" checked={claimClose} onChange={e => setClaimClose(e.target.checked)} /> tfClose (request channel close)</label>
            <label className="checkbox-label"><input type="checkbox" checked={claimRenew} onChange={e => setClaimRenew(e.target.checked)} /> tfRenew (clear expiry)</label>
          </fieldset>
          <button type="submit">Claim</button>
        </form>
      )}

      {tab === 'sign' && (
        <form onSubmit={signClaim} className="stack">
          <p className="muted">Sign a claim to authorize a specific amount from your channel. Share the signature with the recipient so they can claim it on-ledger.</p>
          <label>Channel ID
            <input value={signChannelId} onChange={e => setSignChannelId(e.target.value)} placeholder="hex…" required />
          </label>
          <label>Amount to authorize (XRP)
            <input type="number" step="0.000001" min="0.000001" value={signAmount}
              onChange={e => setSignAmount(e.target.value)} required />
          </label>
          <button type="submit">Sign Claim</button>
          {signedClaim && (
            <div>
              <p><strong>Signature:</strong></p>
              <code className="address-block">{signedClaim}</code>
              <p><strong>Public Key:</strong></p>
              <code className="address-block">{walletFromSeed(wallet.seed).publicKey}</code>
            </div>
          )}
        </form>
      )}

      {tab === 'verify' && (
        <form onSubmit={verifyClaim} className="stack">
          <p className="muted">Verify a payment channel claim locally before you submit it on-ledger.</p>
          <label>Channel ID
            <input value={verifyChannelId} onChange={e => setVerifyChannelId(e.target.value)} placeholder="hex…" required />
          </label>
          <label>Authorized Amount (XRP)
            <input type="number" step="0.000001" min="0.000001" value={verifyAmount}
              onChange={e => setVerifyAmount(e.target.value)} required />
          </label>
          <label>Signature
            <input value={verifySignature} onChange={e => setVerifySignature(e.target.value)} required />
          </label>
          <label>Public Key
            <input value={verifyPublicKey} onChange={e => setVerifyPublicKey(e.target.value)} required />
          </label>
          <button type="submit">Verify Claim</button>
          {verifyResult !== null && (
            <p className={verifyResult ? 'status' : 'error'}>
              {verifyResult ? 'Signature is valid.' : 'Signature is invalid.'}
            </p>
          )}
        </form>
      )}

      {tab === 'view' && (
        <div className="stack">
          <button type="button" onClick={loadChannels} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>
          {channels.length === 0 && !loading && <p className="muted">No payment channels found.</p>}
          <ul className="item-list">
            {channels.map((ch, i) => (
              <li key={i}>
                <p><strong>Channel:</strong> <span className="hash">{ch.channel_id}</span></p>
                <p><strong>Destination:</strong> {ch.destination_account}</p>
                <p><strong>Amount:</strong> {formatAmount(ch.amount)} | <strong>Balance:</strong> {formatAmount(ch.balance)}</p>
                <p><strong>Settle Delay:</strong> {ch.settle_delay}s</p>
                {ch.expiration && <p>Expires: {rippleDateToString(ch.expiration)}</p>}
                <div className="row">
                  <button type="button" onClick={() => { setFundChannelId(ch.channel_id); setTab('fund') }}>Fund</button>
                  <button type="button" onClick={() => { setClaimChannelId(ch.channel_id); setTab('claim') }}>Claim/Close</button>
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
