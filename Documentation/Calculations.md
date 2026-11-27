# Mathematical Derivations & Calculations Reference
## 5G-SMART Energy Management System (Configured for Your Hardware)

This document provides complete mathematical derivations and sensor transfer functions tailored specifically to your hardware components and resistor networks.

---

### 1. True Elapsed-Time Energy Accumulation (\(E_{Wh}\))

Energy accumulation is calculated both on the **ESP32 microcontroller edge** and mirrored on the client dashboard using discrete **Riemann-sum numerical integration over true elapsed time (\(\Delta t\))**:

$$E_{Wh} = \sum_{i=1}^{n} \frac{P_i \times \Delta t_i}{3600}$$

Where:
- $P_i$ = Instantaneous active power at sample $i$ in Watts ($W = V \times I$).
- $\Delta t_i$ = Exact elapsed time between sensor samples:
  $$\Delta t_i = \frac{t_i - t_{i-1}}{3600000.0} \text{ hours} \quad (\text{using ESP32 } \texttt{millis()} \text{ timer})$$
- Accumulation only increments when the relay is energized (`loadOn == true`) and protection is not tripped.

#### Kilowatt-Hours (\(kWh\)):
$$E_{kWh} = \frac{E_{Wh}}{1000}$$

---

### 2. Daily Energy Projected Estimate (\(E_{day}\))

#### Mathematical Extrapolation:
Given measured continuous power draw $P = 5.57\text{ W}$:

$$E_{day} = \frac{P_{avg} \times 24\text{ hours}}{1000\text{ W/kW}} = \frac{5.57 \times 24}{1000} = 0.13368\text{ kWh/day}$$

- **Important Distinction**: This represents a projected 24-hour continuous estimate, clearly distinguished from historical accumulated energy ($E_{Wh}$).

---

### 3. Dynamic Electricity Tariff & Cost Projections

- Initial tariff: **₹8.00 / kWh** (editable directly in dashboard).

#### Daily Cost Estimation:
$$\text{Daily Cost} = E_{day} \times \text{Tariff} = 0.13368 \times 8.00 = \text{₹}1.07\text{ / day}$$

#### Monthly Cost Projection (30-Day Billing Cycle):
$$\text{Monthly Cost} = \text{Daily Cost} \times 30 = 1.0694 \times 30 = \text{₹}32.08\text{ / month}$$

---

### 4. Load Capacity Utilization vs. Electrical Efficiency

- **Load Capacity Utilization**:
  $$\text{Utilization (\%)} = \left( \frac{P_{actual}}{P_{max}} \right) \times 100\%$$
  With $P_{actual} = 5.57\text{ W}$ and $P_{max} = 20.00\text{ W}$:
  $$\text{Utilization} = \frac{5.57}{20.00} \times 100\% = 27.85\%$$

- *Design note: This metric monitors electrical stress against the branch capacity limit ($20\text{ W}$), not thermodynamic/power transfer efficiency ($\frac{P_{out}}{P_{in}}$).*

---

### 5. ACS712 Current Sensor Transfer Function (GPIO 34)

- Sensor: ACS712-05B ($185\text{ mV/A}$ sensitivity)
- External Divider: 10kΩ + 10kΩ divider $\rightarrow$ $\text{Factor} = 2.0$

#### Measurement Pipeline:
1. Sample pin voltage using ESP32 calibrated ADC:
   $$V_{pin} = \frac{\texttt{analogReadMilliVolts(ACS\_PIN)}}{1000.0} \text{ Volts}$$
2. Scale up through the 2x divider network:
   $$V_{sensor} = V_{pin} \times 2.0$$
3. Compute current relative to startup zero-current baseline ($V_{zero} \approx 2.396\text{ V}$):
   $$I = \frac{|V_{sensor} - V_{zero}|}{0.185\text{ V/A}}$$
   *(Values $< 0.05\text{ A}$ are suppressed to eliminate quiescent noise floor)*.

---

### 6. Voltage Sensor Transfer Function (GPIO 35)

- Network: 5:1 internal resistor divider + 10k/15k external divider:
  $$\text{Multiplier} = 5.0 \times \left( \frac{10\text{k} + 15\text{k}}{15\text{k}} \right) = 5.0 \times 1.6667 = 8.333$$

#### Measurement Pipeline:
$$V_{bus} = \left( \frac{\texttt{analogReadMilliVolts(VOLTAGE\_PIN)}}{1000.0} \right) \times 8.333 \times \text{Calibration Factor}$$
