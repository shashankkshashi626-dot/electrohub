/** A problem the person can act on. Its message is shown to them; other errors are logged and hidden. */
export class UserError extends Error {
  constructor(message: string, readonly fields?: Record<string, string>) { super(message); this.name = "UserError"; }
}
