// Callers use project-relative asset paths. The single-file build embeds the
// same files and supplies data URLs through this function.
export function assetURL(path) {
  return new URL('../' + path, import.meta.url).href
}
