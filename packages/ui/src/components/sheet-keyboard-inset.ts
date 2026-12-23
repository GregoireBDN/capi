'use client'

import * as React from 'react'

import {
  FREE_ABOVE_KEYBOARD_SHARE,
  isKeyboardOpen,
  keyboardAccessoryAllowance,
  keyboardInset,
  opensKeyboard,
  revealEndScrollTop,
  revealFieldScrollTop,
  scrollParentWithin,
} from './sheet-keyboard'

type Mode = 'sheet' | 'editor'

/**
 * When the keyboard is measured again after a field gains or loses focus:
 * iOS (26, the installed app above all) sometimes sends no `resize` of the
 * visual viewport as the keyboard comes up, or sends it before the keyboard
 * has its final height; an editor then stayed under the keyboard,
 * its dock and pill hidden (the owner, #1212).
 */
const REMEASURE_MS = [80, 200, 400, 700] as const

/** How long an editor takes to give the keyboard its room (`EDITOR_PANEL`). */
const RESIZE_MS = 350

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

/** Scrolls what scrolls the focused field so it (and the end) stay seen. */
function revealFocus(node: HTMLElement, mode: Mode, viewport: VisualViewport) {
  const focused = document.activeElement
  if (!(focused instanceof HTMLElement) || !node.contains(focused)) return
  const scroller = scrollParentWithin<HTMLElement>(focused, node)
  if (!scroller) return
  const box = scroller.getBoundingClientRect()
  const field = focused.getBoundingClientRect()
  if (mode === 'editor') {
    // Only a field the keyboard hides is scrolled, just above it.
    const accessory =
      parseFloat(node.style.getPropertyValue('--keyboard-accessory')) || 0
    scroller.scrollTop = revealFieldScrollTop({
      scrollTop: scroller.scrollTop,
      focusTop: field.top - box.top,
      focusBottom: field.bottom - box.top,
      visibleHeight:
        Math.min(box.bottom, viewport.offsetTop + viewport.height - accessory) -
        box.top,
    })
    return
  }
  scroller.scrollTop = revealEndScrollTop({
    scrollTop: scroller.scrollTop,
    scrollHeight: scroller.scrollHeight,
    clientHeight: scroller.clientHeight,
    focusTop: field.top - box.top,
  })
}

/**
 * An editor (#385): as a field is tapped, before the keyboard
 * comes up, its body gets room at its end and a field low on the screen is
 * brought up into the part the keyboard leaves free. iOS then finds the
 * field in view and does not pan the whole page to reveal it.
 */
function expectKeyboard(node: HTMLElement, field: HTMLElement) {
  const visibleBottom = window.innerHeight * FREE_ABOVE_KEYBOARD_SHARE
  // A short panel lies whole below the part left free (#1308): scrolling
  // inside it brings nothing up, it rises with the keyboard instead.
  if (node.getBoundingClientRect().top + field.offsetHeight > visibleBottom)
    return
  // The room added at its end must not make it taller meanwhile.
  node.style.setProperty('--held-height', `${node.offsetHeight}px`)
  node.toggleAttribute('data-keyboard-expected', true)
  const scroller = scrollParentWithin<HTMLElement>(field, node)
  if (!scroller) return
  const box = scroller.getBoundingClientRect()
  const rect = field.getBoundingClientRect()
  scroller.scrollTop = revealFieldScrollTop({
    scrollTop: scroller.scrollTop,
    focusTop: rect.top - box.top,
    focusBottom: rect.bottom - box.top,
    visibleHeight: Math.min(box.bottom, visibleBottom) - box.top,
  })
}

/** Follows the keyboard for one sheet; returns what stops it. */
function trackKeyboard(
  node: HTMLElement,
  mode: Mode,
  viewport: VisualViewport,
) {
  node.style.setProperty(
    '--keyboard-accessory',
    `${keyboardAccessoryAllowance(isStandalone())}px`,
  )
  let wasOpen = false
  let lastInset = 0
  let frame = 0
  let timers: Array<ReturnType<typeof setTimeout>> = []
  const update = (resized: boolean) => {
    const inset = keyboardInset(window.innerHeight, viewport)
    node.style.setProperty('--keyboard-inset', `${inset}px`)
    const open = isKeyboardOpen(inset)
    node.toggleAttribute('data-keyboard-open', open)
    // An editor is never taller than the visible area while the keyboard is
    // open (`--panel-most`); if iOS still pans the page, `--keyboard-inset`
    // keeps its end on the keyboard.
    if (mode === 'editor') {
      const height = open ? viewport.height : window.innerHeight
      node.style.setProperty('--viewport-height', `${Math.round(height)}px`)
    }
    // The keyboard opened or changed height (decimal → text): the sheet was
    // resized under the focused field. Not on a scroll of the visual
    // viewport, so the user's own scrolling is left alone.
    if (open && (!wasOpen || (resized && inset !== lastInset))) {
      cancelAnimationFrame(frame)
      const start = performance.now()
      // All along the panel's own move: its body, still tall as it starts,
      // cannot scroll far enough to bring its last field up (#1308).
      const reveal = () => {
        revealFocus(node, mode, viewport)
        if (mode === 'editor' && performance.now() - start < RESIZE_MS)
          frame = requestAnimationFrame(reveal)
      }
      frame = requestAnimationFrame(reveal)
    }
    wasOpen = open
    lastInset = inset
  }
  const remeasure = () => {
    timers.forEach(clearTimeout)
    timers = REMEASURE_MS.map((ms) => setTimeout(() => update(true), ms))
  }
  const onFocusIn = (event: FocusEvent) => {
    const field = event.target
    if (!(field instanceof HTMLElement) || !opensKeyboard(field)) return
    remeasure()
    if (mode === 'editor' && !wasOpen) expectKeyboard(node, field)
  }
  const onFocusOut = (event: FocusEvent) => {
    remeasure()
    const next = event.relatedTarget
    if (next instanceof HTMLElement && opensKeyboard(next)) return
    node.toggleAttribute('data-keyboard-expected', false)
  }
  const onResize = () => update(true)
  const onScroll = () => update(false)
  update(true)
  viewport.addEventListener('resize', onResize)
  viewport.addEventListener('scroll', onScroll)
  window.addEventListener('resize', onResize)
  node.addEventListener('focusin', onFocusIn)
  node.addEventListener('focusout', onFocusOut)
  return () => {
    node.removeEventListener('focusin', onFocusIn)
    node.removeEventListener('focusout', onFocusOut)
    cancelAnimationFrame(frame)
    timers.forEach(clearTimeout)
    viewport.removeEventListener('resize', onResize)
    viewport.removeEventListener('scroll', onScroll)
    window.removeEventListener('resize', onResize)
  }
}

/**
 * Height of the on-screen keyboard over the layout viewport, as
 * `--keyboard-inset` on the element, so a bottom sheet (and its actions)
 * stays above the keyboard. iOS Safari overlays the keyboard on the page (the
 * visual viewport shrinks, the layout viewport does not); Android Chrome
 * resizes the page instead (`interactive-widget=resizes-content`), so the
 * inset stays 0 there.
 *
 * While the keyboard is open the element also gets `data-keyboard-open`: it
 * keeps room at its end for the iOS accessory bar that floats over the page
 * (`--keyboard-accessory`, less in the installed app, which has no address
 * pill), and whenever the keyboard opens or changes height while one of its
 * fields has focus, it scrolls the element that scrolls that field (the
 * sheet, or a body inside it with the actions in a footer) so the field stays
 * in view and, as far as it allows, the end too.
 */
export function useKeyboardInset(node: HTMLElement | null, mode: Mode | null) {
  React.useEffect(() => {
    const viewport =
      typeof window === 'undefined' ? null : window.visualViewport
    if (!mode || !node || !viewport) return
    return trackKeyboard(node, mode, viewport)
  }, [node, mode])
}
