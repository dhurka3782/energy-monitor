#include <Arduino.h>
// Smart Energy Monitor - ESP32 firmware (Wokwi simulation)
// Pot 1 (GPIO34) = voltage sensor, Pot 2 (GPIO35) = current sensor.
// Simulated values only - NOT real electrical measurements.

#include <WiFi.h>
#include <PubSubClient.h>

// ---- Network ----
const char* WIFI_SSID = "Wokwi-GUEST";
const char* WIFI_PASS = "";
const char* MQTT_HOST = "broker.hivemq.com";   // public broker: testing only
const int   MQTT_PORT = 1883;
// Change the unique part! Anyone can subscribe to a public broker topic.
const char* MQTT_TOPIC = "energy-monitor/yuv-968402/telemetry";

// ---- Pins ----
const int VOLTAGE_PIN = 34;
const int CURRENT_PIN = 35;
const int LED_PIN     = 2;

// ---- Fault limits ----
const float LOW_VOLTAGE  = 200.0;
const float HIGH_VOLTAGE = 250.0;
const float MAX_CURRENT  = 5.0;

// ---- Timing ----
const unsigned long PUBLISH_INTERVAL_MS = 2000;

WiFiClient   wifiClient;
PubSubClient mqtt(wifiClient);

unsigned long lastPublish = 0;
unsigned long previousEnergyTime = 0;
float energyKWh = 0;

// ---- Reconnect (non-blocking) ----
const unsigned long RETRY_INTERVAL_MS = 5000;   // wait between connection attempts
unsigned long lastWiFiTry = 0;
unsigned long lastMqttTry = 0;

// Called every loop(). Never blocks, so sensing + LED keep working while offline.
void ensureConnected() {
  unsigned long now = millis();

  if (WiFi.status() != WL_CONNECTED) {
    if (now - lastWiFiTry >= RETRY_INTERVAL_MS) {
      lastWiFiTry = now;
      Serial.println("WiFi down, reconnecting...");
      WiFi.disconnect();
      WiFi.begin(WIFI_SSID, WIFI_PASS);
    }
    return;                                      // no Wi-Fi -> MQTT cannot work
  }

  if (!mqtt.connected() && now - lastMqttTry >= RETRY_INTERVAL_MS) {
    lastMqttTry = now;
    Serial.println("MQTT down, reconnecting...");
    String clientId = "EnergyMonitor-" + String((uint32_t)ESP.getEfuseMac(), HEX);
    if (mqtt.connect(clientId.c_str())) Serial.println("MQTT connected");
    else Serial.printf("MQTT failed, rc=%d\n", mqtt.state());
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  analogReadResolution(12);          // ADC range 0..4095
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  WiFi.begin(WIFI_SSID, WIFI_PASS);  // start connecting; ensureConnected() handles retries
}

void loop() {
  ensureConnected();
  mqtt.loop();

  // Non-blocking timer: publish every 2 s without delay()
  if (millis() - lastPublish >= PUBLISH_INTERVAL_MS) {
    lastPublish = millis();

    // 1. Read ADC and convert to "physical" values (simulated calibration)
    int voltageRaw = analogRead(VOLTAGE_PIN);
    int currentRaw = analogRead(CURRENT_PIN);
    float voltage = 180.0 + (voltageRaw / 4095.0) * 80.0;   // 180..260 V
    float current = (currentRaw / 4095.0) * 8.0;            // 0..8 A
    float power   = voltage * current;                      // DC: P = V x I

    // 2. Fault detection
    bool fault = voltage < LOW_VOLTAGE || voltage > HIGH_VOLTAGE || current > MAX_CURRENT;
    digitalWrite(LED_PIN, fault ? HIGH : LOW);

    // 3. Energy: kW x hours since last reading
    unsigned long now = millis();
    if (previousEnergyTime != 0) {
      float elapsedHours = (now - previousEnergyTime) / 3600000.0;
      energyKWh += (power / 1000.0) * elapsedHours;
    }
    previousEnergyTime = now;

    // 4. Build JSON and publish
    char payload[256];
    snprintf(payload, sizeof(payload),
             "{\"voltage\":%.2f,\"current\":%.2f,\"power\":%.2f,"
             "\"energy_kwh\":%.6f,\"status\":\"%s\",\"uptime_ms\":%lu}",
             voltage, current, power, energyKWh,
             fault ? "FAULT" : "NORMAL", now);

    if (mqtt.connected()) mqtt.publish(MQTT_TOPIC, payload);   // offline: skip, keep measuring
    Serial.println(payload);
  }
}
