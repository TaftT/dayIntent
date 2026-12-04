// Details the legal pages need that only the service's operator can supply.
// Fill these in before launch: until they are set, the pages show a visible
// placeholder instead of guessing.
export const LEGAL = {
  /** Who runs the service: a name or company, e.g. "Jane Doe" or "Acme LLC". */
  operator: '',
  /** Where people can send privacy and support requests. */
  contactEmail: '',
  /** Whose laws govern the terms, e.g. "the State of Utah, USA". */
  governingLaw: '',
  /** Bump when either document changes in a way users should know about. */
  updated: 'December 4, 2026',
}

export const orPlaceholder = (value, label) => value || `[${label} – to be added]`
