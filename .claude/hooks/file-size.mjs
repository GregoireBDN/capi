#!/usr/bin/env node
// Claude Code hook (#970): after an Edit or a Write, tells Claude when a source
// file is over 400 lines, before `pnpm arch:check` refuses it in CI (600 for a
// new file, any growth for a file in arch-baseline.json). Never blocks.
// Wired in .claude/settings.json (PostToolUse). The rules: the capi-propre skill.
import { existsSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const WARN = 400
const MAX = 600
const SOURCE = /^(apps|packages)\/[^/]+\/src\/.*\.tsx?$/
const SKIP =
  /\.(spec|test|stories)\.tsx?$|\.gen\.ts$|\/testing\/|\.fixtures\.tsx?$|^apps\/web\/src\/api\/|^apps\/mcp\/src\/api\/generated\//

function readInput() {
  try {
    return JSON.parse(readFileSync(0, 'utf8'))
  } catch {
    return null
  }
}

function lineCount(path) {
  const text = readFileSync(path, 'utf8')
  return text.split('\n').length - (text.endsWith('\n') ? 1 : 0)
}

function baselineLines(root, file) {
  const path = join(root, 'arch-baseline.json')
  if (!existsSync(path)) return undefined
  try {
    return JSON.parse(readFileSync(path, 'utf8')).files?.lines?.[file]
  } catch {
    return undefined
  }
}

function message(file, lines, before) {
  if (before !== undefined) {
    if (lines <= before) return null
    return `${file} has ${lines} lines and arch-baseline.json allows ${before}: it may only shrink, so \`pnpm arch:check\` will fail. Move what you added to a new file (capi-propre skill › Splitting a long file).`
  }
  if (lines > MAX)
    return `${file} has ${lines} lines, over ${MAX}: \`pnpm arch:check\` will fail. Split it now (capi-propre skill › Splitting a long file).`
  return `${file} has ${lines} lines, over ${WARN}. Split it before it reaches ${MAX} (capi-propre skill › Splitting a long file).`
}

const input = readInput()
const root = process.env.CLAUDE_PROJECT_DIR ?? input?.cwd ?? process.cwd()
const target = input?.tool_input?.file_path
if (typeof target === 'string' && existsSync(target)) {
  const file = relative(root, target).split('\\').join('/')
  if (SOURCE.test(file) && !SKIP.test(file)) {
    const lines = lineCount(target)
    const text =
      lines > WARN ? message(file, lines, baselineLines(root, file)) : null
    if (text) {
      console.log(
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: 'PostToolUse',
            additionalContext: text,
          },
        }),
      )
    }
  }
}
