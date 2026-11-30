// An error sentence: Margin red, always with an icon, never colour alone (DESIGN.md).
import type { ReactNode } from 'react'

function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="flex items-start gap-2 text-sm text-margin-red">
      <span aria-hidden="true">⚠</span>
      <span>{children}</span>
    </p>
  )
}

export default ErrorText
