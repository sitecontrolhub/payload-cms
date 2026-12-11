import { timingSafeEqual } from 'node:crypto'
import type { Endpoint } from 'payload'

const headers = { 'Cache-Control': 'no-store' }

export const sandboxContact: Endpoint = {
  path: '/sandbox-contact',
  method: 'get',
  handler: async (req) => {
    const expected = process.env.PAYLOAD_SANDBOX_READ_KEY
    if (!expected) return Response.json({ error: 'Unavailable' }, { status: 503, headers })
    const value = req.headers.get('authorization') || ''
    const sent = Buffer.from(value)
    const authorized = Buffer.from(`Bearer ${expected}`)
    if (sent.length !== authorized.length || !timingSafeEqual(sent, authorized)) {
      return Response.json({ error: 'Unauthorized' }, { status: 401, headers })
    }

    // The build key can only read the one sandbox phone value, never other fields or sites.
    const { docs } = await req.payload.find({
      collection: 'sites',
      where: { slug: { equals: 'crash-test-site' } },
      select: { phoneNumber: true },
      depth: 0,
      limit: 1,
      overrideAccess: true,
    })
    if (!docs[0]) return Response.json({ error: 'Sandbox not found' }, { status: 404, headers })
    return Response.json({ phoneNumber: docs[0].phoneNumber ?? null }, { headers })
  },
}
