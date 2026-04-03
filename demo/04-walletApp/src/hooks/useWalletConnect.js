import { useCallback, useEffect, useRef, useState } from 'react'
import { Core } from '@walletconnect/core'
import { WalletKit } from '@reown/walletkit'
import { buildApprovedNamespaces, getSdkError } from '@walletconnect/utils'
import * as xrpl from 'xrpl'
import { withClient } from '../utils/client.js'

const WALLET_CONNECT_PROJECT_ID = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID
const WC_STORAGE_PREFIX = 'pstb-walletconnect'
const WC_SESSIONS_KEY = 'pstb.walletConnectSessions'

let wcSingleton = null
let wcInitPromise = null

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    wcSingleton = null
    wcInitPromise = null
  })
}

function isPairingExistsError(err) {
  return (err instanceof Error ? err.message : String(err)).includes('Pairing already exists')
}

async function getOrInitWc() {
  if (wcSingleton) return wcSingleton
  if (!wcInitPromise) {
    wcInitPromise = (async () => {
      const core = new Core({ projectId: WALLET_CONNECT_PROJECT_ID, customStoragePrefix: WC_STORAGE_PREFIX })
      const wk = await WalletKit.init({
        core,
        metadata: {
          name: 'PSTB XRPL Wallet',
          description: 'Full-featured XRPL wallet with WalletConnect',
          url: window.location.origin,
          icons: [`${window.location.origin}/favicon.svg`],
        },
      })
      wcSingleton = wk
      return wk
    })().finally(() => { wcInitPromise = null })
  }
  return wcInitPromise
}

function getActiveSessions(wk) { return Object.values(wk.getActiveSessions()) }
function getFirstPendingProposal(wk) {
  const [, p] = Object.entries(wk.getPendingSessionProposals())[0] ?? []
  return p ? { id: p.id ?? p.params?.id, params: p.params ?? p } : null
}

function serializeSession(s) {
  return { topic: s.topic, expiry: s.expiry, relay: s.relay, peer: s.peer }
}

function loadPersistedSessions() {
  try {
    const raw = window.localStorage.getItem(WC_SESSIONS_KEY)
    const parsed = JSON.parse(raw ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(s => typeof s?.topic === 'string') : []
  } catch { return [] }
}

function persistSessions(sessions) {
  try {
    window.localStorage.setItem(WC_SESSIONS_KEY, JSON.stringify(sessions.map(serializeSession)))
  } catch {
    // Ignore localStorage persistence failures.
  }
}

function buildNamespaces(proposal, walletAddress) {
  const requested = { ...(proposal.requiredNamespaces ?? {}), ...(proposal.optionalNamespaces ?? {}) }
  const supported = {}
  for (const [key, ns] of Object.entries(requested)) {
    const chains = Array.isArray(ns.chains) ? ns.chains : []
    if (!chains.length) continue
    supported[key] = {
      chains,
      methods: Array.isArray(ns.methods) ? ns.methods : [],
      events: Array.isArray(ns.events) ? ns.events : [],
      accounts: chains.map(c => `${c}:${walletAddress}`),
    }
  }
  return supported
}

function normalizeSignedResult(signed) {
  const tx_blob = signed?.tx_blob ?? signed?.signedTransaction ?? signed?.signed_transaction
  if (!tx_blob) throw new Error('Signing failed: missing tx_blob')
  const hash = signed?.hash ?? signed?.txHash ?? xrpl.hashes.hashSignedTx(tx_blob)
  const decoded = xrpl.decode(tx_blob)
  return { hash, txHash: hash, tx_blob, signedTransaction: tx_blob, signed_transaction: tx_blob, tx_json: { ...decoded, hash } }
}

async function resolveRequest({ method, params, walletAddress, walletSeed }) {
  if (!walletAddress) throw new Error('No wallet loaded.')
  const getRawTx = (p) => {
    const first = Array.isArray(p) && p.length ? p[0] : p
    if (!first || typeof first !== 'object') throw new Error('Invalid request params')
    return (
      first.transaction?.tx_json ?? first.transaction?.txJson ?? first.transaction?.transaction ??
      first.tx?.tx_json ?? first.tx?.txJson ?? first.tx?.transaction ??
      first.transaction ?? first.tx ?? first.txJson ?? first.tx_json ?? first.txJSON ?? first
    )
  }
  switch (method) {
    case 'xrpl_getAccount':
      return { address: walletAddress }
    case 'xrpl_signTransaction':
    case 'xrpl_sign': {
      const w = xrpl.Wallet.fromSeed(walletSeed)
      return withClient(async (client) => {
        const prepared = await client.autofill({ ...getRawTx(params), Account: getRawTx(params).Account ?? w.classicAddress })
        return normalizeSignedResult(w.sign(prepared))
      })
    }
    case 'xrpl_signAndSubmitTransaction':
    case 'xrpl_submit':
    case 'xrpl_submitTransaction': {
      const w = xrpl.Wallet.fromSeed(walletSeed)
      return withClient(async (client) => {
        const prepared = await client.autofill({ ...getRawTx(params), Account: getRawTx(params).Account ?? w.classicAddress })
        const signed = normalizeSignedResult(w.sign(prepared))
        const res = await client.submitAndWait(signed.tx_blob)
        const code = res.result.meta?.TransactionResult ?? 'unknown'
        return { ...signed, result: code, resultCode: code, validated: res.result.validated ?? true }
      })
    }
    case 'eth_accounts':
    case 'eth_requestAccounts':
      return [walletAddress]
    case 'wallet_getCapabilities':
      return {}
    case 'ping':
      return true
    default:
      throw new Error(`Unsupported WalletConnect method: ${method}`)
  }
}

export function useWalletConnect({ walletAddress, walletSeed }) {
  const hasProjectId = typeof WALLET_CONNECT_PROJECT_ID === 'string' && WALLET_CONNECT_PROJECT_ID.length > 0

  const [wk, setWk] = useState(null)
  const [uriInput, setUriInput] = useState('')
  const [wcStatus, setWcStatus] = useState('')
  const [wcError, setWcError] = useState('')
  const [relayStatus, setRelayStatus] = useState('Disconnected')
  const [listenersReady, setListenersReady] = useState(false)
  const [pendingProposal, setPendingProposal] = useState(null)
  const [sessions, setSessions] = useState(loadPersistedSessions)
  const [pendingRequests, setPendingRequests] = useState([])
  const [requestsStatus, setRequestsStatus] = useState('')
  const [requestsError, setRequestsError] = useState('')

  const autoPairedRef = useRef(false)

  const syncSessions = useCallback((wk2) => {
    const active = getActiveSessions(wk2)
    setSessions(active)
    persistSessions(active)
    return active
  }, [])

  const hydratePendingProposal = useCallback((wk2) => {
    const p = getFirstPendingProposal(wk2)
    setPendingProposal(p)
    return Boolean(p)
  }, [])

  const respondToRequest = useCallback(async (req, decision) => {
    if (!wk || !req) return
    console.log(`[WalletConnect] responding to ${req.method} (id=${req.id}) decision=${decision}`)
    if (decision === 'approve') {
      const result = await resolveRequest({ method: req.method, params: req.params, walletAddress, walletSeed })
      console.log('[WalletConnect] result:', result)
      await wk.respondSessionRequest({ topic: req.topic, response: { id: req.id, jsonrpc: '2.0', result } })
    } else {
      await wk.respondSessionRequest({
        topic: req.topic,
        response: { id: req.id, jsonrpc: '2.0', error: { code: 4001, message: 'User rejected the request.' } },
      })
    }
  }, [wk, walletAddress, walletSeed])

  // Init
  useEffect(() => {
    if (!hasProjectId) {
      setWcError('WalletConnect disabled: missing VITE_WALLETCONNECT_PROJECT_ID')
      return
    }
    let cancelled = false
    let relayCleanup = null
    let walletCleanup = null
    let hydTimer = null
    let proposalPollTimer = null
    let requestPollTimer = null

    async function init() {
      setWcStatus('Initializing WalletConnect…')
      setWcError('')
      setListenersReady(false)
      setRelayStatus('Connecting…')
      try {
        const w = await getOrInitWc()
        if (cancelled) return

        const onProposal = (proposalEvent) => {
          console.log('[WalletConnect] session_proposal:', proposalEvent)
          setPendingProposal({
            id: proposalEvent.id,
            params: proposalEvent.params ?? proposalEvent,
          })
          setWcStatus(`Proposal from ${proposalEvent.params?.proposer?.metadata?.name ?? 'dApp'}.`)
          setWcError('')
        }
        const onProposalExpire = (proposalEvent) => {
          setPendingProposal(currentProposal =>
            currentProposal?.id === proposalEvent.id ? null : currentProposal,
          )
          setWcStatus(`Proposal expired: ${proposalEvent.id}`)
        }
        const onConnect = () => {
          syncSessions(w)
          setWcStatus('Session connected.')
          setWcError('')
        }
        const onUpdate = () => {
          syncSessions(w)
          setWcStatus('Session updated.')
          setWcError('')
        }
        const onDelete = () => {
          syncSessions(w)
          setWcStatus('Session disconnected.')
          setWcError('')
        }
        const onRequest = (event) => {
          console.log('[WalletConnect] session_request received:', event)
          const method = event.params?.request?.method ?? 'unknown'
          const req = {
            id: event.id,
            topic: event.topic,
            method,
            params: event.params?.request?.params,
            chainId: event.params?.chainId ?? '',
          }
          setPendingRequests(prev => [req, ...prev.filter(r => r.id !== req.id)])
          setRequestsStatus(`Request: ${method}`)
          setRequestsError('')
        }
        const onRequestExpire = (event) => {
          setPendingRequests(prev => prev.filter(r => r.id !== event.id))
          setRequestsStatus(`Request expired: ${event.id}`)
        }

        w.on('session_proposal', onProposal)
        w.on('proposal_expire', onProposalExpire)
        w.on('session_connect', onConnect)
        w.on('session_update', onUpdate)
        w.on('session_delete', onDelete)
        w.on('session_request', onRequest)
        w.on('session_request_expire', onRequestExpire)

        walletCleanup = () => {
          w.off('session_proposal', onProposal)
          w.off('proposal_expire', onProposalExpire)
          w.off('session_connect', onConnect)
          w.off('session_update', onUpdate)
          w.off('session_delete', onDelete)
          w.off('session_request', onRequest)
          w.off('session_request_expire', onRequestExpire)
        }

        try {
          const onRelayConnect = () => {
            console.log('[WalletConnect] Relay connected')
            setRelayStatus('Connected')
            setWcError('')
          }
          const onRelayDisconnect = () => {
            console.warn('[WalletConnect] Relay disconnected')
            setRelayStatus('Disconnected')
            setWcStatus(currentStatus =>
              currentStatus || 'WalletConnect relay disconnected. Reconnect before pairing or approving requests.',
            )
          }

          w.core.relayer.on('relayer_connect', onRelayConnect)
          w.core.relayer.on('relayer_disconnect', onRelayDisconnect)
          relayCleanup = () => {
            w.core.relayer.off('relayer_connect', onRelayConnect)
            w.core.relayer.off('relayer_disconnect', onRelayDisconnect)
          }
        } catch {
          // Relay listeners are optional and depend on the WalletConnect internals available at runtime.
          setRelayStatus('Unknown')
        }

        const active = syncSessions(w)
        const hasPending = hydratePendingProposal(w)
        const pending = w.getPendingSessionRequests()
        if (pending.length) {
          setPendingRequests(
            pending.map(request => ({
              id: request.id,
              topic: request.topic,
              method: request.params?.request?.method ?? 'unknown',
              params: request.params?.request?.params,
              chainId: request.params?.chainId ?? '',
            })),
          )
        }
        hydTimer = window.setTimeout(() => hydratePendingProposal(w), 0)
        proposalPollTimer = window.setInterval(() => hydratePendingProposal(w), 1500)
        requestPollTimer = window.setInterval(() => {
          const polled = w.getPendingSessionRequests()
          if (!polled.length) return
          const hydrated = polled.map(request => ({
            id: request.id,
            topic: request.topic,
            method: request.params?.request?.method ?? 'unknown',
            params: request.params?.request?.params,
            chainId: request.params?.chainId ?? '',
          }))
          setPendingRequests(prev => {
            const merged = [...hydrated, ...prev]
            const seen = new Set()
            return merged.filter(request => {
              const key = `${request.topic}:${request.id}`
              if (seen.has(key)) return false
              seen.add(key)
              return true
            })
          })
        }, 1500)
        console.log('[WalletConnect] initialized, sessions:', active.length)
        setWk(w)
        setListenersReady(true)
        setWcStatus(active.length ? `Ready — ${active.length} session(s) restored.${hasPending ? ' Pending proposal recovered.' : ''}` : 'WalletConnect ready.')
      } catch (err) {
        if (!cancelled) {
          setWcStatus('')
          setWcError(err.message)
          setRelayStatus('Disconnected')
        }
      }
    }
    init()
    return () => {
      cancelled = true
      setListenersReady(false)
      if (hydTimer) window.clearTimeout(hydTimer)
      if (proposalPollTimer) window.clearInterval(proposalPollTimer)
      if (requestPollTimer) window.clearInterval(requestPollTimer)
      relayCleanup?.()
      walletCleanup?.()
    }
  }, [hasProjectId, hydratePendingProposal, syncSessions])

  // Auto-pair from URL query param
  useEffect(() => {
    if (!wk || !listenersReady || autoPairedRef.current) return
    const params = new URLSearchParams(window.location.search)
    const uri = params.get('uri')
    if (!uri) return
    autoPairedRef.current = true
    setUriInput(uri)
    params.delete('uri')
    window.history.replaceState({}, '', `${window.location.pathname}${params.toString() ? `?${params}` : ''}`)
    pairUri(uri, 'URL').catch(() => {})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listenersReady, wk])

  async function reconnectRelay() {
    if (!wk) return
    setWcStatus('Reconnecting WalletConnect relay…')
    setWcError('')
    setRelayStatus('Connecting…')
    try {
      await wk.core.relayer.connect()
      setRelayStatus('Connected')
      setWcStatus('WalletConnect relay connected.')
    } catch (err) {
      setRelayStatus('Disconnected')
      setWcStatus('')
      setWcError(err.message)
    }
  }

  async function pairUri(uri, label = 'manual') {
    if (!wk) throw new Error('WalletConnect not initialized.')
    if (!listenersReady) throw new Error('WalletConnect listeners are still initializing. Try again in a moment.')
    if (relayStatus !== 'Connected') {
      await reconnectRelay()
    }
    await wk.pair({ uri, activatePairing: true })
    syncSessions(wk)
    const hasPending = hydratePendingProposal(wk)
    setWcStatus(hasPending ? 'Pairing complete. Pending proposal ready.' : `Paired (${label}). Waiting for proposal…`)
    setWcError('')
  }

  async function handlePairSubmit(e) {
    e.preventDefault()
    const uri = uriInput.trim()
    if (!uri) return setWcError('Paste a WalletConnect URI (wc:…)')
    setWcStatus('Pairing…')
    setWcError('')
    try {
      await pairUri(uri)
    } catch (err) {
      if (isPairingExistsError(err)) {
        syncSessions(wk)
        hydratePendingProposal(wk)
        setWcStatus('Pairing already exists, reused.')
        setWcError('')
      } else {
        setWcStatus('')
        setWcError(err.message)
      }
    }
  }

  async function approveProposal() {
    if (!pendingProposal || !wk) return
    if (!walletAddress) return setWcError('Load a wallet first.')
    setWcStatus('Approving session…')
    setWcError('')
    try {
      const supported = buildNamespaces(pendingProposal.params, walletAddress)
      if (!Object.keys(supported).length) throw new Error('No compatible chains in proposal.')
      await wk.approveSession({
        id: pendingProposal.id,
        namespaces: buildApprovedNamespaces({ proposal: pendingProposal.params, supportedNamespaces: supported }),
      })
      setPendingProposal(null)
      syncSessions(wk)
      setWcStatus('Session approved.')
    } catch (err) {
      if ((err instanceof Error ? err.message : String(err)).includes('No matching key')) {
        setPendingProposal(null)
        setWcStatus('')
        setWcError('This WalletConnect proposal became stale, usually after a reload or relay interruption. Re-pair from the dApp and approve the fresh proposal.')
        return
      }
      setWcStatus('')
      setWcError(err.message)
    }
  }

  async function rejectProposal() {
    if (!pendingProposal || !wk) return
    setWcStatus('Rejecting…')
    setWcError('')
    try {
      await wk.rejectSession({ id: pendingProposal.id, reason: getSdkError('USER_REJECTED') })
      setPendingProposal(null)
      setWcStatus('Proposal rejected.')
    } catch (err) {
      setWcStatus('')
      setWcError(err.message)
    }
  }

  async function approveRequest(id) {
    const req = pendingRequests.find(r => r.id === id)
    if (!req) return
    setRequestsStatus(`Approving ${req.method}…`)
    setRequestsError('')
    try {
      await respondToRequest(req, 'approve')
      setPendingRequests(prev => prev.filter(r => r.id !== id))
      setRequestsStatus(`${req.method}: approved`)
    } catch (err) {
      setRequestsError(err.message)
      // also respond with error so dApp doesn't hang
      try {
        await wk.respondSessionRequest({
          topic: req.topic,
          response: { id: req.id, jsonrpc: '2.0', error: { code: 4200, message: err.message } },
        })
      } catch {
        // Ignore secondary response failures after the original request already failed.
      }
      setPendingRequests(prev => prev.filter(r => r.id !== id))
      setRequestsStatus(`${req.method}: failed`)
    }
  }

  async function rejectRequest(id) {
    const req = pendingRequests.find(r => r.id === id)
    if (!req) return
    try {
      await respondToRequest(req, 'reject')
      setPendingRequests(prev => prev.filter(r => r.id !== id))
      setRequestsStatus(`${req.method}: rejected`)
    } catch (err) {
      setRequestsError(err.message)
    }
  }

  async function disconnectSession(topic) {
    if (!wk) return
    try {
      await wk.disconnectSession({ topic, reason: getSdkError('USER_DISCONNECTED') })
      syncSessions(wk)
      setWcStatus('Session disconnected.')
    } catch (err) {
      setWcError(err.message)
    }
  }

  function restoreSessions() {
    if (!wk) return
    const active = syncSessions(wk)
    setWcStatus(active.length ? `Restored ${active.length} session(s).` : 'No active sessions.')
    setWcError('')
  }

  return {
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
  }
}
