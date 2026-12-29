import { useNavigate } from '@tanstack/react-router'
import { ROUTES } from '#/lib/routes'
import { addDocuments } from './filing-run'

/**
 * Files added on Relevés, off to « Documents importés », or straight to
 * « Ranger » when there is only one (#1647). `picked`: their account.
 */
export function useFileDocuments() {
  const navigate = useNavigate()
  return (files: File[], picked: string | null) => {
    const stage = addDocuments(files, picked)
    const to = stage === 'list' ? ROUTES.importDocuments : ROUTES.importFiling
    void navigate({ to })
  }
}
