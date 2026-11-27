import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { App } from './App'

test('renders the app name', () => {
  render(<App />)
  expect(screen.getByText('CareerOS')).toBeTruthy()
  expect(__APP_VERSION__).toBe('0.1.0')
})
