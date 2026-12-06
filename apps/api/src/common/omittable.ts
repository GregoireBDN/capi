import { ValidateIf } from 'class-validator'

/**
 * A body field that may be left out but is never `null` (#823).
 * `@IsOptional()` skips validation for `null` as well as `undefined`, so a
 * `null` reached services that only test `!== undefined` and ended in a 500
 * (a `NOT NULL` column, a property read on `null`). With this one, a `null`
 * goes through the field's other validators and is refused with a 400 naming
 * the field. Keep `@IsOptional()` for fields where `null` means something
 * (« none », « detach »), declared `nullable: true` in the OpenAPI document.
 */
export const IsOmittable = (): PropertyDecorator =>
  ValidateIf((_object: object, value: unknown) => value !== undefined)
