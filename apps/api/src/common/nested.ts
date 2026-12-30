import { applyDecorators } from '@nestjs/common'
import { Type } from 'class-transformer'
import { IsObject, ValidateNested } from 'class-validator'

/**
 * A body field that is one nested object (#1748). `@ValidateNested()` alone
 * accepts an array, which it validates item by item, so `[]` reached the
 * services as if it were the object and ended in a 500. This one refuses
 * anything but an object, then validates it as `type()`.
 *
 * Add `@IsOmittable()` when the field may be left out (never `null`), or the
 * field's own nullable decorator when `null` means something. A list of
 * objects keeps `@IsArray()` + `@ValidateNested({ each: true })` + `@Type()`.
 * `nested.spec.ts` refuses a `@ValidateNested()` that has neither check.
 */
export const Nested = (type: () => new () => object): PropertyDecorator =>
  applyDecorators(IsObject(), ValidateNested(), Type(type))
