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
  Response.json({ state, ready: true, revision: 'sandbox-revision' })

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
  expect(await screen.findByText(/Still publishing/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Check status' }))
  expect(screen.getByText('Checking the latest publish status…')).toBeTruthy()
  const pending = screen.getByRole('button', { name: 'Checking…' }) as HTMLButtonElement
  expect(pending.disabled).toBe(true)
  await act(async () => { finish(status('publishing')) })
  expect(await screen.findByText(/Still publishing/)).toBeTruthy()
  expect(screen.getByText(/Last checked at/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Check status' }))
  expect(await screen.findByText('The last published version is live.')).toBeTruthy()
})

test('a failed manual check gives a visible error and allows retry', async () => {
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(status('publishing'))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(status('live')))
  render(createElement(SandboxEditorial))
  expect(await screen.findByText(/Still publishing/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Check status' }))
  expect(await screen.findByText('Couldn’t check the status. Try Check status again.')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Check status' }))
  expect(await screen.findByText('The last published version is live.')).toBeTruthy()
})
