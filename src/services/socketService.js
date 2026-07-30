import jwt from 'jsonwebtoken';

let io;

// ======================================================
// SOCKET INIT
// ======================================================
export function initSocket(ioInstance) {
  io = ioInstance;

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;

      if (!token) {
        return next(new Error('Unauthorized'));
      }

      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET
      );

      socket.user = decoded;

      next();
    } catch (err) {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', socket => {
    console.log('Socket conectado:', socket.id);

    // USER ROOM
    socket.join(`user:${socket.user.id}`);

    // TOTEM ROOM
    socket.on('join-totem', deviceId => {
      if (!deviceId) return;
      socket.join(`totem:${deviceId}`);
    });

    socket.on('leave-totem', deviceId => {
      if (!deviceId) return;
      socket.leave(`totem:${deviceId}`);
    });

    socket.on('disconnect', () => {
      console.log('Socket desconectado:', socket.id);
    });
  });
}

// ======================================================
// HELPERS
// ======================================================
export function getIO() {
  return io;
}

export function emitTotemUpdate(deviceId, payload) {
  if (!io || !deviceId) return;

  io.to(`totem:${deviceId}`).emit('totem:update', payload);

  io.emit('dashboard:update', {
    deviceId,
    ...payload,
  });
}

export function emitLog(log) {
  if (!io || !log) return;

  io.emit('log:new', log);
}

export function emitAlert(alert) {
  if (!io || !alert) return;

  io.emit('alert:new', alert);
}