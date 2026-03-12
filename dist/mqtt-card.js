/**
 * e-cosine MQTT Card
 * Part of the e-cosine hass cards package
 * https://github.com/your-org/e-cosine-hass-cards
 *
 * Connects directly to any MQTT broker via WebSocket.
 * Displays live values from any topic — independent of Home Assistant.
 */

const VERSION = "1.0.0";

// ─── Minimal MQTT-over-WebSocket client ─────────────────────────────────────

class MQTTClient {
  constructor({ brokerUrl, clientId, username, password, onMessage, onConnect, onDisconnect, onError }) {
    this._url = brokerUrl;
    this._clientId = clientId || `ecosine_${Math.random().toString(36).slice(2, 9)}`;
    this._username = username;
    this._password = password;
    this._onMessage = onMessage;
    this._onConnect = onConnect;
    this._onDisconnect = onDisconnect;
    this._onError = onError;
    this._ws = null;
    this._connected = false;
    this._subscriptions = new Set();
    this._pingInterval = null;
  }

  connect() {
    if (this._ws) this.disconnect();
    try {
      this._ws = new WebSocket(this._url, ["mqtt"]);
      this._ws.binaryType = "arraybuffer";
      this._ws.onopen = () => this._sendConnect();
      this._ws.onmessage = (e) => this._handleMessage(e.data);
      this._ws.onclose = () => { this._connected = false; this._onDisconnect?.(); };
      this._ws.onerror = (e) => this._onError?.(e);
    } catch (e) {
      this._onError?.(e);
    }
  }

  disconnect() {
    if (this._pingInterval) clearInterval(this._pingInterval);
    this._ws?.close();
    this._ws = null;
    this._connected = false;
  }

  subscribe(topic) {
    this._subscriptions.add(topic);
    if (this._connected) this._sendSubscribe(topic);
  }

  // ── MQTT packet encoding ────────────────────────────────────────────────

  _encodeString(str) {
    const bytes = new TextEncoder().encode(str);
    return [bytes.length >> 8, bytes.length & 0xff, ...bytes];
  }

  _sendConnect() {
    const protocolName = this._encodeString("MQTT");
    const clientIdBytes = this._encodeString(this._clientId);
    let connectFlags = 0x02; // clean session
    const usernameBytes = this._username ? this._encodeString(this._username) : [];
    const passwordBytes = this._password ? this._encodeString(this._password) : [];
    if (this._username) connectFlags |= 0x80;
    if (this._password) connectFlags |= 0x40;

    const payload = [
      ...protocolName,
      0x04, // protocol level MQTT 3.1.1
      connectFlags,
      0x00, 0x3c, // keep alive 60s
      ...clientIdBytes,
      ...usernameBytes,
      ...passwordBytes,
    ];
    this._send(0x10, payload);
  }

  _sendSubscribe(topic) {
    const topicBytes = this._encodeString(topic);
    const packetId = [0x00, 0x01];
    const payload = [...packetId, ...topicBytes, 0x00]; // QoS 0
    this._send(0x82, payload);
  }

  _sendPing() {
    this._ws?.send(new Uint8Array([0xc0, 0x00]));
  }

  _send(type, payload) {
    if (!this._ws || this._ws.readyState !== WebSocket.OPEN) return;
    const len = payload.length;
    const header = [type, ...this._encodeRemainingLength(len)];
    const packet = new Uint8Array([...header, ...payload]);
    this._ws.send(packet);
  }

  _encodeRemainingLength(len) {
    const bytes = [];
    do {
      let byte = len % 128;
      len = Math.floor(len / 128);
      if (len > 0) byte |= 0x80;
      bytes.push(byte);
    } while (len > 0);
    return bytes;
  }

  // ── Packet parsing ──────────────────────────────────────────────────────

  _handleMessage(data) {
    const buf = new Uint8Array(data);
    const type = buf[0] >> 4;

    if (type === 2) { // CONNACK
      if (buf[3] === 0) {
        this._connected = true;
        this._onConnect?.();
        this._subscriptions.forEach((t) => this._sendSubscribe(t));
        this._pingInterval = setInterval(() => this._sendPing(), 30000);
      } else {
        this._onError?.(new Error(`MQTT CONNACK error code: ${buf[3]}`));
      }
    }

    if (type === 3) { // PUBLISH
      let i = 1;
      let remainingLength = 0;
      let multiplier = 1;
      do {
        remainingLength += (buf[i] & 0x7f) * multiplier;
        multiplier *= 128;
        i++;
      } while (buf[i - 1] & 0x80);

      const topicLen = (buf[i] << 8) | buf[i + 1];
      i += 2;
      const topic = new TextDecoder().decode(buf.slice(i, i + topicLen));
      i += topicLen;
      const payload = new TextDecoder().decode(buf.slice(i));
      this._onMessage?.({ topic, payload });
    }
  }
}

// ─── Styles ─────────────────────────────────────────────────────────────────

const CARD_STYLES = `
  :host {
    --ecosine-bg: var(--card-background-color, #18181b);
    --ecosine-border: var(--ha-card-border-color, #27272a);
    --ecosine-radius: var(--ha-card-border-radius, 12px);
    --ecosine-accent: var(--accent-color, #6366f1);
    --ecosine-text: var(--primary-text-color, #fafafa);
    --ecosine-muted: var(--secondary-text-color, #a1a1aa);
    --ecosine-shadow: var(--ha-card-box-shadow, 0 1px 3px 0 rgb(0 0 0 / 0.4));
  }

  .card {
    background: var(--ecosine-bg);
    border: 1px solid var(--ecosine-border);
    border-radius: var(--ecosine-radius);
    box-shadow: var(--ecosine-shadow);
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-family: 'Inter', 'Helvetica Neue', sans-serif;
    position: relative;
    overflow: hidden;
  }

  .header {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .icon-wrap {
    width: 36px;
    height: 36px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--ecosine-accent) 15%, transparent);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .icon-wrap ha-icon {
    --mdc-icon-size: 18px;
    color: var(--ecosine-accent);
  }

  .label-wrap {
    flex: 1;
    overflow: hidden;
  }

  .label {
    font-size: 12px;
    font-weight: 500;
    color: var(--ecosine-muted);
    text-transform: uppercase;
    letter-spacing: 0.05em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    display: block;
  }

  .topic {
    font-size: 10px;
    color: var(--ecosine-muted);
    opacity: 0.5;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    display: block;
    font-family: monospace;
  }

  .value-row {
    display: flex;
    align-items: baseline;
    gap: 4px;
  }

  .value {
    font-size: 28px;
    font-weight: 600;
    color: var(--ecosine-text);
    line-height: 1;
    transition: color 0.3s ease;
    font-variant-numeric: tabular-nums;
  }

  .value.animating {
    animation: value-pop 0.3s ease;
  }

  @keyframes value-pop {
    0% { transform: scale(1); opacity: 0.6; }
    50% { transform: scale(1.05); opacity: 1; }
    100% { transform: scale(1); opacity: 1; }
  }

  .unit {
    font-size: 14px;
    color: var(--ecosine-muted);
    font-weight: 400;
  }

  .footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .timestamp {
    font-size: 11px;
    color: var(--ecosine-muted);
    opacity: 0.6;
  }

  .conn-badge {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 10px;
    color: var(--ecosine-muted);
    opacity: 0.7;
  }

  .conn-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--error-color, #ef4444);
    transition: background 0.3s ease;
  }

  .conn-dot.connected {
    background: var(--success-color, #22c55e);
  }

  .conn-dot.connecting {
    background: var(--warning-color, #f59e0b);
    animation: pulse 1.5s ease infinite;
  }

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.3; }
  }

  .live-indicator {
    position: absolute;
    top: 10px;
    right: 10px;
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 9px;
    color: var(--ecosine-muted);
    opacity: 0.5;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }

  .live-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--success-color, #22c55e);
  }

  .live-dot.live {
    animation: live-pulse 2s ease infinite;
  }

  @keyframes live-pulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.4; transform: scale(0.8); }
  }

  .glow {
    position: absolute;
    inset: 0;
    border-radius: var(--ecosine-radius);
    opacity: 0;
    transition: opacity 0.3s ease;
    pointer-events: none;
    background: radial-gradient(ellipse at top left, color-mix(in srgb, var(--ecosine-accent) 8%, transparent), transparent 70%);
  }

  .card:hover .glow {
    opacity: 1;
  }
`;

// ─── Editor ─────────────────────────────────────────────────────────────────

class EcosineMqttCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = config;
    this.render();
  }

  render() {
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    const c = this._config || {};
    this.shadowRoot.innerHTML = `
      <style>
        .form { display: flex; flex-direction: column; gap: 12px; padding: 4px 0; }
        label { font-size: 12px; color: var(--secondary-text-color); display: block; margin-bottom: 4px; }
        input { width: 100%; padding: 8px; background: var(--secondary-background-color); border: 1px solid var(--divider-color); border-radius: 8px; color: var(--primary-text-color); font-size: 14px; box-sizing: border-box; }
        small { font-size: 11px; color: var(--secondary-text-color); opacity: 0.7; display: block; margin-top: 2px; }
      </style>
      <div class="form">
        <div><label>Label</label><input id="label" value="${c.label || ""}" placeholder="Sensor Name"/></div>
        <div>
          <label>Broker WebSocket URL *</label>
          <input id="broker_url" value="${c.broker_url || ""}" placeholder="ws://192.168.1.x:9001"/>
          <small>Most brokers expose WebSocket on port 9001. Enable it in mosquitto.conf.</small>
        </div>
        <div><label>MQTT Topic *</label><input id="topic" value="${c.topic || ""}" placeholder="home/sensor/temperature"/></div>
        <div><label>JSON path (if payload is JSON)</label><input id="json_path" value="${c.json_path || ""}" placeholder="temperature"/></div>
        <div><label>Unit</label><input id="unit" value="${c.unit || ""}" placeholder="°C"/></div>
        <div><label>Icon (MDI)</label><input id="icon" value="${c.icon || ""}" placeholder="mdi:thermometer"/></div>
        <div><label>MQTT Username</label><input id="username" value="${c.username || ""}"/></div>
        <div><label>MQTT Password</label><input id="password" type="password" value="${c.password || ""}"/></div>
        <div><label>Show topic in card</label><input id="show_topic" type="checkbox" ${c.show_topic ? "checked" : ""} style="width:auto"/></div>
      </div>
    `;
    this.shadowRoot.querySelectorAll("input").forEach((el) => {
      el.addEventListener("change", () => this._valueChanged());
    });
  }

  _valueChanged() {
    const get = (id) => this.shadowRoot.getElementById(id);
    const config = {
      ...this._config,
      label: get("label")?.value,
      broker_url: get("broker_url")?.value,
      topic: get("topic")?.value,
      json_path: get("json_path")?.value,
      unit: get("unit")?.value,
      icon: get("icon")?.value,
      username: get("username")?.value,
      password: get("password")?.value,
      show_topic: get("show_topic")?.checked,
    };
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config } }));
  }
}

customElements.define("e-cosine-mqtt-card-editor", EcosineMqttCardEditor);

// ─── Card ───────────────────────────────────────────────────────────────────

class EcosineMqttCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
    this._value = null;
    this._connStatus = "disconnected";
    this._lastUpdated = null;
    this._client = null;
    this._didChange = false;
  }

  static getStubConfig() {
    return {
      label: "MQTT Sensor",
      broker_url: "ws://192.168.1.100:9001",
      topic: "home/sensor/temperature",
      unit: "°C",
      icon: "mdi:thermometer",
    };
  }

  static getConfigElement() {
    return document.createElement("e-cosine-mqtt-card-editor");
  }

  setConfig(config) {
    if (!config.broker_url) throw new Error("e-cosine MQTT card: broker_url is required");
    if (!config.topic) throw new Error("e-cosine MQTT card: topic is required");
    const changed = this._config.broker_url !== config.broker_url || this._config.topic !== config.topic;
    this._config = { icon: "mdi:mqtt", ...config };
    if (changed) this._connect();
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
  }

  _connect() {
    if (this._client) {
      this._client.disconnect();
      this._client = null;
    }
    this._connStatus = "connecting";
    this._render();

    this._client = new MQTTClient({
      brokerUrl: this._config.broker_url,
      username: this._config.username,
      password: this._config.password,
      onConnect: () => {
        this._connStatus = "connected";
        this._client.subscribe(this._config.topic);
        this._render();
      },
      onDisconnect: () => {
        this._connStatus = "disconnected";
        this._render();
        // Reconnect after 5s
        setTimeout(() => this._connect(), 5000);
      },
      onError: () => {
        this._connStatus = "disconnected";
        this._render();
      },
      onMessage: ({ topic, payload }) => {
        if (topic !== this._config.topic) return;
        let value = payload;
        if (this._config.json_path) {
          try {
            const obj = JSON.parse(payload);
            value = obj[this._config.json_path] ?? payload;
          } catch {}
        }
        const prev = this._value;
        this._value = value;
        this._didChange = prev !== null && prev !== value;
        this._lastUpdated = new Date();
        this._render();
      },
    });

    this._client.connect();
  }

  disconnectedCallback() {
    this._client?.disconnect();
  }

  _render() {
    const c = this._config;
    const ts = this._lastUpdated
      ? this._lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
      : "";

    this.shadowRoot.innerHTML = `
      <style>${CARD_STYLES}</style>
      <ha-card>
        <div class="card">
          <div class="glow"></div>
          <div class="live-indicator">
            <div class="live-dot ${this._connStatus === "connected" ? "live" : ""}"></div>
            LIVE
          </div>
          <div class="header">
            <div class="icon-wrap">
              <ha-icon icon="${c.icon || "mdi:mqtt"}"></ha-icon>
            </div>
            <div class="label-wrap">
              <span class="label">${c.label || "MQTT"}</span>
              ${c.show_topic ? `<span class="topic">${c.topic}</span>` : ""}
            </div>
          </div>
          <div class="value-row">
            <span class="value${this._didChange ? " animating" : ""}">
              ${this._value !== null ? this._value : "—"}
            </span>
            ${c.unit ? `<span class="unit">${c.unit}</span>` : ""}
          </div>
          <div class="footer">
            <span class="timestamp">${ts ? `${ts}` : "Waiting…"}</span>
            <div class="conn-badge">
              <div class="conn-dot ${this._connStatus}"></div>
              ${this._connStatus}
            </div>
          </div>
        </div>
      </ha-card>
    `;
    this._didChange = false;
  }

  getCardSize() {
    return 2;
  }
}

customElements.define("e-cosine-mqtt-card", EcosineMqttCard);

// ─── Register with HACS card picker ─────────────────────────────────────────

window.customCards = window.customCards || [];
window.customCards.push({
  type: "e-cosine-mqtt-card",
  name: "e-cosine MQTT Card",
  description: "Connects directly to any MQTT broker via WebSocket and displays live values from any topic.",
  preview: true,
  documentationURL: "https://github.com/your-org/e-cosine-hass-cards/blob/main/docs/mqtt-card.md",
});

console.info(`%c e-cosine MQTT Card %c v${VERSION} `, "background:#6366f1;color:#fff;font-weight:700;border-radius:4px 0 0 4px", "background:#18181b;color:#a1a1aa;border-radius:0 4px 4px 0");
