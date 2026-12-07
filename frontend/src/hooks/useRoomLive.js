import { useEffect, useRef } from 'react'
import { getRoom, roomSocketUrl } from '../api'

/**
 * Keep a live room subscription in sync: WS updates + reconnect + HTTP resync on drop.
 * Pass multiple sockets via `sockets` (e.g. host + guest when host is also drawing).
 */
export default function useRoomLive({
  code,
  sockets = [],
  enabled = true,
  onRoom,
  onDrawStarted,
  onDrawEnded,
  onError,
}) {
  const onRoomRef = useRef(onRoom)
  const onDrawStartedRef = useRef(onDrawStarted)
  const onDrawEndedRef = useRef(onDrawEnded)
  const onErrorRef = useRef(onError)
  onRoomRef.current = onRoom
  onDrawStartedRef.current = onDrawStarted
  onDrawEndedRef.current = onDrawEnded
  onErrorRef.current = onError

  const socketKey = sockets.map((s) => `${s.role}:${s.token || ''}`).join('|')

  useEffect(() => {
    if (!enabled || !code || !sockets.length || sockets.some((s) => !s.token)) return undefined

    let cancelled = false
    const handles = []

    async function resync() {
      try {
        const data = await getRoom(code)
        if (!cancelled) onRoomRef.current?.(data)
      } catch (err) {
        if (!cancelled) onErrorRef.current?.(err.message || 'Room not found')
      }
    }

    function connectOne({ role, token }) {
      let ws
      let retries = 0
      let retryTimer
      let pingTimer

      function clearTimers() {
        clearTimeout(retryTimer)
        clearInterval(pingTimer)
      }

      function connect() {
        if (cancelled) return
        ws = new WebSocket(roomSocketUrl(code, role, token))

        ws.onopen = () => {
          retries = 0
          onErrorRef.current?.('')
          clearInterval(pingTimer)
          pingTimer = setInterval(() => {
            if (ws?.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'ping' }))
            }
          }, 20000)
        }

        ws.onmessage = (event) => {
          const msg = JSON.parse(event.data)
          if (msg.room) onRoomRef.current?.(msg.room)
          if (msg.type === 'draw.started') onDrawStartedRef.current?.()
          if (msg.type === 'draw.completed' || msg.type === 'room.reshuffled') {
            onDrawEndedRef.current?.()
          }
        }

        ws.onclose = () => {
          clearInterval(pingTimer)
          if (cancelled) return
          if (retries > 0) {
            onErrorRef.current?.('Live updates disconnected — reconnecting…')
          }
          resync()
          const delay = Math.min(8000, 400 * 2 ** retries)
          retries += 1
          retryTimer = setTimeout(connect, delay)
        }
      }

      connect()
      handles.push({
        close() {
          clearTimers()
          if (ws && ws.readyState < 2) ws.close()
        },
      })
    }

    resync()
    sockets.forEach(connectOne)

    return () => {
      cancelled = true
      handles.forEach((h) => h.close())
    }
    // socketKey captures sockets identity without depending on array reference churn
  }, [code, enabled, socketKey])
}
