"""In-memory room store and live presence for online Secret Santa lobbies."""

from __future__ import annotations

import asyncio
import secrets
import string
import time
from dataclasses import dataclass, field
from enum import Enum
from typing import Any

from fastapi import WebSocket

from .derange import derange

LEAVE_GRACE_SEC = 1.5


class SeatStatus(str, Enum):
    WAITING = "waiting"
    JOINED = "joined"
    LEFT = "left"


class RoomStatus(str, Enum):
    LOBBY = "lobby"
    DRAWN = "drawn"


def _code(length: int = 6) -> str:
    alphabet = string.ascii_uppercase + string.digits
    # Avoid ambiguous chars
    alphabet = alphabet.replace("O", "").replace("0", "").replace("I", "").replace("1", "")
    return "".join(secrets.choice(alphabet) for _ in range(length))


@dataclass
class Seat:
    name: str
    status: SeatStatus = SeatStatus.WAITING
    member_token: str | None = None
    ws: WebSocket | None = field(default=None, repr=False)
    leave_task: asyncio.Task | None = field(default=None, repr=False)


@dataclass
class Room:
    code: str
    names: list[str]
    host_token: str
    status: RoomStatus = RoomStatus.LOBBY
    seats: dict[str, Seat] = field(default_factory=dict)
    assignments: dict[str, str] = field(default_factory=dict)
    created_at: float = field(default_factory=time.time)
    host_ws: WebSocket | None = field(default=None, repr=False)

    def __post_init__(self) -> None:
        if not self.seats:
            self.seats = {name: Seat(name=name) for name in self.names}

    @property
    def joined_count(self) -> int:
        return sum(1 for s in self.seats.values() if s.status == SeatStatus.JOINED)

    @property
    def party_size(self) -> int:
        return len(self.names)

    def public_state(self, *, for_host: bool = False) -> dict[str, Any]:
        roster = []
        for name in self.names:
            seat = self.seats[name]
            roster.append({"name": name, "status": seat.status.value})
        data: dict[str, Any] = {
            "code": self.code,
            "partySize": self.party_size,
            "joinedCount": self.joined_count,
            "status": self.status.value,
            "roster": roster,
            "drawReady": self.joined_count == self.party_size and self.status == RoomStatus.LOBBY,
        }
        if for_host:
            data["hostToken"] = self.host_token
        return data


class RoomStore:
    def __init__(self) -> None:
        self._rooms: dict[str, Room] = {}
        self._lock = asyncio.Lock()

    def create(self, names: list[str]) -> Room:
        cleaned = [n.strip() for n in names]
        if len(cleaned) < 2:
            raise ValueError("Need at least 2 friends")
        if any(not n for n in cleaned):
            raise ValueError("Names cannot be empty")
        if len(set(n.casefold() for n in cleaned)) != len(cleaned):
            raise ValueError("Names must be unique")

        for _ in range(20):
            code = _code()
            if code not in self._rooms:
                room = Room(
                    code=code,
                    names=cleaned,
                    host_token=secrets.token_urlsafe(24),
                )
                self._rooms[code] = room
                return room
        raise RuntimeError("Could not allocate room code")

    def get(self, code: str) -> Room | None:
        return self._rooms.get(code.upper().strip())

    def join(self, code: str, name: str, member_token: str | None = None) -> tuple[Room, Seat, str]:
        """Claim a roster name. Each seat always gets its own unique member token."""
        room = self.get(code)
        if room is None:
            raise KeyError("Room not found")
        if room.status == RoomStatus.DRAWN:
            raise PermissionError("Draw already happened")

        match = next((n for n in room.names if n.casefold() == name.strip().casefold()), None)
        if match is None:
            raise ValueError("That name is not on this room's roster")

        seat = room.seats[match]
        # Only reuse a token when it already belongs to THIS seat (rejoin / refresh).
        token_ok = bool(member_token and seat.member_token == member_token)
        if seat.status == SeatStatus.JOINED and seat.member_token and not token_ok:
            raise PermissionError("That elf is already here")

        token = seat.member_token if token_ok else secrets.token_urlsafe(24)
        # Ensure this token cannot identify any other seat.
        for other in room.seats.values():
            if other is not seat and other.member_token == token:
                other.member_token = None
                if other.status == SeatStatus.JOINED and other.ws is None:
                    other.status = SeatStatus.LEFT

        seat.member_token = token
        seat.status = SeatStatus.JOINED
        return room, seat, token

    def leave(self, code: str, member_token: str) -> Room | None:
        room = self.get(code)
        if room is None:
            return None
        for seat in room.seats.values():
            if seat.member_token == member_token:
                self._cancel_leave(seat)
                seat.status = SeatStatus.LEFT
                seat.ws = None
                return room
        return room

    def seat_for_token(self, room: Room, member_token: str) -> Seat | None:
        for seat in room.seats.values():
            if seat.member_token and seat.member_token == member_token:
                return seat
        return None

    def attach_guest(self, room: Room, seat: Seat, websocket: WebSocket) -> None:
        self._cancel_leave(seat)
        seat.ws = websocket
        seat.status = SeatStatus.JOINED

    def schedule_guest_leave(self, room: Room, seat: Seat, websocket: WebSocket) -> None:
        """Mark left after a short grace so React Strict Mode / quick refresh can reconnect."""
        if seat.ws is not websocket:
            return
        seat.ws = None
        if room.status != RoomStatus.LOBBY:
            return

        self._cancel_leave(seat)

        async def _leave() -> None:
            try:
                await asyncio.sleep(LEAVE_GRACE_SEC)
            except asyncio.CancelledError:
                return
            if seat.ws is not None:
                return
            if room.status != RoomStatus.LOBBY:
                return
            if seat.status != SeatStatus.LEFT:
                seat.status = SeatStatus.LEFT
                await self.broadcast(room, {"type": "member.left", "room": room.public_state()})

        seat.leave_task = asyncio.create_task(_leave())

    def _cancel_leave(self, seat: Seat) -> None:
        if seat.leave_task is not None and not seat.leave_task.done():
            seat.leave_task.cancel()
        seat.leave_task = None

    def draw(self, code: str, host_token: str) -> Room:
        room = self.get(code)
        if room is None:
            raise KeyError("Room not found")
        if room.host_token != host_token:
            raise PermissionError("Only the host can draw")
        if room.status == RoomStatus.DRAWN:
            return room
        if room.joined_count != room.party_size:
            raise PermissionError("Wait until everyone has joined")
        room.assignments = derange(room.names)
        room.status = RoomStatus.DRAWN
        return room

    def reshuffle(self, code: str, host_token: str) -> Room:
        room = self.get(code)
        if room is None:
            raise KeyError("Room not found")
        if room.host_token != host_token:
            raise PermissionError("Only the host can reshuffle")
        if room.joined_count != room.party_size:
            raise PermissionError("Wait until everyone has joined")
        room.assignments = derange(room.names)
        room.status = RoomStatus.DRAWN
        return room

    def reveal(self, code: str, member_token: str) -> str:
        room = self.get(code)
        if room is None:
            raise KeyError("Room not found")
        if room.status != RoomStatus.DRAWN:
            raise PermissionError("Draw has not happened yet")

        matches = [seat for seat in room.seats.values() if seat.member_token == member_token]
        if not matches:
            raise PermissionError("Unknown member")
        if len(matches) > 1:
            raise PermissionError("Member session is ambiguous — rejoin and pick your name")

        seat = matches[0]
        santa = room.assignments.get(seat.name)
        if not santa:
            raise RuntimeError("Assignment missing")
        if santa == seat.name:
            raise RuntimeError("Invalid draw: someone drew themselves")
        return santa

    async def broadcast(self, room: Room, event: dict[str, Any], *, skip: WebSocket | None = None) -> None:
        sockets: list[WebSocket] = []
        if room.host_ws is not None:
            sockets.append(room.host_ws)
        for seat in room.seats.values():
            if seat.ws is not None:
                sockets.append(seat.ws)

        dead: list[WebSocket] = []
        for ws in sockets:
            if ws is skip:
                continue
            try:
                await ws.send_json(event)
            except Exception:
                dead.append(ws)

        if not dead:
            return

        marked_left = False
        if room.host_ws in dead:
            room.host_ws = None
        for seat in room.seats.values():
            if seat.ws in dead:
                seat.ws = None
                if room.status == RoomStatus.LOBBY and seat.status == SeatStatus.JOINED:
                    seat.status = SeatStatus.LEFT
                    marked_left = True

        if marked_left:
            # Notify remaining live sockets about presence cleanup (avoid re-entry on same dead set).
            await self.broadcast(room, {"type": "member.left", "room": room.public_state()})


store = RoomStore()
