import { useEffect, useState } from 'react'

export default function RevealCard({ santaName, onReveal, autoHideMs = 1000 }) {
  const [flipped, setFlipped] = useState(false)
  const [loading, setLoading] = useState(false)
  const [resolved, setResolved] = useState(santaName || '')

  useEffect(() => {
    setResolved(santaName || '')
  }, [santaName])

  useEffect(() => {
    if (!flipped || !resolved) return undefined
    const timer = setTimeout(() => setFlipped(false), autoHideMs)
    return () => clearTimeout(timer)
  }, [flipped, resolved, autoHideMs])

  async function handleClick() {
    if (flipped || loading) return
    if (!resolved && onReveal) {
      setLoading(true)
      try {
        const name = await onReveal()
        setResolved(name)
        setFlipped(true)
      } finally {
        setLoading(false)
      }
      return
    }
    setFlipped(true)
  }

  return (
    <div className="reveal-stage">
      <button
        type="button"
        className={`reveal-card${flipped ? ' flipped' : ''}`}
        onClick={handleClick}
        aria-label={flipped ? 'Secret Santa revealed' : 'Tap to unwrap your Secret Santa'}
      >
        <div className="reveal-face front">
          <strong>{loading ? 'Unwrapping…' : 'Tap to unwrap your Secret Santa'}</strong>
        </div>
        <div className="reveal-face back">
          <div>
            <div className="muted">You’re gifting</div>
            <p className="santa-name">{resolved || '…'}</p>
          </div>
        </div>
      </button>
    </div>
  )
}
