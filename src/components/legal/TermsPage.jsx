import { Link } from 'react-router-dom'
import { LegalPage } from './LegalPage.jsx'
import { LEGAL, orPlaceholder } from './legalInfo.js'

export function TermsPage() {
  return (
    <LegalPage title="Terms of use">
      <p>
        These terms cover your use of DayIntent. By using the app or creating an account you agree to them. If you
        don’t, please don’t use it. Our <Link to="/privacy">privacy policy</Link> explains how data is handled.
      </p>

      <h2>The service</h2>
      <p>
        DayIntent is a day planner that runs in your browser and stores your data on your device. An optional account
        lets you sync items you choose, end-to-end encrypted, between your devices. We may change, add or remove
        features. We may introduce paid features in future and will give notice before anything you use today starts
        costing money.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>Give accurate details and keep your password and recovery key to yourself. You’re responsible for activity under your account.</li>
        <li>
          Your synced data is encrypted with a key derived from your password. <strong>We can’t reset or recover it.</strong>{' '}
          If you lose your password and your recovery key, the encrypted data is permanently unreadable.
        </li>
        <li>You can delete your account at any time from the Profile page.</li>
      </ul>

      <h2>Your content</h2>
      <p>
        Everything you put into DayIntent is yours. You give us only the limited permission needed to store and sync it
        for you. You’re responsible for what you store. Keep your own backups (the Profile page can download one),
        especially if you don’t use an account, because browsers can clear local storage.
      </p>

      <h2>Ownership and the source code</h2>
      <p>
        DayIntent, its name, logo, design and code belong to {LEGAL.operator}. Using the app gives you the right to use
        it as a planner, not to own or copy any part of it. The source code is published so it can be read, but it is
        not open source: you may not copy, modify, host, redistribute, sell or reuse it, or use it to train machine
        learning models, without written permission. The full terms are in the{' '}
        <a href={`${LEGAL.repo}/blob/master/LICENSE`} target="_blank" rel="noreferrer">
          LICENSE
        </a>
        . To ask for permission or report a copy, write to{' '}
        <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>.
      </p>

      <h2>Acceptable use</h2>
      <p>
        Don’t misuse the service: no attempts to break, overload or get around its security, to access other people’s
        accounts or data, to store unlawful content, to copy or scrape the service in order to build a competing one,
        or to use it in a way that harms others or the service.
      </p>

      <h2>AI planning</h2>
      <p>
        The optional AI planner is available to signed-in accounts and uses Google’s Gemini service to suggest new tasks, an
        order for your backlog and a schedule. It sees your task and calendar titles and notes, the text you save for it and, with weather on, the forecast, unless you mark a task “Keep private from
        AI”, so don’t put anything in a task that you don’t want shared with Google for this purpose. Suggestions can be wrong, incomplete or unsuitable. Review them before you tap Apply, and don’t rely on them for
        anything important or time-critical. You are responsible for what you apply. We may limit how many AI requests
        an account can make, and may change or remove the feature. How your data is used for it is described in the
        Privacy Policy.
      </p>

      <h2>Reminders, weather and other information</h2>
      <p>
        Reminders are shown by your browser and only work while the app is open, so don’t rely on them for anything
        critical. Weather comes from third parties (currently the US National Weather Service, for US locations) and may
        be wrong or unavailable. Don’t use it for safety decisions. Google Calendar and other outside links are run by
        their own providers under their own terms.
      </p>

      <h2>Availability and changes</h2>
      <p>
        We aim to keep the service running but don’t promise it will always be available or error-free. Because the app
        is local-first, it keeps working on your device without a connection, but syncing depends on the cloud service.
      </p>

      <h2>Ending your use</h2>
      <p>
        You can stop using DayIntent at any time. We may suspend or end access for someone who breaks these terms or
        misuses the service, and we may discontinue the service with reasonable notice where we can give it.
      </p>

      <h2>Disclaimer</h2>
      <p>
        The service is provided “as is” and “as available”, without warranties of any kind, to the extent the law
        allows. That includes any warranty that it will meet your needs, be uninterrupted, or be free of errors or data
        loss.
      </p>

      <h2>Limit of liability</h2>
      <p>
        To the extent the law allows, we aren’t liable for indirect or consequential losses, lost data, lost profits or
        missed events arising from using the service, and our total liability for any claim is limited to the amount you
        paid us in the 12 months before it (which is zero for a free account). Nothing here limits liability that can’t
        legally be limited, or your statutory rights as a consumer.
      </p>

      <h2>Changes to these terms</h2>
      <p>
        We may update these terms. We’ll change the date above and, for significant changes, tell you in the app.
        Continuing to use DayIntent after a change means you accept it.
      </p>

      <h2>Governing law and contact</h2>
      <p>
        These terms are governed by the laws of {orPlaceholder(LEGAL.governingLaw, 'governing jurisdiction')}, without
        regard to conflict-of-law rules. DayIntent is a product of {orPlaceholder(LEGAL.operator, 'operator name')} (<a href={LEGAL.website} target="_blank" rel="noopener noreferrer">{LEGAL.websiteLabel}</a>). Contact:{' '}
        {orPlaceholder(LEGAL.contactEmail, 'contact email')}.
      </p>
    </LegalPage>
  )
}
