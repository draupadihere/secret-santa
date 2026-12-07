import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import RevealCard from '../components/RevealCard'
import TossButton from '../components/TossButton'
import { localDraw } from '../api'

export default function PassPhone() {
  const location = useLocation()
  const navigate = useNavigate()
  const names = location.state?.names

  const [assignments, setAssignments] = useState(null)
  const [tossing, setTossing] = useState(false)
  const [index, setIndex] = useState(0)
  const [error, setError] = useState('')
  const [handoff, setHandoff] = useState(true)

  const order = useMemo(() => names || [], [names])

  if (!names?.length) {
    return (
      <section className="stack">
        <p className="error">No roster found. Start from Create a room.</p>
        <Link to="/create" className="btn btn-primary">
          Create a room
        </Link>
      </section>
    )
  }

  async function handleToss() {
    setError('')
    setTossing(true)
    try {
      await new Promise((r) => setTimeout(r, 1200))
      const data = await localDraw(names)
      setAssignments(data.assignments)
      setIndex(0)
      setHandoff(true)
    } catch (err) {
      setError(err.message || 'Draw failed')
    } finally {
      setTossing(false)
    }
  }

  const current = order[index]
  const santaFor = assignments?.[current]
  const done = assignments && index >= order.length

  return (
    <section className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => navigate('/create', { state: { mode: 'phone', names } })}
        >
          ← Back
        </button>
      </div>

      <h1 className="brand" style={{ fontSize: 'clamp(2.2rem, 7vw, 3.2rem)' }}>
        Pass the <span>phone</span>
      </h1>

      {!assignments ? (
        <div className="panel">
          <p className="muted">
            Roster locked: {names.join(', ')}. When you’re ready, toss the sack — then hand the phone to each friend
            in turn.
          </p>
          {error ? <div className="error">{error}</div> : null}
          <TossButton ready tossing={tossing} disabled={tossing} onClick={handleToss} readyLabel="Toss now" />
        </div>
      ) : done ? (
        <div className="panel stack" style={{ textAlign: 'center' }}>
          <h2>Everyone has peeked</h2>
          <p className="muted">The assignments stay on this device only. Toss again for a fresh draw if you need to.</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button
              type="button"
              className="btn btn-gold"
              onClick={() => {
                setAssignments(null)
                setIndex(0)
              }}
            >
              Toss again
            </button>
            <Link to="/" className="btn btn-ghost">
              Home
            </Link>
          </div>
        </div>
      ) : handoff ? (
        <div className="panel pass-queue stack">
          <h2>Hand the phone to</h2>
          <p className="code-xl" style={{ letterSpacing: '0.04em' }}>
            {current}
          </p>
          <p className="muted">
            Make sure only {current} can see the screen, then unwrap.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => setHandoff(false)}>
            I’m {current}. Continue!
          </button>
        </div>
      ) : (
        <div className="panel stack">
          <p className="muted" style={{ textAlign: 'center' }}>
            {current}, tap to unwrap. The card will hide again after a second.
          </p>
          <RevealCard santaName={santaFor} />
          <button
            type="button"
            className="btn btn-gold"
            onClick={() => {
              setIndex((i) => i + 1)
              setHandoff(true)
            }}
          >
            Hide & pass to next
          </button>
        </div>
      )}
    </section>
  )
}
