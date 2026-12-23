import { useEffect, useState } from 'react'
import { firebaseEnabled } from '../../firebase/config.js'
import { useAuthStore } from '../../store/useAuthStore.js'

/**
 * Whether AI planning can be used right now.
 * enabled: cloud sign-in is configured at all (otherwise no AI UI is shown).
 * signedIn / online: what is still needed.
 */
export function useAiAvailability() {
  const signedIn = useAuthStore((s) => Boolean(s.user))
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false))
  useEffect(() => {
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])
  return { enabled: firebaseEnabled, signedIn, online }
}
