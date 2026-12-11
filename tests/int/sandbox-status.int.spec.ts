import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, expect, test, vi } from 'vitest'

vi.mock('@payloadcms/ui', () => ({
  SaveButton: (): null => null,
  useFormFields: () => 'crash-test-site',
  useFormModified: () => false,
}))

import { SandboxEditorial } from '../../src/admin/SandboxEditorial'

const status = (state: 'live' | 'publishing' | 'not-verified') =>
  Response.json({ state, ready: true, revision: 'sandbox-revision', ...(state === 'publishing' ? { elapsedMs: 42000 } : {}) })

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('publishing counts up and automatically switches to live without a status button', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(status('publishing')).mockResolvedValueOnce(status('live')))
  await act(async () => { render(createElement(SandboxEditorial)) })
  expect(screen.getByText('Processing…')).toBeTruthy()
  expect(screen.getByText('0:42')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /check/i })).toBeNull()
  await act(async () => { await vi.advanceTimersByTimeAsync(1100) })
  expect(screen.getByText('0:43')).toBeTruthy()
  await act(async () => { await vi.advanceTimersByTimeAsync(9000) })
  expect(screen.getByText('The last published version is live.')).toBeTruthy()
  expect(screen.queryByTitle('Time elapsed since Publish')).toBeNull()
  expect(screen.queryByRole('button', { name: /check/i })).toBeNull()
})

test('an unverified publish offers Check again until the result is known', async () => {
  let finish: (response: Response) => void = () => {}
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(status('not-verified'))
    .mockImplementationOnce(() => new Promise<Response>((resolve) => { finish = resolve })))
  render(createElement(SandboxEditorial))
  expect(await screen.findByText('Couldn’t confirm whether the update is live.')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Check again' }))
  expect((screen.getByRole('button', { name: 'Checking…' }) as HTMLButtonElement).disabled).toBe(true)
  await act(async () => { finish(status('live')) })
  expect(await screen.findByText('The last published version is live.')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Check again' })).toBeNull()
})

test('a failed status request also offers Check again', async () => {
  vi.stubGlobal('fetch', vi.fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(status('publishing')))
  render(createElement(SandboxEditorial))
  expect(await screen.findByText('Couldn’t check whether the update is live.')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Check again' }))
  expect(await screen.findByText('Processing…')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Check again' })).toBeNull()
})
