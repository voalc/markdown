/** The library's error type, shared with the extension host. */

/** What went wrong, in a form a caller can switch on (`error.code`) without parsing messages. */
export class ConversionError extends Error {
  /**
   * @param {'INVALID_INPUT'|'INPUT_TOO_LARGE'|'INPUT_TOO_COMPLEX'|'UNKNOWN_FORMAT'|'UNKNOWN_THEME'|'INVALID_EXTENSION'|'EXTENSION_FAILED'} code
   * @param {string} message
   * @param {{cause?: unknown}} [options]
   */
  constructor(code, message, options) {
    super(message, options);
    this.name = 'ConversionError';
    this.code = code;
  }
}
