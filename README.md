# Water Tank Card

A Home Assistant Lovelace card for rainwater tanks. It draws a row of connected poly tanks that fill from one level sensor, shows how many litres you have, how the level has moved over the past week against your rainfall, and, optionally, how wet the garden is from soil moisture sensors.

| Wide column | Narrow column |
| --- | --- |
| ![Water tanks](images/water-tank.png) | ![Water tanks, narrow](images/water-tank-narrow.png) |

## Features

- **Connected tanks.** One to eight upright slimline poly tanks, in your tank's colour, joined along the base, all at the level your sensor reports. When the level reaches 99% or more, water runs from the overflow.
- **Litres, not just percent.** Set the number of tanks and each one's capacity and the card shows litres stored and the total.
- **Status.** Normal, Nearly full, Full · overflowing, Low (at or below your low-alert level) or Offline.
- **The week so far.** A level trend with your low-alert line, the litres gained or used, and the rain that fell over the same period. Both come from the recorder's long-term statistics, so they cover the whole window even if you've just added the card.
- **Soil moisture.** Add any number of moisture sensors and each gets a tile with a Dry, Drying, Moist or Wet label and a scale. Today's rain sits beside them.
- **Tap for detail.** The tanks open the level sensor; each soil tile opens its sensor.
- **GUI editor.** Every option is in the visual editor.
- **Follows your theme.** Text and tiles use your theme colours.

## Installation

### HACS (custom repository)

1. In HACS, open the menu and choose **Custom repositories**.
2. Add `https://github.com/mycrouch/water-tank-card` with the type **Dashboard**.
3. Install **Water Tank Card** and reload your browser.

### Manual

Copy `water-tank-card.js` to `/config/www/` and add it as a dashboard resource (`/local/water-tank-card.js`, type **JavaScript module**).

## Configuration

```yaml
type: custom:water-tank-card
title: Water tanks
level: sensor.water_tank_level         # required, 0–100 %
tanks: 4                                # tanks connected together
tank_capacity: 750                      # litres per tank
low_level: 10                           # %, low alert line and status
colour: "#e6d8b4"                       # tank colour
days: 7                                 # trend window
rain: sensor.weather_station_daily_rain # daily rain total (mm)
soil:
  - sensor.soil_moisture_front
  - entity: sensor.soil_moisture_rear
    name: Back lawn                     # optional label override
```

| Option | Default | What it does |
| --- | --- | --- |
| `level` | required | Tank level sensor in percent. |
| `tanks` | `1` | How many tanks to draw. They share the one level. |
| `tank_capacity` | `1000` | Litres per tank. |
| `low_level` | `10` | Low-alert level in percent. |
| `days` | `7` | Length of the trend and the change figure. |
| `rain` | none | A daily rain sensor with `state_class: total_increasing`. The card sums it over the trend window. |
| `soil` | none | Soil moisture sensors in percent. Names have any "Soil Moisture" prefix removed. |
| `colour` | `#e6d8b4` | Tank colour as a hex value (the default is a sandstone poly). |
| `art_height` | none | Caps the tank drawing's height in pixels, to shorten the card in wide columns. |
| `gap` | `1` | Space between tanks in pixels. `1` draws them hard against each other. |
| `title` | `Water tanks` | Card title. |

## Notes

- The level sensor needs `state_class: measurement` (or long-term statistics of its own) for the trend to appear.
- Litres assume upright tanks with straight sides, so litres scale directly with the level.

## Related projects

| Project | What it is |
| --- | --- |
| [house-energy-card](https://github.com/mycrouch/house-energy-card) | Isometric house view of solar, grid and home power, plus day graph and solar panel cards |
| [weather-overview-card](https://github.com/mycrouch/weather-overview-card) | Weather station overview with forecast range bars |
| [alarm-mode-card](https://github.com/mycrouch/alarm-mode-card) | Alarm panel card with your own icons and labels per mode |

## Licence

MIT © Jason Crouch
