import { useState } from 'react'
import { withClient, submitTx } from '../utils/client.js'
import { formatAmount } from '../utils/format.js'
import AmountInput from './AmountInput.jsx'
import { emptyAmount, parseAmount } from './amountUtils.js'
import TxStatus from './TxStatus.jsx'

function assetInput(v) {
  // Convert AmountInput value to AMM Asset format (no value, just currency+issuer or {currency:'XRP'})
  if (v.type === 'xrp') return { currency: 'XRP' }
  return { currency: v.currency.trim().toUpperCase(), issuer: v.issuer.trim() }
}

export default function AMM({ wallet }) {
  const [tab, setTab] = useState('info')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [lastTx, setLastTx] = useState(null)
  const [ammInfo, setAmmInfo] = useState(null)
  const [loadingInfo, setLoadingInfo] = useState(false)

  // AMMCreate
  const [createAmt1, setCreateAmt1] = useState(emptyAmount())
  const [createAmt2, setCreateAmt2] = useState(emptyAmount())
  const [createFee, setCreateFee] = useState('500')

  // Lookup
  const [lookupAsset1, setLookupAsset1] = useState(emptyAmount())
  const [lookupAsset2, setLookupAsset2] = useState(emptyAmount())

  // AMMDeposit
  const [depositAmt, setDepositAmt] = useState(emptyAmount())
  const [depositAmt2, setDepositAmt2] = useState(emptyAmount())
  const [depositLpOut, setDepositLpOut] = useState('')
  const [depositMode, setDepositMode] = useState('double')

  // AMMWithdraw
  const [withdrawLpIn, setWithdrawLpIn] = useState('')
  const [withdrawMode, setWithdrawMode] = useState('proportional')
  const [withdrawAmt, setWithdrawAmt] = useState(emptyAmount())

  // AMMVote
  const [voteFee, setVoteFee] = useState('')

  // AMMBid
  const [bidMin, setBidMin] = useState('')
  const [bidMax, setBidMax] = useState('')
  const [bidAuthAccounts, setBidAuthAccounts] = useState('')

  // AMMDelete
  const [deleteAsset1, setDeleteAsset1] = useState(emptyAmount())
  const [deleteAsset2, setDeleteAsset2] = useState(emptyAmount())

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

  async function lookupAmm(e) {
    e?.preventDefault()
    setLoadingInfo(true)
    setError('')
    setAmmInfo(null)
    try {
      const res = await withClient(client => client.request({
        command: 'amm_info',
        asset:  assetInput(lookupAsset1),
        asset2: assetInput(lookupAsset2),
      }))
      setAmmInfo(res.result.amm)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoadingInfo(false)
    }
  }

  async function createAmm(e) {
    e.preventDefault()
    await run('Creating AMM', () => submitTx(wallet.seed, {
      TransactionType: 'AMMCreate',
      Amount:      parseAmount(createAmt1),
      Amount2:     parseAmount(createAmt2),
      TradingFee:  Number(createFee),
    }))
  }

  async function depositAmm(e) {
    e.preventDefault()
    if (!ammInfo) return setError('Look up an AMM first.')
    const asset  = assetInput(lookupAsset1)
    const asset2 = assetInput(lookupAsset2)
    let tx = { TransactionType: 'AMMDeposit', Asset: asset, Asset2: asset2 }
    if (depositMode === 'double') {
      tx.Amount  = parseAmount(depositAmt)
      tx.Amount2 = parseAmount(depositAmt2)
      tx.Flags   = 0x00100000 // tfTwoAsset
    } else if (depositMode === 'single') {
      tx.Amount = parseAmount(depositAmt)
      tx.Flags  = 0x00080000 // tfSingleAsset
    } else if (depositMode === 'lp') {
      tx.LPTokenOut = { currency: ammInfo.lp_token.currency, issuer: ammInfo.lp_token.issuer, value: depositLpOut }
      tx.Flags = 0x00010000 // tfLPToken
    }
    await run('Depositing into AMM', () => submitTx(wallet.seed, tx))
  }

  async function withdrawAmm(e) {
    e.preventDefault()
    if (!ammInfo) return setError('Look up an AMM first.')
    const asset  = assetInput(lookupAsset1)
    const asset2 = assetInput(lookupAsset2)
    let tx = { TransactionType: 'AMMWithdraw', Asset: asset, Asset2: asset2 }
    if (withdrawMode === 'proportional') {
      tx.LPTokenIn = { currency: ammInfo.lp_token.currency, issuer: ammInfo.lp_token.issuer, value: withdrawLpIn }
      tx.Flags = 0x00010000 // tfLPToken
    } else if (withdrawMode === 'single') {
      tx.Amount = parseAmount(withdrawAmt)
      tx.Flags  = 0x00080000 // tfSingleAsset
    }
    await run('Withdrawing from AMM', () => submitTx(wallet.seed, tx))
  }

  async function voteAmm(e) {
    e.preventDefault()
    if (!ammInfo) return setError('Look up an AMM first.')
    await run('Voting on AMM fee', () => submitTx(wallet.seed, {
      TransactionType: 'AMMVote',
      Asset:      assetInput(lookupAsset1),
      Asset2:     assetInput(lookupAsset2),
      TradingFee: Number(voteFee),
    }))
  }

  async function bidAmm(e) {
    e.preventDefault()
    if (!ammInfo) return setError('Look up an AMM first.')
    const authAccts = bidAuthAccounts
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean)
      .slice(0, 4)
      .map(account => ({ AuthAccount: { Account: account } }))
    await run('Bidding on AMM slot', () => submitTx(wallet.seed, {
      TransactionType: 'AMMBid',
      Asset:      assetInput(lookupAsset1),
      Asset2:     assetInput(lookupAsset2),
      ...(bidMin ? { BidMin: { currency: ammInfo.lp_token.currency, issuer: ammInfo.lp_token.issuer, value: bidMin } } : {}),
      ...(bidMax ? { BidMax: { currency: ammInfo.lp_token.currency, issuer: ammInfo.lp_token.issuer, value: bidMax } } : {}),
      ...(authAccts.length ? { AuthAccounts: authAccts } : {}),
    }))
  }

  async function deleteAmm(e) {
    e.preventDefault()
    await run('Deleting AMM', () => submitTx(wallet.seed, {
      TransactionType: 'AMMDelete',
      Asset:  assetInput(deleteAsset1),
      Asset2: assetInput(deleteAsset2),
    }))
  }

  if (!wallet) return <p className="muted">Load a wallet to use AMM features.</p>

  return (
    <div>
      <div className="subtabs">
        {[['info', 'Lookup / Info'], ['create', 'Create AMM'], ['deposit', 'Deposit'], ['withdraw', 'Withdraw'], ['vote', 'Vote'], ['bid', 'Bid'], ['delete', 'Delete']].map(([k, l]) => (
          <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {/* AMM Lookup — shared state used by deposit/withdraw/vote/bid */}
      {(tab === 'info' || tab === 'deposit' || tab === 'withdraw' || tab === 'vote' || tab === 'bid') && (
        <form onSubmit={lookupAmm} className="stack">
          <p className="muted"><strong>AMM Asset Pair</strong> (required for all operations below)</p>
          <AmountInput label="Asset 1" value={lookupAsset1} onChange={setLookupAsset1} />
          <AmountInput label="Asset 2" value={lookupAsset2} onChange={setLookupAsset2} />
          <button type="submit" disabled={loadingInfo}>{loadingInfo ? 'Loading…' : 'Look Up AMM'}</button>
          {ammInfo && (
            <div className="result-box">
              <p><strong>AMM Account:</strong> {ammInfo.account}</p>
              <p><strong>Trading Fee:</strong> {ammInfo.trading_fee / 1000}%</p>
              <p><strong>LP Token:</strong> {ammInfo.lp_token?.value} {ammInfo.lp_token?.currency}</p>
              <p><strong>Amount1:</strong> {formatAmount(ammInfo.amount)}</p>
              <p><strong>Amount2:</strong> {formatAmount(ammInfo.amount2)}</p>
            </div>
          )}
        </form>
      )}

      {tab === 'create' && (
        <form onSubmit={createAmm} className="stack">
          <AmountInput label="Initial Amount 1" value={createAmt1} onChange={setCreateAmt1} />
          <AmountInput label="Initial Amount 2" value={createAmt2} onChange={setCreateAmt2} />
          <label>Trading Fee (0–1000, where 1000 = 1%)
            <input type="number" min="0" max="1000" value={createFee}
              onChange={e => setCreateFee(e.target.value)} required />
          </label>
          <button type="submit">Create AMM</button>
        </form>
      )}

      {tab === 'deposit' && (
        <form onSubmit={depositAmm} className="stack">
          <label>Deposit Mode
            <select value={depositMode} onChange={e => setDepositMode(e.target.value)}>
              <option value="double">Both Assets (proportional)</option>
              <option value="single">Single Asset</option>
              <option value="lp">Specific LP Token amount</option>
            </select>
          </label>
          {depositMode === 'double' && <>
            <AmountInput label="Amount 1" value={depositAmt} onChange={setDepositAmt} />
            <AmountInput label="Amount 2" value={depositAmt2} onChange={setDepositAmt2} />
          </>}
          {depositMode === 'single' && <AmountInput label="Amount" value={depositAmt} onChange={setDepositAmt} />}
          {depositMode === 'lp' && (
            <label>LP Tokens Out
              <input type="number" step="any" min="0" value={depositLpOut}
                onChange={e => setDepositLpOut(e.target.value)} required />
            </label>
          )}
          <button type="submit" disabled={!ammInfo}>Deposit (look up AMM first)</button>
        </form>
      )}

      {tab === 'withdraw' && (
        <form onSubmit={withdrawAmm} className="stack">
          <label>Withdraw Mode
            <select value={withdrawMode} onChange={e => setWithdrawMode(e.target.value)}>
              <option value="proportional">Proportional (burn LP tokens)</option>
              <option value="single">Single Asset</option>
            </select>
          </label>
          {withdrawMode === 'proportional' && (
            <label>LP Tokens to Burn
              <input type="number" step="any" min="0" value={withdrawLpIn}
                onChange={e => setWithdrawLpIn(e.target.value)} required />
            </label>
          )}
          {withdrawMode === 'single' && <AmountInput label="Amount to receive" value={withdrawAmt} onChange={setWithdrawAmt} />}
          <button type="submit" disabled={!ammInfo}>Withdraw (look up AMM first)</button>
        </form>
      )}

      {tab === 'vote' && (
        <form onSubmit={voteAmm} className="stack">
          <label>Proposed Trading Fee (0–1000, where 1000 = 1%)
            <input type="number" min="0" max="1000" value={voteFee}
              onChange={e => setVoteFee(e.target.value)} required />
          </label>
          <button type="submit" disabled={!ammInfo}>Vote (look up AMM first)</button>
        </form>
      )}

      {tab === 'bid' && (
        <form onSubmit={bidAmm} className="stack">
          <label>BidMin (LP tokens, optional)
            <input type="number" step="any" min="0" value={bidMin} onChange={e => setBidMin(e.target.value)} />
          </label>
          <label>BidMax (LP tokens, optional)
            <input type="number" step="any" min="0" value={bidMax} onChange={e => setBidMax(e.target.value)} />
          </label>
          <label>Authorized Accounts (one address per line, max 4)
            <textarea rows={4} value={bidAuthAccounts} onChange={e => setBidAuthAccounts(e.target.value)}
              placeholder={'r…\nr…'} />
          </label>
          <button type="submit" disabled={!ammInfo}>Bid on Slot (look up AMM first)</button>
        </form>
      )}

      {tab === 'delete' && (
        <form onSubmit={deleteAmm} className="stack">
          <p className="muted">AMMDelete removes an AMM with no outstanding LP tokens. Both assets are returned.</p>
          <AmountInput label="Asset 1" value={deleteAsset1} onChange={setDeleteAsset1} />
          <AmountInput label="Asset 2" value={deleteAsset2} onChange={setDeleteAsset2} />
          <button type="submit">Delete AMM</button>
        </form>
      )}

      <TxStatus status={status} error={error} lastTx={lastTx} />
    </div>
  )
}
