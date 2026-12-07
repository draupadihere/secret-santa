import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

const MENU_GAP = 8
const MENU_MAX = 240
const VIEW_PAD = 12

export default function NameSelect({
  id,
  value,
  options,
  onChange,
  placeholder = 'Pick your name',
  emptyHint = 'Type names first',
  required = false,
}) {
  const autoId = useId()
  const selectId = id || autoId
  const listId = `${selectId}-list`
  const rootRef = useRef(null)
  const menuRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [placement, setPlacement] = useState({
    top: 0,
    left: 0,
    width: 0,
    maxHeight: MENU_MAX,
    dropUp: false,
  })

  const hasOptions = options.length > 0
  const selectedLabel = value || (hasOptions ? placeholder : emptyHint)

  function updatePlacement() {
    const trigger = rootRef.current
    if (!trigger) return

    const rect = trigger.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom - VIEW_PAD
    const spaceAbove = rect.top - VIEW_PAD
    const dropUp = spaceBelow < 160 && spaceAbove > spaceBelow
    const available = Math.max(120, dropUp ? spaceAbove : spaceBelow) - MENU_GAP
    const maxHeight = Math.min(MENU_MAX, available)

    setPlacement({
      left: rect.left,
      width: rect.width,
      maxHeight,
      dropUp,
      top: dropUp ? undefined : rect.bottom + MENU_GAP,
      bottom: dropUp ? window.innerHeight - rect.top + MENU_GAP : undefined,
    })
  }

  useLayoutEffect(() => {
    if (!open) return undefined
    updatePlacement()

    function onReposition() {
      updatePlacement()
    }

    window.addEventListener('resize', onReposition)
    window.addEventListener('scroll', onReposition, true)
    return () => {
      window.removeEventListener('resize', onReposition)
      window.removeEventListener('scroll', onReposition, true)
    }
  }, [open, options.length])

  useEffect(() => {
    if (!open) return undefined

    function onPointerDown(e) {
      if (!rootRef.current?.contains(e.target) && !menuRef.current?.contains(e.target)) {
        setOpen(false)
      }
    }

    function onKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault()
        setOpen(false)
      }
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const idx = options.indexOf(value)
    setActiveIndex(idx >= 0 ? idx : 0)
  }, [open, options, value])

  useEffect(() => {
    if (!open || activeIndex < 0) return
    const item = menuRef.current?.querySelector(`[data-index="${activeIndex}"]`)
    item?.scrollIntoView({ block: 'nearest' })
  }, [open, activeIndex])

  function choose(name) {
    onChange(name)
    setOpen(false)
  }

  function toggle() {
    if (!hasOptions) return
    setOpen((v) => !v)
  }

  function onTriggerKeyDown(e) {
    if (!hasOptions) return

    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (!open) {
        setOpen(true)
        return
      }
      if (e.key === 'Enter' || e.key === ' ') {
        const pick = options[activeIndex]
        if (pick) choose(pick)
      } else {
        setActiveIndex((i) => Math.min(options.length - 1, (i < 0 ? -1 : i) + 1))
      }
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) {
        setOpen(true)
        return
      }
      setActiveIndex((i) => Math.max(0, (i < 0 ? 0 : i) - 1))
    }
  }

  const menu =
    open && typeof document !== 'undefined'
      ? createPortal(
          <ul
            id={listId}
            ref={menuRef}
            className={`name-select-menu${placement.dropUp ? ' drop-up' : ''}`}
            role="listbox"
            aria-labelledby={selectId}
            style={{
              position: 'fixed',
              left: placement.left,
              width: placement.width,
              maxHeight: placement.maxHeight,
              top: placement.dropUp ? 'auto' : placement.top,
              bottom: placement.dropUp ? placement.bottom : 'auto',
            }}
          >
            {options.map((n, i) => {
              const selected = n === value
              const active = i === activeIndex
              return (
                <li key={n} role="presentation">
                  <button
                    type="button"
                    role="option"
                    data-index={i}
                    aria-selected={selected}
                    className={`name-select-option${selected ? ' selected' : ''}${active ? ' active' : ''}`}
                    onMouseEnter={() => setActiveIndex(i)}
                    onClick={() => choose(n)}
                  >
                    {n}
                  </button>
                </li>
              )
            })}
          </ul>,
          document.body,
        )
      : null

  return (
    <div className={`name-select${open ? ' open' : ''}`} ref={rootRef}>
      <button
        type="button"
        id={selectId}
        className={`name-select-trigger${!value ? ' placeholder' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-required={required || undefined}
        disabled={!hasOptions}
        onClick={toggle}
        onKeyDown={onTriggerKeyDown}
      >
        <span>{selectedLabel}</span>
        <span className="name-select-chevron" aria-hidden="true" />
      </button>

      {menu}

      {required ? (
        <input type="text" tabIndex={-1} aria-hidden="true" className="name-select-required" value={value} required readOnly />
      ) : null}
    </div>
  )
}
