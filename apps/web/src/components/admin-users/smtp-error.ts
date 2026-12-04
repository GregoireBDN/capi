/**
 * The SMTP error class answered by « Envoyer un email de test » (#677,
 * `EAUTH 535`, `ECONNECTION`, `TIMEOUT`…) in a few French words.
 */
export function smtpErrorLabel(errorClass: string | undefined): string {
  const code = errorClass?.split(' ')[0] ?? ''
  switch (code) {
    case 'EAUTH':
      return 'Identifiant ou mot de passe SMTP refusé'
    case 'ECONNECTION':
    case 'ECONNREFUSED':
    case 'ECONNRESET':
    case 'ESOCKET':
    case 'EDNS':
    case 'ENOTFOUND':
    case 'EAI_AGAIN':
    case 'EHOSTUNREACH':
      return 'Serveur SMTP injoignable'
    case 'TIMEOUT':
    case 'ETIMEDOUT':
      return 'Le serveur SMTP ne répond pas'
    case 'EENVELOPE':
      return 'Adresse refusée par le serveur'
    default:
      return 'Le serveur SMTP a refusé l’envoi'
  }
}
