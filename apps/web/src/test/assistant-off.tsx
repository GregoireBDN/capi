import type { ReactNode } from 'react'
import { ModulesProvider } from '#/lib/modules'

/**
 * « Assistant IA » off (#1053): every screen of the module's users then
 * shows no trace of AI. `AI_WORDS` is what a sweep looks for.
 */
export const AI_WORDS = /Claude|ChatGPT|Gemini|\bIA\b/

/** Renders `children` for a user who switched « Assistant IA » off. */
export function AssistantOff({ children }: { children: ReactNode }) {
  return (
    <ModulesProvider value={[{ id: 'assistant', enabled: false }]}>
      {children}
    </ModulesProvider>
  )
}
