import { unixSecondsToString } from '../utils/format.js'

export default function WalletConnectPanel({
  hasProjectId,
  wk,
  uriInput, setUriInput,
  wcStatus, wcError,
  relayStatus,
  listenersReady,
  pendingProposal,
  sessions,
  pendingRequests,
  requestsStatus, requestsError,
  handlePairSubmit,
  approveProposal,
  rejectProposal,
  approveRequest,
  rejectRequest,
  disconnectSession,
  restoreSessions,
  reconnectRelay,
  walletAddress,
}) {
  return (
    <div>
      <p>
        <strong>Project ID:</strong> {hasProjectId ? '✓ configured' : '✗ missing'}
      </p>
      {!hasProjectId && (
        <p className="error">
          Add <code>VITE_WALLETCONNECT_PROJECT_ID</code> to <code>demo/04-walletApp/.env</code>
        </p>
      )}

      <form onSubmit={handlePairSubmit} className="stack">
        <p>
          <strong>Relay:</strong> {relayStatus} · <strong>Listeners:</strong>{' '}
          {listenersReady ? 'ready' : 'initializing'}
        </p>
        <label>WalletConnect URI
          <input
            value={uriInput}
            onChange={e => setUriInput(e.target.value)}
            placeholder="wc:…"
          />
        </label>
        <div className="row">
          <button type="submit" disabled={!wk || !listenersReady}>Pair URI</button>
          <button type="button" onClick={restoreSessions} disabled={!wk}>Restore Sessions</button>
          <button type="button" onClick={reconnectRelay} disabled={!wk}>
            Reconnect Relay
          </button>
        </div>
      </form>

      {wcStatus      && <p className="status">{wcStatus}</p>}
      {wcError       && <p className="error">{wcError}</p>}
      {requestsStatus && <p className="status">{requestsStatus}</p>}
      {requestsError  && <p className="error">{requestsError}</p>}

      {pendingProposal && (
        <div className="wc-block">
          <h3>Pending Session Proposal</h3>
          <p><strong>From:</strong> {pendingProposal.params?.proposer?.metadata?.name ?? 'Unknown dApp'}</p>
          <p><strong>URL:</strong> {pendingProposal.params?.proposer?.metadata?.url ?? '—'}</p>
          <p><strong>Wallet:</strong> {walletAddress ?? 'No wallet loaded'}</p>
          {!walletAddress && <p className="error">Load a wallet before approving.</p>}
          <div className="row">
            <button type="button" onClick={approveProposal} disabled={!walletAddress}>Approve</button>
            <button type="button" onClick={rejectProposal}>Reject</button>
          </div>
        </div>
      )}

      {pendingRequests.length > 0 && (
        <div className="wc-block">
          <h3>Pending Requests ({pendingRequests.length})</h3>
          <ul className="item-list">
            {pendingRequests.map(req => (
              <li key={`${req.topic}-${req.id}`}>
                <p><strong>Method:</strong> {req.method}</p>
                <p><strong>Chain:</strong> {req.chainId || '—'}</p>
                <p><strong>Topic:</strong> <span className="hash">{req.topic}</span></p>
                <details>
                  <summary>Params</summary>
                  <pre className="params-pre">{JSON.stringify(req.params, null, 2)}</pre>
                </details>
                <div className="row">
                  <button type="button" onClick={() => approveRequest(req.id)}>Approve</button>
                  <button type="button" onClick={() => rejectRequest(req.id)}>Reject</button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="wc-block">
        <h3>Active Sessions ({sessions.length})</h3>
        {sessions.length === 0
          ? <p className="muted">No active sessions.</p>
          : (
            <ul className="item-list">
              {sessions.map(s => (
                <li key={s.topic}>
                  <p><strong>Peer:</strong> {s.peer?.metadata?.name ?? 'Unknown dApp'}</p>
                  <p><strong>URL:</strong> {s.peer?.metadata?.url ?? '—'}</p>
                  <p><strong>Expiry:</strong> {unixSecondsToString(s.expiry)}</p>
                  <p className="hash">{s.topic}</p>
                  <button type="button" onClick={() => disconnectSession(s.topic)}>Disconnect</button>
                </li>
              ))}
            </ul>
          )}
      </div>
    </div>
  )
}
