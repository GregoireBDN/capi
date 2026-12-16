// Public surface of the admin domain: what other domains use.
// Import it through this file only; its other files are internal (#971).
export { recordAdminAction } from './admin-audit'
export { AdminModule } from './admin.module'
export { EmailAdminModule } from './email-admin.module'
export { ExpiredInvitationsJob } from './expired-invitations.job'
