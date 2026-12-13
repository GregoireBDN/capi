import { useModuleOn } from '#/lib/modules'

/**
 * Who wrote a portfolio statement: « lu par Claude » for one an assistant
 * sent (`mcp`), « importé » while « Assistant IA » is off (#1053), never a
 * trace of AI then; else « saisi ».
 */
export function StatementSource({ source }: { source: string }) {
  const assistant = useModuleOn('assistant')
  if (source !== 'mcp') return 'saisi'
  return assistant ? 'lu par Claude' : 'importé'
}
