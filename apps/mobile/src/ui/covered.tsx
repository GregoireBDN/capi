import type { Ref } from 'react'
import { Image as PhoneImage, TextInput as PhoneInput } from 'react-native'
import type {
  ImageProps,
  TextInputInstance,
  TextInputProps,
} from 'react-native'
import { useCovering } from '#/lib/covering'

/**
 * React Native's field and image, covered while a tester's picture of the
 * screen is taken (#1687). Used everywhere in their place
 * (`covered.test.ts`): what is typed, a face, a bank's or a coin's logo.
 */
export function TextInput(
  props: TextInputProps & { ref?: Ref<TextInputInstance> },
) {
  const covering = useCovering() !== null
  return (
    <PhoneInput
      {...props}
      style={covering ? [props.style, { color: 'transparent' }] : props.style}
    />
  )
}

export function Image(props: ImageProps) {
  const covering = useCovering() !== null
  return (
    <PhoneImage
      {...props}
      style={covering ? [props.style, { opacity: 0 }] : props.style}
    />
  )
}
