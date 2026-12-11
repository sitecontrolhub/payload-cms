'use client'

import { SaveButton, useFormFields, useFormModified } from '@payloadcms/ui'
import { useCallback, useEffect, useRef, useState } from 'react'
import styles from './sandboxEditorial.module.css'

const siteOrigin = 'https://cms-test-site.tom-060.workers.dev'
const protocol = 'sitecontrolhub:sandbox-preview:v1'
type Snapshot = { revision: string; content: Record<string, Record<string, string>>; phoneNumber: string | null }
type Status = { state: 'live' | 'publishing' | 'not-verified'; ready: boolean; revision: string; elapsedMs?: number }

function formatElapsed(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

async function fetchJson<T>(path: string, input?: unknown): Promise<T> {
  const response = await fetch(path, {
    cache: 'no-store',
    credentials: 'same-origin',
    headers: { 'X-Sandbox-Editor': '1', ...(input ? { 'Content-Type': 'application/json' } : {}) },
    ...(input ? { method: 'POST', body: JSON.stringify(input) } : {}),
  })
  const data = await response.json() as T & { error?: string }
  if (!response.ok) throw new Error(data.error ?? 'The request could not be completed.')
  return data
}

export function SandboxSave() {
  const slug = useFormFields(([fields]) => fields.slug?.value)
  if (slug !== 'crash-test-site') return <SaveButton />
  return <span className={styles.draft}><SaveButton label="Save Draft" /></span>
}

export function SandboxEditorial() {
  const modified = useFormModified()
  const [status, setStatus] = useState<Status>()
  const [draft, setDraft] = useState<Snapshot>()
  const [frameKey, setFrameKey] = useState(0)
  const [applied, setApplied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const [lastChecked, setLastChecked] = useState<Date>()
  const [statusError, setStatusError] = useState(false)
  const statusRequest = useRef<Promise<void> | null>(null)
  const statusVersion = useRef(0)
  const [elapsedMs, setElapsedMs] = useState(0)
  const elapsedAnchor = useRef(0)
  const frame = useRef<HTMLIFrameElement>(null)
  const preview = useRef<HTMLDivElement>(null)
  const report = (e: unknown) => setError(e instanceof Error ? e.message : 'Something went wrong.')

  const applyStatus = useCallback((result: Status) => {
    if (result.state === 'publishing') {
      const elapsed = result.elapsedMs ?? 0
      elapsedAnchor.current = performance.now() - elapsed
      setElapsedMs(elapsed)
    }
    setStatus(result)
  }, [])

  const getStatus = useCallback(() => {
    if (statusRequest.current) return statusRequest.current
    const version = statusVersion.current
    const request = fetchJson<Status>('/api/sandbox-publish')
      .then((result) => {
        if (version !== statusVersion.current) return
        applyStatus(result)
        setStatusError(false)
        setLastChecked(new Date())
      })
      .catch(() => {
        if (version === statusVersion.current) setStatusError(true)
      })
      .finally(() => {
        if (statusRequest.current === request) statusRequest.current = null
      })
    statusRequest.current = request
    return request
  }, [applyStatus])

  async function checkStatus() {
    setChecking(true)
    setStatusError(false)
    try { await getStatus() } finally { setChecking(false) }
  }
  useEffect(() => { void getStatus() }, [getStatus])
  useEffect(() => {
    if (status?.state !== 'publishing') return
    const timer = setInterval(() => setElapsedMs(performance.now() - elapsedAnchor.current), 250)
    return () => clearInterval(timer)
  }, [status?.state])
  useEffect(() => {
    if (status?.state !== 'publishing') return
    const timer = setInterval(() => void getStatus(), 10000)
    return () => clearInterval(timer)
  }, [status?.state, getStatus])

  useEffect(() => {
    if (!draft) return
    const send = () => frame.current?.contentWindow?.postMessage({ type: protocol, snapshot: draft }, siteOrigin)
    const receive = (event: MessageEvent) => {
      if (event.origin !== siteOrigin || event.source !== frame.current?.contentWindow) return
      if (event.data?.type === protocol + ':ready') send()
      if (event.data?.type === protocol + ':applied' && event.data.revision === draft.revision) setApplied(true)
      if (event.data?.type === protocol + ':error') setError('Preview could not load. Reload it and try again.')
    }
    window.addEventListener('message', receive)
    // Also retry briefly if the iframe loaded just before the message listener was attached.
    const retry = setInterval(() => { if (!applied) send() }, 600)
    const stop = setTimeout(() => {
      clearInterval(retry)
      if (!applied) setError('The preview did not load. Try Preview again.')
    }, 12000)
    return () => { window.removeEventListener('message', receive); clearInterval(retry); clearTimeout(stop) }
  }, [draft, frameKey, applied])

  async function openPreview() {
    setBusy(true); setError(''); setApplied(false)
    try {
      const data = await fetchJson<{ snapshot: Snapshot }>('/api/sandbox-draft')
      setDraft(data.snapshot); setFrameKey((key) => key + 1)
    } catch (e) { report(e) } finally { setBusy(false) }
  }

  async function publish() {
    if (!draft || !applied || modified) return
    setBusy(true); setError('')
    try {
      const result = await fetchJson<Omit<Status, 'ready'> & { uncertain?: boolean }>('/api/sandbox-publish', { revision: draft.revision })
      // Ignore checks that started before this publish was accepted.
      statusVersion.current++
      statusRequest.current = null
      setLastChecked(undefined)
      setStatusError(false)
      applyStatus({ ...result, ready: true })
      if (result.uncertain) setError('Cloudflare has not confirmed the build yet. Check status before retrying.')
    } catch (e) { report(e); void getStatus() } finally { setBusy(false) }
  }

  return (
    <section aria-label="Sandbox publishing" style={{ margin: '8px 0 24px' }}>
      <h3>Draft, preview &amp; publish</h3>
      <p>Start with <strong>Save Draft</strong>, then <strong>Preview</strong>. <strong>Publish</strong> makes the change live.</p>
      <div className={styles.actions}>
        <button className={`${styles.action} ${styles.preview}`} type="button" disabled={busy || modified} onClick={openPreview}>Preview</button>
        <button className={`${styles.action} ${styles.publish}`} type="button" disabled={busy || modified || !applied || !status?.ready || status.state === 'publishing'} onClick={publish}>Publish</button>
        <button className={`${styles.action} ${styles.status}`} type="button" disabled={busy || checking} onClick={checkStatus}>
          {checking ? 'Checking…' : 'Check status'}
        </button>
      </div>
      <p role="status" style={{ marginTop: 12 }}>
        {statusError ? 'Couldn’t check the status. Try Check status again.' : status?.state === 'live' ?
          'The last published version is live.' : status?.state === 'publishing' ?
          <><strong>Processing…</strong> <span aria-hidden="true" title="Time elapsed since Publish">{formatElapsed(elapsedMs)}</span></> :
          status ? 'The new deployment has not been verified. You can check status or try again if the build stopped.' : 'Checking publishing status…'}
        {status && !status.ready ? ' Publishing is not configured yet.' : ''}
      </p>
      {checking ? <p>Checking the latest publish status…</p> : lastChecked && !statusError ? (
        <small style={{ display: 'block' }}>Last checked at {lastChecked.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</small>
      ) : null}
      {modified ? <p>Save your changes before previewing or publishing.</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      {draft && (
        <div ref={preview}>
          <p><strong>{modified ? 'Previous saved preview' : applied ? 'Private draft preview' : 'Loading draft preview…'}</strong></p>
          <iframe key={frameKey} ref={frame} title="Private Crash Test homepage preview" src={siteOrigin + '/?cms-preview=1'}
            sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer"
            style={{ width: '100%', height: '70vh', border: '1px solid var(--theme-elevation-300)' }} />
        </div>
      )}
    </section>
  )
}
