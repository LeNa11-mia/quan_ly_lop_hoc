export function isGoogleDriveUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' &&
      (url.hostname === 'drive.google.com' || url.hostname === 'docs.google.com')
  } catch {
    return false
  }
}
