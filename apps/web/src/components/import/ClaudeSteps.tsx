import { Button, Popover, PopoverContent, PopoverTrigger } from '@capi/ui'
import { SparklesIcon } from 'lucide-react'

/** The Claude route, one tap away: three short steps in a popover. */
export function ClaudeSteps() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="primary" iconStart={<SparklesIcon />}>
          Passer par Claude
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72">
        <ol className="space-y-2 text-sm">
          {['Ouvrez Claude', 'Joignez ce PDF', 'Validez l’aperçu'].map(
            (step, index) => (
              <li key={index} className="flex items-center gap-3">
                <span
                  aria-hidden
                  className="bg-primary/10 text-primary grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums"
                >
                  {index + 1}
                </span>
                {step}
              </li>
            ),
          )}
        </ol>
      </PopoverContent>
    </Popover>
  )
}
