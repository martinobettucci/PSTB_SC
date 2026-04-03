import { useState } from 'react'
import * as xrpl from 'xrpl'
import { withClient, submitTx } from '../utils/client.js'
import TxStatus from './TxStatus.jsx'

export default function DID({ wallet }) {
  const [tab, setTab] = useState('view')
  const [didData, setDidData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [lastTx, setLastTx] = useState(null)

  // DIDSet fields
  const [didUri, setDidUri] = useState('')
  const [didDocument, setDidDocument] = useState('')
  const [didAttestation, setDidAttestation] = useState('')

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

  async function loadDid() {
    setLoading(true)
    setError('')
    setDidData(null)
    try {
      const res = await withClient(client => client.request({
        command: 'ledger_entry',
        did: { account: wallet.address },
        ledger_index: 'current',
      }))
      setDidData(res.result.node)
    } catch (err) {
      if (err.message?.includes('entryNotFound') || err.data?.error === 'entryNotFound') {
        setDidData(null)
        setStatus('No DID found for this account.')
      } else {
        setError(err.message)
      }
    } finally {
      setLoading(false)
    }
  }

  function toHex(str) {
    return xrpl.convertStringToHex(str.trim())
  }

  function fromHex(hex) {
    try { return xrpl.convertHexToString(hex) } catch { return hex }
  }

  async function setDid(e) {
    e.preventDefault()
    await run('Setting DID', () => submitTx(wallet.seed, {
      TransactionType: 'DIDSet',
      ...(didUri.trim()         ? { URI:         toHex(didUri)         } : {}),
      ...(didDocument.trim()    ? { DIDDocument: toHex(didDocument)    } : {}),
      ...(didAttestation.trim() ? { Data:        toHex(didAttestation) } : {}),
    }))
    await loadDid()
  }

  async function deleteDid(e) {
    e.preventDefault()
    await run('Deleting DID', () => submitTx(wallet.seed, {
      TransactionType: 'DIDDelete',
    }))
    setDidData(null)
  }

  if (!wallet) return <p className="muted">Load a wallet to manage your DID.</p>

  return (
    <div>
      <div className="subtabs">
        <button className={tab === 'view'   ? 'active' : ''} onClick={() => { setTab('view'); loadDid() }}>View DID</button>
        <button className={tab === 'set'    ? 'active' : ''} onClick={() => setTab('set')}>Set / Update DID</button>
        <button className={tab === 'delete' ? 'active' : ''} onClick={() => setTab('delete')}>Delete DID</button>
      </div>

      {tab === 'view' && (
        <div className="stack">
          <button type="button" onClick={loadDid} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>
          {didData ? (
            <div className="result-box">
              <p><strong>Account:</strong> {didData.Account}</p>
              {didData.URI         && <p><strong>URI:</strong> {fromHex(didData.URI)}</p>}
              {didData.DIDDocument && <p><strong>DID Document:</strong> <code>{fromHex(didData.DIDDocument)}</code></p>}
              {didData.Data        && <p><strong>Attestation Data:</strong> <code>{fromHex(didData.Data)}</code></p>}
            </div>
          ) : !loading && <p className="muted">No DID found for {wallet.address}</p>}
        </div>
      )}

      {tab === 'set' && (
        <form onSubmit={setDid} className="stack">
          <p className="muted">All fields are optional. Omitted fields are unchanged. Provide at least one field.</p>
          <label>URI (e.g. did:xrpl:1:{wallet.address})
            <input value={didUri} onChange={e => setDidUri(e.target.value)}
              placeholder={`did:xrpl:1:${wallet.address}`} />
          </label>
          <label>DID Document (JSON-LD)
            <textarea rows={6} value={didDocument} onChange={e => setDidDocument(e.target.value)}
              placeholder={'{\n  "@context": "https://www.w3.org/ns/did/v1",\n  "id": "did:xrpl:1:…"\n}'} />
          </label>
          <label>Attestation Data (arbitrary hex or text)
            <input value={didAttestation} onChange={e => setDidAttestation(e.target.value)} />
          </label>
          <button type="submit">Set DID</button>
        </form>
      )}

      {tab === 'delete' && (
        <form onSubmit={deleteDid} className="stack">
          <p className="muted">Permanently removes your DID ledger object. Cannot be undone.</p>
          <button type="submit">Delete DID</button>
        </form>
      )}

      <TxStatus status={status} error={error} lastTx={lastTx} />
    </div>
  )
}
