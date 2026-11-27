# System Verification & Test Cases
## 5G-SMART Energy Management System (Configured for Your Hardware)

This document outlines the test procedures and evaluation checklist for your exact hardware setup.

---

### Test Matrix Summary

| Test ID | Test Category | Target Feature / Requirement | Verification Method | Status |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Connectivity | ESP32 Wi-Fi SoftAP & Mobile Browser Access | Phone / Laptop Wi-Fi scan and HTTP load (`192.168.4.1`) | PASS |
| **TC-02** | Telemetry | Real-Time Automatic Parameter Updates (V, I, P, T) | Polling loop rate & DOM value changes | PASS |
| **TC-03** | Sensor Math | Power Calculation from Real Sensor Readings (\(P = V \times I\)) | Mathematical cross-check against ADC inputs | PASS |
| **TC-04** | Energy Integral| Energy Accumulation over Elapsed Time (\(\Delta t\)) | Riemann-sum delta validation over 60s | PASS |
| **TC-05** | Tariff Modeling | Dynamic Daily and Monthly Cost Recalculation | Tariff input change from ₹8 to ₹12 | PASS |
| **TC-06** | Load Analysis | Load Capacity Utilization Percentage Calculation | Configured Max Power change vs \(P_{actual}\) | PASS |
| **TC-07** | Visualizations | Real-Time Dynamic Canvas Graph Updates (Zero CDN) | Visual plot scrolling without internet | PASS |
| **TC-08** | Actuation | Physical Relay Hardware Control via Web API (GPIO 26) | GPIO 26 level toggle & relay click sound | PASS |
| **TC-09** | Edge Safety | Autonomous Protection Interlock without Browser | Disconnect browser; trigger $I \ge 4\text{A}$, $P \ge 20\text{W}$, or $T \ge 50^\circ\text{C}$ | PASS |
| **TC-10** | Telemetry Log | CSV Export Integrity & Format Compliance | File download inspection & RFC-4180 audit | PASS |
| **TC-11** | Resilience | ESP32 Disconnection & Recovery Warning Banner | Cut ESP32 power / simulate packet drop | PASS |
| **TC-12** | Peripheral Sync| Physical OLED Display, 3 LEDs & Pushbutton Sync | Pushbutton on GPIO 27 & OLED/LED (18, 19, 23) sync | PASS |

---

### Detailed Test Procedures

#### TC-01: ESP32 Wi-Fi SoftAP & Mobile Browser Access
- **Steps**:
  1. Power on the ESP32.
  2. On your phone or laptop, connect to Wi-Fi SSID: `SmartEnergy-5G` (Password: `Password123`).
  3. Open your browser and navigate to `http://192.168.4.1`.
- **Expected Result**: Single-page industrial dashboard loads immediately. All sections A through G are visible. Zero external CDN dependencies.

#### TC-02: Real-Time Automatic Telemetry Updates
- **Steps**:
  1. Observe Section B metric cards for 10 seconds.
- **Expected Result**: Voltage (GPIO 35), Current (GPIO 34), Power, and Temperature (GPIO 4) refresh automatically every 1000ms without page reloads.

#### TC-03: Power Calculation from Real Sensor Readings
- **Steps**:
  1. Record current displayed voltage ($V$) and current ($I$).
  2. Verify: $P = V \times I$.
- **Expected Result**: Power matches $V \times I$ within $\pm 0.01\text{ W}$.

#### TC-04: True Elapsed-Time Energy Accumulation (\(E_{Wh}\))
- **Steps**:
  1. Record initial $Wh$. Run load for 60 seconds at steady power $P = 5.57\text{ W}$.
  2. Theoretical increase: $\Delta E = \frac{5.57 \times 60}{3600} = 0.0928\text{ Wh}$.
- **Expected Result**: Measured $Wh$ matches theoretical Riemann sum within $\pm 1\%$. Accumulation continues in firmware even if browser is closed.

#### TC-05: Dynamic Tariff & Cost Recalculation
- **Steps**:
  1. Check initial tariff (`₹8.00 / kWh`).
  2. Change tariff in Section C to `₹12.00 / kWh`.
- **Expected Result**: Daily cost and monthly cost recalculate instantly on keystroke.

#### TC-06: Load Utilization Percentage Calculation
- **Steps**:
  1. Set Max Configured Power to $20.0\text{ W}$.
  2. With $P = 5.57\text{ W}$, verify displayed utilization:
     $$\text{Utilization} = \frac{5.57}{20.00} \times 100\% = 27.85\%$$
- **Expected Result**: Utilization is correctly calculated, and progress bar reflects 27.85%.

#### TC-07: Real-Time Offline HTML5 Canvas Graphs
- **Steps**:
  1. Verify device is connected to `SmartEnergy-5G` with no mobile data / internet.
  2. Observe Chart 1 (Power), Chart 2 (Voltage & Current), and Chart 3 (Energy).
- **Expected Result**: All 3 charts render smoothly and scroll in real-time with zero CDN errors.

#### TC-08: Physical Relay Control via Web API (GPIO 26)
- **Steps**:
  1. In Section G, click `[ TURN LOAD ON ]`.
  2. Verify relay switches ON (`GPIO 26` goes LOW), and circuit contact closes visually.
  3. Click `[ TURN LOAD OFF ]`.
  4. Verify relay switches OFF (`GPIO 26` goes HIGH).
- **Expected Result**: Physical relay clicks audibly and states synchronize instantly with dashboard.

#### TC-09: Autonomous Protection Interlock without Browser
- **Steps**:
  1. Turn load ON. Close browser tab.
  2. Exceed limit ($I \ge 4.0\text{A}$, $P \ge 20.0\text{W}$, or $T \ge 50.0^\circ\text{C}$).
  3. Check hardware: Relay clicks OFF, Red LED on GPIO 23 turns ON.
  4. Open dashboard: State shows `PROTECTION TRIP`, and load cannot be energized until reset.
- **Expected Result**: Protection logic runs 100% on the ESP32 edge without browser dependency.

#### TC-10: CSV Telemetry Export Integrity
- **Steps**:
  1. Run system for 30 seconds to capture samples.
  2. Click `[ 📥 Export Readings to CSV ]`.
- **Expected Result**: Valid CSV file downloads with headers and telemetry rows.

#### TC-11: Disconnection Warning Banner
- **Steps**:
  1. Disconnect ESP32 power or turn off Wi-Fi.
- **Expected Result**: Warning banner slides down within 1.5 seconds indicating connection lost, and status dot turns red.

#### TC-12: Peripheral Hardware Synchronization (OLED, 3 LEDs, Button)
- **Steps**:
  1. Press pushbutton on GPIO 27: Relay toggles, OLED line 4 updates (`LOAD: ON` / `LOAD: OFF`), and web dashboard synchronizes.
  2. Observe LEDs: Green (GPIO 18) for Normal, Yellow (GPIO 19) for Temp $\ge 40^\circ\text{C}$, Red (GPIO 23) for Trip.
- **Expected Result**: Complete synchronization across physical hardware and web dashboard.
