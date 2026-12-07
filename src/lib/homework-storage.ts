const homeworkPublicUrlPrefix = '/storage/v1/object/public/homework_submissions/'

export function getHomeworkStoragePath(value: string) {
  try {
    const url = new URL(value)
    const pathStart = url.pathname.indexOf(homeworkPublicUrlPrefix)
    if (pathStart !== -1) {
      return decodeURIComponent(url.pathname.slice(pathStart + homeworkPublicUrlPrefix.length))
    }
  } catch {
    return value
  }

  return value
}
