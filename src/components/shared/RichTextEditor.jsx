import { useState } from 'react'
import Editor, {
  EditorProvider,
  Toolbar,
  BtnBold,
  BtnItalic,
  BtnUnderline,
  BtnBulletList,
  BtnNumberedList,
  createButton,
} from 'react-simple-wysiwyg'

// The only text colours on offer — mid-tones that stay readable on both the
// light and dark themes. "Clear formatting" returns text to the default colour.
export const TEXT_COLORS = [
  { name: 'Red', value: '#d64545' },
  { name: 'Orange', value: '#e0973b' },
  { name: 'Green', value: '#2f9e63' },
  { name: 'Blue', value: '#3b6fe0' },
  { name: 'Purple', value: '#8e5cd9' },
]

// Two heading sizes. Clicking the active one again turns the line back into
// normal text.
const headingButton = (title, label, tag) =>
  createButton(title, <span style={{ fontWeight: 700, fontSize: '0.8em' }}>{label}</span>, ({ $selection }) => {
    const el = $selection?.nodeType === 1 ? $selection : $selection?.parentElement
    const inThis = Boolean(el?.closest?.(tag))
    document.execCommand('formatBlock', false, inThis ? 'DIV' : tag.toUpperCase())
  })
const BtnHeading1 = headingButton('Large heading', 'H1', 'h1')
const BtnHeading2 = headingButton('Small heading', 'H2', 'h2')

// The library's own clear-formatting only strips inline styles (bold, colour…),
// leaving headings and lists. This clears everything on the selection.
const BtnClearAll = createButton('Clear all formatting', 'T̲ₓ', () => {
  document.execCommand('removeFormat')
  document.execCommand('unlink')
  document.execCommand('formatBlock', false, 'DIV')
  for (const list of ['insertUnorderedList', 'insertOrderedList']) {
    if (document.queryCommandState(list)) document.execCommand(list)
  }
})

// Indent nests a bullet or number under the one above it; outdent brings it back
// out. Buttons rather than the Tab key, which phone keyboards don't have.
const BtnOutdent = createButton('Indent less', '⇤', 'outdent')
const BtnIndent = createButton('Indent more', '⇥', 'indent')

// "No color" applies this stand-in, which the stylesheet shows as normal text.
// Removing the color outright would also strip bold and italic, and wouldn't
// work for text about to be typed.
const DEFAULT_COLOR = '#000001'

// The colours share one toolbar slot (a row of dots doesn't fit on a phone):
// the button swaps the formatting buttons for the colour choices and back.
function ColorPicker({ open, setOpen }) {
  // Keeps the text selection (and the phone keyboard) while a button is pressed.
  const keepSelection = (e) => e.preventDefault()

  if (!open) {
    return (
      <button type="button" className="rsw-btn" title="Text color" aria-label="Text color" onMouseDown={keepSelection} onClick={() => setOpen(true)}>
        <span className="rsw-color-dot rsw-color-dot-all" />
      </button>
    )
  }
  return (
    <>
      {TEXT_COLORS.map(({ name, value }) => (
        <button
          key={name}
          type="button"
          className="rsw-btn"
          title={`${name} text`}
          aria-label={`${name} text`}
          onMouseDown={keepSelection}
          onClick={() => {
            document.execCommand('foreColor', false, value)
            setOpen(false)
          }}
        >
          <span className="rsw-color-dot" style={{ background: value }} />
        </button>
      ))}
      <button
        type="button"
        className="rsw-btn"
        title="No color"
        aria-label="No color"
        onMouseDown={keepSelection}
        onClick={() => {
          document.execCommand('foreColor', false, DEFAULT_COLOR)
          setOpen(false)
        }}
      >
        <span className="rsw-color-dot rsw-color-dot-none" />
      </button>
      <button type="button" className="rsw-btn" title="Close colors" aria-label="Close colors" onMouseDown={keepSelection} onClick={() => setOpen(false)}>
        ×
      </button>
    </>
  )
}

export function RichTextEditor({ value, onChange, className = 'rich-text-editor', placeholder }) {
  const [colorsOpen, setColorsOpen] = useState(false)

  return (
    <EditorProvider>
      <Editor
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        containerProps={{ className }}
      >
        <Toolbar>
          {!colorsOpen && (
            <>
              <BtnBold />
              <BtnItalic />
              <BtnUnderline />
              <BtnHeading1 />
              <BtnHeading2 />
              <BtnBulletList />
              <BtnNumberedList />
              <BtnOutdent />
              <BtnIndent />
            </>
          )}
          <ColorPicker open={colorsOpen} setOpen={setColorsOpen} />
          {!colorsOpen && <BtnClearAll />}
        </Toolbar>
      </Editor>
    </EditorProvider>
  )
}
