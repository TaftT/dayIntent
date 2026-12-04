import { useEffect, useRef, useState } from 'react'

// A trigger button that opens a small popover. `children` is a function that
// receives `close`, so items can dismiss the menu when picked. Closes on
// outside click or Escape.
export function TopBarMenu({ trigger, label, triggerClassName = 'icon-button', title, children }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="topbar-menu" ref={ref}>
      <button
        type="button"
        className={triggerClassName}
        aria-label={label}
        title={title ?? label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {trigger}
      </button>
      {open && (
        <div className="topbar-menu-list" role="menu">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}
