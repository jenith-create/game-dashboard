const START = [0, 13, 26, 39];                       // start square per seat
const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]); // safe squares
const COLORS = ["red", "green", "yellow", "blue"];
const FINISH = 56; // -1 = base, 0..50 = track, 51..55 = home column, 56 = done

function createGame(playerIds) {
  return {
    players: playerIds.map((id, i) => ({
      id, seat: i, color: COLORS[i], tokens: [-1, -1, -1, -1],
    })),
    turn: 0,
    dice: null,
    lastRoll: null,
    status: "playing",
    winner: null,
    loser: null,
  };
}

function absPos(seat, rel) {
  if (rel < 0 || rel > 50) return null; // base or home column: not on shared track
  return (START[seat] + rel) % 52;
}

function validMoves(game) {
  if (game.dice === null) return [];
  const p = game.players[game.turn];
  const moves = [];
  p.tokens.forEach((rel, i) => {
    if (rel === -1) { if (game.dice === 6) moves.push(i); }
    else if (rel + game.dice <= FINISH) moves.push(i);
  });
  return moves;
}

function nextTurn(game) {
  game.turn = (game.turn + 1) % game.players.length;
  game.dice = null;
}

function rollDice(game, playerId) {
  if (game.status !== "playing") return { error: "Game over" };
  if (game.players[game.turn].id !== playerId) return { error: "Not your turn" };
  if (game.dice !== null) return { error: "Already rolled" };

   game.dice = Math.floor(Math.random() * 6) + 1;
  game.lastRoll = { by: playerId, value: game.dice };
  if (validMoves(game).length === 0) nextTurn(game); // no possible move: skip
  return { ok: true };
}

function move(game, playerId, tokenIndex) {
  if (game.status !== "playing") return { error: "Game over" };
  const p = game.players[game.turn];
  if (p.id !== playerId) return { error: "Not your turn" };
  if (!validMoves(game).includes(tokenIndex)) return { error: "Invalid move" };

  const rolled = game.dice;
  p.tokens[tokenIndex] = p.tokens[tokenIndex] === -1 ? 0 : p.tokens[tokenIndex] + rolled;

  // capture
  const abs = absPos(p.seat, p.tokens[tokenIndex]);
  if (abs !== null && !SAFE.has(abs)) {
    game.players.forEach((other) => {
      if (other.id === p.id) return;
      other.tokens = other.tokens.map((rel) =>
        absPos(other.seat, rel) === abs ? -1 : rel
      );
    });
  }

  // win check
  if (p.tokens.every((t) => t === FINISH)) {
    game.status = "finished";
    game.winner = p.id;
    const progress = (pl) => pl.tokens.reduce((s, t) => s + (t + 1), 0);
    const others = game.players.filter((pl) => pl.id !== p.id);
    game.loser = others.sort((a, b) => progress(a) - progress(b))[0].id;
    return { ok: true, gameOver: true };
  }

  if (rolled === 6) game.dice = null; // extra turn, same player
  else nextTurn(game);
  return { ok: true };
}

module.exports = { createGame, rollDice, move, validMoves };