import mqtt from 'mqtt';
import { Totem, Log, Alert } from '../models/index.js';
import { emitTotemUpdate, emitLog, emitAlert } from './socketService.js';

let client;
let io;

const ALERT_ACTIONS = ['LOW_STOCK', 'PUMP_FAILSAFE', 'ERROR_STATE'];

async function handleHeartbeat(payload) {
  const data = JSON.parse(payload);

  const location = {
    latitude: data.location?.lat || null,
    longitude: data.location?.lon || null,
    city: data.location?.city || '',
    region: data.location?.region || '',
    country: data.location?.country || '',
    publicIp: data.location?.publicIp || '',
    wifiSSID: data.location?.ssid || '',
    ip: data.ip || '',
    updatedAt: data.timestamp
      ? new Date(data.timestamp * 1000)
      : new Date()
  };

  const pumps = (data.pumps || []).map(p => ({
    id: p.id,
    state: p.state,
    remainingMl: p.remainingMl,
    tankCapacityMl: p.tankCapacityMl,
    doseMl: p.doseMl,
    flowRateMlPerSecond: p.flowRateMlPerSecond,
    enabled: p.enabled,
    totalDoses: p.totalDoses,
    touchSensitivity: p.touchSensitivity,
    baseline: p.baseline,
    touchThreshold: p.touchThreshold,
    touchAverage: p.touchAverage,
  }));

  const updated = await Totem.findOneAndUpdate(
    { deviceId: data.deviceId },
    {
      name: data.name,
      fw: data.fw,
      hw: data.hw,
      ip: data.ip,
      online: true,
      lastSeen: new Date(),
      rssi: data.rssi,
      heap: data.heap,
      location,
      $set: { pumps }
    },
    { upsert: true, new: true }
  );

  const result = {
    deviceId: data.deviceId,
    name: data.name,
    pumps,
    rssi: data.rssi,
    heap: data.heap,
    location
  };

  emitTotemUpdate(data.deviceId, result);
  return result;
}

async function handleLog(payload) {
  const data = JSON.parse(payload);

  if (data.action === 'PUMP_STATE') {
    io.emit('pump:state', {
      deviceId: data.deviceId,
      tankId: data.tankId,
      state: data.state,
    });
    return {};
  }

  const log = await Log.create({
    deviceId: data.deviceId,
    tankId: data.tankId,
    action: data.action,
    ml: data.ml,
    timestamp: new Date(data.timestamp * 1000)
  });

  emitLog(log);

  if (ALERT_ACTIONS.includes(data.action)) {
    const alert = await Alert.create({
      deviceId: data.deviceId,
      tankId: data.tankId,
      type: data.action
    });

    emitAlert(alert);

    return { log, alert };
  }
  
  return { log };
}

export function initMQTT(ioInstance) {
  io = ioInstance;
  client = mqtt.connect(process.env.MQTT_BROKER, {
    username: process.env.MQTT_USER,
    password: process.env.MQTT_PASSWORD,
    port: 8883,
    protocol: 'mqtts',
    rejectUnauthorized: true,
    connectTimeout: 10000,
    reconnectPeriod: 5000,
    clientId: 'basedrinks-backend',
    clean: false
  });

  client.on('connect', () => {
    console.log('MQTT conectado');

    client.subscribe('basedrinks/totem/+/heartbeat', { qos: 1 }, err => {
      if (err) console.error('Erro subscribe heartbeat:', err);
    });

    client.subscribe('basedrinks/totem/+/logs', { qos: 1 }, err => {
      if (err) console.error('Erro subscribe logs:', err);
    });
  });

  client.on('error', err => {
    console.error('MQTT error FULL:', err);
  });

  client.on('close', () => {
    console.log('MQTT conexão fechada');
  });

  client.on('offline', () => {
    console.log('MQTT offline');
  });

  client.on('reconnect', () => {
    console.log('MQTT reconectando...');
  });

  client.on('message', async (topic, message) => {
    try {
      if (topic.endsWith('/heartbeat')) {
        await handleHeartbeat(message.toString());
      } else if (topic.endsWith('/logs')) {
        await handleLog(message.toString());
      }
    } catch (err) {
      console.error('MQTT message error:', err.message);
    }
  });
}

export function publish(deviceId, payload) {
  if (!client?.connected) throw new Error('MQTT não conectado');

  client.publish(
    `basedrinks/totem/${deviceId}/commands`,
    JSON.stringify(payload)
  );
}