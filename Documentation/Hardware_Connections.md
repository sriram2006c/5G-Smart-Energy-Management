# Hardware Connections & Wiring Guide
## 5G-SMART Energy Management System (Configured for Your Hardware)

This document reflects the exact hardware pinout, sensor divider ratios, and LED configuration used in your system.

---

### 1. Master GPIO Pin Mapping Table

| Component | ESP32 Pin | Function / Direction | Operating Voltage | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **ACS712 Current Sensor** | `GPIO 34` | ADC1_CH6 (Analog Input) | 0 – 3.3 V | 10k + 10k voltage divider (Factor: 2.0) |
| **Voltage Sensor Module** | `GPIO 35` | ADC1_CH7 (Analog Input) | 0 – 3.3 V | 5:1 internal + 10k/15k external (Factor: 8.333) |
| **DHT22 Temperature Sensor**| `GPIO 4` | Bidirectional Digital | 3.3 V | 4.7kΩ – 10kΩ pull-up to 3.3V |
| **Relay Control Module** | `GPIO 26` | Digital Output | 3.3 V / 5 V Logic | Active LOW (`LOW = ON`, `HIGH = OFF`) |
| **Manual Pushbutton** | `GPIO 27` | Digital Input (`INPUT_PULLUP`)| 3.3 V (Pulled HIGH)| Connects to GND on press (Debounced) |
| **Green Status LED** | `GPIO 18` | Digital Output | 3.3 V via 220Ω | Normal operation |
| **Yellow Status LED** | `GPIO 19` | Digital Output | 3.3 V via 220Ω | Temperature warning ($\ge 40.0^\circ\text{C}$) |
| **Red Status LED** | `GPIO 23` | Digital Output | 3.3 V via 220Ω | Protection trip active |
| **SSD1306 OLED (SDA)** | `GPIO 21` | I2C Data | 3.3 V | Address: `0x3C` |
| **SSD1306 OLED (SCL)** | `GPIO 22` | I2C Clock | 3.3 V | 400 kHz Fast-mode I2C |

---

### 2. Sensor Interfacing & Signal Conditioning

#### A. ACS712 Current Sensor (GPIO 34)
- **Sensor Type**: Allegro ACS712-05B ($185\text{ mV/A}$ sensitivity).
- **Divider Network**: 10kΩ + 10kΩ voltage divider on the output pin to safely scale the $0 - 5\text{V}$ sensor output down to the $0 - 2.5\text{V}$ range compatible with ESP32 ADC:
  $$\text{Divider Factor} = \frac{10\text{k} + 10\text{k}}{10\text{k}} = 2.0$$
- **Automatic Offset Calibration**: The firmware runs `calibrateACS712()` at boot with 2000 samples while the load relay is held OFF to lock in the true quiescent zero-voltage level ($V_{zero} \approx 2.396\text{ V}$).

```
Load Power Source (+) ------> [ IP+ Terminal ]
Load Device (+)       <------ [ IP- Terminal ]

ACS712 VCC (5V)       ------> ESP32 VIN (5V Rail)
ACS712 GND            ------> ESP32 GND
ACS712 OUT            ------> 10kΩ Resistor ---> GPIO 34 (ADC1_CH6)
                                        |
                                       10kΩ
                                        |
                                       GND
```

#### B. Voltage Sensor Module (GPIO 35)
- **Divider Network**: Combines standard 5:1 internal module divider with an external 10kΩ / 15kΩ resistor divider:
  $$\text{Sensor Factor} = 5.0 \times \left( \frac{10\text{k} + 15\text{k}}{15\text{k}} \right) = 5.0 \times 1.6667 = 8.333$$
- **Measurement**: Samples via `analogReadMilliVolts(VOLTAGE_PIN)` with 100-sample averaging.

```
DC Bus Voltage (+)    ------> [ VCC Terminal ]
DC Bus Return (-)     ------> [ GND Terminal ]
Divider Signal Out    ------> ESP32 GPIO 35 (ADC1_CH7)
Divider Ground        ------> ESP32 GND
```

#### C. 3-Color Status LEDs (GPIO 18, 19, 23)
- **Green LED (GPIO 18)**: Illuminates during normal, safe operation.
- **Yellow LED (GPIO 19)**: Illuminates when ambient/heatsink temperature reaches or exceeds **40.0°C**.
- **Red LED (GPIO 23)**: Illuminates when an autonomous emergency trip occurs (Current $\ge 4.0\text{ A}$, Power $\ge 20.0\text{ W}$, or Temperature $\ge 50.0^\circ\text{C}$).

```
ESP32 GPIO 18 ------> 220Ω Resistor ------> [Green LED Anode (+)] ------> GND
ESP32 GPIO 19 ------> 220Ω Resistor ------> [Yellow LED Anode (+)] ------> GND
ESP32 GPIO 23 ------> 220Ω Resistor ------> [Red LED Anode (+)]   ------> GND
```

#### D. Relay Actuator & Pushbutton (GPIO 26, 27)
- **Relay (GPIO 26)**: Active LOW optocoupler relay module (`LOW = ON`, `HIGH = OFF`).
- **Pushbutton (GPIO 27)**: Configured with internal `INPUT_PULLUP`. Momentary press toggles load ON/OFF. If a trip condition was triggered and cleared, pressing the button safely resets the protection latch.

```
ESP32 GPIO 26 ------> Relay Module IN pin
ESP32 GPIO 27 ------> Pushbutton Terminal 1
ESP32 GND     ------> Pushbutton Terminal 2
```

---

### 3. OLED Pinout (GPIO 21, 22)
- **Display**: SSD1306 0.96" 128×64 I2C OLED at address `0x3C`.
- **Wiring**:
  - `VCC` -> 3.3V
  - `GND` -> GND
  - `SDA` -> `GPIO 21`
  - `SCL` -> `GPIO 22`
