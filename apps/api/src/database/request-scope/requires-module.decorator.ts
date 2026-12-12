import { SetMetadata } from '@nestjs/common'
import type { ModuleId } from '@capi/shared/modules'

export const REQUIRES_MODULE = 'requiresModule'

/**
 * A controller (or route) of a module (ADR 0013 § 5, #980): while the
 * signed-in user has it off, it answers 404, as for a row of someone else.
 * Checked by `OwnerScopeInterceptor` inside the request's transaction, so
 * on routes that run in the owner's scope only. A convenience, never a
 * security boundary: row-level security stays the lock (ADR 0013 § 6).
 */
export const RequiresModule = (module: ModuleId) =>
  SetMetadata(REQUIRES_MODULE, module)

export const OPEN_WHILE_ASSISTANT_OFF = 'openWhileAssistantOff'

/**
 * A route an AI assistant's connection (an OAuth token of the remote MCP)
 * may still call while the user has « Assistant IA » off (#1053): every
 * other route answers it 404. Only `GET /api/modules`, so the MCP server
 * learns it is off and answers « module coupé ».
 */
export const OpenWhileAssistantOff = () =>
  SetMetadata(OPEN_WHILE_ASSISTANT_OFF, true)
