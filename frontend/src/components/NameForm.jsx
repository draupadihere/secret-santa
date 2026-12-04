import { useMemo, useState } from 'react'

export default function NameForm({ onSubmit, submitLabel = 'Continue', extra = null }) {
  const [size, setSize] = useState(4)
  const [names, setNames] = useState(['', '', '', ''])
  const [error, setError] = useState('')

  const slots = useMemo(() => Array.from({ length: size }, (_, i) => i), [size])

  function updateSize(next) {
    const n = Math.max(2, Math.min(30, Number(next) || 2))
    setSize(n)
    setNames((prev) => {
      const copy = prev.slice(0, n)
      while (copy.length < n) copy.push('')
      return copy
    })
  }

  function updateName(index, value) {
    setNames((prev) => prev.map((n, i) => (i === index ? value : n)))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    const cleaned = names.map((n) => n.trim())
    if (cleaned.some((n) => !n)) {
      setError('Every friend needs a name.')
      return
    }
    const keys = cleaned.map((n) => n.casefold?.() || n.toLowerCase())
    if (new Set(keys).size !== keys.length) {
      setError('Names must be unique.')
      return
    }
    try {
      await onSubmit(cleaned)
    } catch (err) {
      setError(err.message || 'Something went wrong')
    }
  }

  return (
    <form className="stack" onSubmit={handleSubmit}>
      <div>
        <label className="label" htmlFor="party-size">
          How many friends?
        </label>
        <input
          id="party-size"
          className="field"
          type="number"
          min={2}
          max={30}
          value={size}
          onChange={(e) => updateSize(e.target.value)}
        />
      </div>

      <div className="stack">
        <span className="label">Friend names</span>
        {slots.map((i) => (
          <input
            key={i}
            className="field"
            placeholder={`Friend ${i + 1}`}
            value={names[i] || ''}
            onChange={(e) => updateName(i, e.target.value)}
            autoComplete="off"
          />
        ))}
      </div>

      {extra}
      {error ? <div className="error">{error}</div> : null}

      <button type="submit" className="btn btn-primary">
        {submitLabel}
      </button>
    </form>
  )
}
