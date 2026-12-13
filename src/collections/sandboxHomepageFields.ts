import type { Field } from 'payload'
import { homepageDefaults } from './sandboxHomepageDefaults'

const label = (s: string) => s.replace(/([A-Z0-9])/g, ' $1').replace(/^./, (c) => c.toUpperCase())
const groupLabels: Record<string, string> = { page: 'Page settings', stats: 'Statistics', ticker: 'Status strip', contact: 'Contact section', buttonFeedback: 'Button messages' }
const fieldLabels: Record<string, string> = { aria: 'Screen reader label', navAria: 'Navigation screen reader label', brandAria: 'Brand screen reader label', alt: 'Image description (alt text)', intro: 'Intro text', support: 'Text beside button', finePrint: 'Copyright / fine print' }
// Search engines cut page titles and descriptions past these lengths.
const pageLimits: Record<string, number> = { title: 60, description: 160 }
const pageDescriptions: Record<string, string> = {
  skipLabel: 'An accessibility link that stays hidden until someone presses the Tab key. It lets keyboard and screen reader users jump past the header and menu straight to the main content, instead of tabbing through every menu link first. Keep it plain and clear, like "Skip to main content", so people know where it takes them. Change it if the site is in another language, or if a more specific name fits the main content better (for example "Skip to services").',
}
// Header labels that read better as a menu than as the template's internal names.
const headerLabels: Record<string, string> = {
  labLabel: 'Nav menu item 1', labLink: 'Nav menu item 1 link',
  contactLabel: 'Nav menu item 2', contactLink: 'Nav menu item 2 link',
  buttonLabel: 'Button Label (CTA)',
}
// Fixed values: kept in the data the site reads, but not offered for editing.
const hiddenFields: Record<string, string[]> = { header: ['brandLink'] }
const readOnlyFields: Record<string, Record<string, string>> = {
  header: { navAria: 'Tells screen reader users this is the main menu. Set by the site template.' },
}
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
  fields: Object.entries(homepageDefaults).map(([group, fields]): Field => ({
    type: 'group',
    name: group,
    label: groupLabels[group] ?? label(group),
    fields: Object.entries(fields).map(([name, defaultValue]): Field => {
      if (name === 'showNameWithLogo') {
        return {
          name,
          type: 'checkbox',
          label: 'Show brand name next to logo',
          defaultValue: false,
          admin: {
            description: 'Turn on when the logo is only a symbol and the name should appear beside it. Has no effect without a logo.',
          },
        }
      }
      if (name === 'logo') {
        return {
          name,
          type: 'upload',
          relationTo: 'media',
          label: 'Logo',
          admin: {
            description: 'Optional. When added, the logo replaces the icon and brand name in the header; Brand Name still tells screen readers and search engines who the business is. Use a PNG with a transparent background, about 2x the size it appears (for example 400 x 120 pixels for a logo shown at 200 x 60). Leave empty to show the brand name instead.',
          },
          filterOptions: { mimeType: { in: ['image/png', 'image/webp', 'image/avif', 'image/jpeg'] } },
        }
      }
      if (name === 'image' || name === 'favicon') {
        return {
          name,
          type: 'upload',
          relationTo: 'media',
          label: name === 'favicon' ? 'Browser tab icon (favicon)' : 'Replacement image',
          admin: {
            description: name === 'favicon'
              ? 'Use a square image (same width and height), at least 48 x 48 pixels. A 192 x 192 pixel PNG with a simple, bold design stays sharp in browser tabs, phones and Google search results. Formats Google Search accepts: PNG (recommended), ICO, GIF or JPEG. WebP and AVIF show in browser tabs but not in Google results. Leave empty to keep the original icon.'
              : 'Leave empty to keep the original image.',
          },
          filterOptions: { mimeType: { in: ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif', 'image/x-icon', 'image/vnd.microsoft.icon'] } },
        }
      }
      const limit = group === 'page' ? pageLimits[name] : undefined
      const description = group === 'page' ? pageDescriptions[name] : undefined
      const hidden = hiddenFields[group]?.includes(name)
      const readOnlyNote = readOnlyFields[group]?.[name]
      const help = description ?? readOnlyNote
      const opts = {
        name,
        label: (group === 'header' ? headerLabels[name] : undefined) ?? fieldLabels[name] ?? label(name),
        defaultValue,
        maxLength: 4000,
        ...(limit || help || hidden || readOnlyNote ? {
          admin: {
            ...(help ? { description: help } : {}),
            ...(hidden ? { hidden: true } : {}),
            ...(readOnlyNote ? { readOnly: true } : {}),
            ...(limit ? { components: { afterInput: [{ path: '/admin/CharacterCount#CharacterCount', clientProps: { limit } }] } } : {}),
          },
        } : {}),
      }
      return ['intro', 'support', 'body', 'text', 'caption', 'description', 'finePrint'].includes(name)
        ? { type: 'textarea', ...opts }
        : { type: 'text', ...opts, ...(name.endsWith('Link') ? { validate: safeLink } : name === 'email' ? { validate: safeEmail } : {}) }
    }),
  })),
}]
