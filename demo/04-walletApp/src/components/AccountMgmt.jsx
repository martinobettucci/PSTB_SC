import { useState } from 'react'
import * as xrpl from 'xrpl'
import { withClient, submitTx } from '../utils/client.js'
import { dropsToXrp } from '../utils/format.js'
import TxStatus from './TxStatus.jsx'

const ASF_FLAGS = [
  [1,  'asfRequireDest',               'Require destination tag for incoming payments'],
  [2,  'asfRequireAuth',               'Require authorization to hold issued tokens'],
  [3,  'asfDisallowXRP',               'Discourage sending XRP to this account'],
  [4,  'asfDisableMaster',             'Disable master key pair (use with caution!)'],
  [5,  'asfAccountTxnID',              'Track most recent transaction ID'],
  [6,  'asfNoFreeze',                  'Permanently relinquish ability to freeze trust lines'],
  [7,  'asfGlobalFreeze',              'Freeze all issued assets'],
  [8,  'asfDefaultRipple',             'Enable rippling by default on trust lines'],
  [9,  'asfDepositAuth',               'Enable Deposit Authorization'],
  [10, 'asfAuthorizedNFTokenMinter',   'Authorize an account to mint NFTs on your behalf'],
  [12, 'asfDisallowIncomingNFTokenOffer', 'Block incoming NFT offers'],
  [13, 'asfDisallowIncomingCheck',     'Block incoming Checks'],
  [14, 'asfDisallowIncomingPayChan',   'Block incoming Payment Channels'],
  [15, 'asfDisallowIncomingTrustline', 'Block incoming trust lines'],
  [16, 'asfAllowTrustLineClawback',    'Allow token clawback'],
  [17, 'asfAllowTrustLineLocking',     'Allow escrow of issued tokens'],
]

export default function AccountMgmt({ wallet }) {
  const [tab, setTab] = useState('info')
  const [accountData, setAccountData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [lastTx, setLastTx] = useState(null)

  // AccountSet
  const [setFlagVal, setSetFlagVal] = useState('')
  const [clearFlagVal, setClearFlagVal] = useState('')
  const [domain, setDomain] = useState('')
  const [emailHash, setEmailHash] = useState('')
  const [transferRate, setTransferRate] = useState('')
  const [tickSize, setTickSize] = useState('')
  const [nftMinter, setNftMinter] = useState('')

  // SetRegularKey
  const [regularKey, setRegularKey] = useState('')

  // SignerListSet
  const [signerQuorum, setSignerQuorum] = useState('1')
  const [signers, setSigners] = useState([{ account: '', weight: '1' }])

  // DepositPreauth
  const [preauthAccount, setPreauthAccount] = useState('')
  const [preauthAction, setPreauthAction] = useState('authorize')

  // AccountDelete
  const [deleteDest, setDeleteDest] = useState('')
  const [deleteDestTag, setDeleteDestTag] = useState('')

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

  async function loadAccountInfo() {
    setLoading(true)
    setError('')
    try {
      const res = await withClient(client => client.request({
        command: 'account_info', account: wallet.address, ledger_index: 'current',
      }))
      setAccountData(res.result.account_data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function setAccountFlag(flag) {
    await run(`Setting flag ${flag}`, () => submitTx(wallet.seed, {
      TransactionType: 'AccountSet', SetFlag: flag,
    }))
    await loadAccountInfo()
  }

  async function clearAccountFlag(flag) {
    await run(`Clearing flag ${flag}`, () => submitTx(wallet.seed, {
      TransactionType: 'AccountSet', ClearFlag: flag,
    }))
    await loadAccountInfo()
  }

  async function submitAccountSet(e) {
    e.preventDefault()
    await run('AccountSet', () => submitTx(wallet.seed, {
      TransactionType: 'AccountSet',
      ...(setFlagVal   ? { SetFlag: Number(setFlagVal) }                   : {}),
      ...(clearFlagVal ? { ClearFlag: Number(clearFlagVal) }               : {}),
      ...(domain.trim() ? { Domain: xrpl.convertStringToHex(domain.trim()) } : {}),
      ...(emailHash.trim()   ? { EmailHash: emailHash.trim() }             : {}),
      ...(transferRate.trim() ? { TransferRate: Number(transferRate) }     : {}),
      ...(tickSize.trim()     ? { TickSize: Number(tickSize) }             : {}),
      ...(nftMinter.trim()    ? { NFTokenMinter: nftMinter.trim() }        : {}),
    }))
  }

  async function submitRegularKey(e) {
    e.preventDefault()
    await run('SetRegularKey', () => submitTx(wallet.seed, {
      TransactionType: 'SetRegularKey',
      ...(regularKey.trim() ? { RegularKey: regularKey.trim() } : {}),
    }))
  }

  async function submitSignerList(e) {
    e.preventDefault()
    const validSigners = signers.filter(s => s.account.trim())
    await run('SignerListSet', () => submitTx(wallet.seed, {
      TransactionType: 'SignerListSet',
      SignerQuorum: Number(signerQuorum),
      ...(validSigners.length ? {
        SignerEntries: validSigners.map(s => ({
          SignerEntry: { Account: s.account.trim(), SignerWeight: Number(s.weight) },
        })),
      } : {}),
    }))
  }

  async function submitDepositPreauth(e) {
    e.preventDefault()
    await run('DepositPreauth', () => submitTx(wallet.seed, {
      TransactionType: 'DepositPreauth',
      ...(preauthAction === 'authorize'   ? { Authorize:   preauthAccount.trim() } : {}),
      ...(preauthAction === 'unauthorize' ? { Unauthorize: preauthAccount.trim() } : {}),
    }))
  }

  async function submitAccountDelete(e) {
    e.preventDefault()
    await run('AccountDelete', () => submitTx(wallet.seed, {
      TransactionType: 'AccountDelete',
      Destination: deleteDest.trim(),
      ...(deleteDestTag ? { DestinationTag: Number(deleteDestTag) } : {}),
    }))
  }

  function addSigner() {
    setSigners(s => [...s, { account: '', weight: '1' }])
  }
  function removeSigner(idx) {
    setSigners(s => s.filter((_, i) => i !== idx))
  }
  function updateSigner(idx, key, val) {
    setSigners(s => s.map((entry, i) => i === idx ? { ...entry, [key]: val } : entry))
  }

  if (!wallet) return <p className="muted">Load a wallet to manage account settings.</p>

  return (
    <div>
      <div className="subtabs">
        {[
          ['info', 'Account Info'],
          ['set', 'AccountSet'],
          ['flags', 'Quick Flags'],
          ['regular', 'Regular Key'],
          ['signers', 'Signer List'],
          ['preauth', 'Deposit Preauth'],
          ['delete', 'Delete Account'],
        ].map(([k, l]) => (
          <button key={k} className={tab === k ? 'active' : ''}
            onClick={() => { setTab(k); if (k === 'info') loadAccountInfo() }}>
            {l}
          </button>
        ))}
      </div>

      {tab === 'info' && (
        <div className="stack">
          <button type="button" onClick={loadAccountInfo} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>
          {accountData && (
            <ul className="account-info-list">
              <li><strong>Address:</strong> {accountData.Account}</li>
              <li><strong>Balance:</strong> {dropsToXrp(accountData.Balance)} XRP</li>
              <li><strong>Sequence:</strong> {accountData.Sequence}</li>
              <li><strong>Flags:</strong> {accountData.Flags} (hex: 0x{accountData.Flags?.toString(16)})</li>
              {accountData.Domain && <li><strong>Domain:</strong> {xrpl.convertHexToString(accountData.Domain)}</li>}
              {accountData.EmailHash && <li><strong>EmailHash:</strong> {accountData.EmailHash}</li>}
              {accountData.TransferRate && <li><strong>TransferRate:</strong> {accountData.TransferRate}</li>}
              {accountData.TickSize && <li><strong>TickSize:</strong> {accountData.TickSize}</li>}
              {accountData.RegularKey && <li><strong>RegularKey:</strong> {accountData.RegularKey}</li>}
              <li><strong>OwnerCount:</strong> {accountData.OwnerCount}</li>
            </ul>
          )}
        </div>
      )}

      {tab === 'set' && (
        <form onSubmit={submitAccountSet} className="stack">
          <label>SetFlag (ASF number, e.g. 8 for DefaultRipple)
            <input type="number" min="1" max="17" value={setFlagVal} onChange={e => setSetFlagVal(e.target.value)} />
          </label>
          <label>ClearFlag
            <input type="number" min="1" max="17" value={clearFlagVal} onChange={e => setClearFlagVal(e.target.value)} />
          </label>
          <label>Domain (ASCII, will be hex-encoded)
            <input value={domain} onChange={e => setDomain(e.target.value)} placeholder="example.com" />
          </label>
          <label>Email Hash (MD5, 32-hex)
            <input value={emailHash} onChange={e => setEmailHash(e.target.value)} maxLength={32} />
          </label>
          <label>Transfer Rate (billionths, e.g. 1002000000 = 0.2% fee)
            <input type="number" min="0" value={transferRate} onChange={e => setTransferRate(e.target.value)} />
          </label>
          <label>Tick Size (3–15 or 0 to disable)
            <input type="number" min="0" max="15" value={tickSize} onChange={e => setTickSize(e.target.value)} />
          </label>
          <label>NFTokenMinter (address authorized to mint NFTs)
            <input value={nftMinter} onChange={e => setNftMinter(e.target.value)} placeholder="r…" />
          </label>
          <button type="submit">Submit AccountSet</button>
        </form>
      )}

      {tab === 'flags' && (
        <div className="stack">
          <p className="muted">Quick one-click flag toggle buttons.</p>
          {ASF_FLAGS.map(([num, name, desc]) => (
            <div key={num} className="flag-row">
              <div>
                <strong>{name}</strong> ({num})
                <p className="muted small">{desc}</p>
              </div>
              <div className="row">
                <button type="button" onClick={() => setAccountFlag(num)}>Set</button>
                <button type="button" onClick={() => clearAccountFlag(num)}>Clear</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'regular' && (
        <form onSubmit={submitRegularKey} className="stack">
          <p className="muted">Set a regular key pair to sign transactions without the master key. Leave empty to remove the regular key.</p>
          <label>Regular Key Address (leave empty to remove)
            <input value={regularKey} onChange={e => setRegularKey(e.target.value)} placeholder="r…" />
          </label>
          <button type="submit">Set Regular Key</button>
        </form>
      )}

      {tab === 'signers' && (
        <form onSubmit={submitSignerList} className="stack">
          <p className="muted">Set up multi-signature signing. Leave SignerEntries empty to delete the signer list.</p>
          <label>Signer Quorum (minimum total weight needed)
            <input type="number" min="1" value={signerQuorum} onChange={e => setSignerQuorum(e.target.value)} required />
          </label>
          {signers.map((s, i) => (
            <div key={i} className="signer-row">
              <label>Account {i + 1}
                <input value={s.account} onChange={e => updateSigner(i, 'account', e.target.value)} placeholder="r…" />
              </label>
              <label>Weight
                <input type="number" min="1" value={s.weight} onChange={e => updateSigner(i, 'weight', e.target.value)} />
              </label>
              {signers.length > 1 && <button type="button" onClick={() => removeSigner(i)}>Remove</button>}
            </div>
          ))}
          <button type="button" onClick={addSigner}>+ Add Signer</button>
          <button type="submit">Set Signer List</button>
        </form>
      )}

      {tab === 'preauth' && (
        <form onSubmit={submitDepositPreauth} className="stack">
          <p className="muted">Pre-authorize an account to send payments when Deposit Authorization (asfDepositAuth) is enabled.</p>
          <label>Account to authorize/unauthorize
            <input value={preauthAccount} onChange={e => setPreauthAccount(e.target.value)} placeholder="r…" required />
          </label>
          <label>Action
            <select value={preauthAction} onChange={e => setPreauthAction(e.target.value)}>
              <option value="authorize">Authorize</option>
              <option value="unauthorize">Unauthorize</option>
            </select>
          </label>
          <button type="submit">Submit DepositPreauth</button>
        </form>
      )}

      {tab === 'delete' && (
        <form onSubmit={submitAccountDelete} className="stack">
          <p className="error">Warning: AccountDelete is irreversible. The account must have sequence ≥ 256 plus ledger offset, and no blocking objects.</p>
          <label>Destination (receives remaining XRP minus fees)
            <input value={deleteDest} onChange={e => setDeleteDest(e.target.value)} placeholder="r…" required />
          </label>
          <label>Destination Tag (optional)
            <input type="number" min="0" value={deleteDestTag} onChange={e => setDeleteDestTag(e.target.value)} />
          </label>
          <button type="submit" style={{ background: '#c0392b' }}>Delete Account</button>
        </form>
      )}

      <TxStatus status={status} error={error} lastTx={lastTx} />
    </div>
  )
}
