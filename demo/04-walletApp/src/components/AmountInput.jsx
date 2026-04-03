export default function AmountInput({ label, value, onChange }) {
  const set = (key, val) => onChange({ ...value, [key]: val })
  return (
    <fieldset className="amount-input">
      <legend>{label}</legend>
      <label>Type
        <select value={value.type} onChange={e => set('type', e.target.value)}>
          <option value="xrp">XRP</option>
          <option value="token">Token (IOU)</option>
        </select>
      </label>
      {value.type === 'xrp' ? (
        <label>XRP Amount
          <input type="number" step="0.000001" min="0" value={value.xrp}
            onChange={e => set('xrp', e.target.value)} placeholder="10" />
        </label>
      ) : (
        <>
          <label>Currency Code
            <input value={value.currency} onChange={e => set('currency', e.target.value)}
              placeholder="USD" maxLength={40} />
          </label>
          <label>Issuer Address
            <input value={value.issuer} onChange={e => set('issuer', e.target.value)}
              placeholder="r…" />
          </label>
          <label>Amount
            <input type="number" step="any" min="0" value={value.tokenValue}
              onChange={e => set('tokenValue', e.target.value)} />
          </label>
        </>
      )}
    </fieldset>
  )
}
