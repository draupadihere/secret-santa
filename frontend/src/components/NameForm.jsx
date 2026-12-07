import { useEffect, useMemo, useState } from 'react'
import NameSelect from './NameSelect'

export default function NameForm({
  onSubmit,
  submitLabel = 'Continue',
  extra = null,
  includeHost = false,
  initialNames = null,
}) {
  const starter = initialNames?.length ? [...initialNames] : ['', '', '', '']
  const [size, setSize] = useState(Math.max(2, starter.length))
  const [names, setNames] = useState(starter)
  const [includeMyself, setIncludeMyself] = useState(true)
  const [myName, setMyName] = useState('')
  const [error, setError] = useState('')

  const slots = useMemo(() => Array.from({ length: size }, (_, i) => i), [size])
  const filledNames = useMemo(
    () => names.map((n) => n.trim()).filter(Boolean),
    [names],
  )

  useEffect(() => {
    if (!includeHost || !includeMyself) return
    if (myName && !filledNames.includes(myName)) {
      setMyName(filledNames[0] || '')
    } else if (!myName && filledNames[0]) {
      setMyName(filledNames[0])
    }
  }, [includeHost, includeMyself, filledNames, myName])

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
    const oldTrimmed = (names[index] || '').trim()
    const trimmed = value.trim()
    setNames((prev) => prev.map((n, i) => (i === index ? value : n)))
    if (myName && myName === oldTrimmed && trimmed !== oldTrimmed) {
      setMyName(trimmed)
    }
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

    let hostName = null
    if (includeHost && includeMyself) {
      const pick = myName.trim()
      if (!pick || !cleaned.includes(pick)) {
        setError('Pick which roster name is yours.')
        return
      }
      hostName = pick
    }

    try {
      await onSubmit(cleaned, hostName)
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

      {includeHost ? (
        <div className="stack host-join">
          <label className="check-row">
            <input
              type="checkbox"
              checked={includeMyself}
              onChange={(e) => {
                const on = e.target.checked
                setIncludeMyself(on)
                if (on && !myName && filledNames[0]) setMyName(filledNames[0])
              }}
            />
            <span>Include me in the draw</span>
          </label>
          {includeMyself ? (
            <div>
              <label className="label" htmlFor="host-name">
                Which name is yours?
              </label>
              <NameSelect
                id="host-name"
                value={myName}
                options={filledNames}
                onChange={setMyName}
                required
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {extra}
      {error ? <div className="error">{error}</div> : null}

      <button type="submit" className="btn btn-primary">
        {submitLabel}
      </button>
    </form>
  )
}
