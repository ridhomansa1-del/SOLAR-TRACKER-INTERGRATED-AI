export type TrackerMode = 'auto' | 'manual';

export type ConnectionSource = 'server-relay' | 'direct-lan' | 'virtual-sim';

export interface TelemetryPacket {
  voltage: number;
  current: number;
  power: number;
  ldr: [number, number, number, number]; // [TL, TR, BL, BR]
  az: number;
  rot: number;
  mode: TrackerMode;
  targetAz?: number;
  targetRot?: number;
  source?: ConnectionSource;
  timestampMs?: number;
}

export type ControlCommand =
  | { cmd: 'control'; mode?: 'manual'; az: number; rot: number }
  | { cmd: 'mode'; mode: TrackerMode }
  | { cmd: 'home' };

export interface SessionLogRow {
  id?: number;
  dateKey: string;
  timestamp: string;
  mode: TrackerMode;
  voltage_v: string;
  current_ma: string;
  power_mw: string;
  ldr_1: number;
  ldr_2: number;
  ldr_3: number;
  ldr_4: number;
  az_deg: number;
  rot_deg: number;
}

export interface DailyStorageSummary {
  dateKey: string;
  count: number;
  sizeKb: string;
}

export interface LdrAnalysis {
  avgTop: number;
  avgBot: number;
  avgLeft: number;
  avgRight: number;
  diffAz: number;
  diffRot: number;
  azActive: boolean;
  rotActive: boolean;
  azDirection: 'left' | 'right' | 'balanced';
  rotDirection: 'up' | 'down' | 'balanced';
  dominantQuadrant: string;
}

export interface VirtualHardwareState {
  mode: TrackerMode;
  currentAz: number;
  targetAz: number;
  currentRot: number;
  targetRot: number;
  sunAz: number;
  sunRot: number;
  sunIntensity: number; // 0..1
}

export const ESP32_HARDWARE_SPEC = {
  servoAzPin: 13,
  servoRotPin: 12,
  ldrPins: {
    tl: 32, // Atas-Kiri
    tr: 34, // Atas-Kanan
    bl: 35, // Bawah-Kiri
    br: 33, // Bawah-Kanan
  },
  ina219: {
    sdaPin: 21,
    sclPin: 22,
    calibration: '32V_2A',
  },
  deadband: 150,
  servoStepIntervalMs: 20,
  telemetryIntervalMs: 300,
} as const;

export function clampAngle(deg: number): number {
  if (!Number.isFinite(deg)) return 90;
  return Math.max(0, Math.min(180, Math.round(deg)));
}

export function clampAdc(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(4095, Math.round(val)));
}

/**
 * Exact replica of the ESP32 loop() auto-tracking logic:
 * avgTop = (TL + TR) / 2, avgBot = (BL + BR) / 2
 * avgLeft = (TL + BL) / 2, avgRight = (TR + BR) / 2
 * deadband = 150
 */
export function computeAutoTrackTargets(
  ldr: [number, number, number, number],
  targetAz: number,
  targetRot: number,
  deadband: number = ESP32_HARDWARE_SPEC.deadband,
): { targetAz: number; targetRot: number } {
  const avgTop = Math.floor((ldr[0] + ldr[1]) / 2);
  const avgBot = Math.floor((ldr[2] + ldr[3]) / 2);
  const avgLeft = Math.floor((ldr[0] + ldr[2]) / 2);
  const avgRight = Math.floor((ldr[1] + ldr[3]) / 2);

  let nextAz = clampAngle(targetAz);
  let nextRot = clampAngle(targetRot);

  const diffAz = avgLeft - avgRight;
  if (Math.abs(diffAz) > deadband) {
    if (diffAz > 0 && nextAz < 180) nextAz += 1;
    else if (diffAz < 0 && nextAz > 0) nextAz -= 1;
  }

  const diffRot = avgTop - avgBot;
  if (Math.abs(diffRot) > deadband) {
    if (diffRot > 0 && nextRot < 180) nextRot += 1;
    else if (diffRot < 0 && nextRot > 0) nextRot -= 1;
  }

  return { targetAz: nextAz, targetRot: nextRot };
}

export function stepServoAngle(current: number, target: number): number {
  const cur = clampAngle(current);
  const tgt = clampAngle(target);
  if (cur < tgt) return cur + 1;
  if (cur > tgt) return cur - 1;
  return cur;
}

export function analyzeLdrMatrix(
  ldr: [number, number, number, number],
  deadband: number = ESP32_HARDWARE_SPEC.deadband,
): LdrAnalysis {
  const avgTop = Math.round((ldr[0] + ldr[1]) / 2);
  const avgBot = Math.round((ldr[2] + ldr[3]) / 2);
  const avgLeft = Math.round((ldr[0] + ldr[2]) / 2);
  const avgRight = Math.round((ldr[1] + ldr[3]) / 2);

  const diffAz = avgLeft - avgRight;
  const diffRot = avgTop - avgBot;

  const azActive = Math.abs(diffAz) > deadband;
  const rotActive = Math.abs(diffRot) > deadband;

  const azDirection = !azActive ? 'balanced' : diffAz > 0 ? 'left' : 'right';
  const rotDirection = !rotActive ? 'balanced' : diffRot > 0 ? 'up' : 'down';

  const names = ['Top-Left (32)', 'Top-Right (34)', 'Bot-Left (35)', 'Bot-Right (33)'];
  let maxIdx = 0;
  for (let i = 1; i < 4; i++) {
    if (ldr[i] > ldr[maxIdx]) maxIdx = i;
  }

  return {
    avgTop,
    avgBot,
    avgLeft,
    avgRight,
    diffAz,
    diffRot,
    azActive,
    rotActive,
    azDirection,
    rotDirection,
    dominantQuadrant: names[maxIdx],
  };
}

/**
 * Simulates physical ESP32 sensor readings + auto-tracking loop when running Virtual Simulator mode.
 */
export function simulateVirtualHardwareStep(
  prev: VirtualHardwareState,
  elapsedTicks: number,
): { nextState: VirtualHardwareState; telemetry: TelemetryPacket } {
  // Slowly drift virtual sun path across sky
  const sunAz = clampAngle(90 + Math.sin(elapsedTicks * 0.04) * 52);
  const sunRot = clampAngle(90 + Math.cos(elapsedTicks * 0.03) * 38);
  const sunIntensity = 0.84 + Math.sin(elapsedTicks * 0.025) * 0.1;

  // Compute angular offsets between panel orientation and virtual sun
  const azErr = sunAz - prev.currentAz;
  const rotErr = sunRot - prev.currentRot;

  // Deterministic micro-ripple mimicking ADC noise without Math.random instability
  const ripple = (offset: number) => Math.round(Math.sin(elapsedTicks * 1.7 + offset) * 28);

  const baseLux = 2850 * sunIntensity;
  const gain = 18;
  const tl = clampAdc(baseLux + azErr * gain + rotErr * gain + ripple(0));
  const tr = clampAdc(baseLux - azErr * gain + rotErr * gain + ripple(1.2));
  const bl = clampAdc(baseLux + azErr * gain - rotErr * gain + ripple(2.4));
  const br = clampAdc(baseLux - azErr * gain - rotErr * gain + ripple(3.6));
  const ldr: [number, number, number, number] = [tl, tr, bl, br];

  let nextTargetAz = prev.targetAz;
  let nextTargetRot = prev.targetRot;

  if (prev.mode === 'auto') {
    // Run multiple easing sub-steps per 300ms telemetry tick (matching 20ms servo loop = ~15 steps)
    for (let s = 0; s < 3; s++) {
      const updated = computeAutoTrackTargets(ldr, nextTargetAz, nextTargetRot);
      nextTargetAz = updated.targetAz;
      nextTargetRot = updated.targetRot;
    }
  }

  // Smooth easing toward target (up to 4 degrees per 300ms visual tick for responsive UI)
  let nextCurrentAz = prev.currentAz;
  let nextCurrentRot = prev.currentRot;
  for (let s = 0; s < 4; s++) {
    nextCurrentAz = stepServoAngle(nextCurrentAz, nextTargetAz);
    nextCurrentRot = stepServoAngle(nextCurrentRot, nextTargetRot);
  }

  // Cosine alignment factor for INA219 solar panel electrical output
  const totalErrRad =
    (Math.hypot(sunAz - nextCurrentAz, sunRot - nextCurrentRot) * Math.PI) / 180;
  const alignment = Math.max(0.25, Math.cos(Math.min(Math.PI / 2.2, totalErrRad)));

  const voltage = Number((5.1 + 1.35 * alignment * sunIntensity + Math.sin(elapsedTicks * 0.7) * 0.04).toFixed(2));
  const current = Number((180 + 460 * alignment * sunIntensity + Math.cos(elapsedTicks * 0.9) * 4.5).toFixed(1));
  const power = Number((voltage * current).toFixed(2));

  const nextState: VirtualHardwareState = {
    mode: prev.mode,
    currentAz: nextCurrentAz,
    targetAz: nextTargetAz,
    currentRot: nextCurrentRot,
    targetRot: nextTargetRot,
    sunAz,
    sunRot,
    sunIntensity,
  };

  return {
    nextState,
    telemetry: {
      voltage,
      current,
      power,
      ldr,
      az: nextCurrentAz,
      rot: nextCurrentRot,
      targetAz: nextTargetAz,
      targetRot: nextTargetRot,
      mode: prev.mode,
      source: 'virtual-sim',
      timestampMs: Date.now(),
    },
  };
}

export function formatTimestamp(date: Date): string {
  const pad = (n: number, z = 2) => ('00' + n).slice(-z);
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`
  );
}

export function getDateKey(date: Date): string {
  const pad = (n: number) => ('0' + n).slice(-2);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function recordsToCSV(rows: SessionLogRow[]): string {
  const header =
    'timestamp,mode,voltage_v,current_ma,power_mw,ldr_1,ldr_2,ldr_3,ldr_4,az_deg,rot_deg\n';
  const body = rows
    .map(
      (r) =>
        `${r.timestamp},${r.mode},${r.voltage_v},${r.current_ma},${r.power_mw},${r.ldr_1},${r.ldr_2},${r.ldr_3},${r.ldr_4},${r.az_deg},${r.rot_deg}`,
    )
    .join('\n');
  return header + body;
}

export function telemetryToSessionRow(
  packet: TelemetryPacket,
  now: Date = new Date(),
): SessionLogRow {
  return {
    dateKey: getDateKey(now),
    timestamp: formatTimestamp(now),
    mode: packet.mode,
    voltage_v: Number(packet.voltage).toFixed(2),
    current_ma: Number(packet.current).toFixed(2),
    power_mw: Number(packet.power).toFixed(2),
    ldr_1: clampAdc(packet.ldr[0] ?? 0),
    ldr_2: clampAdc(packet.ldr[1] ?? 0),
    ldr_3: clampAdc(packet.ldr[2] ?? 0),
    ldr_4: clampAdc(packet.ldr[3] ?? 0),
    az_deg: clampAngle(packet.az),
    rot_deg: clampAngle(packet.rot),
  };
}

export function parseControlCommand(raw: unknown): ControlCommand | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.cmd === 'control') {
    const az = typeof obj.az === 'number' ? clampAngle(obj.az) : 90;
    const rot = typeof obj.rot === 'number' ? clampAngle(obj.rot) : 90;
    return { cmd: 'control', mode: 'manual', az, rot };
  }
  if (obj.cmd === 'mode' && (obj.mode === 'auto' || obj.mode === 'manual')) {
    return { cmd: 'mode', mode: obj.mode };
  }
  if (obj.cmd === 'home') {
    return { cmd: 'home' };
  }
  return null;
}
