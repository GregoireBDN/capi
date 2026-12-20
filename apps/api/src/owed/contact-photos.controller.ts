import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Put,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard } from '#/auth'
import { RequiresModule } from '#/database/request-scope/requires-module.decorator'
import { ContactPhotoDto, SetContactPhotoDto } from './dto/contact-photo.dto'
import { ContactPhotosService } from './contact-photos.service'

const ID_PARAM = { name: 'id', type: String, format: 'uuid' } as const

/** A contact's photo (#1227). Session only: tokens neither read nor set it. */
@ApiTags('Contacts')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('shared-expenses')
@Controller('contacts')
export class ContactPhotosController {
  constructor(private readonly photos: ContactPhotosService) {}

  @Get(':id/photo')
  @ApiOperation({
    summary: 'A contact’s photo',
    description: 'Its JPEG as a data URL, when it has one.',
  })
  @ApiParam(ID_PARAM)
  @ApiOkResponse({ type: ContactPhotoDto })
  @ApiNotFoundResponse({ description: 'Unknown contact, or no photo.' })
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<ContactPhotoDto> {
    return { image: await this.photos.get(id) }
  }

  @Put(':id/photo')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Set a contact’s photo',
    description:
      'A square JPEG, cropped and shrunk on the phone; its metadata is dropped. Replaces the one before.',
  })
  @ApiParam(ID_PARAM)
  @ApiBody({ type: SetContactPhotoDto })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({
    description: 'Not a JPEG, not square, or over 48 KiB.',
  })
  @ApiNotFoundResponse({ description: 'Unknown contact.' })
  set(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetContactPhotoDto,
  ): Promise<void> {
    return this.photos.set(id, dto.image)
  }

  @Delete(':id/photo')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove a contact’s photo' })
  @ApiParam(ID_PARAM)
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Unknown contact.' })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.photos.remove(id)
  }
}
