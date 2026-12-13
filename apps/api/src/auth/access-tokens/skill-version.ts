import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Injectable,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiNoContentResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { Matches } from 'class-validator'
import { and, eq, isNull } from 'drizzle-orm'
import type { FastifyRequest } from 'fastify'
import { personalAccessTokensTable } from '#/auth/access-tokens/access-tokens.schema'
import { TokenAccess } from '#/auth/access-tokens/token-access.decorator'
import { CurrentUser } from '#/auth/decorators/current-user.decorator'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import { oauthGrantsTable } from '#/auth/oauth/oauth.schema'
import type { RequestUser } from '#/auth/request-user'
import { DatabaseService } from '#/database/database.service'

/** `2026-12-13.1a2b3c4`: the day the Skill changed and a short hash (#1057). */
export const SKILL_VERSION_PATTERN = /^\d{4}-\d{2}-\d{2}\.[0-9a-f]{7}$/

export class SkillVersionDto {
  @ApiProperty({
    type: String,
    example: '2026-12-13.1a2b3c4',
    description:
      'The version written in the « Capi » Skill the assistant holds.',
  })
  @Matches(SKILL_VERSION_PATTERN)
  version!: string
}

export const SKILL_VERSION_ERRORS = {
  NOT_A_TOKEN: 'Only an access token or a connected app reports a Skill.',
} as const

/**
 * Keeps the Skill version an assistant reports on its own access (#1057):
 * the token's or the connected app's row, nothing else about it.
 */
@Injectable()
export class SkillVersionService {
  constructor(private readonly database: DatabaseService) {}

  async record(
    userId: string,
    access: { id: string; kind?: 'oauth' },
    version: string,
  ): Promise<void> {
    const { db } = this.database
    if (access.kind === 'oauth') {
      await db
        .update(oauthGrantsTable)
        .set({ skillVersion: version })
        .where(
          and(
            eq(oauthGrantsTable.id, access.id),
            eq(oauthGrantsTable.userId, userId),
            isNull(oauthGrantsTable.revokedAt),
          ),
        )
      return
    }
    await db
      .update(personalAccessTokensTable)
      .set({ skillVersion: version })
      .where(
        and(
          eq(personalAccessTokensTable.id, access.id),
          eq(personalAccessTokensTable.userId, userId),
          isNull(personalAccessTokensTable.revokedAt),
        ),
      )
  }
}

/**
 * Claude passes the version of its Skill on its first call (`skill` on the
 * MCP's `accounts_overview`), so « Menu › Assistants » can say when
 * claude.ai keeps an old copy. Open to read-only tokens: it writes only on
 * the caller's own access row, like its last use.
 */
@ApiTags('Assistants')
@ApiBearerAuth()
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@Controller('assistant')
export class SkillVersionController {
  constructor(private readonly skillVersions: SkillVersionService) {}

  @Put('skill-version')
  @TokenAccess('read')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Report the Skill version this assistant holds',
    description:
      'Called by the MCP server with an access token or a connected app’s token; kept on that access only.',
  })
  @ApiBody({ type: SkillVersionDto })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({
    description: 'Not a version, or called with the session.',
  })
  async report(
    @CurrentUser() user: RequestUser,
    @Req() request: FastifyRequest,
    @Body() body: SkillVersionDto,
  ): Promise<void> {
    const access = request.accessToken
    if (!access) throw new BadRequestException(SKILL_VERSION_ERRORS.NOT_A_TOKEN)
    await this.skillVersions.record(user.sub, access, body.version)
  }
}
