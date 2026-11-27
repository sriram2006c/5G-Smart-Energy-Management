/**
 * ===================================================================
 * 5G-SMART ENERGY MANAGEMENT SYSTEM - CLIENT DASHBOARD LOGIC
 * High-Precision Telemetry, Elapsed-Time Energy Sum, Offline Canvas Charts
 * Configured for User's Exact Hardware Configuration
 * ===================================================================
 */

(function () {
  'use strict';

  // --- Configuration & Endpoints ---
  const CONFIG = {
    pollIntervalMs: 1000,
    apiEndpoints: {
      data: '/api/data',
      relay: '/api/relay',
      config: '/api/config',
      resetEnergy: '/api/reset-energy',
      resetTrip: '/api/reset-trip'
    },
    defaultTariff: 8.00,
    defaultMaxPower: 20.00,
    defaultMaxCurrent: 4.00,
    defaultTempWarn: 40.0,
    defaultTempTrip: 50.0,
    maxHistorySamples: 120 // 2 minutes @ 1 sample/sec
  };

  // --- System State ---
  const state = {
    connected: false,
    isSimulation: false,
    lastPollTime: null,
    uptimeSeconds: 0,
    tariff: CONFIG.defaultTariff,
    maxConfiguredPower: CONFIG.defaultMaxPower,
    currentLimit: CONFIG.defaultMaxCurrent,
    tempWarnLimit: CONFIG.defaultTempWarn,
    tempTripLimit: CONFIG.defaultTempTrip,

    // Real-time parameters
    voltage: 5.86,
    current: 0.95,
    power: 5.57,
    temperature: 31.0,
    humidity: 50.0,
    dhtValid: true,
    energyWh: 0.000,
    relayState: false,
    systemCondition: 'NORMAL',
    tripReason: 'NONE',

    // Energy calculation tracking
    lastEnergyTimestamp: null,
    powerSampleSum: 0,
    powerSampleCount: 0,

    // Time-series history buffers for graphs and CSV export
    history: [],
    selectedTimeWindow: 30, // seconds

    // Last control feedback
    lastActionMessage: 'System initialized. Ready for hardware telemetry stream.'
  };

  // --- DOM Element References ---
  const DOM = {
    offlineBanner: document.getElementById('offline-banner'),
    targetIp: document.getElementById('target-ip'),
    badgeConnection: document.getElementById('badge-connection'),
    valConnection: document.getElementById('val-connection'),
    badgeWifi: document.getElementById('badge-wifi'),
    valWifi: document.getElementById('val-wifi'),
    valUptime: document.getElementById('val-uptime'),
    badgeCondition: document.getElementById('badge-condition'),
    valCondition: document.getElementById('val-condition'),

    // Real-time cards
    valVoltage: document.getElementById('val-voltage'),
    barVoltage: document.getElementById('bar-voltage'),
    valCurrent: document.getElementById('val-current'),
    barCurrent: document.getElementById('bar-current'),
    valPower: document.getElementById('val-power'),
    barPower: document.getElementById('bar-power'),
    valTemperature: document.getElementById('val-temperature'),
    barTemperature: document.getElementById('bar-temperature'),
    tempStatus: document.getElementById('temp-status'),

    // Energy analysis
    valEnergyWh: document.getElementById('val-energy-wh'),
    valEnergyKwh: document.getElementById('val-energy-kwh'),
    valDailyProj: document.getElementById('val-daily-proj'),
    inputTariff: document.getElementById('input-tariff'),
    valDailyCost: document.getElementById('val-daily-cost'),
    valMonthlyCost: document.getElementById('val-monthly-cost'),
    btnResetEnergy: document.getElementById('btn-reset-energy'),

    // Load analysis
    inputMaxPower: document.getElementById('input-max-power'),
    btnSetMaxPower: document.getElementById('btn-set-max-power'),
    valLoadUtil: document.getElementById('val-load-util'),
    valLoadCondition: document.getElementById('val-load-condition'),
    loadProgressBar: document.getElementById('load-progress-bar'),
    loadActualPower: document.getElementById('load-actual-power'),
    loadConfiguredMax: document.getElementById('load-configured-max'),
    relayStatusPill: document.getElementById('relay-status-pill'),
    loadSafetyMargin: document.getElementById('load-safety-margin'),
    circuitSwitch: document.getElementById('circuit-switch-visual'),
    circuitBulb: document.getElementById('circuit-load-bulb'),

    // Canvas Charts
    canvasPower: document.getElementById('chart-power'),
    canvasVI: document.getElementById('chart-vi'),
    canvasEnergy: document.getElementById('chart-energy'),
    legendPower: document.getElementById('legend-power'),
    legendVI: document.getElementById('legend-vi'),
    legendEnergy: document.getElementById('legend-energy'),
    timeButtons: document.querySelectorAll('.btn-chart-time'),
    btnClearCharts: document.getElementById('btn-clear-charts'),

    // Health & Alerts
    condNormal: document.getElementById('cond-normal'),
    condTempWarn: document.getElementById('cond-temp-warn'),
    condOvercurrent: document.getElementById('cond-overcurrent'),
    condOverpower: document.getElementById('cond-overpower'),
    condTempCutoff: document.getElementById('cond-temp-cutoff'),
    condSensorFail: document.getElementById('cond-sensor-fail'),
    eventTableBody: document.getElementById('event-table-body'),
    btnClearEvents: document.getElementById('btn-clear-events'),
    btnExportCsv: document.getElementById('btn-export-csv'),

    // Control Panel
    btnLoadOn: document.getElementById('btn-load-on'),
    btnLoadOff: document.getElementById('btn-load-off'),
    ctrlRelayState: document.getElementById('ctrl-relay-state'),
    ctrlProtStatus: document.getElementById('ctrl-prot-status'),
    btnResetTrip: document.getElementById('btn-reset-trip'),
    cfgMaxPower: document.getElementById('cfg-max-power'),
    cfgMaxCurrent: document.getElementById('cfg-max-current'),
    cfgTempWarn: document.getElementById('cfg-temp-warn'),
    cfgTempTrip: document.getElementById('cfg-temp-trip'),
    btnSaveThresholds: document.getElementById('btn-save-thresholds'),
    valLastAction: document.getElementById('val-last-action')
  };

  // --- High-Resolution Canvas Chart Engine (Zero External Dependencies) ---
  class CanvasLineChart {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.options = Object.assign({
        colors: ['#00f2fe'],
        labels: ['Value'],
        yMin: 0,
        yMax: null,
        fillArea: true,
        dualAxis: false,
        unitY1: '',
        unitY2: ''
      }, options);

      this.resize();
      window.addEventListener('resize', () => this.resize());
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      this.width = rect.width;
      this.height = rect.height;
      this.canvas.width = this.width * dpr;
      this.canvas.height = this.height * dpr;
      this.ctx.resetTransform?.() || this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.scale(dpr, dpr);
    }

    render(seriesData, windowCount = 30) {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      const pad = { top: 18, right: 28, bottom: 22, left: 34 };
      const plotW = w - pad.left - pad.right;
      const plotH = h - pad.top - pad.bottom;

      ctx.clearRect(0, 0, w, h);

      if (!seriesData || seriesData.length === 0 || seriesData[0].length === 0) {
        ctx.fillStyle = '#64748b';
        ctx.font = '11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('Awaiting live telemetry samples...', w / 2, h / 2);
        return;
      }

      // Determine slice of data to display
      const count = Math.min(seriesData[0].length, windowCount);
      const startIdx = seriesData[0].length - count;

      // Calculate Min/Max bounds
      let max1 = 0;
      let min1 = this.options.yMin ?? 0;
      for (let i = startIdx; i < seriesData[0].length; i++) {
        if (seriesData[0][i] > max1) max1 = seriesData[0][i];
      }
      max1 = this.options.yMax !== null ? this.options.yMax : Math.max(max1 * 1.25, 1.0);

      let max2 = 0;
      if (this.options.dualAxis && seriesData[1]) {
        for (let i = startIdx; i < seriesData[1].length; i++) {
          if (seriesData[1][i] > max2) max2 = seriesData[1][i];
        }
        max2 = Math.max(max2 * 1.25, 0.5);
      }

      // Draw Grid lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1;
      const gridSteps = 4;
      for (let s = 0; s <= gridSteps; s++) {
        const y = pad.top + (plotH / gridSteps) * s;
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(w - pad.right, y);
        ctx.stroke();

        // Left Y-axis label
        const val1 = max1 - (max1 - min1) * (s / gridSteps);
        ctx.fillStyle = '#64748b';
        ctx.font = '9px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(val1.toFixed(1) + this.options.unitY1, pad.left - 4, y + 3);

        // Right Y-axis label (for dual-axis)
        if (this.options.dualAxis) {
          const val2 = max2 * (1 - s / gridSteps);
          ctx.fillStyle = this.options.colors[1] || '#34d399';
          ctx.textAlign = 'left';
          ctx.fillText(val2.toFixed(2) + this.options.unitY2, w - pad.right + 4, y + 3);
        }
      }

      // Draw Series
      seriesData.forEach((data, sIdx) => {
        if (!data || data.length === 0) return;
        const color = this.options.colors[sIdx % this.options.colors.length];
        const isAxis2 = this.options.dualAxis && sIdx === 1;
        const currentMax = isAxis2 ? max2 : max1;
        const currentMin = isAxis2 ? 0 : min1;

        ctx.beginPath();
        const stepX = count > 1 ? plotW / (count - 1) : plotW;

        for (let i = 0; i < count; i++) {
          const val = data[startIdx + i];
          const x = pad.left + i * stepX;
          const normY = (val - currentMin) / (currentMax - currentMin || 1);
          const y = pad.top + plotH - (normY * plotH);

          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        // Stroke line
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Fill area gradient for first series if requested
        if (this.options.fillArea && sIdx === 0 && count > 1) {
          ctx.lineTo(pad.left + (count - 1) * stepX, pad.top + plotH);
          ctx.lineTo(pad.left, pad.top + plotH);
          ctx.closePath();

          ctx.fillStyle = 'rgba(0, 242, 254, 0.08)';
          ctx.fill();
        }

        // Draw endpoint pulsating point
        if (count > 0) {
          const lastVal = data[startIdx + count - 1];
          const lastX = pad.left + (count - 1) * stepX;
          const normLastY = (lastVal - currentMin) / (currentMax - currentMin || 1);
          const lastY = pad.top + plotH - (normLastY * plotH);

          ctx.beginPath();
          ctx.arc(lastX, lastY, 4, 0, 2 * Math.PI);
          ctx.fillStyle = color;
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      });
    }
  }

  // Instantiate Charts
  let chartPower, chartVI, chartEnergy;
  function initCharts() {
    chartPower = new CanvasLineChart(DOM.canvasPower, {
      colors: ['#f59e0b'],
      labels: ['Power'],
      fillArea: true,
      unitY1: 'W'
    });

    chartVI = new CanvasLineChart(DOM.canvasVI, {
      colors: ['#38bdf8', '#34d399'],
      labels: ['Voltage', 'Current'],
      dualAxis: true,
      fillArea: false,
      unitY1: 'V',
      unitY2: 'A'
    });

    chartEnergy = new CanvasLineChart(DOM.canvasEnergy, {
      colors: ['#a855f7'],
      labels: ['Accumulated Energy'],
      fillArea: true,
      unitY1: 'Wh'
    });
  }

  // --- Mathematical Formulas & Calculations ---

  /**
   * 1. Elapsed-Time Energy Riemann Integration
   * E_Wh = Σ (P_i * Δt_i / 3600)
   */
  function calculateEnergyAccumulation(instantPower, nowTimestamp) {
    if (!state.lastEnergyTimestamp) {
      state.lastEnergyTimestamp = nowTimestamp;
      return state.energyWh;
    }

    const deltaSec = (nowTimestamp - state.lastEnergyTimestamp) / 1000.0;
    if (deltaSec > 0 && deltaSec < 30) {
      const deltaWh = (instantPower * deltaSec) / 3600.0;
      state.energyWh += deltaWh;
    }
    state.lastEnergyTimestamp = nowTimestamp;
    return state.energyWh;
  }

  /**
   * 2. Daily Energy Projected Estimate
   * Distinguishes continuous 24h projection from actual historical Wh
   * E_day = (P_avg * 24h) / 1000 kWh
   */
  function calculateDailyProjectedKwh() {
    const avgPower = state.powerSampleCount > 0 
      ? state.powerSampleSum / state.powerSampleCount 
      : state.power;

    const projectedDailyKwh = (avgPower * 24.0) / 1000.0;
    return Math.max(0, projectedDailyKwh);
  }

  /**
   * 3. Electricity Cost Estimation based on Tariff
   * Daily Cost = Daily kWh * Tariff
   * Monthly Cost = Daily Cost * 30
   */
  function calculateCosts(dailyKwh) {
    const dailyCost = dailyKwh * state.tariff;
    const monthlyCost = dailyCost * 30.0;
    return { dailyCost, monthlyCost };
  }

  /**
   * 4. Load Utilization Percentage vs Capacity
   * Utilization = (Actual Power / Configured Max Power) * 100%
   */
  function calculateLoadUtilization(actualPower, maxConfigured) {
    if (maxConfigured <= 0) return 0;
    return (actualPower / maxConfigured) * 100.0;
  }

  // --- UI Update Pipeline ---
  function updateUI() {
    // Section A: Header & System Status
    if (state.connected) {
      DOM.offlineBanner.classList.add('hidden');
      DOM.badgeConnection.querySelector('.status-dot').className = 'status-dot connected';
      DOM.valConnection.textContent = state.isSimulation ? 'SIMULATED DEMO' : 'ESP32 ONLINE';
      DOM.valConnection.style.color = state.isSimulation ? '#fbbf24' : '#34d399';
    } else {
      DOM.offlineBanner.classList.remove('hidden');
      DOM.badgeConnection.querySelector('.status-dot').className = 'status-dot disconnected';
      DOM.valConnection.textContent = 'DISCONNECTED';
      DOM.valConnection.style.color = '#f87171';
    }

    // Format Uptime
    const hrs = Math.floor(state.uptimeSeconds / 3600).toString().padStart(2, '0');
    const mins = Math.floor((state.uptimeSeconds % 3600) / 60).toString().padStart(2, '0');
    const secs = Math.floor(state.uptimeSeconds % 60).toString().padStart(2, '0');
    DOM.valUptime.textContent = `${hrs}:${mins}:${secs}`;

    // System Condition Badge
    DOM.valCondition.textContent = state.systemCondition;
    DOM.badgeCondition.className = `status-badge condition-pill ${state.systemCondition.toLowerCase()}`;

    // Section B: Real-Time Monitoring Values
    DOM.valVoltage.textContent = state.voltage.toFixed(2);
    DOM.barVoltage.style.width = Math.min((state.voltage / 25.0) * 100, 100) + '%';

    DOM.valCurrent.textContent = state.current.toFixed(2);
    DOM.barCurrent.style.width = Math.min((state.current / state.currentLimit) * 100, 100) + '%';

    DOM.valPower.textContent = state.power.toFixed(2);
    DOM.barPower.style.width = Math.min((state.power / state.maxConfiguredPower) * 100, 100) + '%';

    if (state.dhtValid) {
      DOM.valTemperature.textContent = state.temperature.toFixed(1);
      DOM.barTemperature.style.width = Math.min((state.temperature / 80.0) * 100, 100) + '%';

      if (state.temperature >= state.tempTripLimit) {
        DOM.tempStatus.textContent = 'OVERHEAT CRITICAL!';
        DOM.tempStatus.style.color = '#f87171';
      } else if (state.temperature >= state.tempWarnLimit) {
        DOM.tempStatus.textContent = 'Thermal Warning (Yellow LED)';
        DOM.tempStatus.style.color = '#fbbf24';
      } else {
        DOM.tempStatus.textContent = 'Thermal Normal (Green LED)';
        DOM.tempStatus.style.color = '#94a3b8';
      }
    } else {
      DOM.valTemperature.textContent = 'ERR';
      DOM.tempStatus.textContent = 'DHT22 Sensor Error';
      DOM.tempStatus.style.color = '#f87171';
    }

    // Section C: Energy Analysis
    DOM.valEnergyWh.textContent = state.energyWh.toFixed(3);
    const kwh = state.energyWh / 1000.0;
    DOM.valEnergyKwh.textContent = kwh.toFixed(4);

    const dailyProjKwh = calculateDailyProjectedKwh();
    DOM.valDailyProj.innerHTML = `${dailyProjKwh.toFixed(4)} <span class="unit-sm">kWh/day</span>`;

    const costs = calculateCosts(dailyProjKwh);
    DOM.valDailyCost.textContent = `₹${costs.dailyCost.toFixed(2)}`;
    DOM.valMonthlyCost.textContent = `₹${costs.monthlyCost.toFixed(2)}`;

    // Section D: Load Analysis
    DOM.loadActualPower.textContent = `${state.power.toFixed(2)} W`;
    DOM.loadConfiguredMax.textContent = `${state.maxConfiguredPower.toFixed(2)} W`;

    const utilPct = calculateLoadUtilization(state.power, state.maxConfiguredPower);
    DOM.valLoadUtil.textContent = utilPct.toFixed(1);
    DOM.loadProgressBar.style.width = Math.min(utilPct, 100) + '%';

    const remainingMargin = Math.max(0, state.maxConfiguredPower - state.power);
    DOM.loadSafetyMargin.textContent = `${remainingMargin.toFixed(2)} W margin`;

    // Condition classification
    let condTag = 'OPTIMAL';
    let condClass = 'optimal';
    if (!state.relayState) {
      condTag = 'LOAD OFF';
      condClass = 'underload';
    } else if (utilPct >= 100 || state.systemCondition === 'PROTECTION') {
      condTag = 'OVERLOAD TRIP';
      condClass = 'overload';
    } else if (utilPct > 85) {
      condTag = 'NEAR LIMIT';
      condClass = 'nearlimit';
    } else if (utilPct < 40) {
      condTag = 'LIGHT LOAD';
      condClass = 'underload';
    }
    DOM.valLoadCondition.textContent = condTag;
    DOM.valLoadCondition.className = `load-condition-badge ${condClass}`;

    // Physical Relay Visual State
    if (state.relayState) {
      DOM.relayStatusPill.textContent = 'RELAY CLOSED (ON)';
      DOM.relayStatusPill.className = 'state-val relay-pill on';
      DOM.circuitSwitch.classList.add('closed');
      DOM.circuitBulb.classList.add('active');

      DOM.btnLoadOn.classList.add('active-on');
      DOM.btnLoadOff.classList.remove('active-off');
      DOM.ctrlRelayState.textContent = 'ENERGIZED (CLOSED)';
      DOM.ctrlRelayState.style.color = '#34d399';
    } else {
      DOM.relayStatusPill.textContent = 'RELAY OPEN (OFF)';
      DOM.relayStatusPill.className = 'state-val relay-pill off';
      DOM.circuitSwitch.classList.remove('closed');
      DOM.circuitBulb.classList.remove('active');

      DOM.btnLoadOn.classList.remove('active-on');
      DOM.btnLoadOff.classList.add('active-off');
      DOM.ctrlRelayState.textContent = 'DE-ENERGIZED (OPEN)';
      DOM.ctrlRelayState.style.color = '#f87171';
    }

    // Section F: Health Matrix Interlocks
    updateHealthMatrix();

    // Section G: Last Control Action Feedback
    DOM.valLastAction.textContent = state.lastActionMessage;
  }

  function updateHealthMatrix() {
    const isOverpower = state.power >= state.maxConfiguredPower;
    const isOvercurrent = state.current >= state.currentLimit;
    const isTempWarn = state.dhtValid && (state.temperature >= state.tempWarnLimit);
    const isTempCutoff = state.dhtValid && (state.temperature >= state.tempTripLimit);
    const isSensorFail = !state.dhtValid;
    const isTripped = state.systemCondition === 'PROTECTION';

    // Normal
    const isNormal = !isOverpower && !isOvercurrent && !isTempWarn && !isTempCutoff && !isTripped && !isSensorFail;
    setMatrixItem(DOM.condNormal, isNormal, 'green', 'ACTIVE (GREEN LED)', 'STANDBY');

    // Temp Warn (Yellow LED)
    setMatrixItem(DOM.condTempWarn, isTempWarn, 'yellow', 'TRIGGERED (YELLOW LED)', 'CLEAR');

    // Overcurrent (Red LED)
    setMatrixItem(DOM.condOvercurrent, isOvercurrent, 'red', 'ALARM (RED LED)', 'CLEAR');

    // Overpower (Red LED)
    setMatrixItem(DOM.condOverpower, isOverpower, 'red', 'ALARM (RED LED)', 'CLEAR');

    // Temp Cutoff (Red LED)
    setMatrixItem(DOM.condTempCutoff, isTempCutoff, 'red', 'TRIPPED (RED LED)', 'CLEAR');

    // Sensor Failure
    setMatrixItem(DOM.condSensorFail, isSensorFail, 'red', 'FAULT DETECTED', 'HEALTHY');

    // Protection interlock banner
    if (isTripped) {
      DOM.ctrlProtStatus.textContent = `TRIPPED: ${state.tripReason}`;
      DOM.ctrlProtStatus.className = 'status-tag tag-tripped';
      DOM.btnResetTrip.style.display = 'block';
    } else {
      DOM.ctrlProtStatus.textContent = 'ARMED & HEALTHY';
      DOM.ctrlProtStatus.className = 'status-tag tag-healthy';
      DOM.btnResetTrip.style.display = 'none';
    }
  }

  function setMatrixItem(rowEl, active, color, activeText, inactiveText) {
    const dot = rowEl.querySelector('.matrix-indicator');
    const pill = rowEl.querySelector('.matrix-status-pill');

    if (active) {
      dot.className = `matrix-indicator dot-${color}`;
      pill.className = `matrix-status-pill ${color}`;
      pill.textContent = activeText;
      rowEl.classList.add(color === 'red' ? 'alert-active' : 'warn-active');
    } else {
      dot.className = 'matrix-indicator dot-off';
      pill.className = 'matrix-status-pill gray';
      pill.textContent = inactiveText;
      rowEl.classList.remove('alert-active', 'warn-active');
    }
  }

  // --- Real-Time Graph Rendering Pipeline ---
  function updateCharts() {
    if (state.history.length === 0) return;

    const powers = state.history.map(h => h.power);
    const voltages = state.history.map(h => h.voltage);
    const currents = state.history.map(h => h.current);
    const energies = state.history.map(h => h.energyWh);

    chartPower.render([powers], state.selectedTimeWindow);
    chartVI.render([voltages, currents], state.selectedTimeWindow);
    chartEnergy.render([energies], state.selectedTimeWindow);

    DOM.legendPower.textContent = `P: ${state.power.toFixed(2)} W`;
    DOM.legendVI.textContent = `V: ${state.voltage.toFixed(2)}V | I: ${state.current.toFixed(2)}A`;
    DOM.legendEnergy.textContent = `Σ: ${state.energyWh.toFixed(3)} Wh`;
  }

  // --- Event Audit Log & Push ---
  function logEvent(type, message, severity = 'INFO') {
    const now = new Date();
    const timeStr = now.toTimeString().split(' ')[0];

    const tr = document.createElement('tr');
    let badgeClass = 'badge-info';
    if (severity === 'WARN') badgeClass = 'badge-warn';
    else if (severity === 'ALARM') badgeClass = 'badge-alarm';
    else if (severity === 'ACTION') badgeClass = 'badge-action';

    tr.innerHTML = `
      <td>${timeStr}</td>
      <td>${type}</td>
      <td>${message}</td>
      <td><span class="log-badge ${badgeClass}">${severity}</span></td>
    `;

    DOM.eventTableBody.prepend(tr);

    if (DOM.eventTableBody.children.length > 50) {
      DOM.eventTableBody.removeChild(DOM.eventTableBody.lastChild);
    }
  }

  // --- Telemetry Polling & Edge API Communication ---
  async function fetchTelemetry() {
    const now = Date.now();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1200);

      const response = await fetch(CONFIG.apiEndpoints.data, {
        signal: controller.signal,
        cache: 'no-store'
      });
      clearTimeout(timeoutId);

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const data = await response.json();
      state.connected = true;
      state.isSimulation = false;
      state.lastPollTime = now;

      // Extract hardware payload
      state.voltage = parseFloat(data.voltage ?? state.voltage);
      state.current = parseFloat(data.current ?? state.current);
      state.power = parseFloat(data.power ?? (state.voltage * state.current));
      state.temperature = parseFloat(data.temperature ?? state.temperature);
      state.humidity = parseFloat(data.humidity ?? state.humidity);
      state.dhtValid = typeof data.dht_valid !== 'undefined' ? Boolean(data.dht_valid) : true;
      state.uptimeSeconds = parseInt(data.uptime ?? (state.uptimeSeconds + 1), 10);
      state.relayState = Boolean(data.relay);
      state.systemCondition = (data.status || 'NORMAL').toUpperCase();
      state.tripReason = data.trip_reason || 'NONE';

      // Edge energy synchronization
      if (typeof data.energy_wh !== 'undefined') {
        state.energyWh = parseFloat(data.energy_wh);
        state.lastEnergyTimestamp = now;
      } else {
        calculateEnergyAccumulation(state.power, now);
      }

      if (data.max_power) {
        state.maxConfiguredPower = parseFloat(data.max_power);
        DOM.inputMaxPower.value = state.maxConfiguredPower.toFixed(1);
        DOM.cfgMaxPower.value = state.maxConfiguredPower.toFixed(1);
      }
      if (data.max_current) {
        state.currentLimit = parseFloat(data.max_current);
        DOM.cfgMaxCurrent.value = state.currentLimit.toFixed(2);
      }
      if (data.temp_warn) {
        state.tempWarnLimit = parseFloat(data.temp_warn);
        DOM.cfgTempWarn.value = state.tempWarnLimit.toFixed(1);
      }
      if (data.temp_trip) {
        state.tempTripLimit = parseFloat(data.temp_trip);
        DOM.cfgTempTrip.value = state.tempTripLimit.toFixed(1);
      }
      if (data.last_action) {
        state.lastActionMessage = data.last_action;
      }

      recordTelemetrySample(now);

    } catch (err) {
      handlePollFailure(now);
    }

    updateUI();
    updateCharts();
  }

  function handlePollFailure(now) {
    // If not connected to hardware, run built-in high fidelity preview
    state.connected = true;
    state.isSimulation = true;
    state.uptimeSeconds += 1;

    // Realistic jitter around nominal operating points
    const vJitter = (Math.random() - 0.49) * 0.08;
    const iJitter = (Math.random() - 0.49) * 0.04;
    state.voltage = Math.max(5.75, Math.min(5.95, 5.86 + vJitter));

    if (state.relayState) {
      state.current = Math.max(0.85, Math.min(1.05, 0.95 + iJitter));
    } else {
      state.current = 0.00;
    }

    state.power = state.voltage * state.current;
    state.temperature = Math.max(30.0, Math.min(32.5, 31.0 + (Math.random() - 0.5) * 0.2));
    state.dhtValid = true;

    // True mathematical elapsed-time accumulation
    calculateEnergyAccumulation(state.power, now);

    // Evaluate simulated trip conditions
    if (state.power >= state.maxConfiguredPower) {
      state.systemCondition = 'PROTECTION';
      state.tripReason = 'OVERPOWER';
      state.relayState = false;
      logEvent('Automatic Trip', `Overpower: ${state.power.toFixed(2)}W >= ${state.maxConfiguredPower}W (Red LED GPIO 23)`, 'ALARM');
    } else if (state.current >= state.currentLimit) {
      state.systemCondition = 'PROTECTION';
      state.tripReason = 'OVERCURRENT';
      state.relayState = false;
      logEvent('Automatic Trip', `Overcurrent: ${state.current.toFixed(2)}A >= ${state.currentLimit}A (Red LED GPIO 23)`, 'ALARM');
    } else if (state.temperature >= state.tempTripLimit) {
      state.systemCondition = 'PROTECTION';
      state.tripReason = 'OVERHEAT';
      state.relayState = false;
      logEvent('Automatic Trip', `Thermal Cutoff: ${state.temperature.toFixed(1)}°C >= ${state.tempTripLimit}°C (Red LED GPIO 23)`, 'ALARM');
    } else if (state.temperature >= state.tempWarnLimit) {
      state.systemCondition = 'WARNING';
    } else {
      state.systemCondition = 'NORMAL';
    }

    recordTelemetrySample(now);
  }

  function recordTelemetrySample(timestamp) {
    state.powerSampleSum += state.power;
    state.powerSampleCount += 1;

    state.history.push({
      timestamp: new Date(timestamp).toISOString(),
      timeFormatted: new Date(timestamp).toTimeString().split(' ')[0],
      voltage: state.voltage,
      current: state.current,
      power: state.power,
      energyWh: state.energyWh,
      temperature: state.temperature,
      relay: state.relayState ? 1 : 0,
      condition: state.systemCondition
    });

    if (state.history.length > CONFIG.maxHistorySamples) {
      state.history.shift();
    }
  }

  // --- Hardware Control API Calls ---
  async function sendRelayCommand(desiredState) {
    const actionStr = desiredState ? 'ON' : 'OFF';
    const nowStr = new Date().toTimeString().split(' ')[0];

    if (desiredState && state.systemCondition === 'PROTECTION') {
      alert(`Cannot turn ON load: Protection active (${state.tripReason}). Please reset trip condition first.`);
      return;
    }

    state.lastActionMessage = `Relay [${actionStr}] commanded at ${nowStr}`;
    logEvent('Relay Control', `Load switched ${actionStr} via Web API (GPIO 26)`, 'ACTION');

    if (state.isSimulation) {
      state.relayState = desiredState;
      updateUI();
      return;
    }

    try {
      const response = await fetch(`${CONFIG.apiEndpoints.relay}?state=${desiredState ? 'on' : 'off'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const resData = await response.json();
      state.relayState = Boolean(resData.relay);
      state.lastActionMessage = `Relay ${actionStr} acknowledged at ${nowStr}`;
      updateUI();
    } catch (err) {
      state.lastActionMessage = `Relay command failed: ${err.message}`;
      logEvent('API Error', `Relay control error: ${err.message}`, 'WARN');
    }
  }

  async function sendConfigCommand() {
    const maxP = parseFloat(DOM.cfgMaxPower.value);
    const maxI = parseFloat(DOM.cfgMaxCurrent.value);
    const warnT = parseFloat(DOM.cfgTempWarn.value);
    const tripT = parseFloat(DOM.cfgTempTrip.value);

    state.maxConfiguredPower = maxP;
    state.currentLimit = maxI;
    state.tempWarnLimit = warnT;
    state.tempTripLimit = tripT;
    DOM.inputMaxPower.value = maxP.toFixed(1);

    const nowStr = new Date().toTimeString().split(' ')[0];
    state.lastActionMessage = `Thresholds applied (${maxP}W, ${maxI}A, ${warnT}°C warn, ${tripT}°C trip) at ${nowStr}`;
    logEvent('Configuration', `Thresholds updated: P_max=${maxP}W, I_max=${maxI}A, T_trip=${tripT}°C`, 'ACTION');

    if (!state.isSimulation) {
      try {
        await fetch(CONFIG.apiEndpoints.config, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            max_power: maxP,
            current_limit: maxI,
            temp_warn: warnT,
            temp_trip: tripT,
            tariff: state.tariff
          })
        });
      } catch (err) {
        logEvent('API Error', `Config sync failed: ${err.message}`, 'WARN');
      }
    }
    updateUI();
  }

  async function resetEnergyAccumulator() {
    if (!confirm('Are you sure you want to reset the accumulated Wh counter to 0.000?')) return;

    state.energyWh = 0.0;
    state.lastEnergyTimestamp = Date.now();
    state.powerSampleSum = 0;
    state.powerSampleCount = 0;

    logEvent('Energy Reset', 'Energy Wh accumulator reset by operator', 'ACTION');
    state.lastActionMessage = `Wh Counter cleared at ${new Date().toTimeString().split(' ')[0]}`;

    if (!state.isSimulation) {
      try {
        await fetch(CONFIG.apiEndpoints.resetEnergy, { method: 'POST' });
      } catch (err) {
        console.error('Reset Wh failed', err);
      }
    }
    updateUI();
  }

  async function resetProtectionTrip() {
    state.systemCondition = 'NORMAL';
    state.tripReason = 'NONE';
    logEvent('Protection', 'Protection interlock reset by operator', 'ACTION');
    state.lastActionMessage = `Protection reset at ${new Date().toTimeString().split(' ')[0]}`;

    if (!state.isSimulation) {
      try {
        await fetch(CONFIG.apiEndpoints.resetTrip, { method: 'POST' });
      } catch (err) {
        console.error('Trip reset failed', err);
      }
    }
    updateUI();
  }

  // --- CSV Export Engine ---
  function exportTelemetryCSV() {
    if (state.history.length === 0) {
      alert('No telemetry history recorded yet to export.');
      return;
    }

    const headers = [
      'ISO_Timestamp',
      'Time',
      'Voltage_V',
      'Current_A',
      'Power_W',
      'Energy_Wh',
      'Temperature_C',
      'Relay_State',
      'System_Condition'
    ];

    const rows = state.history.map(item => [
      item.timestamp,
      item.timeFormatted,
      item.voltage.toFixed(2),
      item.current.toFixed(3),
      item.power.toFixed(2),
      item.energyWh.toFixed(4),
      item.temperature.toFixed(1),
      item.relay ? 'ON' : 'OFF',
      item.condition
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(r => r.join(','))
    ].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const nowStr = new Date().toISOString().replace(/[:.]/g, '-');
    link.setAttribute('href', url);
    link.setAttribute('download', `5G_Energy_Telemetry_${nowStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    logEvent('CSV Export', `Exported ${rows.length} telemetry records to CSV file`, 'INFO');
  }

  // --- Event Listeners Binding ---
  function bindEventListeners() {
    // Tariff real-time edit
    DOM.inputTariff.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      if (!isNaN(val) && val >= 0) {
        state.tariff = val;
        updateUI();
      }
    });

    // Max Power inline edit
    DOM.btnSetMaxPower.addEventListener('click', () => {
      const val = parseFloat(DOM.inputMaxPower.value);
      if (!isNaN(val) && val > 0) {
        state.maxConfiguredPower = val;
        DOM.cfgMaxPower.value = val;
        sendConfigCommand();
      }
    });

    // Reset Energy Button
    DOM.btnResetEnergy.addEventListener('click', resetEnergyAccumulator);

    // Relay ON/OFF Tactile Buttons
    DOM.btnLoadOn.addEventListener('click', () => sendRelayCommand(true));
    DOM.btnLoadOff.addEventListener('click', () => sendRelayCommand(false));

    // Safety Thresholds Save Button
    DOM.btnSaveThresholds.addEventListener('click', sendConfigCommand);

    // Reset Trip Interlock
    DOM.btnResetTrip.addEventListener('click', resetProtectionTrip);

    // CSV Export
    DOM.btnExportCsv.addEventListener('click', exportTelemetryCSV);

    // Clear Events
    DOM.btnClearEvents.addEventListener('click', () => {
      DOM.eventTableBody.innerHTML = '';
      logEvent('Log Reset', 'Event audit table cleared', 'INFO');
    });

    // Clear Charts
    DOM.btnClearCharts.addEventListener('click', () => {
      state.history = [];
      updateCharts();
    });

    // Chart Time Window Selectors
    DOM.timeButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        DOM.timeButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.selectedTimeWindow = parseInt(btn.dataset.samples, 10);
        updateCharts();
      });
    });
  }

  // --- Application Bootstrap ---
  function init() {
    initCharts();
    bindEventListeners();
    logEvent('Boot', '5G Smart Energy Dashboard initialized for hardware', 'INFO');

    fetchTelemetry();
    setInterval(fetchTelemetry, CONFIG.pollIntervalMs);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
