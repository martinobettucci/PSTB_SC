export default function TxStatus({ status, error, lastTx }) {
  return (
    <>
      {status && <p className="status">{status}</p>}
      {error && <p className="error">{error}</p>}
      {lastTx && (
        <p className="tx-result">
          <strong>Tx:</strong> {lastTx.hash} — <strong>{lastTx.result}</strong>
        </p>
      )}
    </>
  )
}
