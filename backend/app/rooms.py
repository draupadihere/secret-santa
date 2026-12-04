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
        room = self.get(code)
        if room is None:
            raise KeyError("Room not found")
        if room.status == RoomStatus.DRAWN:
            raise PermissionError("Draw already happened")

        match = next((n for n in room.names if n.casefold() == name.strip().casefold()), None)
        if match is None:
            raise ValueError("That name is not on this room's roster")

        seat = room.seats[match]
        if seat.status == SeatStatus.JOINED and seat.member_token and seat.member_token != member_token:
            raise PermissionError("That elf is already here")

        token = member_token or seat.member_token or secrets.token_urlsafe(24)
        seat.member_token = token
        seat.status = SeatStatus.JOINED
        return room, seat, token

    def leave(self, code: str, member_token: str) -> Room | None:
        room = self.get(code)
        if room is None:
            return None
        for seat in room.seats.values():
            if seat.member_token == member_token:
                seat.status = SeatStatus.LEFT
                seat.ws = None
                return room
        return room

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
        for seat in room.seats.values():
            if seat.member_token == member_token:
                santa = room.assignments.get(seat.name)
                if not santa:
                    raise RuntimeError("Assignment missing")
                return santa
        raise PermissionError("Unknown member")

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

        if room.host_ws in dead:
            room.host_ws = None
        for seat in room.seats.values():
            if seat.ws in dead:
                seat.ws = None


store = RoomStore()
