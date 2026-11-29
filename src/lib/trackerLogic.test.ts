import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeLdrMatrix,
  clampAngle,
  computeAutoTrackTargets,
  parseControlCommand,
  recordsToCSV,
  simulateVirtualHardwareStep,
  stepServoAngle,
  telemetryToSessionRow,
} from './trackerLogic';

test('clampAngle bounds degrees between 0 and 180', () => {
  assert.equal(clampAngle(-25), 0);
  assert.equal(clampAngle(240), 180);
  assert.equal(clampAngle(90.6), 91);
  assert.equal(clampAngle(Number.NaN), 90);
});

test('computeAutoTrackTargets respects deadband of 150 and tracks brighter side', () => {
  // Left brighter than right by > 150 -> azimuth increases; Top brighter than bottom -> rot increases
  const res1 = computeAutoTrackTargets([3000, 2400, 2600, 2000], 90, 90, 150);
  assert.equal(res1.targetAz, 91);
  assert.equal(res1.targetRot, 91);

  // Within deadband -> no change
  const res2 = computeAutoTrackTargets([2500, 2450, 2480, 2440], 90, 90, 150);
  assert.equal(res2.targetAz, 90);
  assert.equal(res2.targetRot, 90);

  // Right and bottom brighter -> both decrease
  const res3 = computeAutoTrackTargets([1800, 2600, 2300, 3200], 45, 45, 150);
  assert.equal(res3.targetAz, 44);
  assert.equal(res3.targetRot, 44);
});

test('stepServoAngle moves 1 degree per step toward target', () => {
  assert.equal(stepServoAngle(90, 95), 91);
  assert.equal(stepServoAngle(90, 80), 89);
  assert.equal(stepServoAngle(90, 90), 90);
});

test('analyzeLdrMatrix detects dominant quadrant and directional diffs', () => {
  const analysis = analyzeLdrMatrix([3400, 2100, 2200, 1900], 150);
  assert.equal(analysis.dominantQuadrant, 'Top-Left (32)');
  assert.equal(analysis.azDirection, 'left');
  assert.equal(analysis.rotDirection, 'up');
  assert.equal(analysis.azActive, true);
  assert.equal(analysis.rotActive, true);
});

test('recordsToCSV matches ESP32 CSV schema', () => {
  const row = telemetryToSessionRow(
    {
      voltage: 6.123,
      current: 410.45,
      power: 2513.19,
      ldr: [2800, 2750, 2600, 2550],
      az: 112,
      rot: 74,
      mode: 'auto',
    },
    new Date('2026-11-29T10:15:30.250Z'),
  );
  const csv = recordsToCSV([row]);
  const lines = csv.split('\n');
  assert.equal(lines[0], 'timestamp,mode,voltage_v,current_ma,power_mw,ldr_1,ldr_2,ldr_3,ldr_4,az_deg,rot_deg');
  assert.match(lines[1], /,auto,6\.12,410\.45,2513\.19,2800,2750,2600,2550,112,74$/);
});

test('parseControlCommand validates and clamps ESP32 WebSocket commands', () => {
  assert.deepEqual(parseControlCommand({ cmd: 'control', az: 200, rot: -10 }), {
    cmd: 'control',
    mode: 'manual',
    az: 180,
    rot: 0,
  });
  assert.deepEqual(parseControlCommand({ cmd: 'mode', mode: 'auto' }), {
    cmd: 'mode',
    mode: 'auto',
  });
  assert.deepEqual(parseControlCommand({ cmd: 'home' }), { cmd: 'home' });
  assert.equal(parseControlCommand({ cmd: 'unknown' }), null);
});

test('simulateVirtualHardwareStep computes valid INA219 and LDR telemetry', () => {
  const { nextState, telemetry } = simulateVirtualHardwareStep(
    {
      mode: 'auto',
      currentAz: 90,
      targetAz: 90,
      currentRot: 90,
      targetRot: 90,
      sunAz: 110,
      sunRot: 80,
      sunIntensity: 0.9,
    },
    10,
  );
  assert.ok(telemetry.voltage > 0);
  assert.ok(telemetry.current > 0);
  assert.ok(telemetry.power > 0);
  assert.equal(telemetry.ldr.length, 4);
  assert.ok(nextState.currentAz >= 0 && nextState.currentAz <= 180);
});
