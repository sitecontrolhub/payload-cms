'use client'

import { useFormFields } from '@payloadcms/ui'
import styles from './characterCount.module.css'

type Props = { path: string; limit: number }

// Counts every character the visitor's browser would show, spaces included.
export function CharacterCount({ path, limit }: Props) {
  const value = useFormFields(([fields]) => fields[path]?.value)
  const count = typeof value === 'string' ? [...value].length : 0
  const over = count - limit
  return (
    <p className={over > 0 ? `${styles.count} ${styles.over}` : styles.count} aria-live="polite">
      {count} / {limit} characters (spaces included)
      {over > 0 && ` · ${over} over the limit`}
    </p>
  )
}
