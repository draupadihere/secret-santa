import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import NameForm from '../components/NameForm'
import { createRoom, joinRoom } from '../api'
import { saveHostSession, saveMemberSession } from '../session'

export default function CreateRoom() {
  const navigate = useNavigate()
  const location = useLocation()
  const restored = location.state || {}
  const [mode, setMode] = useState(restored.mode || null)
  const [draftNames] = useState(restored.names || null)

  async function handleOnline(names, hostName) {
    const data = await createRoom(names)
    const hostSession = { hostToken: data.hostToken, code: data.code }

    if (hostName) {
      const joined = await joinRoom(data.code, hostName)
      hostSession.memberToken = joined.memberToken
      hostSession.memberName = joined.name
      // Also seed guest session so host can open /lobby on this device if needed.
      saveMemberSession(data.code, { memberToken: joined.memberToken, name: joined.name })
    }

    saveHostSession(data.code, hostSession)
    navigate(`/host/${data.code}`)
  }

  function handlePhone(names) {
    navigate('/pass-phone', { state: { names } })
  }

  return (
    <section className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <Link to="/" className="btn btn-ghost">
          ← Home
        </Link>
      </div>

      <h1 className="brand" style={{ fontSize: 'clamp(2.2rem, 7vw, 3.2rem)' }}>
        Create a <span>room</span>
      </h1>

      {!mode ? (
        <>
          <p className="lede">How should friends receive their Secret Santa?</p>
          <div className="choice-grid two">
            <button type="button" className="choice" onClick={() => setMode('phone')}>
              <h2>Pass the phone</h2>
              <p>One device. Draw once, then pass the phone so each person peeks privately.</p>
            </button>
            <button type="button" className="choice" onClick={() => setMode('online')}>
              <h2>Online room</h2>
              <p>Create a lobby with a room code and QR. Friends join on their own phones.</p>
            </button>
          </div>
        </>
      ) : (
        <div className="panel stack">
          <button type="button" className="btn btn-ghost" onClick={() => setMode(null)} style={{ alignSelf: 'start' }}>
            ← Change delivery
          </button>
          <h2>{mode === 'phone' ? 'Pass the phone' : 'Online room'}</h2>
          <p className="step-note">
            {mode === 'phone'
              ? 'Add unique names, then toss Santa’s sack on this device.'
              : 'Add unique names for the roster. Include yourself to join the draw automatically — friends pick their name when they join.'}
          </p>
          <NameForm
            key={`${mode}-${draftNames?.join('|') || 'new'}`}
            initialNames={draftNames}
            submitLabel={mode === 'phone' ? 'Continue to toss' : 'Create room'}
            onSubmit={mode === 'phone' ? handlePhone : handleOnline}
            includeHost={mode === 'online'}
          />
        </div>
      )}
    </section>
  )
}
