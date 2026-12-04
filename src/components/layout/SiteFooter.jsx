import { Link } from 'react-router-dom'
import { LEGAL } from '../legal/legalInfo.js'

/** Copyright, source and legal links. `showHome` adds a link back to the home page. */
export function SiteFooter({ showHome = false }) {
  return (
    <footer className="lp-footer">
      <span>
        © {new Date().getFullYear()} {LEGAL.operator} ·{' '}
        <a href={LEGAL.website} target="_blank" rel="noopener noreferrer">{LEGAL.websiteLabel}</a>
      </span>
      <nav aria-label="Site">
        {showHome && <Link to="/">Home</Link>}
        <a href={LEGAL.repo} target="_blank" rel="noopener noreferrer" title="View the source code on GitHub">
          Source code
        </a>
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
      </nav>
    </footer>
  )
}
