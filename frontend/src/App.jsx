import { Navigate, Route, Routes } from 'react-router-dom'
import Snow from './components/Snow'
import Home from './pages/Home'
import CreateRoom from './pages/CreateRoom'
import JoinRoom from './pages/JoinRoom'
import HostLobby from './pages/HostLobby'
import GuestLobby from './pages/GuestLobby'
import PassPhone from './pages/PassPhone'

export default function App() {
  return (
    <div className="app-shell">
      <div className="festive-glow" aria-hidden="true" />
      <Snow />
      <main className="app-content">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/create" element={<CreateRoom />} />
          <Route path="/pass-phone" element={<PassPhone />} />
          <Route path="/join" element={<JoinRoom />} />
          <Route path="/join/:code" element={<JoinRoom />} />
          <Route path="/host/:code" element={<HostLobby />} />
          <Route path="/lobby/:code" element={<GuestLobby />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}
