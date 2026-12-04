import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import NameForm from '../components/NameForm'
import { createRoom } from '../api'

export default function CreateRoom() {
  const navigate = useNavigate()
  const [mode, setMode] = useState(null)

  async function handleOnline(names) {
    const data = await createRoom(names)
    localStorage.setItem(
      `santa-host-${data.code}`,
      JSON.stringify({ hostToken: data.hostToken, code: data.code }),
    )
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
              <p>Free anonymous lobby with a room code and QR — friends join on their own phones.</p>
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
              : 'Add unique names for the roster. Friends will pick their name when they join.'}
          </p>
          <NameForm
            submitLabel={mode === 'phone' ? 'Continue to toss' : 'Create room'}
            onSubmit={mode === 'phone' ? handlePhone : handleOnline}
          />
        </div>
      )}
    </section>
  )
}
