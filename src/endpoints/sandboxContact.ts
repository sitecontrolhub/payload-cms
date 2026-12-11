import type { Endpoint } from 'payload'
import { sandboxHomepage } from './sandboxHomepage'

// Preserve the earlier build endpoint without exposing draft content.
export const sandboxContact: Endpoint = {
  path: '/sandbox-contact',
  method: 'get',
  handler: async (req) => {
    const response = await sandboxHomepage.handler(req)
    if (!response.ok) return response
    const result = await response.json() as { phoneNumber: string | null }
    return Response.json({ phoneNumber: result.phoneNumber }, { headers: { 'Cache-Control': 'no-store' } })
  },
}
