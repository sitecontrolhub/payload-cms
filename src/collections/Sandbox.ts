import type { Access, CollectionConfig } from 'payload'

// Pilot only. Replace this with persisted roles and per-site grants before inviting anyone.
const pilotAdminOnly: Access = ({ req }) =>
  req.user?.collection === 'users' && req.user.email === 'tom@aynimedia.com'

const access = {
  create: pilotAdminOnly,
  read: pilotAdminOnly,
  update: pilotAdminOnly,
  delete: pilotAdminOnly,
}

export const Agencies: CollectionConfig = {
  slug: 'agencies',
  access,
  admin: { group: 'Website Management', useAsTitle: 'name', defaultColumns: ['name', 'slug'] },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'slug', type: 'text', required: true, unique: true },
    { name: 'sites', label: 'Client Sites', type: 'join', collection: 'sites', on: 'agency' },
  ],
}

export const Sites: CollectionConfig = {
  slug: 'sites',
  access,
  admin: { group: 'Website Management', useAsTitle: 'name', defaultColumns: ['name', 'agency', 'slug'] },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'slug', type: 'text', required: true, unique: true },
    { name: 'agency', type: 'relationship', relationTo: 'agencies', required: true, index: true },
    {
      name: 'businessHours',
      type: 'textarea',
      // Preserve the old column without displaying it in the dashboard.
      admin: { disabled: true },
    },
    {
      name: 'phoneNumber',
      label: 'Phone Number',
      type: 'text',
      admin: { description: 'Pilot content only. Saving here does not update the Astro website yet.' },
    },
  ],
}
