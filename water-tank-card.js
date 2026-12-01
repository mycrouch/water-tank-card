// Water Tank Card
// A row of connected rainwater tanks filled from one level sensor,
// a 7-day level trend, and optional soil-moisture tiles.
const WTC_VERSION = "1.3.0";
console.info(`%c WATER-TANK-CARD %c v${WTC_VERSION} `, "color:#fff;background:#3d7fd9;font-weight:bold", "color:#3d7fd9;background:#fff;font-weight:bold");

class WaterTankCard extends HTMLElement {
  static getConfigElement() { return document.createElement("water-tank-card-editor"); }
  static getStubConfig(hass) {
    const ids = Object.keys((hass && hass.states) || {});
    const level = ids.find(id => /^sensor\..*tank.*level/.test(id)) || "";
    return { type: "custom:water-tank-card", title: "Water tanks", level, tanks: 1, tank_capacity: 1000, low_level: 10 };
  }

  setConfig(config) {
    if (!config.level) throw new Error("water-tank-card: level is required");
    const norm = JSON.stringify({ ...config, type: undefined });
    if (norm === this._norm) return;
    this._norm = norm;
    this._config = { tanks: 1, tank_capacity: 1000, low_level: 10, days: 7, ...config };
    this._built = false;
    this._hist = null;
    this._lastKey = null;
    if (this._hass) this.hass = this._hass;
  }
  getCardSize() { return 8; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }

  _soil() {
    return (this._config.soil || []).map(s => (typeof s === "string" ? { entity: s } : s)).filter(s => s && s.entity);
  }
  _num(id) {
    const st = id && this._hass.states[id];
    if (!st || ["unavailable", "unknown", ""].includes(st.state)) return null;
    const v = parseFloat(st.state);
    return isNaN(v) ? null : v;
  }
  _soilName(s) {
    if (s.name) return s.name;
    const st = this._hass.states[s.entity];
    const fn = (st && st.attributes.friendly_name) || s.entity.split(".")[1];
    return fn.replace(/^.*soil\s*moisture\s*/i, "").trim() || fn;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    if (!this._built) { this._build(); this._built = true; }
    const c = this._config;
    const key = JSON.stringify([this._num(c.level), this._num(c.rain), this._soil().map(s => this._num(s.entity))]);
    if (key !== this._lastKey) { this._lastKey = key; this._render(); }
    if (Date.now() - (this._fetchedAt || 0) > 15 * 60 * 1000) this._fetch();
  }

  async _fetch() {
    this._fetchedAt = Date.now();
    const c = this._config, days = Math.max(1, c.days || 7);
    const start = new Date(); start.setMinutes(0, 0, 0); start.setHours(start.getHours() - days * 24);
    const now = new Date();
    const out = { level: [], rain: null, start: start.getTime() };
    try {
      const r = await this._hass.callWS({
        type: "recorder/statistics_during_period", start_time: start.toISOString(),
        statistic_ids: [c.level], period: "hour", types: ["mean"],
      });
      out.level = (r[c.level] || []).filter(p => typeof p.mean === "number").map(p => ({ t: +new Date(p.start), v: p.mean }));
    } catch (e) { /* no long-term stats: trend hidden */ }
    if (c.rain) {
      try {
        const r = await this._hass.callWS({
          type: "recorder/statistic_during_period", statistic_id: c.rain,
          fixed_period: { start_time: start.toISOString(), end_time: now.toISOString() }, types: ["change"],
        });
        if (typeof r.change === "number") out.rain = Math.max(0, r.change);
      } catch (e) { /* no rain total */ }
    }
    this._hist = out;
    this._renderTrend();
  }

  _build() {
    const root = this.shadowRoot || this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>
      :host{display:block}
      ha-card{display:block;container-type:inline-size;padding:14px 16px 16px;color:var(--primary-text-color,#212121)}
      .head{display:flex;justify-content:space-between;align-items:center;gap:8px}
      .t{font-size:16px}.sub{font-size:12px;color:var(--secondary-text-color,#727272)}
      .pill{font-size:11px;padding:3px 9px;border-radius:999px;white-space:nowrap}
      .pill.ok{background:rgba(61,127,217,.12);color:#2a63b0}
      .pill.full{background:rgba(61,127,217,.12);color:#2a63b0}
      .pill.low{background:rgba(229,83,61,.12);color:#b8392a}
      .top{display:flex;gap:16px;align-items:center;margin:10px 0 4px;cursor:pointer}
      .k{font-size:12px;color:var(--secondary-text-color,#727272)}
      .big{font-size:30px;line-height:1.1}.big small,.f2 small{font-size:12px;color:var(--secondary-text-color,#727272);margin-left:3px}
      .f2{font-size:17px}
      .why{font-size:12.5px;color:var(--secondary-text-color,#727272);margin-top:2px}
      .right{margin-left:auto;text-align:right}
      svg.tanks{display:block;width:100%;height:auto;max-height:var(--wtc-art,none);margin:6px 0 2px;cursor:pointer}
      .spark{display:flex;justify-content:space-between;font-size:12px;color:var(--secondary-text-color,#727272);margin:10px 0 5px}
      .ax{display:flex;justify-content:space-between;font-size:10px;color:var(--secondary-text-color,#727272);margin-top:3px}
      .soilh{display:flex;justify-content:space-between;align-items:baseline;margin:16px 0 8px}
      .soilh .t{font-size:14px}
      .soil{display:grid;grid-template-columns:repeat(auto-fit,minmax(90px,1fr));gap:8px}
      .s{all:unset;cursor:pointer;background:rgba(127,127,127,.07);border-radius:12px;padding:9px 10px 10px;min-width:0}
      .s .n{font-size:12px;color:var(--secondary-text-color,#727272);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .s .v{font-size:20px;margin-top:2px}.s .v small{font-size:11px;color:var(--secondary-text-color,#727272);margin-left:2px}
      .s .l{font-size:11.5px;margin-top:1px}
      .meter{position:relative;height:6px;border-radius:3px;margin-top:7px;background:linear-gradient(90deg,#c9a27a 0%,#d9c7a6 30%,#9fc79a 55%,#5aa36b 80%,#3d7fd9 100%)}
      .meter i{position:absolute;top:-3px;width:3px;height:12px;border-radius:2px;background:var(--primary-text-color,#212121);box-shadow:0 0 0 1.5px var(--card-background-color,#fff)}
      [hidden]{display:none!important}
      @container (max-width:340px){.big{font-size:26px}.s .v{font-size:17px}.soil{gap:6px}.s{padding:8px}}
    </style>
    <ha-card>
      <div class="head"><span class="t" id="title"></span><span class="pill" id="pill"></span></div>
      <div class="top" id="top">
        <div><div class="k">Stored</div><div class="big" id="litres"></div><div class="why" id="pct"></div></div>
        <div class="right" id="wk" hidden><div class="k" id="wk-k"></div><div class="f2" id="wk-v"></div><div class="why" id="wk-r"></div></div>
      </div>
      <div id="art"></div>
      <div id="trend" hidden>
        <div class="spark"><span id="tr-k"></span><span id="tr-low"></span></div>
        <svg id="tr" viewBox="0 0 300 36" preserveAspectRatio="none" style="width:100%;height:36px;display:block"></svg>
        <div class="ax" id="tr-ax"></div>
      </div>
      <div id="soilwrap" hidden>
        <div class="soilh"><span class="t">Soil moisture</span><span class="sub" id="rain-today"></span></div>
        <div class="soil" id="soil"></div>
      </div>
    </ha-card>`;
    this._root = root;
    const $ = (id) => root.getElementById(id);
    this._$ = $;
    $("title").textContent = this._config.title || "Water tanks";
    if (this._config.art_height) root.querySelector("ha-card").style.setProperty("--wtc-art", `${this._config.art_height}px`);
    const more = (id) => { if (!id) return; const ev = new Event("hass-more-info", { bubbles: true, composed: true }); ev.detail = { entityId: id }; this.dispatchEvent(ev); };
    $("top").addEventListener("click", () => more(this._config.level));
    $("art").addEventListener("click", () => more(this._config.level));
    this._soilEls = this._soil().map(s => {
      const b = document.createElement("button");
      b.className = "s";
      b.innerHTML = `<div class="n"></div><div class="v"></div><div class="l"></div><div class="meter"><i></i></div>`;
      b.addEventListener("click", () => more(s.entity));
      $("soil").appendChild(b);
      return b;
    });
    $("soilwrap").hidden = !this._soilEls.length;
  }

  // Upright ribbed poly tanks joined along the base; one level fills them all.
  _tanksSvg(pct) {
    const n = Math.max(1, Math.min(8, this._config.tanks || 1));
    const W = 320, H = 190, gap = Math.max(0, Math.min(30, this._config.gap ?? 1)), tw = Math.min(62, (W - 40 - gap * (n - 1)) / n), top = 16, bot = 168, h = bot - top, ry = Math.min(7, tw / 7);
    const p = pct === null ? 0 : Math.max(0, Math.min(100, pct));
    const wl = bot - h * p / 100;
    const uid = this._uid || (this._uid = Math.random().toString(36).slice(2, 7));
    const base = /^#[0-9a-f]{6}$/i.test(this._config.colour || "") ? this._config.colour : "#e6d8b4";
    const sh = (f) => { const n = parseInt(base.slice(1), 16), ch = (v) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
      return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`; };
    let s = `<defs>
      <linearGradient id="sh${uid}" x1="0" x2="1"><stop offset="0" stop-color="${sh(-.22)}"/><stop offset=".3" stop-color="${sh(.35)}"/><stop offset=".6" stop-color="${sh(.1)}"/><stop offset="1" stop-color="${sh(-.28)}"/></linearGradient>
      <radialGradient id="tp${uid}" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="${sh(.45)}"/><stop offset="1" stop-color="${sh(-.12)}"/></radialGradient>
      <linearGradient id="wt${uid}" x1="0" x2="1"><stop offset="0" stop-color="#2f74d0" stop-opacity=".42"/><stop offset=".4" stop-color="#5b9be6" stop-opacity=".3"/><stop offset="1" stop-color="#2f74d0" stop-opacity=".48"/></linearGradient>
      <linearGradient id="pp${uid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#8f9aa5"/><stop offset=".5" stop-color="#c9d0d7"/><stop offset="1" stop-color="#7c8792"/></linearGradient>
    </defs>
    <ellipse cx="${W / 2}" cy="${bot + 12}" rx="${W / 2 - 8}" ry="6" fill="#000" opacity=".06"/>`;
    if (n > 1) { const px = (W - (n * tw + (n - 1) * gap)) / 2 - 8; s += `<rect x="${px}" y="${bot - 8}" width="${W - 2 * px}" height="6" rx="3" fill="url(#pp${uid})"/>`; }
    for (let i = 0; i < n; i++) {
      const x0 = (W - (n * tw + (n - 1) * gap)) / 2, x = x0 + i * (tw + gap), cx = x + tw / 2;
      // smooth slimline body with a rounded shoulder
      s += `<path d="M${x} ${top + 5} q0 -5 5 -5 h${tw - 10} q5 0 5 5 v${h - 5} a${tw / 2} ${ry} 0 0 1 ${-tw} 0z" fill="url(#sh${uid})" stroke="${sh(-.35)}" stroke-width=".8"/>`;
      // moulded name plate
      s += `<rect x="${cx - tw * 0.28}" y="${top + 12}" width="${tw * 0.56}" height="${Math.max(6, tw * 0.17)}" rx="1.5" fill="none" stroke="${sh(-.3)}" stroke-width=".7" opacity=".8"/>`;
      for (let k = 0; k < 3; k++) s += `<line x1="${cx - tw * 0.2}" x2="${cx + tw * 0.2}" y1="${top + 14.5 + k * Math.max(1.6, tw * 0.045)}" y2="${top + 14.5 + k * Math.max(1.6, tw * 0.045)}" stroke="${sh(-.3)}" stroke-width=".6" opacity=".6"/>`;
      s += `<clipPath id="c${uid}${i}"><path d="M${x + 2} ${top} h${tw - 4} v${h} a${tw / 2 - 2} ${ry - 1} 0 0 1 ${-(tw - 4)} 0z"/></clipPath>`;
      if (p > 0) s += `<g clip-path="url(#c${uid}${i})"><rect x="${x}" y="${wl}" width="${tw}" height="${bot - wl + ry}" fill="url(#wt${uid})"/>
        <ellipse cx="${cx}" cy="${wl}" rx="${tw / 2 - 2}" ry="${ry - 1.5}" fill="#9cc8f7" opacity=".8"/>
        <ellipse cx="${cx}" cy="${wl}" rx="${tw / 2 - 2}" ry="${ry - 1.5}" fill="none" stroke="#fff" stroke-opacity=".5"/></g>`;
      s += `<ellipse cx="${cx}" cy="${top + 1}" rx="${tw / 2 - 3}" ry="${ry - 1.5}" fill="url(#tp${uid})" stroke="${sh(-.3)}" stroke-width=".6"/>
        <ellipse cx="${cx - tw * 0.12}" cy="${top}" rx="${tw * 0.16}" ry="${Math.max(2, ry * 0.5)}" fill="${sh(.15)}" stroke="${sh(-.35)}" stroke-width=".7"/>
        <rect x="${x + 6}" y="${top + 8}" width="3" height="${h - 20}" rx="1.5" fill="#fff" opacity=".3"/>`;
      if (n > 1) s += `<rect x="${cx - 4}" y="${bot - 10}" width="8" height="10" fill="url(#pp${uid})"/>`;
      if (n > 1) s += `<text x="${cx}" y="${bot + 22}" text-anchor="middle" font-size="9" fill="#8b939d">${i + 1}</text>`;
    }
    const x0 = (W - (n * tw + (n - 1) * gap)) / 2;
    s += `<rect x="${x0 + tw / 2 + tw * 0.1}" y="${top - 6}" width="11" height="6" rx="2" fill="#3d7fd9"/>`;
    const lx = x0 + n * (tw + gap) - gap;
    s += `<path d="M${lx} ${top + 6} h${Math.min(10, W - lx - 4)} v18" fill="none" stroke="url(#pp${uid})" stroke-width="4" stroke-linecap="round"/>`;
    if (p >= 99) {
      const ox = lx + Math.min(10, W - lx - 4);
      s += `<path d="M${ox} ${top + 28} q-2 6 0 10 M${ox} ${top + 42} q2 6 0 10" stroke="#5b9be6" stroke-width="2" fill="none" stroke-linecap="round" stroke-dasharray="5 4"><animate attributeName="stroke-dashoffset" from="0" to="-20" dur="1.2s" repeatCount="indefinite"/></path>`;
    }
    if (pct === null) s += `<text x="${W / 2}" y="${top + h / 2}" text-anchor="middle" font-size="12" fill="#727272">Level unavailable</text>`;
    return `<svg class="tanks" viewBox="0 0 ${W} ${H}">${s}</svg>`;
  }

  _render() {
    if (!this._root) return;
    const $ = this._$, c = this._config;
    const pct = this._num(c.level);
    const n = Math.max(1, c.tanks || 1), cap = n * (c.tank_capacity || 0);
    const low = c.low_level ?? 10;
    const fmt = (v) => Math.round(v).toLocaleString("en-AU");
    $("litres").innerHTML = pct === null ? "—" : cap ? `${fmt(cap * pct / 100)}<small>L</small>` : `${Math.round(pct)}<small>%</small>`;
    $("pct").textContent = pct === null ? "Level unavailable" : cap ? `${Math.round(pct)}% of ${fmt(cap)} L${n > 1 ? ` · ${n} tanks` : ""}` : "";
    const pill = $("pill");
    if (pct === null) { pill.className = "pill low"; pill.textContent = "Offline"; }
    else if (pct >= 99) { pill.className = "pill full"; pill.textContent = "Full · overflowing"; }
    else if (pct <= low) { pill.className = "pill low"; pill.textContent = "Low"; }
    else { pill.className = "pill ok"; pill.textContent = pct >= 90 ? "Nearly full" : "Normal"; }
    $("art").innerHTML = this._tanksSvg(pct);

    const rainToday = this._num(c.rain);
    $("rain-today").textContent = c.rain && rainToday !== null ? `Rain today ${rainToday.toFixed(1)} mm` : "";
    const lab = (v) => v < 30 ? ["Dry", "#a26a00"] : v < 50 ? ["Drying", "#a26a00"] : v < 80 ? ["Moist", "#2e9d5b"] : ["Wet", "#2a63b0"];
    this._soil().forEach((s, i) => {
      const el = this._soilEls[i], v = this._num(s.entity);
      el.querySelector(".n").textContent = this._soilName(s);
      el.querySelector(".v").innerHTML = v === null ? "—" : `${Math.round(v)}<small>%</small>`;
      const [l, col] = v === null ? ["Offline", "#727272"] : lab(v);
      const le = el.querySelector(".l"); le.textContent = l; le.style.color = col;
      const m = el.querySelector(".meter i"); m.style.display = v === null ? "none" : ""; m.style.left = `calc(${Math.max(0, Math.min(100, v || 0))}% - 1.5px)`;
    });
    this._renderTrend();
  }

  _renderTrend() {
    if (!this._root) return;
    const $ = this._$, c = this._config, h = this._hist;
    const days = Math.max(1, c.days || 7);
    if (!h || h.level.length < 2) { $("trend").hidden = true; $("wk").hidden = true; return; }
    $("trend").hidden = false;
    const W = 300, H = 36, t0 = h.start, span = days * 86400000;
    const X = (t) => ((t - t0) / span) * W, Y = (v) => H - 2 - (Math.max(0, Math.min(100, v)) / 100) * (H - 4);
    const pts = h.level.map(p => `${X(p.t).toFixed(1)},${Y(p.v).toFixed(1)}`);
    const cur = this._num(c.level);
    if (cur !== null) pts.push(`${W},${Y(cur).toFixed(1)}`);
    const low = c.low_level ?? 10;
    $("tr").innerHTML = `<line x1="0" x2="${W}" y1="${Y(low)}" y2="${Y(low)}" stroke="#e5533d" stroke-dasharray="3 3" opacity=".55"/>
      <polygon points="${X(h.level[0].t).toFixed(1)},${H} ${pts.join(" ")} ${W},${H}" fill="#3d7fd9" opacity=".12"/>
      <polyline points="${pts.join(" ")}" fill="none" stroke="#3d7fd9" stroke-width="1.6" vector-effect="non-scaling-stroke"/>`;
    $("tr-k").textContent = `Level, ${days === 1 ? "24 h" : days + " days"}`;
    $("tr-low").textContent = `Low alert ${low}%`;
    const labels = [];
    const step = Math.max(1, Math.round(days / 7));
    for (let d = 0; d <= days; d += step) {
      const dt = new Date(t0 + d * 86400000);
      labels.push(d >= days ? "Today" : dt.toLocaleDateString("en-AU", { weekday: "short" }));
    }
    $("tr-ax").innerHTML = labels.map(l => `<span>${l}</span>`).join("");
    // change over the window, plus rain
    const first = h.level[0].v, now = cur !== null ? cur : h.level[h.level.length - 1].v;
    const d = Math.round(now - first);
    $("wk").hidden = false;
    $("wk-k").textContent = `Last ${days === 1 ? "24 h" : days + " days"}`;
    const cap = Math.max(1, c.tanks || 1) * (c.tank_capacity || 0);
    $("wk-v").innerHTML = cap ? `${d > 0 ? "+" : d < 0 ? "−" : ""}${Math.abs(Math.round(cap * d / 100)).toLocaleString("en-AU")}<small>L</small>` : `${d > 0 ? "+" : ""}${d}<small>%</small>`;
    $("wk-r").textContent = h.rain !== null ? `${h.rain.toFixed(h.rain < 10 ? 1 : 0)} mm rain` : "";
  }
}

const WTC_SCHEMA = [
  { name: "title", selector: { text: {} } },
  { name: "level", required: true, selector: { entity: { domain: "sensor" } } },
  { name: "", type: "grid", schema: [
    { name: "tanks", selector: { number: { mode: "box", min: 1, max: 8 } } },
    { name: "tank_capacity", selector: { number: { mode: "box", min: 1, max: 100000, unit_of_measurement: "L" } } },
    { name: "low_level", selector: { number: { mode: "box", min: 0, max: 100, unit_of_measurement: "%" } } },
    { name: "days", selector: { number: { mode: "box", min: 1, max: 30 } } },
  ] },
  { name: "colour", selector: { text: {} } },
  { name: "art_height", selector: { number: { mode: "box", min: 80, max: 400, unit_of_measurement: "px" } } },
  { name: "gap", selector: { number: { mode: "box", min: 0, max: 30, unit_of_measurement: "px" } } },
  { name: "rain", selector: { entity: { domain: "sensor", device_class: "precipitation" } } },
  { name: "soil", selector: { entity: { multiple: true, domain: "sensor", device_class: "moisture" } } },
];
const WTC_LABELS = {
  title: "Title", level: "Tank level sensor (%)", tanks: "Number of tanks", tank_capacity: "Capacity per tank",
  low_level: "Low alert level", colour: "Tank colour (hex, e.g. #e6d8b4)", gap: "Space between tanks", art_height: "Maximum tank drawing height", days: "Trend days", rain: "Daily rain sensor", soil: "Soil moisture sensors",
};

class WaterTankCardEditor extends HTMLElement {
  setConfig(config) {
    const norm = JSON.stringify({ ...config, type: undefined });
    if (norm === this._norm) return;
    this._norm = norm;
    this._config = { ...config };
    this._render();
  }
  set hass(hass) { this._hass = hass; if (this._form) this._form.hass = hass; }
  _render() {
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (s) => WTC_LABELS[s.name] || s.name;
      this._form.addEventListener("value-changed", (e) => {
        const out = { ...this._config, ...e.detail.value };
        Object.keys(out).forEach(k => { if (out[k] === "" || out[k] == null || (Array.isArray(out[k]) && !out[k].length)) delete out[k]; });
        out.type = this._config.type || "custom:water-tank-card";
        this._config = out;
        this._norm = JSON.stringify({ ...out, type: undefined });
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: out }, bubbles: true, composed: true }));
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.schema = WTC_SCHEMA;
    const d = { tanks: 1, tank_capacity: 1000, low_level: 10, days: 7, ...this._config };
    if (Array.isArray(d.soil)) d.soil = d.soil.map(s => (typeof s === "string" ? s : s.entity));
    this._form.data = d;
  }
}

if (!customElements.get("water-tank-card")) customElements.define("water-tank-card", WaterTankCard);
if (!customElements.get("water-tank-card-editor")) customElements.define("water-tank-card-editor", WaterTankCardEditor);
window.customCards = window.customCards || [];
if (!window.customCards.find(c => c.type === "water-tank-card")) {
  window.customCards.push({
    type: "water-tank-card",
    name: "Water Tank Card",
    description: "Connected rainwater tanks filled from one level sensor, with litres, a level trend, rain and soil moisture.",
    preview: true,
    documentationURL: "https://github.com/mycrouch/water-tank-card",
  });
}
