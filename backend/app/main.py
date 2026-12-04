"""Secret Santa API — local draw + online anonymous lobby."""

from __future__ import annotations

from typing import Any

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .derange import derange
from .rooms import SeatStatus, store

app = FastAPI(title="Secret Santa")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class LocalDrawRequest(BaseModel):
    names: list[str] = Field(min_length=2)


class CreateRoomRequest(BaseModel):
    names: list[str] = Field(min_length=2)


class JoinRoomRequest(BaseModel):
    name: str
    memberToken: str | None = None


class HostActionRequest(BaseModel):
    hostToken: str


class RevealRequest(BaseModel):
    memberToken: str


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/local-draw")
def local_draw(body: LocalDrawRequest) -> dict[str, Any]:
    try:
        cleaned = [n.strip() for n in body.names]
        assignments = derange(cleaned)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"assignments": assignments}


@app.post("/api/rooms")
async def create_room(body: CreateRoomRequest) -> dict[str, Any]:
    try:
        room = store.create(body.names)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {
        "code": room.code,
        "hostToken": room.host_token,
        "room": room.public_state(for_host=True),
    }


@app.get("/api/rooms/{code}")
def get_room(code: str) -> dict[str, Any]:
    room = store.get(code)
    if room is None:
        raise HTTPException(status_code=404, detail="Room not found")
    return room.public_state()


@app.post("/api/rooms/{code}/join")
async def join_room(code: str, body: JoinRoomRequest) -> dict[str, Any]:
    try:
        room, seat, token = store.join(code, body.name, body.memberToken)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    await store.broadcast(
        room,
        {"type": "member.joined", "room": room.public_state()},
    )
    return {
        "memberToken": token,
        "name": seat.name,
        "room": room.public_state(),
    }


@app.post("/api/rooms/{code}/draw")
async def draw_room(code: str, body: HostActionRequest) -> dict[str, Any]:
    try:
        room = store.draw(code, body.hostToken)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    await store.broadcast(room, {"type": "draw.started", "room": room.public_state()})
    await store.broadcast(room, {"type": "draw.completed", "room": room.public_state()})
    return {"room": room.public_state(for_host=True)}


@app.post("/api/rooms/{code}/reshuffle")
async def reshuffle_room(code: str, body: HostActionRequest) -> dict[str, Any]:
    try:
        room = store.reshuffle(code, body.hostToken)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    await store.broadcast(room, {"type": "room.reshuffled", "room": room.public_state()})
    return {"room": room.public_state(for_host=True)}


@app.post("/api/rooms/{code}/reveal")
def reveal(code: str, body: RevealRequest) -> dict[str, str]:
    try:
        santa = store.reveal(code, body.memberToken)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"santaFor": santa}


@app.websocket("/ws/{code}")
async def room_ws(websocket: WebSocket, code: str, role: str = "guest", token: str = "") -> None:
    room = store.get(code)
    if room is None:
        await websocket.close(code=4404)
        return

    await websocket.accept()
    seat_name: str | None = None

    if role == "host":
        if token != room.host_token:
            await websocket.close(code=4403)
            return
        room.host_ws = websocket
    else:
        matched_seat = None
        for seat in room.seats.values():
            if seat.member_token and seat.member_token == token:
                matched_seat = seat
                break
        if matched_seat is None:
            await websocket.close(code=4403)
            return
        matched_seat.ws = websocket
        matched_seat.status = SeatStatus.JOINED
        seat_name = matched_seat.name
        await store.broadcast(room, {"type": "member.joined", "room": room.public_state()})

    await websocket.send_json({"type": "room.state", "room": room.public_state()})

    try:
        while True:
            data = await websocket.receive_json()
            if data.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    finally:
        if role == "host" and room.host_ws is websocket:
            room.host_ws = None
        elif seat_name:
            seat = room.seats.get(seat_name)
            if seat and seat.ws is websocket:
                seat.ws = None
                if room.status.value == "lobby":
                    seat.status = SeatStatus.LEFT
                await store.broadcast(
                    room,
                    {"type": "member.left", "room": room.public_state()},
                )
