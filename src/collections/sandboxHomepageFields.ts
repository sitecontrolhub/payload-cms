import type { Field } from 'payload'
import { homepageDefaults } from './sandboxHomepageDefaults'

const label = (s: string) => s.replace(/([A-Z0-9])/g, ' $1').replace(/^./, (c) => c.toUpperCase())
const groupLabels: Record<string, string> = { page: 'Page settings', stats: 'Statistics', ticker: 'Status strip', contact: 'Contact section', buttonFeedback: 'Button messages' }
const fieldLabels: Record<string, string> = { aria: 'Screen reader label', navAria: 'Navigation screen reader label', brandAria: 'Brand screen reader label', alt: 'Image description (alt text)', intro: 'Intro text', support: 'Text beside button', finePrint: 'Copyright / fine print' }
const safeEmail = (value: string | null | undefined) =>
  (typeof value === 'string' && /^[^@\s?&#]+@[^@\s?&#]+$/.test(value)) || 'Enter a valid email address.'
const safeLink = (value: string | null | undefined) => {
  if (!value || value === value.trim() && !/[\\\x00-\x20\x7f]/.test(value) &&
    (/^#[-\w]+$/.test(value) || /^\/(?!\/)/.test(value) || /^https?:\/\//i.test(value) || /^mailto:[^@]+@[^@]+$/i.test(value) || /^tel:\+?[\d-]+$/i.test(value))) return true
  return 'Use an existing section anchor, a site path, or an HTTP(S), email, or phone link.'
}

export const sandboxHomepageFields: Field[] = [{
  type: 'collapsible',
  label: 'Homepage content',
  admin: { condition: (data) => data?.slug === 'crash-test-site', initCollapsed: false },
  fields: Object.entries(homepageDefaults).map(([name, fields]): Field => ({
    type: 'group',
    name,
    label: groupLabels[name] ?? label(name),
    fields: Object.entries(fields).map(([name, defaultValue]): Field => {
      if (name === 'image' || name === 'favicon') {
        return {
          name,
          type: 'upload',
          relationTo: 'media',
          label: name === 'favicon' ? 'Browser tab icon' : 'Replacement image',
          admin: { description: 'Leave empty to keep the original image.' },
          filterOptions: { mimeType: { in: ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif', 'image/x-icon', 'image/vnd.microsoft.icon'] } },
        }
      }
      const opts = { name, label: fieldLabels[name] ?? label(name), defaultValue, maxLength: 4000 }
      return ['intro', 'support', 'body', 'text', 'caption', 'description', 'finePrint'].includes(name)
        ? { type: 'textarea', ...opts }
        : { type: 'text', ...opts, ...(name.endsWith('Link') ? { validate: safeLink } : name === 'email' ? { validate: safeEmail } : {}) }
    }),
  })),
}]
