import { expect, test } from 'vitest'
import { localRuntime } from './local'
import { AiError } from './types'

test('local store round-trips and lists', async () => {
  const rt = localRuntime()
  await rt.store.put('targets', 'a', { id: 'a' })
  expect(await rt.store.get('targets', 'a')).toEqual({ id: 'a' })
  expect(await rt.store.list('targets')).toHaveLength(1)
  await rt.store.remove('targets', 'a')
  expect(await rt.store.get('targets', 'a')).toBeNull()
})

test('local ai answers by task name and throws seeded errors', async () => {
  const rt = localRuntime({ ai: { readResume: { records: [] }, assessFit: new AiError('declined') } })
  expect(await rt.ai.json('readResume', 'x')).toEqual({ records: [] })
  await expect(rt.ai.json('assessFit', 'x')).rejects.toMatchObject({ code: 'declined' })
  await expect(rt.ai.json('unknown', 'x')).rejects.toMatchObject({ code: 'unavailable' })
})

test('local ai calls function seeds with the prompt', async () => {
  const rt = localRuntime({ ai: { echo: (p: string) => ({ p }) } })
  expect(await rt.ai.json('echo', 'hi')).toEqual({ p: 'hi' })
})

test('local browser reads seeded trees and refuses unseeded urls', async () => {
  const rt = localRuntime({ trees: { 'https://a.test/': 'link [ref_1]' } })
  expect(await rt.browser.available()).toBe(true)
  expect(await rt.browser.readTree('https://a.test/')).toBe('link [ref_1]')
  await expect(rt.browser.readTree('https://b.test/')).rejects.toThrow('page-not-found')
  await expect(localRuntime().browser.readTree('https://b.test/')).rejects.toThrow('browser-unavailable')
})

test('local browser, files and openExternal are inspectable', async () => {
  const rt = localRuntime({ pages: { 'https://a.test/': 'hello' } })
  expect(await rt.browser.available()).toBe(true)
  expect(await rt.browser.readPage('https://a.test/')).toEqual({ url: 'https://a.test/', text: 'hello' })
  expect(await localRuntime().browser.available()).toBe(false)
  expect(await rt.files.save('x.txt', 'data')).toBe(true)
  rt.openExternal('https://b.test/')
  expect(rt.saved).toEqual([{ filename: 'x.txt', data: 'data' }])
  expect(rt.opened).toEqual(['https://b.test/'])
})
