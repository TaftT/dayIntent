// Details the legal pages need that only the service's operator can supply.
// Fill these in before launch: until they are set, the pages show a visible
// placeholder instead of guessing.
export const LEGAL = {
  /** Who runs the service: a name or company, e.g. "Jane Doe" or "Acme LLC". */
  operator: 'Top Edge Dev LLC',
  /** Where people can send privacy and support requests. */
  contactEmail: 'topedgedev@gmail.com',
  /** Whose laws govern the terms, e.g. "the State of Utah, USA". */
  governingLaw: 'the State of Utah, USA',
  /** The operator's website. */
  website: 'https://topedgedev.com',
  websiteLabel: 'topedgedev.com',
  /** Public, view-only source code. */
  repo: 'https://github.com/TaftT/dayIntent',
  /** Bump when either document changes in a way users should know about. */
  updated: 'December 21, 2026',
}

export const orPlaceholder = (value, label) => value || `[${label} – to be added]`
