# 5G-SMART Energy Management System
### Autonomous Edge-IoT Energy Monitor, Analysis & Multi-Fault Protection Gateway

An industrial-grade, single-page Energy Management System and firmware that runs locally on your **ESP32** hardware. The system creates its own Wi-Fi Access Point (`SmartEnergy-5G`) and serves a responsive, dark-mode, glassmorphic dashboard directly to any smartphone, tablet, or laptop at `http://192.168.4.1` with **zero internet connection required**.

---

## 🎯 Configured for Your Exact Hardware

| Hardware Component | ESP32 GPIO Pin | Description / Circuit Parameters |
| :--- | :--- | :--- |
| **ACS712 Current Sensor** | `GPIO 34` | ADC1_CH6 &bull; 10k + 10k divider (Factor 2.0) &bull; Auto-calibrated zero |
| **Voltage Sensor Module** | `GPIO 35` | ADC1_CH7 &bull; 8.333x total divider (5:1 internal + 10k/15k external) |
| **DHT22 Sensor** | `GPIO 4` | Temperature & Humidity &bull; 2-second non-blocking sampling |
| **Relay Module** | `GPIO 26` | Active LOW (`LOW = ON`, `HIGH = OFF`) |
| **Push Button** | `GPIO 27` | Debounced input with internal `INPUT_PULLUP` &bull; Relay toggle & trip reset |
| **Green Status LED** | `GPIO 18` | Active during normal operation |
| **Yellow Status LED** | `GPIO 19` | Active during temperature warning ($\ge 40.0^\circ\text{C}$) |
| **Red Status LED** | `GPIO 23` | Active during protection trip ($I \ge 4\text{A}, P \ge 20\text{W}, T \ge 50^\circ\text{C}$) |
| **SSD1306 OLED Display** | `GPIO 21` (SDA)<br>`GPIO 22` (SCL) | 128×64 I2C monochrome screen (Address `0x3C`) |

---

## 📸 Key Features & Dashboard Sections

```
+---------------------------------------------------------------------------------------+
|  5G-SMART ENERGY MANAGEMENT SYSTEM                                                    |
|  [ESP32 Online]  [AP: SmartEnergy-5G]  [Uptime: 01:24:12]  [Condition: NORMAL]        |
+---------------------------------------------------------------------------------------+
| SECTION B: REAL-TIME MONITORING                                                       |
|  [ Voltage: 5.86 V ]  [ Current: 0.95 A ]  [ Power: 5.57 W ]  [ Temp: 31.0 °C ]       |
+---------------------------------------------------------------------------------------+
| SECTION C: ENERGY ANALYSIS                                                            |
|  - Accumulated: 0.124 Wh (Σ P·Δt/3600)   - Equivalent: 0.0001 kWh                     |
|  - Projected Daily: 0.1337 kWh/day       - Editable Tariff: [₹8.00] / kWh             |
|  - Daily Cost: ₹1.07                     - Monthly Cost (30-day): ₹32.08              |
+---------------------------------------------------------------------------------------+
| SECTION D: LOAD ANALYSIS                                                              |
|  - Power: 5.57 W / Max: 20.00 W          - Load Utilization: 27.85%                   |
|  - Relay State: CLOSED (ON)              - Circuit Animation: [⚡ Active]              |
+---------------------------------------------------------------------------------------+
| SECTION E: GRAPHICAL ANALYSIS (Zero-Dependency Offline HTML5 Canvas)                 |
|  [ Chart 1: Power vs Time ] [ Chart 2: V & I vs Time ] [ Chart 3: Energy Wh vs Time ]  |
+---------------------------------------------------------------------------------------+
| SECTION F: SYSTEM HEALTH & ALERTS                                                     |
|  - Protection Matrix: Green LED 18, Yellow LED 19, Red LED 23                         |
|  - Real-Time Event Audit Table           - CSV Data Export Button                     |
+---------------------------------------------------------------------------------------+
| SECTION G: HARDWARE CONTROL PANEL                                                     |
|  - Relay Switches: [ TURN LOAD ON ] [ TURN LOAD OFF ]                                 |
|  - Autonomous Threshold Config: Max W, Max A, Temp Warn, Temp Trip                   |
|  - Last Action Feedback Log Banner                                                    |
+---------------------------------------------------------------------------------------+
```

---

## 📁 Project Directory Structure

```
5G-SMART-ENERGY-MANAGEMENT/
├── ESP32_Firmware/
│   └── EnergyDashboard.ino       # Updated code with AP, WebServer REST API & LittleFS
├── Dashboard/
│   ├── index.html                # Responsive, industrial dark-mode single-page UI
│   ├── style.css                 # Glassmorphic CSS styling & animations
│   ├── script.js                 # Real-time polling, canvas charting & calculations
│   └── data/                     # LittleFS flash directory containing web assets
│       ├── index.html
│       ├── style.css
│       └── script.js
├── Documentation/
│   ├── README.md                 # Master project documentation
│   ├── Hardware_Connections.md   # Pinout schematics, resistor math & wiring diagrams
│   └── Calculations.md           # Mathematical derivations & sensor transfer functions
└── Testing/
    └── Test_Cases.md             # 12 comprehensive validation & verification test suites
```

---

## 🚀 How to Run

### Step 1: Flash Firmware
1. Open [`ESP32_Firmware/EnergyDashboard.ino`](../ESP32_Firmware/EnergyDashboard.ino) in Arduino IDE.
2. Ensure you have the standard libraries installed:
   - `Adafruit SSD1306`
   - `Adafruit GFX Library`
   - `DHT sensor library`
3. Click **Upload**.

### Step 2: Upload Web Dashboard to Flash (LittleFS)
- Use the **Arduino ESP32 LittleFS Filesystem Uploader** tool to upload the `Dashboard/data/` folder directly to the ESP32 flash memory.

### Step 3: Connect
1. Connect your phone or laptop to Wi-Fi SSID: `SmartEnergy-5G` (Password: `Password123`).
2. Open any web browser and go to:
   ```
   http://192.168.4.1
   ```

---

## 💻 Standalone Offline Simulation / Preview
You can also open [`Dashboard/index.html`](../Dashboard/index.html) directly in any web browser without needing the ESP32 connected to evaluate the complete interactive UI immediately.
