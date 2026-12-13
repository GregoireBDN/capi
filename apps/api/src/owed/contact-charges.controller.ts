import { RequiresModule } from '#/database/request-scope/requires-module.decorator'
import {
  Body,
  Controller,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard, TokenAccess } from '#/auth'
import { ContactChargesService } from './contact-charges.service'
import {
  ContactChargeDto,
  CreateContactChargeDto,
} from './dto/contact-charge.dto'

@ApiTags('Contacts')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('shared-expenses')
@Controller('contact-charges')
export class ContactChargesController {
  constructor(private readonly charges: ContactChargesService) {}

  @Post()
  @TokenAccess('write')
  @ApiOperation({
    summary: 'Note an expense someone pays for the owner every month',
    description:
      '« Quelqu’un a payé pour moi » « Chaque mois » (#1027): the debt of `bookingDate` now, then the same on that day every month (the last day when it is one), written by Capi until stopped. A `bookingDate` ahead (up to 12 months, #1036) writes nothing now: the first debt comes on that day. Open to write tokens (MCP `paid_for_me`); stopping stays session-only.',
  })
  @ApiBody({ type: CreateContactChargeDto })
  @ApiOkResponse({ type: ContactChargeDto })
  @ApiBadRequestResponse({
    description:
      'A part above the bill, a category that is not an expense, or a day more than 12 months ahead.',
  })
  create(@Body() dto: CreateContactChargeDto): Promise<ContactChargeDto> {
    return this.charges.create(dto)
  }

  @Post(':id/stop')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Stop a monthly charge',
    description:
      '« Arrêter »: no debt after today; those already written stay. A charge not started yet is removed (`endedOn` = its start).',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiOkResponse({ type: ContactChargeDto })
  @ApiNotFoundResponse({ description: 'Unknown monthly charge.' })
  stop(@Param('id', ParseUUIDPipe) id: string): Promise<ContactChargeDto> {
    return this.charges.stop(id)
  }
}
