'use client'

import { Slider as SliderPrimitive } from 'radix-ui'
import * as React from 'react'

import { cn } from '../lib/utils'

/* ============================================================================
 * TYPES
 * ========================================================================= */

type SliderProps = React.ComponentProps<typeof SliderPrimitive.Root> & {
  /**
   * `large` (#910): a thick track and a 28px knob for a value chosen with
   * the thumb on a phone (44px to the touch).
   */
  size?: 'default' | 'large'
  /** The filled part's colour, a `bg-*` class (default `bg-primary`). */
  rangeClassName?: string
  /** Each thumb's accessible text, e.g. « 80 % ». */
  thumbProps?: Omit<
    React.ComponentProps<typeof SliderPrimitive.Thumb>,
    'className'
  >
}

/* ============================================================================
 * COMPONENT
 * ========================================================================= */

/**
 * Slider
 * Range input slider with support for single or multiple thumbs
 * Built on Radix UI Slider - supports horizontal and vertical orientations
 */
function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  size = 'default',
  rangeClassName,
  thumbProps,
  ...props
}: SliderProps) {
  const large = size === 'large'
  // Calculate number of thumbs needed based on value/defaultValue
  const _values = React.useMemo(
    () =>
      Array.isArray(value)
        ? value
        : Array.isArray(defaultValue)
          ? defaultValue
          : [min, max],
    [value, defaultValue, min, max],
  )

  return (
    <SliderPrimitive.Root
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      className={cn(
        [
          // Layout
          'relative flex items-center',
          'w-full',

          // Interactivity
          'touch-none select-none',

          // Disabled State
          'data-[disabled]:opacity-50',

          // Vertical Orientation
          'data-[orientation=vertical]:h-full',
          'data-[orientation=vertical]:min-h-40',
          'data-[orientation=vertical]:w-auto',
          'data-[orientation=vertical]:flex-col',
        ].join(' '),
        className,
      )}
      {...props}
    >
      <SliderPrimitive.Track
        data-slot="slider-track"
        className={cn(
          [
            // Layout
            'relative grow',

            // Styling
            'overflow-hidden rounded-full glass-field',

            // Horizontal Orientation
            large
              ? 'data-[orientation=horizontal]:h-3'
              : 'data-[orientation=horizontal]:h-1',
            'data-[orientation=horizontal]:w-full',

            // Vertical Orientation
            'data-[orientation=vertical]:h-full',
            'data-[orientation=vertical]:w-1',
          ].join(' '),
        )}
      >
        <SliderPrimitive.Range
          data-slot="slider-range"
          className={cn(
            [
              // Layout
              'absolute',

              // Styling
              rangeClassName ?? 'bg-primary',
              large && 'rounded-full',

              // Interactivity
              'select-none',

              // Horizontal Orientation
              'data-[orientation=horizontal]:h-full',

              // Vertical Orientation
              'data-[orientation=vertical]:w-full',
            ].join(' '),
          )}
        />
      </SliderPrimitive.Track>
      {Array.from({ length: _values.length }, (_, index) => (
        <SliderPrimitive.Thumb
          data-slot="slider-thumb"
          key={index}
          {...thumbProps}
          className={cn(
            [
              // Layout
              'relative block shrink-0',
              large ? 'size-7' : 'size-3',

              // Styling: a white glass knob (#507)
              'rounded-full bg-white',
              'shadow-[0_1px_3px_rgb(15_23_42/30%),0_0_0_0.5px_rgb(15_23_42/8%)]',

              // Transitions
              'transition-[color,box-shadow]',

              // Interactivity
              'select-none',

              // Expanded clickable area
              large
                ? 'after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-1/2'
                : 'after:absolute after:-inset-2',

              // Hover, Focus & Active States: the fields' glow
              'hover:shadow-(--glass-focus)',
              'focus-visible:shadow-(--glass-focus)',
              'focus-visible:outline-hidden',
              'active:shadow-(--glass-focus)',

              // Disabled State
              'disabled:pointer-events-none',
              'disabled:opacity-50',
            ].join(' '),
          )}
        />
      ))}
    </SliderPrimitive.Root>
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export { Slider, type SliderProps }
