import * as xrpl from 'xrpl'

export function emptyAmount() {
  return { type: 'xrp', xrp: '', currency: '', issuer: '', tokenValue: '' }
}

export function parseAmount(value) {
  if (value.type === 'xrp') {
    return xrpl.xrpToDrops(value.xrp)
  }

  return {
    currency: value.currency.trim().toUpperCase(),
    issuer: value.issuer.trim(),
    value: value.tokenValue,
  }
}
