/** Thrown when Drive returns 401 (expired token), 403 or 404 (not visible to the signed-in user). */
export class DriveAccessError extends Error {
  /**
   * @param {string} message
   * @param {{ status: number, code: 'UNAUTHENTICATED' | 'INSUFFICIENT_PERMISSION' | 'NOT_FOUND' }} meta
   */
  constructor(message, meta) {
    super(message)
    this.name = 'DriveAccessError'
    this.status = meta.status
    this.code = meta.code
  }
}
