import { EARLY_MODULES, type ModuleId } from '@capi/shared/modules'

/** Opens the early modules to every account. */
const EVERYONE = '*'

/**
 * The accounts the early modules are open to (`EARLY_MODULES`): the emails of
 * `EARLY_MODULES_USER_EMAIL`, separated by commas, or `*` for everyone. Unset,
 * nobody in production (fail closed), everyone on a local server and in the
 * specs.
 */
function openTo(source: NodeJS.ProcessEnv): string[] {
  const named = (source.EARLY_MODULES_USER_EMAIL ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email !== '')
  if (named.length > 0) return named
  return source.NODE_ENV === 'production' ? [] : [EVERYONE]
}

/** The modules closed to the account of `email`. */
export function closedModules(
  email: string,
  source: NodeJS.ProcessEnv = process.env,
): readonly ModuleId[] {
  const open = openTo(source)
  return open.includes(EVERYONE) || open.includes(email.toLowerCase())
    ? []
    : EARLY_MODULES
}

/** Whether `module` is closed to the account of `email`. */
export const isClosedTo = (email: string, module: ModuleId): boolean =>
  closedModules(email).includes(module)
