import { timingSafeEqual } from 'node:crypto'
import type { Endpoint } from 'payload'
import { homepageDefaults } from '../collections/sandboxHomepageDefaults'

const headers = { 'Cache-Control': 'no-store' }
const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif', 'image/x-icon', 'image/vnd.microsoft.icon'])
const object = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? value as Record<string, unknown> : {}

export const sandboxHomepage: Endpoint = {
  path: '/sandbox-homepage',
  method: 'get',
  handler: async (req) => {
    const expected = process.env.PAYLOAD_SANDBOX_READ_KEY
    if (!expected) return Response.json({ error: 'Unavailable' }, { status: 503, headers })
    const sent = Buffer.from(req.headers.get('authorization') || '')
    const authorized = Buffer.from(`Bearer ${expected}`)
    if (sent.length !== authorized.length || !timingSafeEqual(sent, authorized)) {
      return Response.json({ error: 'Unauthorized' }, { status: 401, headers })
    }
    const { docs } = await req.payload.find({
      collection: 'sites',
      where: { slug: { equals: 'crash-test-site' } },
      depth: 1,
      limit: 1,
      overrideAccess: true,
    })
    if (!docs[0]) return Response.json({ error: 'Sandbox not found' }, { status: 404, headers })
    const site = object(docs[0])
    const content = Object.fromEntries(Object.entries(homepageDefaults).map(([group, fields]) => {
      const saved = object(site[group])
      return [group, Object.fromEntries(Object.entries(fields).map(([name, fallback]) => {
        const value = saved[name]
        if (name === 'image' || name === 'favicon') {
          const media = object(value)
          if (value == null) return [name, fallback]
          if (typeof media.mimeType !== 'string' || !imageTypes.has(media.mimeType) || typeof media.filename !== 'string') {
            throw new Error('Invalid sandbox image selection.')
          }
          return [name, '/api/media/file/' + encodeURIComponent(media.filename)]
        }
        return [name, typeof value === 'string' ? value : fallback]
      }))]
    }))
    return Response.json({ content, phoneNumber: site.phoneNumber ?? null }, { headers })
  },
}
