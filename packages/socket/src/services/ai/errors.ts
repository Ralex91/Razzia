/**
 * A failed generation. `key` is the i18n key shown to the manager, `detail`
 * is logged server side only (it may contain provider internals).
 */
export class AiError extends Error {
  readonly key: string
  readonly detail: string

  constructor(key: string, detail: string) {
    super(key)
    this.key = key
    this.detail = detail
  }
}
