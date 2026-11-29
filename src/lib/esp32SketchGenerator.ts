export function generateServerRelaySketch(serverHost: string, isHttps: boolean): string {
  const cleanHost = serverHost.replace(/^https?:\/\//, '').replace(/\/$/, '') || 'your-server-domain.com';
  const wsPort = isHttps ? 443 : 3000;
  const useSslLine = isHttps
    ? `  webSocket.beginSSL("${cleanHost}", ${wsPort}, "/ws?role=esp32");`
    : `  webSocket.begin("${cleanHost}", ${wsPort}, "/ws?role=esp32");`;

  return `#include <WiFi.h>
#include <WebSocketsClient.h>
#include <ESP32Servo.h>
#include <Wire.h>
#include <Adafruit_INA219.h>
#include <ArduinoJson.h>

// ==================== 1. KONFIGURASI WI-FI & SERVER ====================
const char* ssid     = "ppp";
const char* password = "11111111";

// ==================== 2. PEMETAAN PIN HARDWARE ====================
const int PIN_SERVO_AZ  = 13; // Servo Azimuth (Horizontal)
const int PIN_SERVO_ROT = 12; // Servo Rotation / Elevasi (Vertikal)

const int PIN_LDR_TL = 32; // Sensor Cahaya 1: Atas-Kiri
const int PIN_LDR_TR = 34; // Sensor Cahaya 2: Atas-Kanan
const int PIN_LDR_BL = 35; // Sensor Cahaya 3: Bawah-Kiri
const int PIN_LDR_BR = 33; // Sensor Cahaya 4: Bawah-Kanan

// ==================== 3. OBJEK & VARIABEL SISTEM ====================
WebSocketsClient webSocket;
Adafruit_INA219 ina219;

Servo servoAz;
Servo servoRot;

String currentMode = "auto";
int currentAz  = 90;
int targetAz   = 90;
int currentRot = 90;
int targetRot  = 90;

float voltage_v  = 0.0;
float current_ma = 0.0;
float power_mw   = 0.0;
int ldrVals[4]   = {0, 0, 0, 0}; // [TL, TR, BL, BR]

unsigned long lastServoStep = 0;
const int servoStepInterval = 20;

unsigned long lastTelemetrySend = 0;
const int telemetryInterval = 300;

void onWebSocketEvent(WStype_t type, uint8_t * payload, size_t length) {
  if (type == WStype_CONNECTED) {
    Serial.println("[WS] Terhubung ke Server HelioTrack!");
  } else if (type == WStype_TEXT) {
    StaticJsonDocument<256> doc;
    DeserializationError err = deserializeJson(doc, payload, length);
    if (err) return;

    const char* cmd = doc["cmd"];
    if (!cmd) return;

    if (strcmp(cmd, "control") == 0) {
      currentMode = "manual";
      if (doc.containsKey("az"))  targetAz  = constrain((int)doc["az"], 0, 180);
      if (doc.containsKey("rot")) targetRot = constrain((int)doc["rot"], 0, 180);
    } else if (strcmp(cmd, "mode") == 0) {
      const char* m = doc["mode"];
      if (m) currentMode = String(m);
    } else if (strcmp(cmd, "home") == 0) {
      currentMode = "manual";
      targetAz  = 90;
      targetRot = 90;
    }
  }
}

void setup() {
  Serial.begin(115200);

  ESP32PWM::allocateTimer(0);
  ESP32PWM::allocateTimer(1);
  servoAz.setPeriodHertz(50);
  servoRot.setPeriodHertz(50);
  servoAz.attach(PIN_SERVO_AZ, 500, 2400);
  servoRot.attach(PIN_SERVO_ROT, 500, 2400);
  servoAz.write(currentAz);
  servoRot.write(currentRot);

  Wire.begin(21, 22);
  if (!ina219.begin()) {
    Serial.println("Gagal inisialisasi INA219! Cek kabel SDA/SCL.");
  } else {
    ina219.setCalibration_32V_2A();
  }

  WiFi.begin(ssid, password);
  Serial.print("Menghubungkan ke Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\\nWi-Fi Terhubung! IP: " + WiFi.localIP().toString());

${useSslLine}
  webSocket.onEvent(onWebSocketEvent);
  webSocket.setReconnectInterval(3000);
}

void loop() {
  webSocket.loop();

  voltage_v  = ina219.getBusVoltage_V();
  current_ma = ina219.getCurrent_mA();
  power_mw   = ina219.getPower_mW();

  ldrVals[0] = analogRead(PIN_LDR_TL);
  ldrVals[1] = analogRead(PIN_LDR_TR);
  ldrVals[2] = analogRead(PIN_LDR_BL);
  ldrVals[3] = analogRead(PIN_LDR_BR);

  if (currentMode == "auto") {
    int avgTop   = (ldrVals[0] + ldrVals[1]) / 2;
    int avgBot   = (ldrVals[2] + ldrVals[3]) / 2;
    int avgLeft  = (ldrVals[0] + ldrVals[2]) / 2;
    int avgRight = (ldrVals[1] + ldrVals[3]) / 2;

    int deadband = 150;

    int diffAz = avgLeft - avgRight;
    if (abs(diffAz) > deadband) {
      if (diffAz > 0 && targetAz < 180) targetAz++;
      else if (diffAz < 0 && targetAz > 0) targetAz--;
    }

    int diffRot = avgTop - avgBot;
    if (abs(diffRot) > deadband) {
      if (diffRot > 0 && targetRot < 180) targetRot++;
      else if (diffRot < 0 && targetRot > 0) targetRot--;
    }
  }

  if (millis() - lastServoStep >= servoStepInterval) {
    lastServoStep = millis();
    if (currentAz < targetAz) { currentAz++; servoAz.write(currentAz); }
    else if (currentAz > targetAz) { currentAz--; servoAz.write(currentAz); }

    if (currentRot < targetRot) { currentRot++; servoRot.write(currentRot); }
    else if (currentRot > targetRot) { currentRot--; servoRot.write(currentRot); }
  }

  if (millis() - lastTelemetrySend >= telemetryInterval) {
    lastTelemetrySend = millis();

    StaticJsonDocument<256> doc;
    doc["voltage"] = round(voltage_v * 100.0) / 100.0;
    doc["current"] = round(current_ma * 10.0) / 10.0;
    doc["power"]   = round(power_mw * 100.0) / 100.0;

    JsonArray ldrArr = doc.createNestedArray("ldr");
    ldrArr.add(ldrVals[0]);
    ldrArr.add(ldrVals[1]);
    ldrArr.add(ldrVals[2]);
    ldrArr.add(ldrVals[3]);

    doc["az"]   = currentAz;
    doc["rot"]  = currentRot;
    doc["mode"] = currentMode;

    String jsonOut;
    serializeJson(doc, jsonOut);
    webSocket.sendTXT(jsonOut);
  }
}`;
}

export function generateHttpBridgeSnippet(serverUrl: string): string {
  const cleanUrl = serverUrl.replace(/\/$/, '');
  return `// Alternatif HTTP POST (jika tidak memakai library WebSocketsClient):
// Kirim POST ke ${cleanUrl}/api/esp32/telemetry setiap 300ms
// Server akan membalas JSON perintah kontrol terbaru:
// {"cmd":"control","mode":"manual","az":120,"rot":75} atau {"cmd":"mode","mode":"auto"}

#include <HTTPClient.h>
// Di dalam loop():
if (WiFi.status() == WL_CONNECTED) {
  HTTPClient http;
  http.begin("${cleanUrl}/api/esp32/telemetry");
  http.addHeader("Content-Type", "application/json");
  int code = http.POST(jsonOut);
  if (code == 200) {
    String reply = http.getString();
    // Parse JSON reply untuk memperbarui targetAz, targetRot, dan currentMode
  }
  http.end();
}`;
}
