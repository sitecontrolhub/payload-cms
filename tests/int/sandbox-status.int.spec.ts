import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, expect, test, vi } from 'vitest'

vi.mock('@payloadcms/ui', () => ({
  SaveButton: (): null => null,
  useFormFields: () => 'crash-test-site',
  useFormModified: () => false,
}))

import { SandboxEditorial } from '../../src/admin/SandboxEditorial'

const status = (state: 'live' | 'publishing') =>
  Response.json({ state, ready: true, revision: 'sandbox-revision', ...(state === 'publishing' ? { elapsedMs: 42000 } : {}) })

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('a manual status check shows progress and confirms a still-running build', async () => {
  let finish: (response: Response) => void = () => {}
  const fetch = vi.fn()
    .mockResolvedValueOnce(status('publishing'))
    .mockImplementationOnce(() => new Promise<Response>((resolve) => { finish = resolve }))
    .mockResolvedValueOnce(status('live'))
  vi.stubGlobal('fetch', fetch)
  render(createElement(SandboxEditorial))
  expect(await screen.findByText('Processing…')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Check status' }))
  expect(screen.getByText('Checking the latest publish status…')).toBeTruthy()
  expect(screen.getByText('0:42')).toBeTruthy()
  const pending = screen.getByRole('button', { name: 'Checking…' }) as HTMLButtonElement
  expect(pending.disabled).toBe(true)
  await act(async () => { finish(status('publishing')) })
  expect(await screen.findByText('Processing…')).toBeTruthy()
  expect(screen.getByText(/Last checked at/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Check status' }))
  expect(await screen.findByText('The last published version is live.')).toBeTruthy()
  expect(screen.queryByText('Processing…')).toBeNull()
})

test('a failed manual check gives a visible error and allows retry', async () => {
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(status('publishing'))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(status('live')))
  render(createElement(SandboxEditorial))
  expect(await screen.findByText('Processing…')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Check status' }))
  expect(await screen.findByText('Couldn’t check the status. Try Check status again.')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Check status' }))
  expect(await screen.findByText('The last published version is live.')).toBeTruthy()
})

test('the elapsed timer advances between status requests and stops when live', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(status('publishing')).mockResolvedValueOnce(status('live')))
  render(createElement(SandboxEditorial))
  expect(await screen.findByText('0:42')).toBeTruthy()
  expect(await screen.findByText('0:43', {}, { timeout: 2000 })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Check status' }))
  expect(await screen.findByText('The last published version is live.')).toBeTruthy()
  expect(screen.queryByTitle('Time elapsed since Publish')).toBeNull()
})
