// Public surface of the monitoring domain: what other domains use. Import
// monitoring through this file only; its other files are internal (#971).
export { MonitoringModule } from './monitoring.module'
export { SecurityAlertsJob } from './security-alerts.job'
export {
  isRowSecurityRefusal,
  recordSecuritySignal,
  registerSecuritySignals,
} from './security-signals'
