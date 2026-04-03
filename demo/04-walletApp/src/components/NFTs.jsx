import { useState } from 'react'
import { withClient, submitTx } from '../utils/client.js'
import { formatAmount, isoToRippleEpoch } from '../utils/format.js'
import TxStatus from './TxStatus.jsx'
import * as xrpl from 'xrpl'

export default function NFTs({ wallet }) {
  const [tab, setTab] = useState('view')
  const [nfts, setNfts] = useState([])
  const [nftOffers, setNftOffers] = useState([])
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [lastTx, setLastTx] = useState(null)

  // Mint fields
  const [taxon, setTaxon] = useState('0')
  const [uri, setUri] = useState('')
  const [transferFee, setTransferFee] = useState('0')
  const [mintFlags, setMintFlags] = useState({ burnable: false, onlyXrp: false, transferable: true, mutable: false })

  // Burn
  const [burnId, setBurnId] = useState('')
  const [burnOwner, setBurnOwner] = useState('')

  // Create offer
  const [offerNftId, setOfferNftId] = useState('')
  const [offerAmount, setOfferAmount] = useState('')
  const [offerType, setOfferType] = useState('sell') // 'sell' or 'buy'
  const [offerOwner, setOfferOwner] = useState('')
  const [offerDest, setOfferDest] = useState('')
  const [offerExpiry, setOfferExpiry] = useState('')

  // Accept offer
  const [acceptSellOffer, setAcceptSellOffer] = useState('')
  const [acceptBuyOffer, setAcceptBuyOffer] = useState('')
  const [acceptBrokerFee, setAcceptBrokerFee] = useState('')

  // Cancel offers
  const [cancelOfferIds, setCancelOfferIds] = useState('')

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

  async function loadNfts() {
    setLoading(true)
    setError('')
    try {
      const res = await withClient(client => client.request({
        command: 'account_nfts', account: wallet.address,
      }))
      setNfts(res.result.account_nfts)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function loadNftOffers(nftId) {
    setError('')
    try {
      const [sellRes, buyRes] = await Promise.allSettled([
        withClient(client => client.request({ command: 'nft_sell_offers', nft_id: nftId })),
        withClient(client => client.request({ command: 'nft_buy_offers', nft_id: nftId })),
      ])
      const sells = sellRes.status === 'fulfilled' ? sellRes.value.result.offers.map(o => ({ ...o, offerType: 'sell' })) : []
      const buys = buyRes.status === 'fulfilled' ? buyRes.value.result.offers.map(o => ({ ...o, offerType: 'buy' })) : []
      setNftOffers([...sells, ...buys])
    } catch (err) {
      setError(err.message)
    }
  }

  async function mintNft(e) {
    e.preventDefault()
    let flags = 0
    if (mintFlags.burnable)    flags |= 0x00000001
    if (mintFlags.onlyXrp)     flags |= 0x00000002
    if (mintFlags.transferable) flags |= 0x00000008
    if (mintFlags.mutable)     flags |= 0x00000010
    const fee = Number(transferFee)
    await run('Minting NFT', () => submitTx(wallet.seed, {
      TransactionType: 'NFTokenMint',
      NFTokenTaxon: Number(taxon),
      ...(uri ? { URI: xrpl.convertStringToHex(uri.trim()) } : {}),
      ...(fee > 0 ? { TransferFee: fee } : {}),
      ...(flags ? { Flags: flags } : {}),
    }))
    await loadNfts()
  }

  async function burnNft(e) {
    e.preventDefault()
    await run('Burning NFT', () => submitTx(wallet.seed, {
      TransactionType: 'NFTokenBurn',
      NFTokenID: burnId.trim(),
      ...(burnOwner.trim() ? { Owner: burnOwner.trim() } : {}),
    }))
    await loadNfts()
  }

  async function createNftOffer(e) {
    e.preventDefault()
    const isSell = offerType === 'sell'
    await run(`Creating NFT ${offerType} offer`, () => submitTx(wallet.seed, {
      TransactionType: 'NFTokenCreateOffer',
      NFTokenID: offerNftId.trim(),
      Amount: xrpl.xrpToDrops(offerAmount),
      ...(isSell ? { Flags: 1 } : { Owner: offerOwner.trim() }),
      ...(offerDest.trim()  ? { Destination: offerDest.trim() }          : {}),
      ...(offerExpiry       ? { Expiration: isoToRippleEpoch(offerExpiry) } : {}),
    }))
  }

  async function acceptNftOffer(e) {
    e.preventDefault()
    await run('Accepting NFT offer', () => submitTx(wallet.seed, {
      TransactionType: 'NFTokenAcceptOffer',
      ...(acceptSellOffer.trim() ? { NFTokenSellOffer: acceptSellOffer.trim() } : {}),
      ...(acceptBuyOffer.trim()  ? { NFTokenBuyOffer:  acceptBuyOffer.trim()  } : {}),
      ...(acceptBrokerFee.trim() ? { NFTokenBrokerFee: xrpl.xrpToDrops(acceptBrokerFee) } : {}),
    }))
  }

  async function cancelNftOffers(e) {
    e.preventDefault()
    const ids = cancelOfferIds.split('\n').map(s => s.trim()).filter(Boolean)
    await run('Cancelling NFT offers', () => submitTx(wallet.seed, {
      TransactionType: 'NFTokenCancelOffer',
      NFTokenOffers: ids,
    }))
  }

  function decodeUri(hexUri) {
    try { return xrpl.convertHexToString(hexUri) } catch { return hexUri }
  }

  if (!wallet) return <p className="muted">Load a wallet to manage NFTs.</p>

  return (
    <div>
      <div className="subtabs">
        {[
          ['view', 'My NFTs'],
          ['mint', 'Mint'],
          ['burn', 'Burn'],
          ['createOffer', 'Create Offer'],
          ['acceptOffer', 'Accept Offer'],
          ['cancelOffer', 'Cancel Offers'],
        ].map(([key, label]) => (
          <button key={key} className={tab === key ? 'active' : ''}
            onClick={() => { setTab(key); if (key === 'view') loadNfts() }}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'view' && (
        <div className="stack">
          <button type="button" onClick={loadNfts} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>
          {nfts.length === 0 && !loading && <p className="muted">No NFTs found.</p>}
          <ul className="item-list">
            {nfts.map(nft => (
              <li key={nft.NFTokenID}>
                <p><strong>ID:</strong> <span className="hash">{nft.NFTokenID}</span></p>
                <p><strong>Taxon:</strong> {nft.nft_taxon} | <strong>Serial:</strong> {nft.nft_serial} | <strong>Fee:</strong> {nft.TransferFee / 1000}%</p>
                {nft.URI && <p><strong>URI:</strong> {decodeUri(nft.URI)}</p>}
                <div className="row">
                  <button type="button" onClick={() => { setOfferNftId(nft.NFTokenID); setBurnId(nft.NFTokenID); setTab('createOffer') }}>Sell</button>
                  <button type="button" onClick={() => loadNftOffers(nft.NFTokenID)}>Load Offers</button>
                </div>
              </li>
            ))}
          </ul>
          {nftOffers.length > 0 && (
            <div>
              <h4>NFT Offers</h4>
              <ul className="item-list">
                {nftOffers.map(o => (
                  <li key={o.nft_offer_index}>
                    <p><strong>{o.offerType === 'sell' ? 'Sell' : 'Buy'} offer</strong> — {formatAmount(o.amount)}</p>
                    <p className="hash">{o.nft_offer_index}</p>
                    <button type="button" onClick={() => {
                      if (o.offerType === 'sell') setAcceptSellOffer(o.nft_offer_index)
                      else setAcceptBuyOffer(o.nft_offer_index)
                      setTab('acceptOffer')
                    }}>Accept This Offer</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {tab === 'mint' && (
        <form onSubmit={mintNft} className="stack">
          <label>NFTokenTaxon (collection ID)
            <input type="number" min="0" value={taxon} onChange={e => setTaxon(e.target.value)} required />
          </label>
          <label>URI (optional — metadata URL)
            <input value={uri} onChange={e => setUri(e.target.value)} placeholder="https://…" />
          </label>
          <label>Transfer Fee % (0–50, e.g. 2500 = 2.5%)
            <input type="number" min="0" max="50000" step="1" value={transferFee}
              onChange={e => setTransferFee(e.target.value)} />
          </label>
          <fieldset>
            <legend>Flags</legend>
            <label className="checkbox-label"><input type="checkbox" checked={mintFlags.burnable} onChange={e => setMintFlags(f => ({ ...f, burnable: e.target.checked }))} /> tfBurnable (issuer can burn)</label>
            <label className="checkbox-label"><input type="checkbox" checked={mintFlags.onlyXrp} onChange={e => setMintFlags(f => ({ ...f, onlyXrp: e.target.checked }))} /> tfOnlyXRP</label>
            <label className="checkbox-label"><input type="checkbox" checked={mintFlags.transferable} onChange={e => setMintFlags(f => ({ ...f, transferable: e.target.checked }))} /> tfTransferable</label>
            <label className="checkbox-label"><input type="checkbox" checked={mintFlags.mutable} onChange={e => setMintFlags(f => ({ ...f, mutable: e.target.checked }))} /> tfMutable</label>
          </fieldset>
          <button type="submit">Mint NFT</button>
        </form>
      )}

      {tab === 'burn' && (
        <form onSubmit={burnNft} className="stack">
          <label>NFTokenID
            <input value={burnId} onChange={e => setBurnId(e.target.value)} placeholder="0008…" required />
          </label>
          <label>Owner (optional — if not your NFT)
            <input value={burnOwner} onChange={e => setBurnOwner(e.target.value)} placeholder="r…" />
          </label>
          <button type="submit">Burn NFT</button>
        </form>
      )}

      {tab === 'createOffer' && (
        <form onSubmit={createNftOffer} className="stack">
          <label>NFTokenID
            <input value={offerNftId} onChange={e => setOfferNftId(e.target.value)} placeholder="0008…" required />
          </label>
          <label>Offer Type
            <select value={offerType} onChange={e => setOfferType(e.target.value)}>
              <option value="sell">Sell Offer (tfSellNFToken)</option>
              <option value="buy">Buy Offer</option>
            </select>
          </label>
          <label>Price (XRP)
            <input type="number" step="0.000001" min="0" value={offerAmount}
              onChange={e => setOfferAmount(e.target.value)} required />
          </label>
          {offerType === 'buy' && (
            <label>Current Owner Address
              <input value={offerOwner} onChange={e => setOfferOwner(e.target.value)} placeholder="r…" required />
            </label>
          )}
          <label>Destination (optional — restrict who can accept)
            <input value={offerDest} onChange={e => setOfferDest(e.target.value)} placeholder="r…" />
          </label>
          <label>Expiration (optional)
            <input type="datetime-local" value={offerExpiry} onChange={e => setOfferExpiry(e.target.value)} />
          </label>
          <button type="submit">Create NFT Offer</button>
        </form>
      )}

      {tab === 'acceptOffer' && (
        <form onSubmit={acceptNftOffer} className="stack">
          <p className="muted">Provide a sell offer, buy offer, or both (brokered mode).</p>
          <label>NFTokenSellOffer ID (optional)
            <input value={acceptSellOffer} onChange={e => setAcceptSellOffer(e.target.value)} placeholder="offer index…" />
          </label>
          <label>NFTokenBuyOffer ID (optional)
            <input value={acceptBuyOffer} onChange={e => setAcceptBuyOffer(e.target.value)} placeholder="offer index…" />
          </label>
          <label>NFTokenBrokerFee XRP (optional — brokered only)
            <input type="number" step="0.000001" min="0" value={acceptBrokerFee}
              onChange={e => setAcceptBrokerFee(e.target.value)} />
          </label>
          <button type="submit">Accept Offer</button>
        </form>
      )}

      {tab === 'cancelOffer' && (
        <form onSubmit={cancelNftOffers} className="stack">
          <label>NFT Offer IDs (one per line)
            <textarea rows={5} value={cancelOfferIds} onChange={e => setCancelOfferIds(e.target.value)}
              placeholder={'offer-index-1\noffer-index-2'} required />
          </label>
          <button type="submit">Cancel NFT Offers</button>
        </form>
      )}

      <TxStatus status={status} error={error} lastTx={lastTx} />
    </div>
  )
}
