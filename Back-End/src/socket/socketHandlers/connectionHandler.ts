import { SOCKET_EVENTS } from "@werewolf/shared";
import { voiceRooms } from "../../types/voice.types";
import { SocketContext } from "./shared";

export function registerConnectionHandler(ctx: SocketContext): void {
  const { socket, io, manager } = ctx;

  socket.on("disconnect", () => {
    const currentGameCode = ctx.getCurrentGameCode();
    const currentPlayerId = ctx.getCurrentPlayerId();
    const game = currentGameCode ? manager.getGameByCode(currentGameCode) : null;
    const player = game?.players.find((p) => p.id === currentPlayerId);

    console.log(`Client disconnected: ${socket.id}: ${currentPlayerId} : ${player?.name}`);

    if (game && currentPlayerId) {
      if (player) {
        game.disconnectPlayer(currentPlayerId, socket.id);
      }
    }

    // Voice cleanup
    for (const [gameCode, room] of voiceRooms) {
      for (const [playerId, socketId] of room.players) {
        if (socketId === socket.id) {
          room.players.delete(playerId);

          socket.to(`voice:${gameCode}`).emit(SOCKET_EVENTS.SERVER.VOICE_LEAVE, { playerId });

          console.log(`🔇 ${playerId} left voice`);

          if (room.players.size === 0) {
            voiceRooms.delete(gameCode);
          }

          return;
        }
      }
    }
  });
}
