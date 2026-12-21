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
const char* MQTT_TOPIC        = "energy-monitor/yuv-968402/telemetry";
const char* MQTT_TOPIC_CONFIG = "energy-monitor/yuv-968402/config";   // backend -> device (S27)
const char* MQTT_TOPIC_STATUS = "energy-monitor/yuv-968402/status";   // "online"/"offline" (S30)

// ---- Pins ----
const int VOLTAGE_PIN = 34;
const int CURRENT_PIN = 35;
const int LED_PIN     = 2;    // FAULT (on-board LED)
const int WARN_LED_PIN= 4;    // WARNING: close to a limit (S30)

// ---- Fault limits (not const: the backend can change them over MQTT, S27) ----
float lowVoltage  = 200.0;
float highVoltage = 250.0;
float maxCurrent  = 5.0;

// ---- Hysteresis (S29): once FAULT, the value must come back this far inside the limit ----
const float HYST_VOLTAGE = 3.0;    // V
const float HYST_CURRENT = 0.2;    // A
// ---- Warning band (S30): this close to a limit but still OK ----
const float WARN_VOLTAGE = 10.0;   // V
const float WARN_CURRENT = 0.5;    // A

// ---- Timing ----
const unsigned long PUBLISH_INTERVAL_MS = 2000;
const unsigned long SAMPLE_INTERVAL_MS  = 100;   // ADC sampling for the filter (S28)

WiFiClient   wifiClient;
PubSubClient mqtt(wifiClient);

// ---- Moving average filter (S28): average of the last N ADC samples ----
const int FILTER_N = 10;
struct MovingAverage {
  int buf[FILTER_N];
  int count = 0;      // how many valid samples (grows to FILTER_N)
  int next  = 0;      // where the next sample goes (ring buffer)
  long sum  = 0;
  void add(int v) {
    if (count == FILTER_N) sum -= buf[next];   // overwrite the oldest sample
    else count++;
    buf[next] = v;
    sum += v;
    next = (next + 1) % FILTER_N;
  }
  float value() const { return count ? (float)sum / count : 0.0f; }
};
MovingAverage voltageFilter, currentFilter;

bool fault = false;                 // remembered between readings (hysteresis needs it)
unsigned long lastSample = 0;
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
    // Last Will (S30): the broker publishes "offline" for us if we vanish without saying goodbye
    if (mqtt.connect(clientId.c_str(), nullptr, nullptr, MQTT_TOPIC_STATUS, 1, true, "offline")) {
      Serial.println("MQTT connected");
      mqtt.publish(MQTT_TOPIC_STATUS, "online", true);   // retained
      mqtt.subscribe(MQTT_TOPIC_CONFIG);
    } else {
      Serial.printf("MQTT failed, rc=%d\n", mqtt.state());
    }
  }
}

// ---- Remote config (S27) ----
// Finds  "key":number  in a small JSON text. Returns false if the key is missing.
bool readNumber(const char* json, const char* key, float& out) {
  char pattern[32];
  snprintf(pattern, sizeof(pattern), "\"%s\"", key);
  const char* p = strstr(json, pattern);
  if (!p) return false;
  p = strchr(p, ':');
  if (!p) return false;
  out = atof(p + 1);
  return true;
}

void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  char text[200];
  if (length >= sizeof(text)) return;            // too big: ignore
  memcpy(text, payload, length);
  text[length] = '\0';

  float lo = lowVoltage, hi = highVoltage, amp = maxCurrent;
  readNumber(text, "low_voltage", lo);
  readNumber(text, "high_voltage", hi);
  readNumber(text, "max_current", amp);

  // Never trust remote input: accept only sane values
  if (lo < 100 || hi > 300 || lo >= hi || amp <= 0 || amp > 20) {
    Serial.println("Config rejected");
    return;
  }
  lowVoltage = lo; highVoltage = hi; maxCurrent = amp;
  Serial.printf("Config updated: %.1f..%.1f V, max %.2f A\n", lowVoltage, highVoltage, maxCurrent);
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  pinMode(WARN_LED_PIN, OUTPUT);
  analogReadResolution(12);          // ADC range 0..4095
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMqttMessage);
  WiFi.begin(WIFI_SSID, WIFI_PASS);  // start connecting; ensureConnected() handles retries
}

void loop() {
  ensureConnected();
  mqtt.loop();

  // Sample often, publish rarely: the filter smooths ADC noise (S28)
  if (millis() - lastSample >= SAMPLE_INTERVAL_MS) {
    lastSample = millis();
    voltageFilter.add(analogRead(VOLTAGE_PIN));
    currentFilter.add(analogRead(CURRENT_PIN));
  }

  // Non-blocking timer: publish every 2 s without delay()
  if (millis() - lastPublish >= PUBLISH_INTERVAL_MS && voltageFilter.count > 0) {
    lastPublish = millis();

    // 1. Filtered ADC -> "physical" values (simulated calibration)
    float voltage = 180.0 + (voltageFilter.value() / 4095.0) * 80.0;   // 180..260 V
    float current = (currentFilter.value() / 4095.0) * 8.0;            // 0..8 A
    float power   = voltage * current;                                 // DC: P = V x I

    // 2. Fault detection with hysteresis (S29): no flicker around the limit
    bool outOfRange = voltage < lowVoltage || voltage > highVoltage || current > maxCurrent;
    bool backInside = voltage >= lowVoltage + HYST_VOLTAGE && voltage <= highVoltage - HYST_VOLTAGE
                      && current <= maxCurrent - HYST_CURRENT;
    if (!fault && outOfRange) fault = true;
    else if (fault && backInside) fault = false;

    // Warning (S30): still OK but near a limit
    bool warning = !fault && (voltage < lowVoltage + WARN_VOLTAGE || voltage > highVoltage - WARN_VOLTAGE
                              || current > maxCurrent - WARN_CURRENT);
    digitalWrite(LED_PIN, fault ? HIGH : LOW);
    digitalWrite(WARN_LED_PIN, warning ? HIGH : LOW);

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
