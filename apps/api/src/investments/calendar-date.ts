import {
  applyDecorators,
  BadRequestException,
  type PipeTransform,
} from '@nestjs/common'
import {
  IsString,
  Matches,
  Validate,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from 'class-validator'

import { DAY_PATTERN, isCalendarDate } from '#/common/calendar'

export { isCalendarDate }

/** Route parameter pipe: rejects anything but an existing calendar date. */
export class ParseCalendarDatePipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isCalendarDate(value)) {
      throw new BadRequestException(
        'date must be an existing YYYY-MM-DD date, years 1900 to 2100',
      )
    }
    return value
  }
}

@ValidatorConstraint({ name: 'calendarDate' })
class CalendarDateConstraint implements ValidatorConstraintInterface {
  validate(value: unknown) {
    return typeof value === 'string' && isCalendarDate(value)
  }
  defaultMessage() {
    return '$property must be an existing YYYY-MM-DD date'
  }
}

/** DTO field: an existing `YYYY-MM-DD` day. */
export const CalendarDate = () =>
  applyDecorators(
    IsString(),
    Matches(DAY_PATTERN, {
      message: '$property must be YYYY-MM-DD, years 1900 to 2100',
    }),
    Validate(CalendarDateConstraint),
  )
