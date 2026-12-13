import { createHash, timingSafeEqual } from 'node:crypto'
import type { Endpoint, PayloadRequest } from 'payload'
import { getCloudflareContext } from '@opennextjs/cloudflare'
import { homepageDefaults } from '../collections/sandboxHomepageDefaults'
import { baseline } from './sandboxPublishedBaseline'

const siteUrl = 'https://cms-test-site.tom-060.workers.dev/'
const cmsOrigin = 'https://payload-cms.tom-060.workers.dev'
const storageKey = '__sitecontrolhub/sandbox/published-homepage-v1.json'
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
const images = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif', 'image/x-icon', 'image/vnd.microsoft.icon'])
const object = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {}
const reply = (body: unknown, status = 200) => Response.json(body, { headers, status })

type Page = { content: Record<string, Record<string, string>>; phoneNumber: string | null }
type Snapshot = Page & { revision: string }
type Release = { snapshot: Snapshot; requestedAt: number }

function snapshot(page: Page): Snapshot {
  return { ...page, revision: createHash('sha256').update(JSON.stringify(page)).digest('hex') }
}

async function bucket() {
  return (await getCloudflareContext({ async: true })).env.R2
}

async function readRelease(storage: R2Bucket) {
  const entry = await storage.get(storageKey)
  if (!entry) return { release: { snapshot: snapshot(baseline), requestedAt: 0 }, etag: null }
  const release = await entry.json<Release>()
  if (!/^[a-f0-9]{64}$/.test(release?.snapshot?.revision || '') || !Number.isSafeInteger(release.requestedAt)) {
    throw new Error('Invalid published sandbox snapshot.')
  }
  return { release, etag: entry.etag }
}

async function readDraft(req: PayloadRequest): Promise<Snapshot | null> {
  const { docs } = await req.payload.find({
    collection: 'sites',
    where: { slug: { equals: 'crash-test-site' } },
    depth: 1,
    limit: 1,
    overrideAccess: false,
    req,
  })
  if (!docs[0]) return null
  const site = object(docs[0])
  const content = Object.fromEntries(Object.entries(homepageDefaults).map(([group, fields]) => {
    const saved = object(site[group])
    return [group, Object.fromEntries(Object.entries(fields).map(([name, fallback]) => {
      const value = saved[name]
      if (name === 'showNameWithLogo') return [name, value === true ? 'true' : 'false']
      if (name === 'image' || name === 'favicon' || name === 'logo') {
        const media = object(value)
        if (value == null) return [name, fallback]
        if (typeof media.mimeType !== 'string' || !images.has(media.mimeType) || typeof media.filename !== 'string') {
          throw new Error('Invalid sandbox image selection.')
        }
        return [name, '/api/media/file/' + encodeURIComponent(media.filename)]
      }
      return [name, typeof value === 'string' ? value : fallback]
    }))]
  }))
  const phone = typeof site.phoneNumber === 'string' ? site.phoneNumber.trim() : null
  return snapshot({ content, phoneNumber: phone || null })
}

export const sandboxHomepage: Endpoint = {
  path: '/sandbox-homepage',
  method: 'get',
  handler: async (req) => {
    const expected = process.env.PAYLOAD_SANDBOX_READ_KEY
    if (!expected) return reply({ error: 'Unavailable' }, 503)
    const sent = Buffer.from(req.headers.get('authorization') || '')
    const authorized = Buffer.from(`Bearer ${expected}`)
    if (sent.length !== authorized.length || !timingSafeEqual(sent, authorized)) {
      return reply({ error: 'Unauthorized' }, 401)
    }
    return reply((await readRelease(await bucket())).release.snapshot)
  },
}

const owner = (req: PayloadRequest) =>
  req.user?.collection === 'users' && req.user.email === 'tom@aynimedia.com'

const checkLive = async () => {
  try {
    // This Worker predates the fetch_redirect_error compatibility flag.
    const response = await fetch(siteUrl + '?cms-check=' + Date.now(), {
      redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) return null
    const html = await response.text()
    return html.match(/<meta name="sitecontrolhub-revision" content="([a-f0-9]{64})"/)?.[1] ?? null
  } catch { return null }
}

function hookUrl() {
  const value = process.env.PAYLOAD_SANDBOX_DEPLOY_HOOK
  return value && /^https:\/\/api\.cloudflare\.com\/client\/v4\/workers\/builds\/deploy_hooks\/[a-f0-9-]{36}$/i.test(value)
    ? value : null
}

export const sandboxEditorial: Endpoint[] = [
  {
    path: '/sandbox-draft',
    method: 'get',
    handler: async (req) => {
      if (!owner(req) || req.headers.get('x-sandbox-editor') !== '1') return reply({ error: 'Forbidden' }, 403)
      const draft = await readDraft(req)
      return draft ? reply({ snapshot: draft }) : reply({ error: 'Sandbox not found' }, 404)
    },
  },
  {
    path: '/sandbox-publish',
    method: 'get',
    handler: async (req) => {
      if (!owner(req)) return reply({ error: 'Forbidden' }, 403)
      const { release } = await readRelease(await bucket())
      const live = await checkLive()
      const state = live === release.snapshot.revision ? 'live' :
        !release.requestedAt ? 'not-verified' :
        Date.now() - release.requestedAt < 240000 ? 'publishing' : 'not-verified'
      return reply({
        state, ready: !!hookUrl(), revision: release.snapshot.revision,
        ...(state === 'publishing' ? { elapsedMs: Math.max(0, Date.now() - release.requestedAt) } : {}),
      })
    },
  },
  {
    path: '/sandbox-publish',
    method: 'post',
    handler: async (req) => {
      if (!owner(req) || req.headers.get('origin') !== cmsOrigin || req.headers.get('x-sandbox-editor') !== '1') {
        return reply({ error: 'Forbidden' }, 403)
      }
      const hook = hookUrl()
      if (!hook) return reply({ error: 'Publishing is not configured.' }, 503)
      const data = object(await req.json?.().catch((): undefined => undefined))
      const draft = await readDraft(req)
      if (!draft || draft.revision !== data.revision) return reply({ error: 'The saved draft changed. Preview it again before publishing.' }, 409)
      const storage = await bucket()
      const { release, etag } = await readRelease(storage)
      const live = await checkLive()
      if (live === draft.revision) return reply({ state: 'live', revision: draft.revision })
      if (live !== release.snapshot.revision && Date.now() - release.requestedAt < 240000) {
        return reply({ error: 'A build is still in progress. Check its status before starting another.' }, 409)
      }
      const next: Release = { snapshot: draft, requestedAt: Date.now() }
      const saved = await storage.put(storageKey, JSON.stringify(next), {
        onlyIf: etag ? { etagMatches: etag } : { etagDoesNotMatch: '*' },
        httpMetadata: { contentType: 'application/json' },
      })
      if (!saved) return reply({ error: 'Another publish just started. Refresh the status first.' }, 409)
      try {
        const response = await fetch(hook, {
          method: 'POST', redirect: 'manual',
          headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000),
        })
        const receipt = object(await response.json().catch((): undefined => undefined))
        const build = object(receipt.result)
        const buildId = build.build_uuid
        if (response.ok && receipt.success === true &&
          typeof buildId === 'string' && /^[a-f0-9-]{36}$/i.test(buildId)) {
          return reply({ state: 'publishing', revision: draft.revision, buildId, elapsedMs: Date.now() - next.requestedAt }, 202)
        }
        await storage.put(storageKey, JSON.stringify(release), {
          onlyIf: { etagMatches: saved.etag },
        })
        return reply({ error: 'Cloudflare did not confirm a build (HTTP ' + response.status + '). The previous live version was not changed.' }, 502)
      } catch {
        // The request may have reached Cloudflare; retain the approved snapshot and expose uncertainty.
        return reply({ state: 'publishing', revision: draft.revision, uncertain: true, elapsedMs: Date.now() - next.requestedAt }, 202)
      }
    },
  },
]
