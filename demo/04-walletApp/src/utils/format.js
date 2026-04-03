import * as xrpl from 'xrpl'

export const RIPPLE_EPOCH_OFFSET = 946684800 // seconds between Unix epoch and Ripple epoch

export function dropsToXrp(drops) {
  if (drops === undefined || drops === null) return '0'
  return xrpl.dropsToXrp(String(drops))
}

export function rippleDateToString(rippleDate) {
  if (typeof rippleDate !== 'number') return '—'
  return new Date(xrpl.rippleTimeToUnixTime(rippleDate)).toLocaleString()
}

export function unixSecondsToString(unixSecs) {
  if (typeof unixSecs !== 'number') return '—'
  return new Date(unixSecs * 1000).toLocaleString()
}

export function isoToRippleEpoch(isoString) {
  if (!isoString) return undefined
  return Math.floor(new Date(isoString).getTime() / 1000) - RIPPLE_EPOCH_OFFSET
}

export function formatAmount(amount) {
  if (typeof amount === 'string') return `${dropsToXrp(amount)} XRP`
  if (amount && typeof amount === 'object') {
    const issuerShort = amount.issuer ? `${amount.issuer.slice(0, 8)}…` : '?'
    return `${amount.value} ${amount.currency} (${issuerShort})`
  }
  return String(amount ?? '—')
}

export function shortAddr(addr) {
  if (!addr || addr.length < 12) return addr ?? ''
  return `${addr.slice(0, 8)}…${addr.slice(-4)}`
}
