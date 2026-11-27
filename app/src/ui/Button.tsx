import type { ButtonHTMLAttributes } from 'react'

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'ghost' | 'danger'
  size?: 'lg'
}

export function Button({ variant, size, className = '', type = 'button', ...rest }: ButtonProps) {
  const cls = ['btn', variant, size, className].filter(Boolean).join(' ')
  return <button type={type} className={cls} {...rest} />
}

export function IconButton({ className = '', type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { 'aria-label': string }) {
  return <button type={type} className={`icon-btn ${className}`.trim()} {...rest} />
}
