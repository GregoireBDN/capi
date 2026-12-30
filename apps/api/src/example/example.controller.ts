import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common'
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import type { FastifyReply } from 'fastify'
import { JwtGuard, setExampleCookie, signExamplePass } from '#/auth'
import { WithoutOwnerScope } from '#/database/request-scope/owner-scope.interceptor'
import { ExampleService } from './example.service'

/**
 * « Voir un exemple » (#1538): a signed-in user asks to look at the example
 * account, then leaves it. Looking is a cookie, the example pass; nothing
 * is kept about who looked, and nothing of the example becomes theirs.
 */
@ApiTags('Example')
@Controller('example')
export class ExampleController {
  constructor(private readonly example: ExampleService) {}

  @Post('enter')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtGuard)
  // It touches none of the user's rows.
  @WithoutOwnerScope()
  @ApiCookieAuth('token')
  @ApiOperation({
    summary: 'Look at the example account (« Voir un exemple »)',
    description:
      'Sets the example pass, a cookie of two hours: until it is cleared, every read answers from the example account, an account of synthetic figures that belongs to nobody, and everything else is refused (403). Session only. Makes the example account when there is none or its figures are a week old.',
  })
  @ApiNoContentResponse()
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({ description: 'Already looking at the example.' })
  async enter(@Res({ passthrough: true }) reply: FastifyReply): Promise<void> {
    await this.example.ensure()
    setExampleCookie(reply, signExamplePass())
  }

  @Post('leave')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Stop looking at the example account (« Mettre mes chiffres »)',
    description:
      'Clears the example pass: the next request is the session’s own again. Public: it clears a cookie and nothing else.',
  })
  @ApiNoContentResponse()
  leave(@Res({ passthrough: true }) reply: FastifyReply): void {
    setExampleCookie(reply, null)
  }
}
