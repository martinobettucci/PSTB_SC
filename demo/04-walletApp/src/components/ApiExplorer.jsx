import { useEffect, useMemo, useRef, useState } from 'react'
import * as xrpl from 'xrpl'
import {
  WALLET_PLACEHOLDERS,
  XRPL_API_METHOD_COUNT,
  XRPL_API_METHODS,
} from '../data/xrplCatalog.js'
import { withClient, walletFromSeed } from '../utils/client.js'
import { replaceTemplatePlaceholders, stringifyJson } from '../utils/payload.js'

function groupByCategory(items) {
  return items.reduce((groups, item) => {
    if (!groups[item.category]) {
      groups[item.category] = []
    }

    groups[item.category].push(item)
    return groups
  }, {})
}

function createLogEntry(type, payload) {
  return {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    timestamp: new Date().toLocaleTimeString(),
    type,
    payload,
  }
}

export default function ApiExplorer({ rpcUrl, rpcLabel, wallet }) {
  const [selectedMethod, setSelectedMethod] = useState(XRPL_API_METHODS[0].method)
  const [draft, setDraft] = useState(() => stringifyJson(XRPL_API_METHODS[0].params))
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [response, setResponse] = useState(null)
  const [eventLog, setEventLog] = useState([])
  const [liveConnected, setLiveConnected] = useState(false)

  const groupedMethods = useMemo(() => groupByCategory(XRPL_API_METHODS), [])
  const selectedDefinition = useMemo(
    () =>
      XRPL_API_METHODS.find((definition) => definition.method === selectedMethod) ??
      XRPL_API_METHODS[0],
    [selectedMethod],
  )

  const clientRef = useRef(null)
  const clientRpcUrlRef = useRef('')

  useEffect(() => {
    return () => {
      if (clientRef.current?.isConnected()) {
        clientRef.current.disconnect().catch(() => {})
      }
    }
  }, [])

  function pushLog(type, payload) {
    setEventLog((existing) => [createLogEntry(type, payload), ...existing].slice(0, 40))
  }

  function parseDraft() {
    let parsed

    try {
      parsed = JSON.parse(draft)
    } catch (parseError) {
      throw new Error(`API params JSON is invalid: ${parseError.message}`)
    }

    if (!wallet) {
      return parsed
    }

    const signingWallet = walletFromSeed(wallet.seed)

    return replaceTemplatePlaceholders(parsed, {
      [WALLET_PLACEHOLDERS.WALLET_ADDRESS]: wallet.address,
      [WALLET_PLACEHOLDERS.WALLET_PUBLIC_KEY]: signingWallet.publicKey,
    })
  }

  async function ensureLiveClient() {
    if (
      clientRef.current?.isConnected() &&
      clientRpcUrlRef.current &&
      clientRpcUrlRef.current === rpcUrl
    ) {
      return clientRef.current
    }

    if (clientRef.current?.isConnected()) {
      await clientRef.current.disconnect()
    }

    const client = new xrpl.Client(rpcUrl)
    client.on('ledgerClosed', (payload) => pushLog('ledgerClosed', payload))
    client.on('transaction', (payload) => pushLog('transaction', payload))
    client.on('path_find', (payload) => pushLog('path_find', payload))
    await client.connect()

    clientRef.current = client
    clientRpcUrlRef.current = rpcUrl
    setLiveConnected(true)
    pushLog('system', { message: `Connected live client to ${rpcLabel}` })

    return client
  }

  async function disconnectLiveClient() {
    if (!clientRef.current?.isConnected()) {
      setLiveConnected(false)
      return
    }

    await clientRef.current.disconnect()
    clientRef.current = null
    clientRpcUrlRef.current = ''
    setLiveConnected(false)
    pushLog('system', { message: 'Disconnected live client.' })
  }

  async function handleRun(event) {
    event.preventDefault()
    setStatus(`Running ${selectedDefinition.method}…`)
    setError('')
    setResponse(null)

    try {
      const params = parseDraft()
      const request = {
        command: selectedDefinition.method,
        ...params,
      }

      const nextResponse =
        selectedDefinition.requiresLiveConnection || liveConnected
          ? await (await ensureLiveClient()).request(request)
          : await withClient((client) => client.request(request), { rpcUrl })

      setResponse(nextResponse)
      setStatus(`${selectedDefinition.method}: success`)

      if (selectedDefinition.requiresLiveConnection) {
        pushLog('request', request)
      }
    } catch (nextError) {
      setStatus('')
      setError(nextError.message)
    }
  }

  function handleMethodChange(nextMethod) {
    const nextDefinition =
      XRPL_API_METHODS.find((definition) => definition.method === nextMethod) ??
      XRPL_API_METHODS[0]

    setSelectedMethod(nextDefinition.method)
    setDraft(stringifyJson(nextDefinition.params))
    setStatus('')
    setError('')
    setResponse(null)
  }

  return (
    <div className="stack">
      <div className="row wrap">
        <label className="grow">
          API Method
          <select
            value={selectedMethod}
            onChange={(event) => handleMethodChange(event.target.value)}
          >
            {Object.entries(groupedMethods).map(([category, items]) => (
              <optgroup key={category} label={category}>
                {items.map((item) => (
                  <option key={`${category}-${item.method}`} value={item.method}>
                    {item.method}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => setDraft(stringifyJson(selectedDefinition.params))}>
          Reset Params
        </button>
      </div>

      <div className="result-box">
        <p>
          <strong>{selectedDefinition.method}</strong> ({selectedDefinition.category})
        </p>
        <p>{selectedDefinition.summary}</p>
        {selectedDefinition.note ? <p className="muted small">{selectedDefinition.note}</p> : null}
        {selectedDefinition.adminOnly ? (
          <p className="muted small">
            This method is admin-only unless the server explicitly enables public access.
          </p>
        ) : null}
        <p className="muted small">
          Coverage: {XRPL_API_METHOD_COUNT} public API methods from the XRPL HTTP / WebSocket
          reference.
        </p>
        <p className="muted small">
          Active endpoint: {rpcLabel} ·{' '}
          <a href={selectedDefinition.docsUrl} target="_blank" rel="noreferrer">
            Open XRPL docs
          </a>
        </p>
      </div>

      <form onSubmit={handleRun} className="stack">
        <label>
          Request Params JSON
          <textarea
            className="json-editor"
            rows={18}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            spellCheck="false"
          />
        </label>
        <div className="row wrap">
          <button type="submit">Run Request</button>
          <button type="button" onClick={disconnectLiveClient} disabled={!liveConnected}>
            Disconnect Live Client
          </button>
          <button type="button" onClick={() => setEventLog([])}>
            Clear Event Log
          </button>
        </div>
      </form>

      {status ? <p className="status">{status}</p> : null}
      {error ? <p className="error">{error}</p> : null}

      {response ? (
        <details className="result-box" open>
          <summary>Last Response</summary>
          <pre className="params-pre">{stringifyJson(response)}</pre>
        </details>
      ) : null}

      <div className="result-box">
        <p>
          <strong>Live Connection:</strong> {liveConnected ? 'Connected' : 'Disconnected'}
        </p>
        <p className="muted small">
          Methods such as <code>subscribe</code>, <code>unsubscribe</code>, and{' '}
          <code>path_find</code> use the live client so you can keep receiving streamed events.
        </p>
      </div>

      <div className="stack">
        <h3>Live Event Log</h3>
        {eventLog.length === 0 ? (
          <p className="muted">No streamed events yet.</p>
        ) : (
          <ul className="item-list">
            {eventLog.map((entry) => (
              <li key={entry.id}>
                <p>
                  <strong>{entry.timestamp}</strong> · {entry.type}
                </p>
                <pre className="params-pre">{stringifyJson(entry.payload)}</pre>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
