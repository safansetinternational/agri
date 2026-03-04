/**
 * Socket.IO service — manages connected user rooms and emits negotiation events.
 *
 * Each authenticated user joins a personal room named by their userId so that
 * targeted events can be delivered without broadcasting to everyone.
 */

let _io = null;

// Map of userId → socket.id (last connection wins)
const connectedUsers = new Map();

/**
 * Initialise the service with the Socket.IO server instance.
 * Call once from server.js after `io` is created.
 */
const init = (io) => {
  _io = io;

  io.on('connection', (socket) => {
    const userId = socket.handshake.query.userId;

    if (userId) {
      connectedUsers.set(userId, socket.id);
      socket.join(userId); // personal room
      console.log(`Socket connected: userId=${userId} socketId=${socket.id}`);
    }

    socket.on('disconnect', () => {
      if (userId) {
        connectedUsers.delete(userId);
        console.log(`Socket disconnected: userId=${userId}`);
      }
    });
  });
};

/**
 * Emit an event to a specific user's personal room.
 * Safe to call even if the user is currently offline (event is simply dropped).
 */
const emitToUser = (userId, event, payload) => {
  if (!_io) return;
  _io.to(String(userId)).emit(event, payload);
};

/**
 * Emit an event to all members of an arbitrary room (e.g. a bookingId room).
 */
const emitToRoom = (room, event, payload) => {
  if (!_io) return;
  _io.to(String(room)).emit(event, payload);
};

module.exports = { init, emitToUser, emitToRoom, connectedUsers };
