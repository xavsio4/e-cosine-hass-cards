/**
 * e-cosine API Card
 * Part of the e-cosine hass cards package
 * https://github.com/your-org/e-cosine-hass-cards
 *
 * Polls any REST endpoint and displays the result.
 * Configurable JSON path, units, icons, thresholds, and refresh interval.
 */

const VERSION = "1.0.0";

// ─── Helpers ────────────────────────────────────────────────────────────────

function getNestedValue(obj, path) {
  if (!path) return obj;
  return path.split(".").reduce((acc, key) => {
    if (acc === null || acc === undefined) return undefined;
    const arrayMatch = key.match(/^(\w+)\[(\d+)\]$/);
    if (arrayMatch) return acc[arrayMatch[1]]?.[parseInt(arrayMatch[2])];
    return acc[key];
  }, obj);
}

function getThresholdColor(value, thresholds) {
  if (!thresholds || !Array.isArray(thresholds)) return null;
  const sorted = [...thresholds].sort((a, b) => b.value - a.value);
  for (const t of sorted) {
    if (parseFloat(value) >= t.value) return t.color;
  }
  return null;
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
    transition: box-shadow 0.2s ease;
    cursor: default;
  }

  .card:active {
    transform: scale(0.97);
    transition: transform 0.1s ease;
  }

  .card.clickable {
    cursor: pointer;
  }

  .card.clickable:hover {
    box-shadow: 0 0 0 1px var(--ecosine-accent), var(--ecosine-shadow);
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
    transition: background 0.3s ease;
  }

  .icon-wrap ha-icon {
    --mdc-icon-size: 18px;
    color: var(--ecosine-accent);
  }

  .label {
    font-size: 12px;
    font-weight: 500;
    color: var(--ecosine-muted);
    text-transform: uppercase;
    letter-spacing: 0.05em;
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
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
    0% { transform: scale(1); }
    50% { transform: scale(1.06); }
    100% { transform: scale(1); }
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
  }

  .timestamp {
    font-size: 11px;
    color: var(--ecosine-muted);
    opacity: 0.7;
  }

  .status-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--success-color, #22c55e);
    flex-shrink: 0;
  }

  .status-dot.loading {
    background: var(--warning-color, #f59e0b);
    animation: pulse 1.5s ease infinite;
  }

  .status-dot.error {
    background: var(--error-color, #ef4444);
  }

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.3; }
  }

  .error-msg {
    font-size: 11px;
    color: var(--error-color, #ef4444);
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

class EcosineApiCardEditor extends HTMLElement {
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
        input, select { width: 100%; padding: 8px; background: var(--secondary-background-color); border: 1px solid var(--divider-color); border-radius: 8px; color: var(--primary-text-color); font-size: 14px; box-sizing: border-box; }
      </style>
      <div class="form">
        <div><label>Label</label><input id="label" value="${c.label || ""}" placeholder="Temperature"/></div>
        <div><label>URL *</label><input id="url" value="${c.url || ""}" placeholder="https://api.example.com/data"/></div>
        <div><label>JSON path (dot notation)</label><input id="json_path" value="${c.json_path || ""}" placeholder="data.temperature"/></div>
        <div><label>Unit</label><input id="unit" value="${c.unit || ""}" placeholder="°C"/></div>
        <div><label>Icon (MDI)</label><input id="icon" value="${c.icon || ""}" placeholder="mdi:thermometer"/></div>
        <div><label>Refresh interval (seconds)</label><input id="refresh" type="number" value="${c.refresh || 30}" min="5"/></div>
        <div><label>HTTP method</label><select id="method"><option ${(!c.method || c.method==="GET") ? "selected" : ""}>GET</option><option ${c.method==="POST" ? "selected" : ""}>POST</option></select></div>
        <div><label>Authorization header (Bearer token)</label><input id="token" value="${c.token || ""}" placeholder="optional"/></div>
      </div>
    `;
    this.shadowRoot.querySelectorAll("input, select").forEach((el) => {
      el.addEventListener("change", () => this._valueChanged());
    });
  }

  _valueChanged() {
    const get = (id) => this.shadowRoot.getElementById(id)?.value;
    const config = {
      ...this._config,
      label: get("label"),
      url: get("url"),
      json_path: get("json_path"),
      unit: get("unit"),
      icon: get("icon"),
      refresh: parseInt(get("refresh")) || 30,
      method: get("method"),
      token: get("token"),
    };
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config } }));
  }
}

customElements.define("e-cosine-api-card-editor", EcosineApiCardEditor);

// ─── Card ───────────────────────────────────────────────────────────────────

class EcosineApiCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
    this._value = null;
    this._status = "loading"; // loading | ok | error
    this._lastUpdated = null;
    this._errorMsg = "";
    this._interval = null;
  }

  static get properties() {
    return {};
  }

  static getStubConfig() {
    return {
      label: "My API Value",
      url: "https://api.example.com/data",
      json_path: "value",
      unit: "",
      icon: "mdi:api",
      refresh: 30,
      method: "GET",
    };
  }

  static getConfigElement() {
    return document.createElement("e-cosine-api-card-editor");
  }

  setConfig(config) {
    if (!config.url) throw new Error("e-cosine API card: url is required");
    this._config = { refresh: 30, method: "GET", icon: "mdi:api", ...config };
    this._setupInterval();
    this._fetch();
  }

  set hass(hass) {
    this._hass = hass;
  }

  _setupInterval() {
    if (this._interval) clearInterval(this._interval);
    this._interval = setInterval(() => this._fetch(), this._config.refresh * 1000);
  }

  disconnectedCallback() {
    if (this._interval) clearInterval(this._interval);
  }

  async _fetch() {
    this._status = "loading";
    this._render();
    try {
      const headers = { "Content-Type": "application/json" };
      if (this._config.token) headers["Authorization"] = `Bearer ${this._config.token}`;
      const res = await fetch(this._config.url, { method: this._config.method, headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const raw = getNestedValue(data, this._config.json_path);
      const prev = this._value;
      this._value = raw !== undefined ? raw : data;
      this._status = "ok";
      this._lastUpdated = new Date();
      this._didChange = prev !== null && prev !== this._value;
    } catch (e) {
      this._status = "error";
      this._errorMsg = e.message;
    }
    this._render();
  }

  _render() {
    const c = this._config;
    const thresholdColor = this._value !== null
      ? getThresholdColor(this._value, c.thresholds)
      : null;
    const valueColor = thresholdColor || "var(--ecosine-text)";
    const iconColor = thresholdColor || "var(--ecosine-accent)";
    const ts = this._lastUpdated
      ? this._lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
      : "";

    this.shadowRoot.innerHTML = `
      <style>${CARD_STYLES}</style>
      <ha-card>
        <div class="card${c.tap_action ? " clickable" : ""}">
          <div class="glow"></div>
          <div class="header">
            <div class="icon-wrap" style="--ecosine-accent: ${iconColor}">
              <ha-icon icon="${c.icon || "mdi:api"}"></ha-icon>
            </div>
            <span class="label">${c.label || "API Value"}</span>
            <div class="status-dot ${this._status === "ok" ? "" : this._status}"></div>
          </div>
          <div class="value-row">
            <span class="value${this._didChange ? " animating" : ""}" style="color: ${valueColor}">
              ${this._status === "error" ? "—" : this._value !== null ? this._value : "…"}
            </span>
            ${c.unit ? `<span class="unit">${c.unit}</span>` : ""}
          </div>
          <div class="footer">
            <span class="timestamp">${ts ? `Updated ${ts}` : ""}</span>
            ${this._status === "error" ? `<span class="error-msg">${this._errorMsg}</span>` : ""}
          </div>
        </div>
      </ha-card>
    `;
    this._didChange = false;

    if (c.tap_action) {
      this.shadowRoot.querySelector(".card")?.addEventListener("click", () => {
        this._hass?.callService?.("homeassistant", "update_entity", {});
      });
    }
  }

  getCardSize() {
    return 2;
  }
}

customElements.define("e-cosine-api-card", EcosineApiCard);

// ─── Register with HACS card picker ─────────────────────────────────────────

window.customCards = window.customCards || [];
window.customCards.push({
  type: "e-cosine-api-card",
  name: "e-cosine API Card",
  description: "Polls any REST endpoint and displays the value with optional thresholds and auto-refresh.",
  preview: true,
  documentationURL: "https://github.com/your-org/e-cosine-hass-cards/blob/main/docs/api-card.md",
});

console.info(`%c e-cosine API Card %c v${VERSION} `, "background:#6366f1;color:#fff;font-weight:700;border-radius:4px 0 0 4px", "background:#18181b;color:#a1a1aa;border-radius:0 4px 4px 0");
