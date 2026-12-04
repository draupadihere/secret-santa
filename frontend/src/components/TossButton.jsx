export default function TossButton({ ready, tossing, disabled, onClick, readyLabel = 'Toss the sack' }) {
  const className = [
    'toss-btn',
    ready ? 'ready' : '',
    tossing ? 'tossing' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="toss-wrap">
      <button
        type="button"
        className={className}
        disabled={disabled || tossing}
        onClick={onClick}
        aria-label={readyLabel}
      >
        <span className="sack">
          {tossing ? 'Shaking…' : 'Santa’s'}
          <br />
          {tossing ? 'Names flying' : 'Sack'}
        </span>
        <span className="hint">{ready ? readyLabel : 'Waiting…'}</span>
      </button>
    </div>
  )
}
