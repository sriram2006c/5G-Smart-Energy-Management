/*
 * =====================================================================================
 *  5G-SMART ENERGY MANAGEMENT SYSTEM — ESP32 FIRMWARE
 * =====================================================================================
 *  ZERO-DEPENDENCY STANDALONE ACCESS POINT & EMBEDDED DASHBOARD (NO LITTLEFS NEEDED!)
 *  The entire responsive HTML, CSS, and JS dashboard is embedded directly into PROGMEM
 *  flash memory as a high-speed GZIP asset. Simply click "Upload" in Arduino IDE!
 *
 *  Hardware Connections (Your Exact Hardware):
 *    - ACS712 Current Sensor   : GPIO 34 (ADC1_CH6 with 10k + 10k divider)
 *    - Voltage Sensor Module   : GPIO 35 (ADC1_CH7 with 8.333x total divider)
 *    - DHT22 Temperature/Hum   : GPIO 4  (Pull-up to 3.3V)
 *    - Relay Module (Active L) : GPIO 26 (LOW = ON, HIGH = OFF)
 *    - Push Button (Override)  : GPIO 27 (INPUT_PULLUP)
 *    - Green LED (Normal)      : GPIO 18
 *    - Yellow LED (Warning)    : GPIO 19 (Temperature >= 40°C)
 *    - Red LED (Trip)          : GPIO 23 (Protection Active)
 *    - OLED SSD1306 (128x64)   : I2C SDA = GPIO 21, SCL = GPIO 22 (0x3C)
 * =====================================================================================
 */

#include <WiFi.h>
#include <WebServer.h>
#include <DNSServer.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <DHT.h>
#include "DashboardData.h" // Embedded Gzip Dashboard in PROGMEM

// ==================================================
// PIN CONFIGURATION (Your Exact Hardware Pins)
// ==================================================
#define ACS_PIN       34
#define VOLTAGE_PIN   35
#define DHT_PIN        4
#define RELAY_PIN     26
#define BUTTON_PIN    27

#define GREEN_LED     18
#define YELLOW_LED    19
#define RED_LED       23

// ==================================================
// OLED CONFIGURATION
// ==================================================
#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64
#define OLED_ADDRESS 0x3C

Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, -1);
bool oledFound = false;

// ==================================================
// DHT22 CONFIGURATION
// ==================================================
#define DHT_TYPE DHT22
DHT dht(DHT_PIN, DHT_TYPE);
bool dhtValid = false;

// ==================================================
// SENSOR CALIBRATION (Your Exact Values)
// ==================================================
const float ACS_SENSITIVITY = 0.185;       // ACS712 5A = 185 mV/A
const float ACS_DIVIDER_FACTOR = 2.0;      // 10k + 10k divider on ACS pin
float ACS_ZERO_VOLTAGE = 2.396;            // Measured automatically at boot

const float VOLTAGE_SENSOR_FACTOR = 8.333; // 5:1 internal + 10k/15k external divider
float VOLTAGE_CALIBRATION = 1.0;           // Multimeter calibration multiplier

// ==================================================
// PROTECTION LIMITS (Configurable via Web API)
// ==================================================
float MAX_CURRENT    = 4.0;       // Amperes
float MAX_POWER      = 20.0;      // Watts
float TEMP_WARNING   = 40.0;      // Celsius
float TEMP_CUTOFF    = 50.0;      // Celsius
float TARIFF_PER_KWH = 8.00;      // Currency per kWh (₹8.00 default)

// ==================================================
// SYSTEM VARIABLES
// ==================================================
bool loadOn = false;
bool protectionActive = false;
String tripReason = "NONE";

float voltage = 0.0;
float current = 0.0;
float power = 0.0;
float temperature = 0.0;
float humidity = 0.0;
float energyWh = 0.0;

unsigned long lastSensorRead = 0;
unsigned long lastDHTRead = 0;
unsigned long lastEnergyUpdate = 0;
unsigned long lastDisplayUpdate = 0;
unsigned long lastSerialUpdate = 0;
unsigned long bootMillis = 0;

String lastControlAction = "System initialized. Hardware armed.";

// Relay module logic (Active LOW)
const int RELAY_ON  = LOW;
const int RELAY_OFF = HIGH;

// ==================================================
// WI-FI ACCESS POINT & DNS CAPTIVE PORTAL
// ==================================================
const char* AP_SSID     = "SmartEnergy-5G";
const char* AP_PASSWORD = "Password123";
const IPAddress AP_IP(192, 168, 4, 1);
const IPAddress AP_GATEWAY(192, 168, 4, 1);
const IPAddress AP_SUBNET(255, 255, 255, 0);

const byte DNS_PORT = 53;
DNSServer dnsServer;
WebServer server(80);

// Forward Declarations
void setLoad(bool state, const String& source = "Hardware");
void calibrateACS712();
float readCurrent();
float readVoltage();
void readDHT();
void readSensors();
void calculateEnergy();
void checkProtection();
void checkButton();
void updateLEDs();
void updateOLED();
void printSerial();
void initWiFiAndServer();
void handleRoot();
void handleGetData();
void handlePostRelay();
void handlePostConfig();
void handleResetEnergy();
void handleResetTrip();
void handleNotFound();

// ==================================================
// RELAY CONTROL
// ==================================================
void setLoad(bool state, const String& source) {
  if (state && protectionActive) {
    lastControlAction = "ON rejected: Protection active (" + tripReason + ")";
    Serial.println(F("[SAFETY] Turn ON rejected: Protection active!"));
    return;
  }

  loadOn = state;
  digitalWrite(RELAY_PIN, loadOn ? RELAY_ON : RELAY_OFF);
  lastControlAction = "Load turned " + String(loadOn ? "ON" : "OFF") + " via " + source;
}

// ==================================================
// ACS712 CALIBRATION (Startup Zero-Voltage Sampling)
// ==================================================
void calibrateACS712() {
  Serial.println(F("\n[CALIBRATION] ACS712 Zero Calibration"));
  Serial.println(F("Ensuring load is OFF during calibration..."));

  setLoad(false, "Calibration");

  float total = 0.0;
  const int CAL_SAMPLES = 1000;
  for (int i = 0; i < CAL_SAMPLES; i++) {
    float pinVoltage = analogReadMilliVolts(ACS_PIN) / 1000.0;
    float sensorVoltage = pinVoltage * ACS_DIVIDER_FACTOR;
    total += sensorVoltage;
    delayMicroseconds(500);
  }

  ACS_ZERO_VOLTAGE = total / CAL_SAMPLES;
  Serial.print(F("ACS712 Zero Voltage: "));
  Serial.print(ACS_ZERO_VOLTAGE, 3);
  Serial.println(F(" V"));
  Serial.println(F("Calibration completed."));
}

// ==================================================
// SENSOR READINGS (Optimized for High Web Responsiveness)
// ==================================================
float readCurrent() {
  // 100 samples with 50us interval = 5ms total (ultra-responsive, zero web server lag)
  const int samples = 100;
  float total = 0.0;

  for (int i = 0; i < samples; i++) {
    float pinVoltage = analogReadMilliVolts(ACS_PIN) / 1000.0;
    float sensorVoltage = pinVoltage * ACS_DIVIDER_FACTOR;
    total += sensorVoltage;
    delayMicroseconds(50);
  }

  float averageVoltage = total / samples;
  float measuredCurrent = (averageVoltage - ACS_ZERO_VOLTAGE) / ACS_SENSITIVITY;
  measuredCurrent = fabs(measuredCurrent);

  // Suppress zero-current noise floor
  if (measuredCurrent < 0.05) {
    measuredCurrent = 0.0;
  }

  return measuredCurrent;
}

float readVoltage() {
  // 50 samples with 50us interval = 2.5ms total
  const int samples = 50;
  float total = 0.0;

  for (int i = 0; i < samples; i++) {
    float pinVoltage = analogReadMilliVolts(VOLTAGE_PIN) / 1000.0;
    total += pinVoltage;
    delayMicroseconds(50);
  }

  float averagePinVoltage = total / samples;
  float measuredVoltage = averagePinVoltage * VOLTAGE_SENSOR_FACTOR * VOLTAGE_CALIBRATION;
  return measuredVoltage;
}

void readDHT() {
  if (millis() - lastDHTRead >= 2000) {
    lastDHTRead = millis();
    float newTemperature = dht.readTemperature();
    float newHumidity = dht.readHumidity();

    if (!isnan(newTemperature) && !isnan(newHumidity)) {
      temperature = newTemperature;
      humidity = newHumidity;
      dhtValid = true;
    } else {
      dhtValid = false;
      Serial.println(F("[WARN] DHT22 reading error!"));
    }
  }
}

void readSensors() {
  voltage = readVoltage();
  current = readCurrent();
  power = voltage * current;
  readDHT();
}

// ==================================================
// ENERGY CALCULATION (Elapsed-Time Riemann Sum)
// ==================================================
void calculateEnergy() {
  unsigned long now = millis();

  if (lastEnergyUpdate == 0) {
    lastEnergyUpdate = now;
    return;
  }

  float elapsedHours = (now - lastEnergyUpdate) / 3600000.0;
  lastEnergyUpdate = now;

  if (loadOn && !protectionActive) {
    energyWh += power * elapsedHours;
  }
}

// ==================================================
// PROTECTION SYSTEM (Autonomous Edge Interlock)
// ==================================================
void checkProtection() {
  bool overCurrent = current >= MAX_CURRENT;
  bool overPower = power >= MAX_POWER;
  bool overTemperature = dhtValid && temperature >= TEMP_CUTOFF;

  if (overCurrent || overPower || overTemperature) {
    if (!protectionActive || loadOn) {
      protectionActive = true;
      setLoad(false, "AUTOMATIC PROTECTION TRIP");

      if (overCurrent) tripReason = "OVERCURRENT";
      else if (overPower) tripReason = "OVERPOWER";
      else if (overTemperature) tripReason = "OVERHEAT";

      Serial.println(F("\n!!! ENERGY PROTECTION TRIP !!!"));
      if (overCurrent) Serial.println(F("Fault: Over-current detected!"));
      if (overPower) Serial.println(F("Fault: Over-power detected!"));
      if (overTemperature) Serial.println(F("Fault: High temperature cutoff!"));
    }
  }
}

// ==================================================
// PUSH BUTTON (Debounced Toggle & Trip Clear)
// ==================================================
void checkButton() {
  static bool lastButtonState = HIGH;
  static unsigned long lastDebounce = 0;

  bool buttonState = digitalRead(BUTTON_PIN);

  if (buttonState != lastButtonState) {
    lastDebounce = millis();
  }

  if ((millis() - lastDebounce) > 50) {
    static bool buttonHandled = false;

    if (buttonState == LOW && !buttonHandled) {
      buttonHandled = true;

      if (protectionActive) {
        if (current < MAX_CURRENT && power < MAX_POWER && (!dhtValid || temperature < TEMP_CUTOFF)) {
          protectionActive = false;
          tripReason = "NONE";
          lastControlAction = "Protection reset via physical button";
          Serial.println(F("[BUTTON] Protection cleared by button press."));
        } else {
          Serial.println(F("[BUTTON] Cannot reset: Fault condition still present!"));
        }
      } else {
        setLoad(!loadOn, "Physical Pushbutton");
        Serial.println(loadOn ? F("LOAD TURNED ON") : F("LOAD TURNED OFF"));
      }
    }

    if (buttonState == HIGH) {
      buttonHandled = false;
    }
  }

  lastButtonState = buttonState;
}

// ==================================================
// LED STATUS (3-LED System: Green / Yellow / Red)
// ==================================================
void updateLEDs() {
  digitalWrite(GREEN_LED, LOW);
  digitalWrite(YELLOW_LED, LOW);
  digitalWrite(RED_LED, LOW);

  if (protectionActive) {
    digitalWrite(RED_LED, HIGH);
  } else if (dhtValid && temperature >= TEMP_WARNING) {
    digitalWrite(YELLOW_LED, HIGH);
  } else {
    digitalWrite(GREEN_LED, HIGH);
  }
}

// ==================================================
// OLED DISPLAY (Hardware Screen + Live IP Display)
// ==================================================
void updateOLED() {
  if (!oledFound || (millis() - lastDisplayUpdate < 1000)) {
    return;
  }
  lastDisplayUpdate = millis();

  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);

  display.setCursor(0, 0);
  display.println(F("5G SMART ENERGY SYSTEM"));
  display.drawLine(0, 9, 127, 9, SSD1306_WHITE);

  display.setCursor(0, 13);
  display.printf("V: %.2fV  I: %.2fA", voltage, current);

  display.setCursor(0, 24);
  display.printf("P: %.2fW  ", power);
  if (dhtValid) display.printf("%.1fC", temperature);
  else display.print(F("T:ERR"));

  display.setCursor(0, 35);
  display.printf("E: %.3f Wh", energyWh);

  display.setCursor(0, 46);
  if (protectionActive) {
    display.print(F("TRIP: "));
    display.print(tripReason);
  } else if (loadOn) {
    float util = (MAX_POWER > 0) ? (power / MAX_POWER) * 100.0 : 0.0;
    display.printf("LOAD: ON (%.0f%%)", util);
  } else {
    display.print(F("LOAD: OFF"));
  }

  display.setCursor(0, 56);
  display.print(F("IP: 192.168.4.1"));

  display.display();
}

// ==================================================
// SERIAL MONITOR
// ==================================================
void printSerial() {
  if (millis() - lastSerialUpdate < 2000) {
    return;
  }
  lastSerialUpdate = millis();

  Serial.println(F("\n================================"));
  Serial.println(F("5G SMART ENERGY MANAGEMENT"));
  Serial.println(F("================================"));
  Serial.printf("Voltage       : %.2f V\n", voltage);
  Serial.printf("Current       : %.3f A\n", current);
  Serial.printf("Power         : %.2f W\n", power);
  if (dhtValid) {
    Serial.printf("Temperature   : %.1f C\n", temperature);
    Serial.printf("Humidity      : %.1f %%\n", humidity);
  } else {
    Serial.println(F("Temperature   : SENSOR ERROR"));
  }
  Serial.printf("Energy        : %.4f Wh\n", energyWh);
  Serial.printf("Load Status   : %s\n", loadOn ? "ON" : "OFF");
  Serial.printf("System Status : %s\n", protectionActive ? "PROTECTION TRIP" : "NORMAL");
  Serial.printf("Dashboard URL : http://192.168.4.1\n");
  Serial.println(F("================================"));
}

// ==================================================
// WI-FI & EMBEDDED DASHBOARD WEB SERVER
// ==================================================
void initWiFiAndServer() {
  WiFi.persistent(false);
  WiFi.disconnect(true);
  delay(100);

  WiFi.mode(WIFI_AP);
  WiFi.softAPConfig(AP_IP, AP_GATEWAY, AP_SUBNET);
  bool apSuccess = WiFi.softAP(AP_SSID, AP_PASSWORD);

  if (apSuccess) {
    Serial.println(F("\n--------------------------------------------"));
    Serial.println(F(">>> ESP32 WI-FI ACCESS POINT ACTIVE! <<<"));
    Serial.print(F("SSID        : ")); Serial.println(AP_SSID);
    Serial.print(F("Password    : ")); Serial.println(AP_PASSWORD);
    Serial.print(F("Dashboard   : http://")); Serial.println(WiFi.softAPIP());
    Serial.println(F("--------------------------------------------"));
  } else {
    Serial.println(F("[ERROR] Failed to start SoftAP!"));
  }

  // Start Captive Portal DNS Server (redirects all requests to 192.168.4.1)
  dnsServer.start(DNS_PORT, "*", AP_IP);

  // Web routes
  server.on("/", HTTP_GET, handleRoot);
  server.on("/index.html", HTTP_GET, handleRoot);
  server.on("/api/data", HTTP_GET, handleGetData);
  server.on("/api/relay", HTTP_POST, handlePostRelay);
  server.on("/api/config", HTTP_POST, handlePostConfig);
  server.on("/api/reset-energy", HTTP_POST, handleResetEnergy);
  server.on("/api/reset-trip", HTTP_POST, handleResetTrip);

  // Captive Portal probes redirection
  server.on("/generate_204", HTTP_GET, handleRoot);
  server.on("/fwlink", HTTP_GET, handleRoot);
  server.onNotFound(handleNotFound);

  server.begin();
  Serial.println(F("[HTTP] Embedded Web Server started on port 80."));
}

void handleRoot() {
  server.sendHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  server.sendHeader("Pragma", "no-cache");
  server.sendHeader("Expires", "-1");
  server.sendHeader("Content-Encoding", "gzip");
  server.send_P(200, "text/html", (const char*)DASHBOARD_HTML_GZ, DASHBOARD_HTML_GZ_LEN);
}

void handleGetData() {
  unsigned long uptime = (millis() - bootMillis) / 1000;
  float loadUtil = (MAX_POWER > 0) ? (power / MAX_POWER) * 100.0 : 0.0;

  String statusStr = "NORMAL";
  if (protectionActive) statusStr = "PROTECTION";
  else if (dhtValid && temperature >= TEMP_WARNING) statusStr = "WARNING";

  String json = "{";
  json += "\"voltage\":" + String(voltage, 2) + ",";
  json += "\"current\":" + String(current, 3) + ",";
  json += "\"power\":" + String(power, 2) + ",";
  json += "\"temperature\":" + String(temperature, 1) + ",";
  json += "\"humidity\":" + String(humidity, 1) + ",";
  json += "\"dht_valid\":" + String(dhtValid ? "true" : "false") + ",";
  json += "\"energy_wh\":" + String(energyWh, 4) + ",";
  json += "\"energy_kwh\":" + String(energyWh / 1000.0, 5) + ",";
  json += "\"relay\":" + String(loadOn ? "true" : "false") + ",";
  json += "\"status\":\"" + statusStr + "\",";
  json += "\"trip_reason\":\"" + tripReason + "\",";
  json += "\"load_util\":" + String(loadUtil, 1) + ",";
  json += "\"max_power\":" + String(MAX_POWER, 1) + ",";
  json += "\"max_current\":" + String(MAX_CURRENT, 2) + ",";
  json += "\"temp_warn\":" + String(TEMP_WARNING, 1) + ",";
  json += "\"temp_trip\":" + String(TEMP_CUTOFF, 1) + ",";
  json += "\"tariff\":" + String(TARIFF_PER_KWH, 2) + ",";
  json += "\"uptime\":" + String(uptime) + ",";
  json += "\"last_action\":\"" + lastControlAction + "\",";
  json += "\"free_heap\":" + String(ESP.getFreeHeap());
  json += "}";

  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.send(200, "application/json", json);
}

void handlePostRelay() {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  String stateParam = server.arg("state");

  if (server.hasArg("plain")) {
    String body = server.arg("plain");
    if (body.indexOf("\"on\"") >= 0 || body.indexOf("'on'") >= 0) stateParam = "on";
    else if (body.indexOf("\"off\"") >= 0 || body.indexOf("'off'") >= 0) stateParam = "off";
  }

  if (stateParam.equalsIgnoreCase("on")) {
    setLoad(true, "Web REST API");
  } else if (stateParam.equalsIgnoreCase("off")) {
    setLoad(false, "Web REST API");
  } else {
    server.send(400, "application/json", "{\"error\":\"Use ?state=on or ?state=off\"}");
    return;
  }

  String json = "{\"success\":true,\"relay\":" + String(loadOn ? "true" : "false") +
                ",\"status\":\"" + (protectionActive ? "PROTECTION" : "NORMAL") + "\"}";
  server.send(200, "application/json", json);
}

void handlePostConfig() {
  server.sendHeader("Access-Control-Allow-Origin", "*");

  if (server.hasArg("plain")) {
    String body = server.arg("plain");
    int pIdx = body.indexOf("\"max_power\":");
    if (pIdx >= 0) MAX_POWER = body.substring(pIdx + 12).toFloat();

    int iIdx = body.indexOf("\"current_limit\":");
    if (iIdx >= 0) MAX_CURRENT = body.substring(iIdx + 16).toFloat();

    int twIdx = body.indexOf("\"temp_warn\":");
    if (twIdx >= 0) TEMP_WARNING = body.substring(twIdx + 12).toFloat();

    int ttIdx = body.indexOf("\"temp_trip\":");
    if (ttIdx >= 0) TEMP_CUTOFF = body.substring(ttIdx + 12).toFloat();

    int tfIdx = body.indexOf("\"tariff\":");
    if (tfIdx >= 0) TARIFF_PER_KWH = body.substring(tfIdx + 9).toFloat();

    lastControlAction = "Thresholds updated via Web API";
  }
  server.send(200, "application/json", "{\"success\":true,\"message\":\"Configuration updated\"}");
}

void handleResetEnergy() {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  energyWh = 0.0;
  lastEnergyUpdate = millis();
  lastControlAction = "Accumulated Wh reset via Web API";
  Serial.println(F("[API] Energy Wh counter reset to 0.000"));
  server.send(200, "application/json", "{\"success\":true,\"message\":\"Energy reset to 0.000 Wh\"}");
}

void handleResetTrip() {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  if (current < MAX_CURRENT && power < MAX_POWER && (!dhtValid || temperature < TEMP_CUTOFF)) {
    protectionActive = false;
    tripReason = "NONE";
    lastControlAction = "Protection latch reset via Web API";
    Serial.println(F("[API] Protection cleared via API."));
    server.send(200, "application/json", "{\"success\":true,\"status\":\"NORMAL\"}");
  } else {
    server.send(400, "application/json", "{\"success\":false,\"error\":\"Cannot reset: Fault conditions still present\"}");
  }
}

void handleNotFound() {
  // Captive portal fallback: Redirect any unknown path to root dashboard
  server.sendHeader("Location", "http://192.168.4.1/", true);
  server.send(302, "text/plain", "");
}

// ==================================================
// SETUP
// ==================================================
void setup() {
  Serial.begin(115200);

  // Initialize Pin Modes
  pinMode(RELAY_PIN, OUTPUT);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(GREEN_LED, OUTPUT);
  pinMode(YELLOW_LED, OUTPUT);
  pinMode(RED_LED, OUTPUT);

  // Keep relay OFF during startup
  digitalWrite(RELAY_PIN, RELAY_OFF);
  digitalWrite(GREEN_LED, LOW);
  digitalWrite(YELLOW_LED, LOW);
  digitalWrite(RED_LED, LOW);

  analogReadResolution(12);
  analogSetPinAttenuation(ACS_PIN, ADC_11db);
  analogSetPinAttenuation(VOLTAGE_PIN, ADC_11db);

  Wire.begin(21, 22);
  dht.begin();

  // Initialize OLED
  if (!display.begin(SSD1306_SWITCHCAPVCC, OLED_ADDRESS)) {
    Serial.println(F("[WARN] OLED initialization failed!"));
  } else {
    oledFound = true;
    display.clearDisplay();
    display.setTextSize(1);
    display.setTextColor(SSD1306_WHITE);
    display.setCursor(10, 15);
    display.println(F("5G SMART ENERGY"));
    display.setCursor(10, 30);
    display.println(F("WiFi SoftAP Starting"));
    display.setCursor(10, 45);
    display.println(F("IP: 192.168.4.1"));
    display.display();
  }

  // 1. Start Wi-Fi AP & Web Server FIRST (immediate availability!)
  initWiFiAndServer();

  // 2. Read initial DHT values
  float initialTemp = dht.readTemperature();
  float initialHumidity = dht.readHumidity();
  if (!isnan(initialTemp) && !isnan(initialHumidity)) {
    temperature = initialTemp;
    humidity = initialHumidity;
    dhtValid = true;
  }

  // 3. Calibrate ACS712 zero voltage
  calibrateACS712();

  lastEnergyUpdate = millis();
  lastSensorRead = millis();
  bootMillis = millis();

  Serial.println(F("\n>>> SYSTEM FULLY OPERATIONAL <<<"));
  Serial.println(F("Connect laptop to 'SmartEnergy-5G' and visit http://192.168.4.1"));
}

// ==================================================
// MAIN LOOP (Non-blocking & High Performance)
// ==================================================
void loop() {
  // Handle DNS requests (Captive Portal)
  dnsServer.processNextRequest();

  // Handle Web Server client connections
  server.handleClient();

  // Check hardware push button (instant debounce)
  checkButton();

  // Non-blocking sensor reading & protection loop every 100ms
  unsigned long now = millis();
  if (now - lastSensorRead >= 100) {
    lastSensorRead = now;
    readSensors();
    checkProtection();
    calculateEnergy();
    updateLEDs();
  }

  // Update physical OLED screen every 1000ms
  updateOLED();

  // Periodic Serial debug output every 2000ms
  printSerial();
}
