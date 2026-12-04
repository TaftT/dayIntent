import { Link } from 'react-router-dom'
import { TopBar } from '../layout/TopBar.jsx'
import { LEGAL } from './legalInfo.js'

/** Shared frame for the privacy policy and terms. */
export function LegalPage({ title, children }) {
  return (
    <div className="stats-page">
      <TopBar />
      <div className="stats-page-content legal-page">
        <article className="legal">
          <h1>{title}</h1>
          <p className="legal-updated">Last updated {LEGAL.updated}</p>
          {children}
          <p className="legal-nav">
            <Link to="/privacy">Privacy policy</Link> · <Link to="/terms">Terms of use</Link> · <Link to="/">Home</Link>
          </p>
        </article>
      </div>
    </div>
  )
}
