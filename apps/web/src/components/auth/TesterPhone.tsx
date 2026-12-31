import { FEEDBACK_TAB, tabScene } from '@capi/shared/feedback-tab'
import { PHONE, PHONE_SHEET, THANKS, drift } from '@capi/shared/tester-dot'
import type { DotScene } from '@capi/shared/tester-dot'

const { stroke, tab } = PHONE
/** The screen itself, reaching a little under the outline. */
const INSET = stroke / 2 - 1
const SCREEN = {
  x: PHONE.x + INSET,
  y: PHONE.y + INSET,
  width: PHONE.width - 2 * INSET,
  height: PHONE.height - 2 * INSET,
  rx: PHONE.radius - INSET,
}
const FOOT = SCREEN.y + SCREEN.height
const ASLEEP = tabScene(0)

type Set = (name: string, values: Record<string, string | number>) => void

/** The small phone at one moment of the fourth act (#1845). */
export function drawPhone(set: Set, scene: DotScene) {
  const { path, icon, label } = tabScene(scene.tab)
  const half = FEEDBACK_TAB.icon / 2
  set('phone', {
    opacity: scene.phone,
    transform: `translate(0 ${drift(scene.phone, false)})`,
  })
  set('tab', { d: path })
  set('tab-icon', {
    transform: `translate(${icon.x} 0) scale(${icon.scale}) translate(${-half} ${-half})`,
  })
  set('tab-label', { x: label.x, opacity: label.opacity })
  set('sheet', {
    transform: `translate(0 ${FOOT - PHONE_SHEET.height * scene.sheet})`,
  })
  set('thanks', { opacity: scene.sent })
}

/**
 * A phone as an outline: the testers' tab on its edge, and the panel « Un
 * retour » it opens. In the drawing of `TesterDot`, under the dot.
 */
export function TesterPhone() {
  return (
    <g data-part="phone" opacity="0">
      <clipPath id="tester-screen">
        <rect {...SCREEN} />
      </clipPath>
      <rect
        x={PHONE.x}
        y={PHONE.y}
        width={PHONE.width}
        height={PHONE.height}
        rx={PHONE.radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={stroke}
      />
      {PHONE.lines.map(({ y, width, height }) => (
        <rect
          key={y}
          x={PHONE.linesAt}
          y={y}
          width={width}
          height={height}
          rx={height / 2}
          fill="currentColor"
          opacity="0.3"
        />
      ))}
      <g transform={`translate(${tab.x} ${tab.y}) scale(${tab.scale})`}>
        <path data-part="tab" d={ASLEEP.path} fill="currentColor" />
        <g className="text-(--w-blue)">
          <g data-part="tab-icon">
            <Bubble />
          </g>
          <text
            data-part="tab-label"
            fill="currentColor"
            fontSize={FEEDBACK_TAB.text}
            fontWeight="600"
            dominantBaseline="central"
          >
            {FEEDBACK_TAB.label}
          </text>
        </g>
      </g>
      <g clipPath="url(#tester-screen)">
        <Sheet />
      </g>
    </g>
  )
}

/** Lucide's `message-circle-warning`, whose box is 24 wide. */
function Bubble() {
  return (
    <g
      transform={`scale(${FEEDBACK_TAB.icon / 24})`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719" />
      <path d="M12 8v4M12 16h.01" />
    </g>
  )
}

/** The panel, drawn from its own top left corner. */
function Sheet() {
  const { height, radius, pad, picture, text, textSize, key } = PHONE_SHEET
  const beside = pad + picture.width + 12
  const keyTop = pad + picture.height + 14
  return (
    <g data-part="sheet" transform={`translate(0 ${FOOT})`}>
      <g transform={`translate(${SCREEN.x} 0)`}>
        <rect
          width={SCREEN.width}
          height={height + radius}
          rx={radius}
          fill="currentColor"
        />
        <g className="text-(--w-blue)">
          <rect
            x={pad}
            y={pad}
            width={picture.width}
            height={picture.height}
            rx={picture.radius}
            fill="currentColor"
            opacity="0.2"
          />
          {text.map((line, at) => (
            <text
              key={line}
              x={beside}
              y={pad + picture.height / 2 + (at - 0.5) * textSize * 1.25}
              fill="currentColor"
              fontSize={textSize}
              fontWeight="600"
              dominantBaseline="central"
            >
              {line}
            </text>
          ))}
          <rect
            x={pad}
            y={keyTop}
            width={SCREEN.width - 2 * pad}
            height={key.height}
            rx={key.height / 2}
            fill="currentColor"
          />
        </g>
        <text
          x={SCREEN.width / 2}
          y={keyTop + key.height / 2}
          textAnchor="middle"
          fill="currentColor"
          fontSize={key.size}
          fontWeight="600"
          dominantBaseline="central"
        >
          {key.label}
        </text>
      </g>
    </g>
  )
}

/** « C'est envoyé », over the dot. */
export function TesterThanks() {
  return (
    <path
      data-part="thanks"
      opacity="0"
      d={THANKS.path}
      fill="none"
      stroke="var(--w-blue)"
      strokeWidth={THANKS.stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  )
}
