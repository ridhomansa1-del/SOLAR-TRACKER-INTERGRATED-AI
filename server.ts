import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  FunctionDeclaration,
  GoogleGenAI,
  Type,
  type Content,
} from '@google/genai';
import {
  ControlCommand,
  TelemetryPacket,
  VirtualHardwareState,
  analyzeLdrMatrix,
  clampAdc,
  clampAngle,
  parseControlCommand,
  simulateVirtualHardwareStep,
} from './src/lib/trackerLogic';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

// ==================== GEMINI AI CLIENT ====================
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const setServoAnglesTool: FunctionDeclaration = {
  name: 'set_servo_angles',
  description:
    'Atur sudut servo Azimuth (horizontal, GPIO 13) dan Rotation/Elevasi (vertikal, GPIO 12) dalam mode manual (0 hingga 180 derajat).',
  parameters: {
    type: Type.OBJECT,
    properties: {
      az: {
        type: Type.INTEGER,
        description: 'Sudut Azimuth dalam derajat (0 sampai 180).',
      },
      rot: {
        type: Type.INTEGER,
        description: 'Sudut Rotation/Elevasi dalam derajat (0 sampai 180).',
      },
    },
    required: ['az', 'rot'],
  },
};

const setTrackerModeTool: FunctionDeclaration = {
  name: 'set_tracker_mode',
  description:
    'Ubah mode kerja solar tracker ESP32 antara "auto" (pelacakan otomatis berbasis 4 sensor LDR) atau "manual" (dikendalikan pengguna/AI).',
  parameters: {
    type: Type.OBJECT,
    properties: {
      mode: {
        type: Type.STRING,
        description: 'Mode operasi: "auto" atau "manual".',
      },
    },
    required: ['mode'],
  },
};

const resetServoHomeTool: FunctionDeclaration = {
  name: 'reset_servo_home',
  description:
    'Kembalikan kedua servo Azimuth dan Rotation ke posisi awal (home) di 90 derajat.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      confirm: {
        type: Type.BOOLEAN,
        description: 'Konfirmasi untuk mengembalikan servo ke 90 derajat.',
      },
    },
    required: ['confirm'],
  },
};

const aiTools = [
  {
    functionDeclarations: [
      setServoAnglesTool,
      setTrackerModeTool,
      resetServoHomeTool,
    ],
  },
];

// ==================== SERVER STATE ====================
const esp32Clients = new Set<WebSocket>();
const dashboardClients = new Set<WebSocket>();

let virtualSimEnabled = true;
let simTick = 0;
let lastHardwareTelemetryAt = 0;
let pendingHttpCommand: ControlCommand | null = null;

let simState: VirtualHardwareState = {
  mode: 'auto',
  currentAz: 90,
  targetAz: 90,
  currentRot: 90,
  targetRot: 90,
  sunAz: 112,
  sunRot: 76,
  sunIntensity: 0.88,
};

let latestTelemetry: TelemetryPacket = {
  voltage: 5.84,
  current: 425.2,
  power: 2483.17,
  ldr: [2640, 2510, 2490, 2380],
  az: 90,
  rot: 90,
  targetAz: 90,
  targetRot: 90,
  mode: 'auto',
  source: 'virtual-sim',
  timestampMs: Date.now(),
};

const telemetryHistory: TelemetryPacket[] = [];

function pushHistory(pkt: TelemetryPacket) {
  telemetryHistory.push(pkt);
  if (telemetryHistory.length > 60) {
    telemetryHistory.shift();
  }
}

function broadcastToDashboards(payload: unknown) {
  const str = JSON.stringify(payload);
  for (const client of dashboardClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(str);
    }
  }
}

function broadcastStatus() {
  const hardwareActive =
    esp32Clients.size > 0 || Date.now() - lastHardwareTelemetryAt < 5000;
  broadcastToDashboards({
    type: 'server_status',
    esp32Connected: hardwareActive,
    esp32SocketCount: esp32Clients.size,
    dashboardCount: dashboardClients.size,
    virtualSimEnabled,
  });
}

function dispatchCommandToHardware(command: ControlCommand) {
  // Forward to any connected ESP32 WebSocket clients
  const raw = JSON.stringify(command);
  for (const esp of esp32Clients) {
    if (esp.readyState === WebSocket.OPEN) {
      esp.send(raw);
    }
  }
  // Queue for HTTP-polling ESP32s
  pendingHttpCommand = command;

  // Apply to Virtual Simulator state as well so UI/test responds immediately
  if (command.cmd === 'control') {
    simState = {
      ...simState,
      mode: 'manual',
      targetAz: clampAngle(command.az),
      targetRot: clampAngle(command.rot),
    };
  } else if (command.cmd === 'mode') {
    simState = {
      ...simState,
      mode: command.mode,
    };
  } else if (command.cmd === 'home') {
    simState = {
      ...simState,
      mode: 'manual',
      targetAz: 90,
      targetRot: 90,
    };
  }

  // Optimistic broadcast if sim isn't active or hardware takes 300ms
  latestTelemetry = {
    ...latestTelemetry,
    mode:
      command.cmd === 'mode'
        ? command.mode
        : command.cmd === 'control' || command.cmd === 'home'
          ? 'manual'
          : latestTelemetry.mode,
    targetAz:
      command.cmd === 'control'
        ? clampAngle(command.az)
        : command.cmd === 'home'
          ? 90
          : latestTelemetry.targetAz,
    targetRot:
      command.cmd === 'control'
        ? clampAngle(command.rot)
        : command.cmd === 'home'
          ? 90
          : latestTelemetry.targetRot,
  };
}

function sanitizeIncomingTelemetry(raw: Record<string, unknown>): TelemetryPacket | null {
  const v = Number(raw.voltage);
  const c = Number(raw.current);
  const p = Number(raw.power);
  if (!Number.isFinite(v) || !Number.isFinite(c) || !Number.isFinite(p)) {
    return null;
  }
  const ldrArr = Array.isArray(raw.ldr) ? raw.ldr : [0, 0, 0, 0];
  const ldr: [number, number, number, number] = [
    clampAdc(Number(ldrArr[0] ?? 0)),
    clampAdc(Number(ldrArr[1] ?? 0)),
    clampAdc(Number(ldrArr[2] ?? 0)),
    clampAdc(Number(ldrArr[3] ?? 0)),
  ];
  const az = clampAngle(Number(raw.az ?? 90));
  const rot = clampAngle(Number(raw.rot ?? 90));
  const mode = raw.mode === 'manual' ? 'manual' : 'auto';

  return {
    voltage: Number(v.toFixed(2)),
    current: Number(c.toFixed(1)),
    power: Number(p.toFixed(2)),
    ldr,
    az,
    rot,
    mode,
    source: 'server-relay',
    timestampMs: Date.now(),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws, req) => {
    const reqUrl = new URL(req.url || '/ws', `http://${req.headers.host || 'localhost'}`);
    const role = reqUrl.searchParams.get('role') || 'client';

    if (role === 'esp32') {
      esp32Clients.add(ws);
      virtualSimEnabled = false;
      broadcastStatus();

      ws.on('message', (data) => {
        try {
          const parsed = JSON.parse(data.toString());
          const pkt = sanitizeIncomingTelemetry(parsed);
          if (pkt) {
            lastHardwareTelemetryAt = Date.now();
            latestTelemetry = pkt;
            pushHistory(pkt);
            broadcastToDashboards(pkt);
          }
        } catch {
          // Ignore malformed JSON frames from hardware
        }
      });

      ws.on('close', () => {
        esp32Clients.delete(ws);
        broadcastStatus();
      });
      return;
    }

    // Dashboard client (HP / Desktop)
    dashboardClients.add(ws);
    ws.send(JSON.stringify(latestTelemetry));
    ws.send(
      JSON.stringify({
        type: 'server_status',
        esp32Connected:
          esp32Clients.size > 0 || Date.now() - lastHardwareTelemetryAt < 5000,
        esp32SocketCount: esp32Clients.size,
        dashboardCount: dashboardClients.size,
        virtualSimEnabled,
      }),
    );

    ws.on('message', (data) => {
      try {
        const parsed = JSON.parse(data.toString());
        const cmd = parseControlCommand(parsed);
        if (cmd) {
          dispatchCommandToHardware(cmd);
        }
      } catch {
        // Ignore malformed control payload
      }
    });

    ws.on('close', () => {
      dashboardClients.delete(ws);
    });
  });

  // Virtual ESP32 Simulator Loop (runs every 300ms matching telemetryInterval = 300 in .ino)
  setInterval(() => {
    const hardwareActive =
      esp32Clients.size > 0 || Date.now() - lastHardwareTelemetryAt < 5000;
    if (!virtualSimEnabled || hardwareActive) {
      return;
    }
    simTick += 1;
    const { nextState, telemetry } = simulateVirtualHardwareStep(simState, simTick);
    simState = nextState;
    latestTelemetry = telemetry;
    pushHistory(telemetry);
    broadcastToDashboards(telemetry);
  }, 300);

  // ==================== API ROUTES ====================
  app.get('/api/health', (_req, res) => {
    const hardwareActive =
      esp32Clients.size > 0 || Date.now() - lastHardwareTelemetryAt < 5000;
    res.json({
      ok: true,
      esp32Connected: hardwareActive,
      esp32SocketCount: esp32Clients.size,
      dashboardCount: dashboardClients.size,
      virtualSimEnabled,
      latestTelemetry,
    });
  });

  // HTTP Telemetry Bridge for ESP32 using HTTPClient POST
  app.post('/api/esp32/telemetry', (req, res) => {
    const pkt = sanitizeIncomingTelemetry(req.body || {});
    if (!pkt) {
      res.status(400).json({ error: 'Payload telemetri tidak valid.' });
      return;
    }
    lastHardwareTelemetryAt = Date.now();
    virtualSimEnabled = false;
    latestTelemetry = pkt;
    pushHistory(pkt);
    broadcastToDashboards(pkt);

    const replyCmd = pendingHttpCommand;
    pendingHttpCommand = null;
    res.json({ ok: true, command: replyCmd });
  });

  // REST Control endpoint
  app.post('/api/command', (req, res) => {
    const cmd = parseControlCommand(req.body);
    if (!cmd) {
      res.status(400).json({ error: 'Format perintah tidak valid.' });
      return;
    }
    dispatchCommandToHardware(cmd);
    res.json({ ok: true, command: cmd });
  });

  // Toggle Virtual ESP32 Simulator
  app.post('/api/simulator/toggle', (req, res) => {
    const enabled = Boolean(req.body?.enabled);
    virtualSimEnabled = enabled;
    broadcastStatus();
    res.json({ ok: true, virtualSimEnabled });
  });

  // Gemini AI Integration (Analysis + Hardware Function Calling)
  app.post('/api/ai/chat', async (req, res) => {
    try {
      const userMessage = String(req.body?.message || '').trim();
      const clientTelemetry = req.body?.telemetry as TelemetryPacket | undefined;
      const historyInput = Array.isArray(req.body?.history)
        ? (req.body.history as Array<{ role: 'user' | 'assistant'; text: string }>)
        : [];

      if (!userMessage) {
        res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY belum dikonfigurasi. Silakan atur API key di panel Settings > Secrets.',
        });
        return;
      }

      const activeTelemetry = clientTelemetry || latestTelemetry;
      const ldrStats = analyzeLdrMatrix(activeTelemetry.ldr);
      const recentSamples = telemetryHistory.slice(-10).map((t) => ({
        v: t.voltage,
        ma: t.current,
        mw: t.power,
        az: t.az,
        rot: t.rot,
        mode: t.mode,
      }));

      const systemInstruction = `Kamu adalah Asisten Insinyur AI untuk sistem HelioTrack ESP32 Dual-Axis Solar Tracker.
Spesifikasi hardware yang terhubung:
- Mikrokontroler: ESP32
- Servo 1 (Azimuth / Horizontal): GPIO 13 (0-180 derajat, Home 90)
- Servo 2 (Rotation / Elevasi): GPIO 12 (0-180 derajat, Home 90)
- 4 Sensor Cahaya LDR (ADC 12-bit 0-4095): Top-Left GPIO 32, Top-Right GPIO 34, Bot-Left GPIO 35, Bot-Right GPIO 33. Deadband auto-tracking = 150.
- Sensor Daya INA219 (I2C SDA=21, SCL=22, kalibrasi 32V 2A): membaca Tegangan (V), Arus (mA), dan Daya (mW).

Data Telemetri Saat Ini:
- Mode: ${activeTelemetry.mode.toUpperCase()}
- Sumber Data: ${activeTelemetry.source || 'server-relay'}
- INA219: Tegangan=${activeTelemetry.voltage} V, Arus=${activeTelemetry.current} mA, Daya=${activeTelemetry.power} mW
- Posisi Servo: Azimuth=${activeTelemetry.az} deg, Rotation=${activeTelemetry.rot} deg
- LDR [TL, TR, BL, BR]: [${activeTelemetry.ldr.join(', ')}]
- Analisis LDR: Rata-rata Atas=${ldrStats.avgTop}, Bawah=${ldrStats.avgBot}, Kiri=${ldrStats.avgLeft}, Kanan=${ldrStats.avgRight} | Diff Az=${ldrStats.diffAz} (${ldrStats.azDirection}), Diff Rot=${ldrStats.diffRot} (${ldrStats.rotDirection}), Kuadran terkuat=${ldrStats.dominantQuadrant}
- 10 Sampel Terakhir: ${JSON.stringify(recentSamples)}

Tugas kamu:
1. Jawab pertanyaan pengguna dalam Bahasa Indonesia yang ringkas, teknis namun mudah dipahami di layar HP.
2. Jika pengguna meminta mengubah sudut servo, mengganti mode (auto/manual), atau mengembalikan servo ke home (90 derajat), WAJIB panggil tool function yang sesuai (set_servo_angles, set_tracker_mode, atau reset_servo_home).
3. Berikan analisis berbasis angka nyata dari INA219 dan 4 sensor LDR di atas.`;

      const contents: Content[] = [
        ...historyInput.slice(-6).map((m) => ({
          role: m.role === 'assistant' ? ('model' as const) : ('user' as const),
          parts: [{ text: m.text }],
        })),
        {
          role: 'user',
          parts: [{ text: userMessage }],
        },
      ];

      const runWithRetry = async <T,>(fn: () => Promise<T>): Promise<T> => {
        const delays = [700, 1400];
        let lastErr: unknown;
        for (let attempt = 0; attempt <= delays.length; attempt++) {
          try {
            return await fn();
          } catch (err) {
            lastErr = err;
            const msg = err instanceof Error ? err.message : String(err);
            const isTransient =
              msg.includes('503') ||
              msg.includes('UNAVAILABLE') ||
              msg.includes('429') ||
              msg.includes('RESOURCE_EXHAUSTED');
            if (!isTransient || attempt === delays.length) {
              throw err;
            }
            await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
          }
        }
        throw lastErr;
      };

      const response1 = await runWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: {
            systemInstruction,
            tools: aiTools,
          },
        }),
      );

      const executedActions: Array<{
        tool: string;
        args: Record<string, unknown>;
        result: string;
      }> = [];

      const firstCandidateContent = response1.candidates?.[0]?.content;
      const functionCalls = response1.functionCalls;

      if (functionCalls && functionCalls.length > 0 && firstCandidateContent) {
        const functionResponseParts = functionCalls.map((fc) => {
          const args = (fc.args || {}) as Record<string, unknown>;
          let execResult = 'Perintah gagal dijalankan.';

          if (fc.name === 'set_servo_angles') {
            const az = clampAngle(Number(args.az ?? 90));
            const rot = clampAngle(Number(args.rot ?? 90));
            dispatchCommandToHardware({ cmd: 'control', mode: 'manual', az, rot });
            execResult = `Servo diatur ke mode MANUAL pada Azimuth=${az}°, Rotation=${rot}°.`;
            executedActions.push({
              tool: fc.name,
              args: { az, rot },
              result: execResult,
            });
          } else if (fc.name === 'set_tracker_mode') {
            const mode = args.mode === 'manual' ? 'manual' : 'auto';
            dispatchCommandToHardware({ cmd: 'mode', mode });
            execResult = `Mode tracker diubah ke ${mode.toUpperCase()}.`;
            executedActions.push({
              tool: fc.name,
              args: { mode },
              result: execResult,
            });
          } else if (fc.name === 'reset_servo_home') {
            dispatchCommandToHardware({ cmd: 'home' });
            execResult = 'Servo dikembalikan ke posisi Home (90° Azimuth, 90° Rotation) dalam mode MANUAL.';
            executedActions.push({
              tool: fc.name,
              args: { az: 90, rot: 90 },
              result: execResult,
            });
          }

          return {
            functionResponse: {
              id: fc.id,
              name: fc.name || 'unknown',
              response: { result: execResult },
            },
          };
        });

        const response2 = await runWithRetry(() =>
          ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: [
              ...contents,
              firstCandidateContent,
              {
                role: 'user',
                parts: functionResponseParts,
              },
            ],
            config: {
              systemInstruction,
              tools: aiTools,
            },
          }),
        );

        res.json({
          reply:
            response2.text ||
            executedActions.map((a) => a.result).join(' '),
          executedActions,
        });
        return;
      }

      res.json({
        reply: response1.text || 'Tidak ada respons dari model AI.',
        executedActions,
      });
    } catch (err) {
      const rawMsg =
        err instanceof Error ? err.message : 'Terjadi kesalahan pada layanan AI.';
      let status = 500;
      let cleanMessage = rawMsg;

      if (rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE')) {
        status = 503;
        cleanMessage =
          'Server AI sedang mengalami lonjakan trafik sementara. Silakan kirim ulang pesan beberapa detik lagi.';
      } else if (rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED')) {
        status = 429;
        cleanMessage =
          'Kuota permintaan AI tercapai sementara. Periksa API key pada panel Settings > Secrets atau coba lagi sebentar lagi.';
      } else if (rawMsg.includes('403') || rawMsg.includes('API_KEY_INVALID')) {
        status = 403;
        cleanMessage =
          'API key Gemini tidak valid atau belum diatur di Settings > Secrets.';
      }
      res.status(status).json({ error: cleanMessage });
    }
  });

  // ==================== VITE / STATIC SERVING ====================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`HelioTrack ESP32 Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
