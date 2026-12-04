import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { getRoom, joinRoom } from '../api'

export default function JoinRoom() {
  const { code: routeCode } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()

  const initialCode = (routeCode || params.get('code') || '').toUpperCase()
  const [code, setCode] = useState(initialCode)
  const [room, setRoom] = useState(null)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const selectableNames = useMemo(() => {
    const roster = room?.roster || []
    const open = roster.filter((s) => s.status !== 'joined').map((s) => s.name)
    return open.length ? open : roster.map((s) => s.name)
  }, [room])

  useEffect(() => {
    if (!initialCode) return
    let cancelled = false
    ;(async () => {
      try {
        const data = await getRoom(initialCode)
        if (!cancelled) setRoom(data)
      } catch (err) {
        if (!cancelled) setError(err.message || 'Room not found')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [initialCode])

  async function lookup(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = await getRoom(code.trim().toUpperCase())
      setRoom(data)
      setCode(data.code)
    } catch (err) {
      setRoom(null)
      setError(err.message || 'Room not found')
    } finally {
      setLoading(false)
    }
  }

  async function handleJoin(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const saved = localStorage.getItem(`santa-member-${code}`)
      const prior = saved ? JSON.parse(saved) : null
      const data = await joinRoom(code, name, prior?.memberToken)
      localStorage.setItem(
        `santa-member-${data.room.code}`,
        JSON.stringify({ memberToken: data.memberToken, name: data.name, code: data.room.code }),
      )
      navigate(`/lobby/${data.room.code}`)
    } catch (err) {
      setError(err.message || 'Could not join')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="stack">
      <Link to="/" className="btn btn-ghost" style={{ alignSelf: 'start' }}>
        ← Home
      </Link>

      <h1 className="brand" style={{ fontSize: 'clamp(2.2rem, 7vw, 3.2rem)' }}>
        Join a <span>room</span>
      </h1>

      {!room ? (
        <form className="panel stack" onSubmit={lookup}>
          <p className="step-note">Enter the room code from your host, or open their QR / link.</p>
          <div>
            <label className="label" htmlFor="room-code">
              Room code
            </label>
            <input
              id="room-code"
              className="field"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. K7MQ2P"
              autoComplete="off"
              required
            />
          </div>
          {error ? <div className="error">{error}</div> : null}
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Looking…' : 'Find room'}
          </button>
        </form>
      ) : (
        <form className="panel stack" onSubmit={handleJoin}>
          <p className="muted">
            Room <strong>{room.code}</strong> · {room.joinedCount}/{room.partySize} checked in
          </p>
          {room.status === 'drawn' ? (
            <div className="error">This room’s draw already happened. Ask the host if you need a reshuffle.</div>
          ) : (
            <>
              <div>
                <label className="label" htmlFor="your-name">
                  Who are you?
                </label>
                <select
                  id="your-name"
                  className="field"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                >
                  <option value="" disabled>
                    Pick your name
                  </option>
                  {selectableNames.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
              {error ? <div className="error">{error}</div> : null}
              <div className="row">
                <button type="submit" className="btn btn-primary" disabled={loading || !name}>
                  Join room
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setRoom(null)}>
                  Different code
                </button>
              </div>
            </>
          )}
        </form>
      )}
    </section>
  )
}
