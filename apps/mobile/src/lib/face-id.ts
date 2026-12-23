import * as LocalAuthentication from 'expo-local-authentication'

/** The phone can tell its owner: Face ID, or at least a code. */
export async function canAskOwner(): Promise<boolean> {
  const level = await LocalAuthentication.getEnrolledLevelAsync()
  return level !== LocalAuthentication.SecurityLevel.NONE
}

/** Face ID, then the phone's own code when it does not pass. */
export async function askOwner(): Promise<boolean> {
  const { success } = await LocalAuthentication.authenticateAsync({
    promptMessage: 'Ouvrir Capi',
    cancelLabel: 'Annuler',
  })
  return success
}
