import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

import { User, Totem, Log, Alert, EventSnapshot } from '../models/index.js';
import { publish } from '../services/mqttService.js';
import { authMiddleware, adminOnly } from '../middleware/auth.js';

// ======================================================
// AUTH
// ======================================================

const authRouter = express.Router();

authRouter.post('/register', async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    const hash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, password: hash, role });
    res.status(201).json({ id: user._id, email: user.email, role: user.role });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

authRouter.post('/login', async (req, res) => {
  try {
    const { name, password } = req.body;
    const user = await User.findOne({ name });

    if (!user || !(await bcrypt.compare(password, user.password)))
      return res.status(401).json({ error: 'Credenciais inválidas' });

    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        permissions: user.permissions,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

authRouter.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');

    if (!user) return res.status(404).json({ error: 'Usuário não encontrado' });

    res.json({
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      permissions: user.permissions,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ======================================================
// TOTEMS
// ======================================================

const totemRouter = express.Router();
totemRouter.use(authMiddleware);

totemRouter.get('/', async (req, res) => {
  const filter = req.user.role === 'admin'
    ? {}
    : { deviceId: { $in: req.user.permissions?.totems || [] } };

  const totems = await Totem.find(filter).sort({ lastSeen: -1 });
  res.json(totems);
});

totemRouter.get('/:deviceId', async (req, res) => {
  const totem = await Totem.findOne({ deviceId: req.params.deviceId });
  if (!totem) return res.status(404).json({ error: 'Totem não encontrado' });

  if (req.user.role !== 'admin' &&
    !req.user.permissions?.totems?.includes(req.params.deviceId))
    return res.status(403).json({ error: 'Acesso negado' });

  res.json(totem);
});

totemRouter.post('/:deviceId/end-event', async (req, res) => {
  try {
    const totem = await Totem.findOne({ deviceId: req.params.deviceId });
    if (!totem) return res.status(404).json({ error: 'Totem não encontrado' });

    await EventSnapshot.create({
      deviceId: totem.deviceId,
      deviceName: totem.name,
      fw: totem.fw,
      startedAt: totem.createdAt,
      endedAt: new Date(),
      pumps: totem.pumps.map(p => ({
        id: p.id,
        totalDoses: p.totalDoses,
        remainingMl: p.remainingMl,
        tankCapacityMl: p.tankCapacityMl,
        doseMl: p.doseMl,
        flowRateMlPerSecond: p.flowRateMlPerSecond,
        touchSensitivity: p.touchSensitivity,
      })),
    });

    publish(req.params.deviceId, { action: 'END_EVENT', tankId: 0 });
    publish(req.params.deviceId, { action: 'SET_LOCAL_PASS', role: 'collaborator', hash: '' });

    await Log.create({
      deviceId: totem.deviceId,
      tankId: 0,
      action: 'EVENT_ENDED',
      ml: totem.pumps.reduce((acc, p) => acc + ((p.tankCapacityMl || 0) - (p.remainingMl || 0)), 0),
    });

    res.json({ snapshot: true, sent: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

totemRouter.get('/:deviceId/events', async (req, res) => {
  const snapshots = await EventSnapshot
    .find({ deviceId: req.params.deviceId })
    .sort({ endedAt: -1 })
    .limit(50);
  res.json(snapshots);
});

totemRouter.post('/:deviceId/command', async (req, res) => {
  try {
    if (req.body.action === 'REFILL_TANK') {
      const totem = await Totem.findOne({ deviceId: req.params.deviceId });
      const pump = totem?.pumps?.find(p => p.id === req.body.tankId);
      if (pump && req.body.ml > pump.tankCapacityMl) {
        return res.status(400).json({ error: 'Volume acima da capacidade do tanque' });
      }
    }
    publish(req.params.deviceId, req.body);
    res.json({ sent: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

totemRouter.post('/:deviceId/local-pass', async (req, res) => {
  try {
    const { role, password } = req.body;
    if (!['admin', 'collaborator'].includes(role) || !password)
      return res.status(400).json({ error: 'role e password obrigatórios' });

    const crypto = await import('crypto');
    const hash = crypto.createHash('sha256').update(password).digest('hex');
    publish(req.params.deviceId, { action: 'SET_LOCAL_PASS', role, hash });
    res.json({ sent: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ======================================================
// LOGS
// ======================================================

const logRouter = express.Router();
logRouter.use(authMiddleware);

logRouter.get('/', async (req, res) => {
  if (req.user.role !== 'admin' && !req.user.permissions?.canViewLogs)
    return res.status(403).json({ error: 'Acesso negado' });

  const { deviceId, tankId, action, limit = 100, page = 1 } = req.query;
  const filter = {};

  if (req.user.role !== 'admin') {
    filter.deviceId = { $in: req.user.permissions?.totems || [] };
  } else if (deviceId) {
    filter.deviceId = deviceId;
  }

  if (tankId !== undefined) filter.tankId = Number(tankId);
  if (action) filter.action = action;

  const logs = await Log.find(filter)
    .sort({ timestamp: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  res.json(logs);
});

// ======================================================
// ALERTS
// ======================================================

const alertRouter = express.Router();
alertRouter.use(authMiddleware);

alertRouter.get('/', async (req, res) => {
  const filter = {};
  if (req.query.resolved !== undefined) filter.resolved = req.query.resolved === 'true';

  if (req.user.role !== 'admin') {
    filter.deviceId = { $in: req.user.permissions?.totems || [] };
  } else if (req.query.deviceId) {
    filter.deviceId = req.query.deviceId;
  }

  const alerts = await Alert.find(filter).sort({ timestamp: -1 }).limit(200);
  res.json(alerts);
});

alertRouter.patch('/:id/resolve', async (req, res) => {
  const alert = await Alert.findByIdAndUpdate(req.params.id, { resolved: true }, { new: true });
  if (!alert) return res.status(404).json({ error: 'Alert não encontrado' });
  res.json(alert);
});

// ======================================================
// USERS
// ======================================================

const userRouter = express.Router();
userRouter.use(authMiddleware, adminOnly);

userRouter.get('/', async (req, res) => {
  const users = await User.find().select('-password');
  res.json(users);
});

userRouter.patch('/:id', async (req, res) => {
  try {
    const { name, role, permissions } = req.body;
    const update = {};
    if (name) update.name = name;
    if (role) update.role = role;
    if (permissions) update.permissions = permissions;
    if (req.body.password) {
  update.password = await bcrypt.hash(req.body.password, 10);
}

    const user = await User.findByIdAndUpdate(req.params.id, update, { new: true }).select('-password');
    if (!user) return res.status(404).json({ error: 'Usuário não encontrado' });
    res.json(user);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

userRouter.delete('/:id', async (req, res) => {
  await User.findByIdAndDelete(req.params.id);
  res.json({ deleted: true });
});

// ======================================================
// EXPORTS
// ======================================================

export { authRouter, totemRouter, logRouter, alertRouter, userRouter };