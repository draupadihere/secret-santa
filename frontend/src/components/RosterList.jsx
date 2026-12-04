const LABELS = {
  waiting: 'Waiting',
  joined: 'Joined',
  left: 'Left',
}

export default function RosterList({ roster = [] }) {
  return (
    <ul className="roster">
      {roster.map((seat) => (
        <li key={seat.name}>
          <span>{seat.name}</span>
          <span className={`badge ${seat.status}`}>{LABELS[seat.status] || seat.status}</span>
        </li>
      ))}
    </ul>
  )
}
