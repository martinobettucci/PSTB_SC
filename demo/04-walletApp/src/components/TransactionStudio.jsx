import { useMemo, useState } from 'react'
import {
  XRPL_TRANSACTION_TYPES,
  XRPL_TRANSACTION_TYPE_COUNT,
  WALLET_PLACEHOLDERS,
} from '../data/xrplCatalog.js'
import { signAndSubmitTransaction, signTransaction, walletFromSeed } from '../utils/client.js'
import { replaceTemplatePlaceholders, stringifyJson } from '../utils/payload.js'
import TxStatus from './TxStatus.jsx'

function groupByCategory(items) {
  return items.reduce((groups, item) => {
    if (!groups[item.category]) {
      groups[item.category] = []
    }

    groups[item.category].push(item)
    return groups
  }, {})
}

export default function TransactionStudio({ wallet, rpcLabel }) {
  const [selectedType, setSelectedType] = useState(XRPL_TRANSACTION_TYPES[0].type)
  const [draft, setDraft] = useState(() => stringifyJson(XRPL_TRANSACTION_TYPES[0].template))
  const [autofill, setAutofill] = useState(true)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [lastTx, setLastTx] = useState(null)
  const [result, setResult] = useState(null)

  const groupedTypes = useMemo(() => groupByCategory(XRPL_TRANSACTION_TYPES), [])
  const selectedDefinition = useMemo(
    () =>
      XRPL_TRANSACTION_TYPES.find((definition) => definition.type === selectedType) ??
      XRPL_TRANSACTION_TYPES[0],
    [selectedType],
  )

  if (!wallet) {
    return <p className="muted">Load a wallet to sign or submit transaction templates.</p>
  }

  const signingWallet = walletFromSeed(wallet.seed)
  const replacements = {
    [WALLET_PLACEHOLDERS.WALLET_ADDRESS]: wallet.address,
    [WALLET_PLACEHOLDERS.WALLET_PUBLIC_KEY]: signingWallet.publicKey,
  }

  function parseDraft() {
    let parsed

    try {
      parsed = JSON.parse(draft)
    } catch (parseError) {
      throw new Error(`Transaction JSON is invalid: ${parseError.message}`)
    }

    return replaceTemplatePlaceholders(parsed, replacements)
  }

  async function run(label, task) {
    setStatus(`${label}…`)
    setError('')
    setLastTx(null)
    setResult(null)

    try {
      const nextResult = await task()
      setResult(nextResult)
      if (nextResult?.hash && nextResult?.resultCode) {
        setLastTx({ hash: nextResult.hash, result: nextResult.resultCode })
      }
      setStatus(`${label}: success`)
    } catch (nextError) {
      setStatus('')
      setError(nextError.message)
    }
  }

  async function handleSignOnly() {
    const txJson = parseDraft()
    await run(`Signing ${selectedDefinition.type}`, () =>
      signTransaction(wallet.seed, txJson, { autofill }),
    )
  }

  async function handleSignAndSubmit() {
    const txJson = parseDraft()
    await run(`Submitting ${selectedDefinition.type}`, () =>
      signAndSubmitTransaction(wallet.seed, txJson, { autofill }),
    )
  }

  function handleTypeChange(nextType) {
    const nextDefinition =
      XRPL_TRANSACTION_TYPES.find((definition) => definition.type === nextType) ??
      XRPL_TRANSACTION_TYPES[0]

    setSelectedType(nextDefinition.type)
    setDraft(stringifyJson(nextDefinition.template))
    setStatus('')
    setError('')
    setLastTx(null)
    setResult(null)
  }

  return (
    <div className="stack">
      <div className="row wrap">
        <label className="grow">
          Transaction Type
          <select value={selectedType} onChange={(event) => handleTypeChange(event.target.value)}>
            {Object.entries(groupedTypes).map(([category, items]) => (
              <optgroup key={category} label={category}>
                {items.map((item) => (
                  <option key={item.type} value={item.type}>
                    {item.type}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => setDraft(stringifyJson(selectedDefinition.template))}>
          Reset Template
        </button>
      </div>

      <div className="result-box">
        <p>
          <strong>{selectedDefinition.type}</strong> ({selectedDefinition.category})
        </p>
        <p>{selectedDefinition.summary}</p>
        {selectedDefinition.note ? <p className="muted small">{selectedDefinition.note}</p> : null}
        <p className="muted small">
          Coverage: {XRPL_TRANSACTION_TYPE_COUNT} transaction types from the XRPL transaction reference.
        </p>
        <p className="muted small">
          Active endpoint: {rpcLabel} ·{' '}
          <a href={selectedDefinition.docsUrl} target="_blank" rel="noreferrer">
            Open XRPL docs
          </a>
        </p>
      </div>

      <fieldset>
        <legend>Template Notes</legend>
        <p className="muted small">
          Use <code>{WALLET_PLACEHOLDERS.WALLET_ADDRESS}</code> and{' '}
          <code>{WALLET_PLACEHOLDERS.WALLET_PUBLIC_KEY}</code> anywhere in the JSON. They are
          replaced automatically before signing.
        </p>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={autofill}
            onChange={(event) => setAutofill(event.target.checked)}
          />
          Autofill sequence, fee, and ledger bounds before signing
        </label>
      </fieldset>

      <label>
        Transaction JSON
        <textarea
          className="json-editor"
          rows={22}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          spellCheck="false"
        />
      </label>

      <div className="row wrap">
        <button type="button" onClick={handleSignOnly}>
          Sign Only
        </button>
        <button type="button" onClick={handleSignAndSubmit}>
          Sign + Submit
        </button>
      </div>

      <TxStatus status={status} error={error} lastTx={lastTx} />

      {result ? (
        <details className="result-box" open>
          <summary>Last Result</summary>
          <pre className="params-pre">{stringifyJson(result)}</pre>
        </details>
      ) : null}
    </div>
  )
}
