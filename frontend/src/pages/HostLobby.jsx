import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import RevealCard from '../components/RevealCard'
import RosterList from '../components/RosterList'
import TossButton from '../components/TossButton'
import useRoomLive from '../hooks/useRoomLive'
import { drawRoom, reshuffleRoom, revealSanta } from '../api'
import { loadHostSession } from '../session'

export default function HostLobby() {
  const { code } = useParams()
  const [room, setRoom] = useState(null)
  const [error, setError] = useState('')
  const [tossing, setTossing] = useState(false)
  const [copied, setCopied] = useState(false)

  const hostSession = useMemo(() => loadHostSession(code), [code])
  const hostToken = hostSession?.hostToken || ''
  const memberSession = hostSession?.memberToken
    ? { memberToken: hostSession.memberToken, name: hostSession.memberName, code }
    : null

  const joinUrl = useMemo(() => {
    const path = `${import.meta.env.BASE_URL}join/${code}`.replace(/\/{2,}/g, '/')
    return new URL(path, window.location.origin).toString()
  }, [code])

  const sockets = useMemo(() => {
    const list = []
    if (hostToken) list.push({ role: 'host', token: hostToken })
    if (memberSession?.memberToken) {
      list.push({ role: 'guest', token: memberSession.memberToken })
    }
    return list
  }, [hostToken, memberSession])

  useRoomLive({
    code,
    sockets,
    enabled: Boolean(hostToken),
    onRoom: setRoom,
    onDrawStarted: () => setTossing(true),
    onDrawEnded: () => setTimeout(() => setTossing(false), 400),
    onError: setError,
  })

  async function handleDraw() {
    setError('')
    setTossing(true)
    try {
      await new Promise((r) => setTimeout(r, 1100))
      const data = await drawRoom(code, hostToken)
      setRoom(data.room)
    } catch (err) {
      setError(err.message || 'Could not draw')
    } finally {
      setTossing(false)
    }
  }

  async function handleReshuffle() {
    setError('')
    setTossing(true)
    try {
      await new Promise((r) => setTimeout(r, 900))
      const data = await reshuffleRoom(code, hostToken)
      setRoom(data.room)
    } catch (err) {
      setError(err.message || 'Could not reshuffle')
    } finally {
      setTossing(false)
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(joinUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setError('Could not copy — share the code instead.')
    }
  }

  if (!hostToken) {
    return (
      <section className="stack">
        <div className="error">Host key missing on this device. Create the room again from this browser.</div>
        <Link to="/create" className="btn btn-primary">
          Create a room
        </Link>
      </section>
    )
  }

  const ready = Boolean(room?.drawReady)
  const drawn = room?.status === 'drawn'
  const pct = room ? Math.round((room.joinedCount / room.partySize) * 100) : 0
  const inDraw = Boolean(memberSession?.memberToken)

  return (
    <section className="stack">
      <Link
        to="/create"
        state={{ mode: 'online', names: room?.roster?.map((s) => s.name) || undefined }}
        className="btn btn-ghost"
        style={{ alignSelf: 'start' }}
      >
        ← Back
      </Link>

      <h1 className="brand" style={{ fontSize: 'clamp(2.2rem, 7vw, 3.2rem)' }}>
        Host <span>lobby</span>
      </h1>

      <div className="panel share-box">
        <p className="muted" style={{ margin: 0 }}>
          Share this code or QR so friends can join
        </p>
        <p className="code-xl">{code}</p>
        <div className="qr-wrap">
          <QRCodeSVG value={joinUrl} size={168} bgColor="#f7f3ea" fgColor="#07160f" />
        </div>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button type="button" className="btn btn-gold" onClick={copyLink}>
            {copied ? 'Copied!' : 'Copy join link'}
          </button>
        </div>
      </div>

      <div className="panel stack">
        <h2>Who’s here</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          {room
            ? `${room.joinedCount} of ${room.partySize} elves have checked in.`
            : 'Loading roster…'}
          {inDraw ? ` You’re in as ${memberSession.name}.` : ''}
        </p>
        <div className="progress" aria-hidden="true">
          <span style={{ width: `${pct}%` }} />
        </div>
        {room ? <RosterList roster={room.roster} /> : null}
      </div>

      <div className="panel">
        {drawn ? (
          <div className="stack" style={{ textAlign: 'center' }}>
            <h2>Draw complete</h2>
            <p className="muted">
              {inDraw
                ? 'Unwrap your Secret Santa below. Friends can unwrap on their own phones. Reshuffle only if you need a fresh draw.'
                : 'Friends can unwrap their Secret Santa on their own phones. Reshuffle only if you need a fresh draw.'}
            </p>
            {inDraw ? (
              <RevealCard
                onReveal={async () => {
                  const data = await revealSanta(code, memberSession.memberToken)
                  return data.santaFor
                }}
              />
            ) : null}
            <TossButton
              ready
              tossing={tossing}
              disabled={tossing || room.joinedCount !== room.partySize}
              onClick={handleReshuffle}
              readyLabel="Reshuffle"
            />
          </div>
        ) : (
          <>
            <p className="muted" style={{ textAlign: 'center' }}>
              {ready
                ? 'Everyone’s here. Ready when you are, host.'
                : 'The stockings aren’t stuffed yet — waiting for everyone to join.'}
            </p>
            <TossButton ready={ready} tossing={tossing} disabled={!ready || tossing} onClick={handleDraw} />
          </>
        )}
        {error ? <div className="error">{error}</div> : null}
      </div>
    </section>
  )
}
