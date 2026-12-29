import { LegalPage } from './LegalPage.jsx'
import { LEGAL, orPlaceholder } from './legalInfo.js'
import { ANALYTICS_ENABLED } from '../../utils/analytics.js'

export function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <p>
        DayIntent is a day planner that keeps your data on your own device first. Signing in and syncing are optional.
        This policy explains exactly what is stored where, who can see it, and what you can do about it.
      </p>

      <h2>The short version</h2>
      <ul>
        <li>Without an account, your data never leaves your device. We don’t receive it.</li>
        <li>
          If you sync, the content of what you sync (titles, notes, journal text and so on) is encrypted on your device
          before it is uploaded. We can’t read it.
        </li>
        <li>
          Some technical details about synced data are <strong>not</strong> encrypted (listed below).
        </li>
        <li>Data on your device itself is stored as-is, not encrypted by the app.</li>
        <li>
          The optional AI planner is the one exception to “we can’t read it”: when you use it, the task details it needs
          are sent, unencrypted, to Google’s Gemini service for that request. That includes your task notes (see “Services
          we use”). You can keep any task out of it with “Keep private from AI”.
        </li>
        <li>
          {ANALYTICS_ENABLED
            ? 'No ads and no tracking of what you do in the app. We only count visits to the site, without cookies. We never sell your data.'
            : 'No ads, no tracking, no analytics, and we never sell your data.'}
        </li>
      </ul>

      <h2>Who is responsible</h2>
      <p>
        DayIntent is a product of {orPlaceholder(LEGAL.operator, 'operator name')} (<a href={LEGAL.website} target="_blank" rel="noopener noreferrer">{LEGAL.websiteLabel}</a>). Questions or requests about your data:{' '}
        {orPlaceholder(LEGAL.contactEmail, 'contact email')}.
      </p>

      <h2>What stays on your device</h2>
      <p>
        Your items, schedule, journal, categories, groups, weather history and settings are saved in your browser’s
        storage (IndexedDB and localStorage) on the device you use. If you never create an account, this is the only
        copy and it is never sent to us. The app does not encrypt this local copy, so your device’s lock screen and disk
        encryption are what protect it. Clearing your browser data, or using <em>Clear this device</em> on the Profile
        page, removes it. Without a backup or a cloud copy it can’t be recovered.
      </p>

      <h2>If you create an account</h2>
      <h3>What we store about your account</h3>
      <p>
        Your email address and a password credential are handled by Firebase Authentication (a Google service). We also
        see account metadata such as when the account was created and last used. Your password is sent to Firebase to
        sign you in, as with any sign-in form. We don’t see or store it ourselves.
      </p>

      <h3>What is encrypted</h3>
      <p>
        Items you choose to sync, their scheduled occurrences, your journal entries (including mood tallies, screen
        time and sleep details), categories and groups are encrypted on your device with a key derived from your
        password. Only the encrypted result is uploaded. The key itself is never sent to us. You choose per item whether
        it syncs. Categories and journal entries sync whenever you’re signed in.
      </p>

      <h3>What is not encrypted</h3>
      <p>The cloud copy also contains technical details that we and our hosting provider can see:</p>
      <ul>
        <li>Random record IDs, and the time each record was last changed.</li>
        <li>Which item each scheduled occurrence belongs to (an ID, not its title).</li>
        <li>The date of each journal entry, and how many records you have of each kind.</li>
        <li>Markers (an ID and a time) for items and occurrences you deleted, so deletions sync between devices.</li>
        <li>
          The values needed to unlock your data: a random salt, an encrypted check value, and your encryption key
          wrapped (encrypted) by your recovery key and/or password.
        </li>
        <li>
          If you turn on weather history sync: the date and approximate location (rounded to about 1 km) in each weather
          record’s ID.
        </li>
      </ul>

      <h3>Forgetting your password</h3>
      <p>
        Because we can’t read your data, we can’t recover it for you. A password reset email lets you sign in again but
        does not by itself unlock existing synced data. Create a recovery key on the Profile page and keep it safe. It
        is shown once and never stored by us. If you lose both your password and your recovery key, the synced data
        can’t be recovered by anyone.
      </p>

      <h2>Services we use</h2>
      <ul>
        <li>
          <strong>Google Firebase</strong> (Authentication, Realtime Database, Hosting) stores account details and the
          encrypted data above, and serves the app. Google receives standard connection information such as your IP
          address when you load the app or sync. Our database is in the United States. See Google’s privacy policy for
          how it handles that information.
        </li>
        <li>
          <strong>AI planner (optional, signed-in accounts only, only when you send a request).</strong> When you type a
          request, or use a button that fills one in, the app sends what that request needs to our server, which passes it
          to Google’s Gemini API and returns Gemini’s suggestions. What is sent: the text you type; for the tasks in your
          backlog, their titles, <strong>notes</strong> (as plain text, up to 500 characters each), category and group
          names, lengths, due dates, progress, how long a task has waited and its place in your backlog; the title, notes, category,
          date, time and length of the items on your calendar during the time window you choose (so the AI can re-time
          them); and the short “what the AI should know” text you can save, which is also stored, encrypted, in your
          account so it follows you between devices; and, if you have weather turned on, the forecast for those days (temperatures, chance of
          rain or snow and conditions, never your location). If you use “Summarize my day”, the calendar items of that day are
          sent with their status, progress and notes. Busy times of tasks marked “Keep private from AI” are sent without any
          title. Not sent: checklists, journal entries,
          your email or other account details. A task marked “Keep private from AI” is never sent, notes included, and the AI
          cannot move it; if it is on your calendar, only its start and end time is. This data is not encrypted end-to-end for this purpose: it
          is readable by our server while the request runs and by Google, under Google’s terms for the Gemini API, which
          can differ between its free and paid services. We do not store the request or the answer; we keep only a count
          of how many AI requests your account has made each day, to apply a daily limit. The AI can suggest new tasks, a
          new order, times, and moves for calendar items, but only suggests: nothing changes until you tap Apply, and you can undo it.
        </li>
        <li>
          <strong>Weather (optional, off by default).</strong> If you turn it on, your location, rounded to about 1 km,
          is sent to the US National Weather Service to get forecasts. If you search for a place by name, the text you
          type is sent to Open-Meteo’s geocoding service. “Use my location” asks your browser for permission and uses it
          only for this.
        </li>
        <li>
          <strong>Google Calendar (only if you click it).</strong> “Add to Google Calendar” opens a Google Calendar link
          containing that event’s details, which then go to Google.
        </li>
        <li>
          <strong>Notifications.</strong> Reminders are created on your device by your browser. They are not sent through
          our servers, and only work while the app is open in a browser tab.
        </li>
      </ul>
      {ANALYTICS_ENABLED ? (
        <>
          <p>
            <strong>Visit counts.</strong> To learn how many people visit, we use Cloudflare Web Analytics. It counts page
            loads of the site and works without cookies or local storage. It doesn’t see what’s in your planner, and it
            doesn’t run if your browser sends Do Not Track or Global Privacy Control. Cloudflare processes your IP address
            and basic browser details to produce those aggregate counts; see Cloudflare’s privacy policy.
          </p>
          <p>We don’t use advertising or tracking cookies. The app uses local storage only to remember your settings and keep you signed in.</p>
        </>
      ) : (
        <p>We don’t use advertising, analytics or tracking cookies. The app uses local storage only to remember your settings and keep you signed in.</p>
      )}

      <h2>How long we keep data</h2>
      <p>
        Cloud data stays until you delete it. Deleting an item removes its cloud copy. <em>Delete account</em> on the
        Profile page removes your account and everything stored for it in the cloud straight away; your data on the
        device you do it from is kept. Google may keep routine backups and logs for a limited time under its own
        policies. Other devices keep their local copies until you sign out of them or clear them.
      </p>

      <h2>Your choices and rights</h2>
      <p>
        You can download a full backup, correct or delete your data inside the app, delete your account, and use the app
        without one. Depending on where you live (for example under the GDPR or the CCPA), you may also have the right to
        access, correct, delete or move your data, to object to or limit processing, and to complain to your data
        protection authority. Because we can’t read encrypted content, the in-app tools are the fastest way to do
        these. For anything else, contact {orPlaceholder(LEGAL.contactEmail, 'contact email')}. We don’t sell personal
        information or share it for advertising.
      </p>

      <h2>Security</h2>
      <p>
        Synced content is encrypted on your device with AES-256 and a key derived from your password, and traffic to the
        cloud uses HTTPS. No system is perfectly secure, and the protection on your own device is up to you: keep it
        locked and updated, and use a strong, unique password.
      </p>

      <h2>Children</h2>
      <p>DayIntent isn’t directed at children under 13 (or under 16 where local law sets that age), and we don’t knowingly collect their data.</p>

      <h2>Changes</h2>
      <p>If this policy changes in a meaningful way we’ll update the date above and, where it matters, tell you in the app.</p>
    </LegalPage>
  )
}
