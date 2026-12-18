const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const { createGame, rollDice, move, validMoves } = require("./games/ludo");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

const rooms = {}; // code -> { players: [socketId], game: null }

function makeCode() {
  return Math.random().toString(36).substring(2, 6).toUpperCase();
}

function sendState(code) {
  const g = rooms[code].game;
  io.to(code).emit("gameState", { ...g, validMoves: validMoves(g) });
  if (g.status === "finished") {
    io.to(code).emit("gameOver", { winner: g.winner, loser: g.loser });
  }
}

io.on("connection", (socket) => {
  socket.on("createRoom", () => {
    const code = makeCode();
    rooms[code] = { players: [socket.id], game: null };
    socket.join(code);
    socket.emit("roomJoined", { code, players: rooms[code].players });
  });

    socket.on("joinRoom", (code) => {
    const room = rooms[code];
    if (!room) return socket.emit("errorMsg", "Room not found");
    if (room.players.includes(socket.id)) {
      return socket.emit("roomJoined", { code, players: room.players }); // already in
    }
    if (room.players.length >= 4) return socket.emit("errorMsg", "Room is full");
    room.players.push(socket.id);
    socket.join(code);
    io.to(code).emit("roomJoined", { code, players: room.players });
  });
    socket.on("signal", ({ to, data }) => {
    // only relay between players who share a room
    const shared = [...socket.rooms].some(
      (r) => r !== socket.id && io.sockets.adapter.rooms.get(r)?.has(to)
    );
    if (shared) io.to(to).emit("signal", { from: socket.id, data });
  });

  socket.on("startGame", (code) => {
    const room = rooms[code];
    if (!room || room.players.length < 2)
      return socket.emit("errorMsg", "Need 2+ players");
    room.game = createGame(room.players);
    sendState(code);
  });

  socket.on("rollDice", (code) => {
    const room = rooms[code];
    if (!room || !room.game) return;
    const r = rollDice(room.game, socket.id);
    if (r.error) return socket.emit("errorMsg", r.error);
    sendState(code);
  });

  socket.on("moveToken", ({ code, tokenIndex }) => {
    const room = rooms[code];
    if (!room || !room.game) return;
    const r = move(room.game, socket.id, tokenIndex);
    if (r.error) return socket.emit("errorMsg", r.error);
    sendState(code);
  });

  socket.on("disconnect", () => {
    for (const code in rooms) {
      rooms[code].players = rooms[code].players.filter((id) => id !== socket.id);
      if (rooms[code].players.length === 0) delete rooms[code];
      else io.to(code).emit("roomJoined", { code, players: rooms[code].players });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log("Running on port " + PORT));