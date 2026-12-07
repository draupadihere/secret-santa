import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import RevealCard from '../components/RevealCard'
import useRoomLive from '../hooks/useRoomLive'
import { revealSanta } from '../api'
import { loadMemberSession } from '../session'

export default function GuestLobby() {
  const { code } = useParams()
  const [room, setRoom] = useState(null)
  const [error, setError] = useState('')
  const [tossing, setTossing] = useState(false)

  const session = useMemo(() => loadMemberSession(code), [code])

  const sockets = useMemo(
    () => (session?.memberToken ? [{ role: 'guest', token: session.memberToken }] : []),
    [session],
  )

  useRoomLive({
    code,
    sockets,
    enabled: Boolean(session?.memberToken),
    onRoom: setRoom,
    onDrawStarted: () => setTossing(true),
    onDrawEnded: () => setTimeout(() => setTossing(false), 500),
    onError: setError,
  })

  if (!session?.memberToken) {
    return (
      <section className="stack">
        <div className="error">Join session missing. Enter the room again and pick your name.</div>
        <Link to={`/join/${code}`} className="btn btn-primary">
          Join room
        </Link>
      </section>
    )
  }

  const drawn = room?.status === 'drawn'
  const pct = room ? Math.round((room.joinedCount / room.partySize) * 100) : 0

  return (
    <section className="stack">
      <Link to="/" className="btn btn-ghost" style={{ alignSelf: 'start' }}>
        ← Home
      </Link>

      <h1 className="brand" style={{ fontSize: 'clamp(2.2rem, 7vw, 3.2rem)' }}>
        Hey, <span>{session.name}</span>
      </h1>

      <div className="panel stack">
        {!drawn ? (
          <>
            <h2>{tossing ? 'Santa’s sack is shaking…' : 'Waiting for the host to draw'}</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              {room
                ? `${room.joinedCount} of ${room.partySize} elves have checked in. Hang tight.`
                : 'Connecting to the lobby…'}
            </p>
            <div className="progress" aria-hidden="true">
              <span style={{ width: `${pct}%` }} />
            </div>
          </>
        ) : (
          <>
            <h2>Your Secret Santa is ready</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Tap to unwrap. After a second the card hides again — tap anytime to peek.
            </p>
            <RevealCard
              onReveal={async () => {
                const data = await revealSanta(code, session.memberToken)
                return data.santaFor
              }}
            />
          </>
        )}
        {error ? <div className="error">{error}</div> : null}
      </div>
    </section>
  )
}
