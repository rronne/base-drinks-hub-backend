import mongoose from 'mongoose';

// ======================================================
// USER
// ======================================================
const userSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  email: { type: String, required: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['admin', 'operator'], default: 'operator' },
  permissions: {
    totems: { type: [String], default: [] },
    canViewLogs: { type: Boolean, default: false },
    canReboot: { type: Boolean, default: false },
    canEndEvent: { type: Boolean, default: false },
    canConfig: { type: Boolean, default: false },
  }
}, { timestamps: true });

// ======================================================
// TOTEM
// ======================================================
const pumpSchema = new mongoose.Schema({
  id: Number,
  remainingMl: { type: Number, default: 10000 },
  tankCapacityMl: { type: Number, default: 10000 },
  doseMl: { type: Number, default: 300 },
  flowRateMlPerSecond: { type: Number, default: 42 },
  state: { type: Number, default: 0 },
  enabled: { type: Boolean, default: true },
  totalDoses: { type: Number, default: 0 },
  touchSensitivity: { type: Number, default: 1.0 },
  baseline: { type: Number, default: 0 },
  touchThreshold: { type: Number, default: 0 },
  touchAverage: { type: Number, default: 0 },
}, { _id: false });

// ======================================================
// LOCATION
// ======================================================
const locationSchema = new mongoose.Schema({
  latitude: Number,
  longitude: Number,
  city: String,
  region: String,
  country: String,
  publicIp: String,
  wifiSSID: String,
  updatedAt: Date,
}, { _id: false });

const locationHistorySchema = new mongoose.Schema({
  latitude: Number,
  longitude: Number,
  wifiSSID: String,
  timestamp: Date,
}, { _id: false });

const totemSchema = new mongoose.Schema({
  deviceId: { type: String, required: true, unique: true },
  name: { type: String, default: 'NOVO_TOTEM' },
  fw: String,
  hw: String,
  ip: String,
  online: { type: Boolean, default: false },
  lastSeen: Date,
  rssi: Number,
  heap: Number,
  location: locationSchema,
  locationHistory: {
    type: [locationHistorySchema],
    default: []
  },
  pumps: [pumpSchema],
}, { timestamps: true });

// ======================================================
// LOG
// ======================================================
const logSchema = new mongoose.Schema({
  deviceId: { type: String, required: true },
  tankId: { type: Number, required: true },
  action: { type: String, required: true },
  ml: { type: Number, default: 0 },
  timestamp: { type: Date, default: Date.now },
});

logSchema.index({ deviceId: 1, timestamp: -1 });

// ======================================================
// ALERT
// ======================================================
const alertSchema = new mongoose.Schema({
  deviceId: { type: String, required: true },
  tankId: Number,
  type: { type: String, required: true },
  resolved: { type: Boolean, default: false },
  timestamp: { type: Date, default: Date.now },
});

alertSchema.index({ resolved: 1, timestamp: -1 });

// ======================================================
// EVENT SNAPSHOT
// ======================================================
const eventSnapshotSchema = new mongoose.Schema({
  deviceId: String,
  deviceName: String,
  fw: String,
  startedAt: Date,
  endedAt: Date,
  pumps: [{
    id: Number,
    totalDoses: Number,
    remainingMl: Number,
    tankCapacityMl: Number,
    doseMl: Number,
    flowRateMlPerSecond: Number,
    touchSensitivity: Number,
  }],
}, { timestamps: true });

eventSnapshotSchema.index({ deviceId: 1, endedAt: -1 });

// ======================================================
// EXPORTS
// ======================================================
export const User = mongoose.model('User', userSchema);
export const Totem = mongoose.model('Totem', totemSchema);
export const Log = mongoose.model('Log', logSchema);
export const Alert = mongoose.model('Alert', alertSchema);
export const EventSnapshot = mongoose.model('EventSnapshot', eventSnapshotSchema);