import { Link } from 'react-router-dom'
import SantaMark from '../components/SantaMark'

export default function Home() {
  return (
    <section className="home-hero">
      <SantaMark className="home-santa" />
      <h1 className="brand">
        Secret <span>Santa</span>
      </h1>
      <p className="lede">
        Draw names without spoiling the magic; pass one phone around, or open a live room your friends can join.
      </p>

      <div className="choice-grid two">
        <Link to="/create" className="choice" style={{ textDecoration: 'none' }}>
          <h2>Create a room</h2>
          <p>Set the roster, pick how you’ll deliver names, then host the draw.</p>
        </Link>
        <Link to="/join" className="choice" style={{ textDecoration: 'none' }}>
          <h2>Join a room</h2>
          <p>Enter a room code or open a shared link, pick your name, and wait for the toss.</p>
        </Link>
      </div>
    </section>
  )
}
