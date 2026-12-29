import { createFileRoute } from '@tanstack/react-router'
import { redirectFromHome } from '#/lib/auth-guard'

export const Route = createFileRoute('/')({ beforeLoad: redirectFromHome })
