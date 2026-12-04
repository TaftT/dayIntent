// Optional, cookieless visitor counting (Cloudflare Web Analytics).
//
// Off unless VITE_CF_ANALYTICS_TOKEN is set at build time. It only counts page loads
// (no in-app navigation, no events), uses no cookies or local storage, and is skipped
// for anyone who has Do Not Track or Global Privacy Control turned on. The privacy
// policy text switches with ANALYTICS_ENABLED so it always matches what the build does.

const TOKEN = import.meta.env.VITE_CF_ANALYTICS_TOKEN
export const ANALYTICS_ENABLED = Boolean(TOKEN)

export function startAnalytics() {
  if (!ANALYTICS_ENABLED || typeof document === 'undefined') return
  if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl) return
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') return
  const script = document.createElement('script')
  script.defer = true
  script.src = 'https://static.cloudflareinsights.com/beacon.min.js'
  script.setAttribute('data-cf-beacon', JSON.stringify({ token: TOKEN, spa: false }))
  document.head.appendChild(script)
}
