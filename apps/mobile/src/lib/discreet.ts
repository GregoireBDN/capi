import { isDiscreet, subscribeDiscreet } from '@capi/shared/discreet'
import { useSyncExternalStore } from 'react'

/** Whether « Mode discret » hides the amounts, for what draws it (the eye). */
export const useDiscreet = () =>
  useSyncExternalStore(subscribeDiscreet, isDiscreet)
