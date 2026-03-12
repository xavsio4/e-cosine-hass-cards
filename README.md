# e-cosine hass cards

Custom Lovelace cards for Home Assistant — part of the [e-cosine hass theme](https://github.com/your-org/e-cosine-hass-theme) ecosystem.

Includes a **REST API card** and a **direct MQTT card**, both with the e-cosine shadcn-inspired visual style, micro animations, and color threshold support.

## Cards

| Card | Description |
|---|---|
| `e-cosine-api-card` | Polls any REST endpoint — external APIs, local services, anything with an HTTP interface |
| `e-cosine-mqtt-card` | Connects directly to any MQTT broker via WebSocket — independent of HA's MQTT integration |

## Installation

### Via HACS (recommended)

1. Open HACS → Frontend
2. Click the three-dot menu → **Custom repositories**
3. Add `https://github.com/your-org/e-cosine-hass-cards` — category: **Frontend**
4. Install **e-cosine hass cards**
5. Clear browser cache, reload

### Manual

1. Copy `dist/api-card.js` and `dist/mqtt-card.js` to `config/www/e-cosine-cards/`
2. In Lovelace → Manage Resources → Add:
   - `/local/e-cosine-cards/api-card.js` — type: JavaScript module
   - `/local/e-cosine-cards/mqtt-card.js` — type: JavaScript module

## Quick start

```yaml
# REST API card
type: custom:e-cosine-api-card
label: Power Usage
url: https://api.myenergy.com/current
json_path: watts
unit: W
icon: mdi:lightning-bolt
refresh: 10
thresholds:
  - value: 0
    color: "#22c55e"
  - value: 1000
    color: "#f59e0b"
  - value: 3000
    color: "#ef4444"

---

# Direct MQTT card
type: custom:e-cosine-mqtt-card
label: Outdoor Sensor
broker_url: ws://192.168.1.100:9001
topic: home/outdoor/temperature
json_path: temp
unit: "°C"
icon: mdi:thermometer
show_topic: true
```

## Documentation

- [API Card options](docs/api-card.md)
- [MQTT Card options](docs/mqtt-card.md)

## Dashboard templates

Copy-paste ready Lovelace YAML layouts are in the [`templates/`](templates/) directory:
- `home.yaml` — full home overview dashboard
- `kiosk-mode.yaml` — iPad kiosk configuration

## Recommended ecosystem

| Addon | Purpose |
|---|---|
| [e-cosine hass theme](https://github.com/your-org/e-cosine-hass-theme) | Matching shadcn-inspired theme |
| [Mushroom Cards](https://github.com/piitaya/lovelace-mushroom) | Standard entity cards |
| [card-mod](https://github.com/thomasloven/lovelace-card-mod) | Per-card CSS animations |
| [kiosk-mode](https://github.com/NemesisRE/kiosk-mode) | iPad kiosk lockdown |

## Releasing a new version

```bash
git tag v1.1.0
git push origin v1.1.0
```

GitHub Actions will build the release automatically and make it available in HACS.

## License

MIT
