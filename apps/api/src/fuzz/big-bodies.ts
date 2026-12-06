/**
 * Adversarial file bodies at a given size (#577, #859): separators, quotes,
 * blank lines… under any header. Synthetic only. Shared by the time budget
 * (`big-inputs.fuzz.spec.ts`) and the heap bound (`import-heap.child.ts`).
 */

/** `unit` repeated up to `size` characters, after `head`. */
export function fill(size: number, head: string, unit: string): string {
  return head + unit.repeat(Math.floor((size - head.length) / unit.length))
}

export type BigBody = (header: string, size: number) => string

export const BIG_BODIES: Record<string, BigBody> = {
  'one line of separators': (h, s) => fill(s, `${h}\n`, ';'),
  'one line of commas': (h, s) => fill(s, `${h}\n`, ','),
  'quotes only': (h, s) => fill(s, `${h}\n`, '"'),
  'an open quote, then text': (h, s) => fill(s, `${h}\n"`, 'a;b,'),
  'a quote on every line': (h, s) => fill(s, `${h}\n`, '"a;\n'),
  'escaped quotes': (h, s) => fill(s, `${h}\n"`, '""'),
  'blank lines': (h, s) => fill(s, `${h}\n`, '\n'),
  'carriage returns': (h, s) => fill(s, `${h}\n`, '\r'),
  'separator lines': (h, s) => fill(s, `${h}\n`, ';;;;;\r\n'),
  'one huge label': (h, s) =>
    fill(s, `${h}\n01/03/2026;01/03/2026;-1,00;;`, 'A'),
  'grouped digits that never end well': (h, s) =>
    fill(s, `${h}\n01/03/2026;;`, '1 234 ') + 'x;;Z;',
  digits: (h, s) => fill(s, `${h}\n01/03/2026;;`, '9') + ';;Z;',
  'many short rows': (h, s) =>
    fill(s, `${h}\n`, '01/03/2026;01/03/2026;-1,00;;ZZ;\r\n'),
  'many columns': (h, s) => fill(s, `${h}\n`, 'x;'),
  'nul bytes': (h, s) => fill(s, `${h}\n`, '\u0000'),
}
