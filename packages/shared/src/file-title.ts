/**
 * A file's name as it is shown, and as the vault keeps it (#1676): without
 * its ending, and not at all when a camera chose it.
 */

const ENDING = /\.(?:pdf|csv|jpe?g|png|webp|heic)$/i

/** « IMG_2041 », « 20261014_120455 », « PXL_2026… », or an identifier. */
const CAMERA =
  /^(?:img|dscn?|pxl|image|photo|recu)?[\d\s_.-]*$|^[\da-f-]{32,}$/i

export function fileTitle(name: string, fallback: string): string {
  const bare = name.replace(ENDING, '').trim()
  const taken = bare !== name.trim() && !/\.(?:pdf|csv)$/i.test(name)
  return bare === '' || (taken && CAMERA.test(bare)) ? fallback : bare
}
