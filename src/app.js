import express from 'express';
import dotenv from 'dotenv';
import http from 'http';
import cors from 'cors';
import { Server } from 'socket.io';
import mongoose from 'mongoose';

import { connectDB } from './config/db.js';
import { initSocket } from './services/socketService.js';
import { initMQTT } from './services/mqttService.js';
import { Totem } from './models/index.js';
import { authRouter, totemRouter, logRouter, alertRouter, userRouter } from './routes/index.js';

dotenv.config();

const app = express();
const httpServer = http.createServer(app);

const PORT = process.env.PORT || 3001;

const io = new Server(httpServer, {
  cors: { origin: '*' },
  transports: ['websocket', 'polling'],
  pingInterval: 25000,
  pingTimeout: 30000,
  connectTimeout: 20000,
});

// ======================================================
// MIDDLEWARES
// ======================================================
app.use(cors());
app.use(express.json());

// ======================================================
// HEALTH CHECKS
// ======================================================
app.get('/health', (_, res) => {
  res.status(200).json({
    ok: true,
    uptime: process.uptime(),
    timestamp: Date.now(),
  });
});

app.get('/ready', (_, res) => {
  const mongoReady = mongoose.connection.readyState === 1;

  res.status(mongoReady ? 200 : 503).json({
    ok: mongoReady,
    mongo: mongoReady,
    uptime: process.uptime(),
    timestamp: Date.now(),
  });
});

// ======================================================
// ROUTES
// ======================================================
app.use('/auth', authRouter);
app.use('/totems', totemRouter);
app.use('/logs', logRouter);
app.use('/alerts', alertRouter);
app.use('/users', userRouter);

// ======================================================
// START
// ======================================================
(async () => {
  try {
    await connectDB();
    console.log('MongoDB conectado');
  } catch (err) {
    console.error('MongoDB error:', err.message);
    process.exit(1);
  }

  try {
    initSocket(io);
    console.log('Socket inicializado');
  } catch (err) {
    console.error('Socket error:', err.message);
  }

  try {
    initMQTT(io);
    console.log('MQTT inicializado');
  } catch (err) {
    console.error('MQTT error:', err.message);
  }

  setInterval(async () => {
    const cutoff = new Date(Date.now() - 30000);
    const offline = await Totem.updateMany(
      { online: true, lastSeen: { $lt: cutoff } },
      { $set: { online: false } }
    );

    if (offline.modifiedCount > 0) {
      const totems = await Totem.find({ online: false, lastSeen: { $lt: cutoff } });
      totems.forEach(t => {
        io.emit('dashboard:update', {
          deviceId: t.deviceId,
          online: false,
        });
      });
    }
  }, 30000);

  httpServer.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
})();