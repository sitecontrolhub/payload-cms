import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { PayloadRequest } from 'payload'

const state = vi.hoisted(() => ({ json: '', etag: 0, post: 202, live: '' }))
vi.mock('@opennextjs/cloudflare', () => ({
  getCloudflareContext: async () => ({
    env: {
      R2: {
        get: async () => state.json ? { etag: String(state.etag), json: async () => JSON.parse(state.json) } : null,
        put: async (_key: string, json: string, options: { onlyIf: { etagMatches?: string; etagDoesNotMatch?: string } }) => {
          if (options.onlyIf.etagDoesNotMatch === '*' && state.json) return null
          if (options.onlyIf.etagMatches && options.onlyIf.etagMatches !== String(state.etag)) return null
          state.json = json
          return { etag: String(++state.etag) }
        },
      },
    },
  }),
}))

import { sandboxEditorial, sandboxHomepage } from '../../src/endpoints/sandboxHomepage'

const draft = { slug: 'crash-test-site', hero: { headline: 'Saved draft, not yet published' }, phoneNumber: '555-555-5555' }
const siteUrl = 'https://cms-test-site.tom-060.workers.dev/'
const cmsOrigin = 'https://payload-cms.tom-060.workers.dev'
const hook = 'https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/00000000-0000-0000-0000-000000000000'

const req = ({ role = 'owner', opts = {}, revision = '' } = {}) => ({
  user: role === 'guest' ? null : { collection: 'users', email: role === 'owner' ? 'tom@aynimedia.com' : 'other@example.com' },
  headers: new Headers({ origin: cmsOrigin, 'x-sandbox-editor': '1', ...opts }),
  json: async () => ({ revision }),
  payload: { find: async ({ overrideAccess }: { overrideAccess: boolean }) => {
    expect(overrideAccess).toBe(false)
    return { docs: [draft] }
  } },
}) as unknown as PayloadRequest

const view = (opts = { authorization: 'Bearer local-test-key' }) => sandboxHomepage.handler(req({ opts }))
const preview = (r = req()) => sandboxEditorial[0].handler(r)
const status = () => sandboxEditorial[1].handler(req())
const publish = (revision: string, opts = {}) => sandboxEditorial[2].handler(req({ revision, opts }))

beforeEach(() => {
  Object.assign(state, { json: '', etag: 0, post: 202, live: '' })
  vi.stubEnv('PAYLOAD_SANDBOX_READ_KEY', 'local-test-key')
  vi.stubEnv('PAYLOAD_SANDBOX_DEPLOY_HOOK', hook)
  vi.stubGlobal('fetch', vi.fn(async (url: string, options?: RequestInit) => {
    expect(options?.redirect).toBe('manual')
    if (url === hook) return Response.json({
      success: state.post === 202,
      result: { build_uuid: '10000000-0000-1000-0000-000000000000' },
    }, { status: state.post })
    if (url.startsWith(siteUrl)) return new Response('<meta name="sitecontrolhub-revision" content="' + state.live + '">')
    throw Error('Unexpected fetch')
  }))
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

describe('Crash Test draft and publish', () => {
  test('saved content is private until expressly approved; live requires matching deployment', async () => {
    expect((await preview(req({ role: 'guest' }))).status).toBe(403)
    expect((await preview(req({ role: 'other' }))).status).toBe(403)
    expect((await view({ authorization: 'Bearer wrong' })).status).toBe(401)
    const draftRes = await (await preview()).json() as { snapshot: { revision: string; content: typeof draft } }
    expect(draftRes.snapshot.content.hero.headline).toBe(draft.hero.headline)
    expect(await (await view()).text()).not.toContain(draft.hero.headline)
    expect((await publish(draftRes.snapshot.revision, { origin: 'https://elsewhere.example' })).status).toBe(403)
    expect((await publish('stale-preview')).status).toBe(409)
    expect((await publish(draftRes.snapshot.revision)).status).toBe(202)
    expect(await (await view()).text()).toContain(draft.hero.headline)
    expect(await (await status()).json()).toMatchObject({ state: 'publishing', elapsedMs: expect.any(Number) })
    state.live = draftRes.snapshot.revision
    expect(await (await status()).json()).toMatchObject({ state: 'live' })
  })

  test('a definite hook rejection restores the previous approved snapshot', async () => {
    state.post = 403
    const data = await (await preview()).json() as { snapshot: { revision: string } }
    expect((await publish(data.snapshot.revision)).status).toBe(502)
    expect(await (await view()).text()).not.toContain(draft.hero.headline)
  })
})
