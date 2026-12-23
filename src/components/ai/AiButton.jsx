import { useAppStore } from '../../store/useAppStore.js'
import { useAiAvailability } from './useAiAvailability.js'

/** The "AI" entry point. Not shown at all when cloud sign-in is not configured. */
export function AiButton({ date = null, className = '', label = '✨ AI' }) {
  const openModal = useAppStore((s) => s.openModal)
  const { enabled, signedIn, online } = useAiAvailability()
  if (!enabled) return null
  const reason = !signedIn ? 'Sign in to use AI planning' : !online ? 'AI planning needs a connection' : 'Plan and tidy with AI'
  return (
    <button
      type="button"
      className={`ai-button ${className}`}
      title={reason}
      onClick={() => openModal('aiPlan', { date })}
    >
      {label}
    </button>
  )
}
