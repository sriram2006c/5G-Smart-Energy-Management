# 5G-Smart Energy Management System

**Autonomous Edge-IoT Energy Monitor, Cost Analyzer & Multi-Fault Protection Gateway**

An embedded energy monitoring and protection gateway built on **ESP32** that measures real-time voltage, current, active power, accumulated energy (`Wh` / `kWh`), and ambient temperature/humidity. The device creates a standalone Wi-Fi Access Point (`SmartEnergy-5G`) and serves a dark-mode responsive dashboard directly from flash (`PROGMEM` / `LittleFS`) at `http://192.168.4.1` with zero external cloud or internet dependencies.

---

## Hardware Architecture & Pinout

| Module | ESP32 GPIO | Details |
|---|---|---|
| **ACS712 Current Sensor (5 A)** | `GPIO 34` (`ADC1_CH6`) | 10kΩ + 10kΩ voltage divider (Factor 2.0), auto zero-current calibration |
| **Voltage Sensor Module** | `GPIO 35` (`ADC1_CH7`) | 8.333× total scaling (5:1 module divider + 10kΩ/15kΩ external divider) |
| **DHT22 Temp & Humidity** | `GPIO 4` | Non-blocking 2-second sampling interval |
| **Relay Load Switch** | `GPIO 26` | Active-LOW (`LOW = ON`, `HIGH = OFF`) |
| **Manual Override Button** | `GPIO 27` | `INPUT_PULLUP` with debounce — toggles relay & resets protection trips |
| **Status LEDs (Normal / Warn / Trip)** | `GPIO 18 / 19 / 23` | Visual fault state matrix |
| **SSD1306 OLED (128×64)** | `GPIO 21 (SDA), 22 (SCL)` | Local telemetry readout (`0x3C`) |

> **Ongoing Hardware Iteration:** A low-cost sub-₹500 architecture redesign migrating from ESP32 to **Raspberry Pi Pico (RP2040)** is also documented in the project roadmap to meet university hardware constraints.

---

## Repository Structure

```text
5G-Smart-Energy-Management/
├── ESP32_Firmware/
│   ├── EnergyDashboard.ino       # Standalone Wi-Fi AP, DNS captive portal, WebServer & protection logic
│   └── DashboardData.h           # Gzipped web dashboard embedded in PROGMEM
├── Dashboard/
│   ├── index.html                # Single-page industrial telemetry & control UI
│   ├── style.css                 # Dark glassmorphic styling
│   ├── script.js                 # Live REST polling, HTML5 canvas charting & tariff calculator
│   └── data/                     # LittleFS-ready web assets
├── Documentation/
│   ├── README.md                 # System overview & dashboard layout
│   ├── Hardware_Connections.md   # Pinout schematics & resistor divider math
│   └── Calculations.md           # Sensor transfer functions & energy integration formulas
└── Testing/
    └── Test_Cases.md             # 12 hardware/software validation test cases
```

---

## Protection Thresholds (Runtime Configurable)
- **Over-Current Trip:** $I \ge 4.0\text{ A}$
- **Over-Power Trip:** $P \ge 20.0\text{ W}$
- **Thermal Warning / Cutoff:** $T \ge 40.0^\circ\text{C}$ (Warning LED) / $T \ge 50.0^\circ\text{C}$ (Trip Cutoff)
- **Energy & Tariff:** $\text{Wh} = \sum P \cdot \Delta t / 3600$ with live daily/monthly ₹ cost projection.

---

## Getting Started
1. Open `ESP32_Firmware/EnergyDashboard.ino` in **Arduino IDE** with `Adafruit SSD1306`, `Adafruit GFX`, and `DHT sensor library` installed.
2. Flash to an ESP32 DevKit.
3. Connect to Wi-Fi SSID `SmartEnergy-5G` and visit `http://192.168.4.1` (or open `Dashboard/index.html` directly in a browser for offline UI evaluation).

---

## Development Note
Hardware architecture, pin mapping (`ACS712`, voltage divider, `DHT22`, relay thresholds), validation test cases, and the sub-₹500 RP2040 redesign requirements were designed by **Sriram C.**; the ESP32 firmware and embedded web dashboard were built using **AI-assisted prototyping**.
