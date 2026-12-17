/* Atlantic Crossing: artwork, all drawn in code as SVG. (c) Daniel Chesla. All rights reserved. */
(function (root) {
  "use strict";
  const AC = (root.AC = root.AC || {});
  const INK = "#3b2a1a", SEPIA = "#6b4a2b", RED = "#8c2f1b", SAIL = "#f6eed8", LAND = "#d9c38f", WASH = "#9db3ad";
  const A = {};

  // ---------- the chart ----------
  const W = 1000, H = 520, LON0 = -84, LON1 = 8, LAT0 = 6, LAT1 = 58;
  const px = (lon) => ((lon - LON0) / (LON1 - LON0)) * W;
  const py = (lat) => ((LAT1 - lat) / (LAT1 - LAT0)) * H;
  const pt = (lon, lat) => px(lon).toFixed(1) + " " + py(lat).toFixed(1);
  const poly = (pts) => "M" + pts.map((p) => pt(p[0], p[1])).join("L") + "Z";

  // Coasts are drawn freehand from memory, as a chart-maker of 1620 would have: roughly right.
  const LANDS = [
    // North America
    [[-81.1, 25.1], [-80.1, 25.2], [-80, 26.7], [-80.5, 28.5], [-81, 29.5], [-81.4, 30.7], [-81.1, 32], [-79.9, 32.8], [-79, 33.5], [-77.9, 33.9], [-76.6, 34.7], [-75.5, 35.25], [-75.9, 36.6], [-76, 37], [-76.5, 37.1], [-76.3, 38], [-76.5, 39.2], [-76, 38.4], [-75.9, 37.3], [-75.4, 37.9], [-75.1, 38.6], [-75.5, 39.4], [-74.9, 38.95], [-74.1, 39.8], [-74, 40.5], [-73, 40.7], [-72, 41], [-71.5, 41.4], [-70.6, 41.5], [-70, 41.6], [-69.95, 41.9], [-70.2, 42.07], [-70.05, 41.8], [-70.5, 41.8], [-70.7, 42], [-70.9, 42.4], [-70.6, 42.65], [-70.8, 43], [-70.2, 43.7], [-69, 44], [-68.2, 44.3], [-67, 44.8], [-66, 45.2], [-64.8, 45.7], [-64.9, 45.2], [-66.2, 44.4], [-66.1, 43.7], [-65.6, 43.5], [-64.3, 44.3], [-63.5, 44.6], [-61, 45.3], [-59.8, 46], [-60.4, 47], [-61.5, 46.2], [-63, 46], [-64.5, 46.3], [-64.9, 47.1], [-65, 48], [-64.2, 48.9], [-66.5, 49.2], [-68.5, 48.5], [-70, 47.3], [-69, 48.6], [-67, 50], [-64, 50.3], [-60, 50.3], [-58.5, 51.3], [-56.5, 51.6], [-55.7, 52.5], [-56, 53.7], [-58, 54.9], [-60, 55.8], [-61.5, 57.2], [-62, 58.5], [-64, 60], [-90, 60], [-90, 26.5], [-81.8, 25.9]],
    // Newfoundland
    [[-59.3, 47.6], [-57.5, 47.6], [-55.9, 46.9], [-55.2, 47.5], [-54.2, 46.8], [-53.6, 47.3], [-53.1, 46.65], [-52.65, 47.5], [-53.3, 47.9], [-53, 48.6], [-53.9, 49.3], [-55, 49.6], [-55.9, 50.3], [-55.5, 51.6], [-56.8, 51], [-57.4, 50.2], [-58.4, 49], [-59.2, 48.5]],
    // Great Britain
    [[-5.7, 50.05], [-5, 50], [-3.5, 50.2], [-3, 50.7], [-1.9, 50.6], [-1.2, 50.75], [0.3, 50.75], [1.4, 51.15], [1.4, 51.4], [0.7, 51.5], [1.7, 52.6], [0.3, 53], [0.1, 53.6], [-1.2, 54.6], [-1.6, 55.6], [-2.2, 56], [-3.2, 56], [-2.6, 56.5], [-1.8, 57.5], [-3.3, 57.7], [-4.2, 57.5], [-3.1, 58.6], [-5, 58.6], [-5.8, 57.5], [-6.2, 56.7], [-5.5, 55.3], [-4.8, 55.6], [-5.1, 54.8], [-3.4, 54.9], [-3.6, 54.5], [-3, 53.8], [-3.1, 53.3], [-4.4, 53.3], [-4.7, 52.8], [-4.1, 52.3], [-5.3, 51.9], [-4.2, 51.6], [-3, 51.5], [-3.2, 51.2], [-4.2, 51.2], [-4.6, 50.9], [-5.1, 50.4]],
    // Ireland
    [[-10, 51.6], [-9.5, 51.5], [-8.3, 51.8], [-6.4, 52.2], [-6, 53], [-6.1, 53.5], [-5.5, 54.3], [-5.9, 55.2], [-7.3, 55.35], [-8.3, 55.1], [-8.6, 54.5], [-10, 54.2], [-9.9, 53.4], [-9, 53.2], [-9.6, 52.7], [-10.4, 52.1]],
    // Europe
    [[12, 54], [8.6, 54], [8.2, 55.5], [8.1, 57], [10, 57.6], [12, 56], [12, 60], [14, 60], [14, 43], [6, 43.1], [4.8, 43.4], [3.1, 43.2], [3.2, 42], [0.9, 41], [-0.3, 39.5], [0.2, 38.8], [-0.5, 38.3], [-2, 36.8], [-4.4, 36.7], [-5.6, 36], [-6.4, 36.7], [-7.4, 37.2], [-9, 37], [-8.8, 38.4], [-9.5, 38.75], [-8.7, 40.6], [-8.8, 42], [-9.2, 43], [-8, 43.7], [-5.8, 43.6], [-3, 43.4], [-1.5, 43.5], [-1.2, 44.6], [-1.2, 46], [-2.1, 46.8], [-2.5, 47.3], [-4.3, 47.8], [-4.7, 48.4], [-3, 48.8], [-1.6, 48.7], [-1.9, 49.7], [-1.3, 49.7], [-1.1, 49.4], [0.1, 49.5], [1.5, 50.2], [1.6, 50.9], [2.5, 51.1], [3.5, 51.5], [4.7, 53], [6.5, 53.5], [8.6, 54]],
    // Africa
    [[14, 37], [10, 37.2], [6, 36.9], [3, 36.8], [0, 35.8], [-2.9, 35.3], [-5.3, 35.9], [-5.9, 35.8], [-6.8, 34], [-9.3, 32.5], [-9.8, 31.5], [-9.6, 30.4], [-11.1, 28.8], [-13, 27.7], [-14.5, 26.1], [-16, 23.7], [-17.05, 20.8], [-16.3, 19], [-16.5, 16], [-17.5, 14.7], [-16.8, 13.3], [-16.7, 12.3], [-15, 10.8], [-13.3, 9], [-13, 7.5], [-11.5, 6.8], [-10, 4], [14, 4]],
    // Cuba, Hispaniola, Jamaica, Puerto Rico
    [[-90, 23], [-84.9, 21.9], [-83, 23], [-80.5, 23.1], [-79, 22.4], [-77, 21.6], [-75.5, 20.8], [-74.2, 20.2], [-75, 19.9], [-77.7, 19.85], [-77.2, 20.6], [-78.5, 21.5], [-80.5, 22], [-82, 22.5], [-84, 21.8], [-90, 21]],
    [[-74.4, 18.4], [-73.4, 19.9], [-71.7, 19.9], [-69.9, 19.7], [-68.4, 18.6], [-69.9, 18.4], [-71.4, 17.6], [-72.8, 18.2]],
    [[-78.3, 18.3], [-77.5, 18.5], [-76.2, 18.1], [-77, 17.8]],
    [[-67.2, 18.5], [-65.7, 18.4], [-65.8, 18], [-67.2, 18]],
    // the Spanish Main
    [[-90, 14], [-88, 15.8], [-84, 15.8], [-83.3, 14.9], [-83.6, 11.5], [-82.2, 9.1], [-79.5, 9.6], [-77.3, 8.7], [-76, 9.4], [-75.5, 10.6], [-74.2, 11.3], [-71.3, 12.4], [-71.6, 11], [-70.2, 11.6], [-69.8, 12.2], [-68.2, 10.6], [-66, 10.6], [-64.2, 10.5], [-61.9, 10.7], [-61, 9.5], [-60, 8.5], [-58.5, 7], [-57, 5.9], [-57, 4], [-90, 4]],
  ];
  const ISLES = [[-25.7, 37.8], [-27.2, 38.7], [-28.5, 38.5], [-31.2, 39.5], [-17, 32.7], [-13.8, 28.7], [-15.6, 28], [-16.6, 28.3], [-17.9, 28.7], [-23.5, 15], [-24.3, 16.6], [-22.9, 16.1], [-64.75, 32.3],
    [-77.3, 25], [-76.2, 25.2], [-75.5, 24.3], [-74.5, 23.9], [-73, 21.1], [-78, 26.6], [-63, 18.1], [-62.8, 17.3], [-61.8, 17.1], [-61.5, 16.2], [-61.3, 15.4], [-61, 14.6], [-61, 13.9], [-61.2, 13.2], [-61.7, 12.1], [-59.55, 13.15], [-61.3, 10.4], [-60, 46.9], [-63, 49.5]];
  const LABELS = [
    [-78.5, 38.4, "VIRGINIA", 13, 0], [-71.5, 45.3, "NEW", 12, 0], [-72.2, 44.2, "ENGLAND", 12, 0], [-67, 52.5, "NEW FRANCE", 11, 0], [-51.6, 49.3, "Newfound Land", 10, 1],
    [1.9, 55.6, "ENGLAND", 9, 0], [-15.6, 54.6, "Ireland", 10, 1], [2, 47, "FRANCE", 12, 0], [-5, 40.5, "SPAIN", 13, 0], [-3, 32.5, "BARBARY", 13, 0], [-9, 20, "GUINEA", 12, 0],
    [-71.5, 8.3, "THE SPANISH MAIN", 11, 0], [-81, 21.2, "Cuba", 9, 1], [-73.5, 17, "Hispaniola", 9, 1], [-83.5, 28, "Florida", 9, 1],
    [-33.5, 37.6, "the Azores", 10, 1], [-23.5, 33.5, "Madeira", 10, 1], [-24.5, 29.8, "the Canaries", 10, 1], [-70.3, 30.6, "Bermuda", 10, 1], [-58.2, 12.4, "Barbados", 10, 1], [-66.5, 15, "the Caribbee Isles", 9, 1],
    [-50.5, 43.8, "the Banks", 10, 1],
  ];

  const rose = (cx, cy, r) => {
    let s = "";
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8, len = i % 4 === 0 ? r : i % 2 === 0 ? r * 0.72 : r * 0.45, w = i % 4 === 0 ? 0.22 : 0.16;
      const tip = [cx + Math.sin(a) * len, cy - Math.cos(a) * len];
      const l = [cx + Math.sin(a - w) * len * 0.3, cy - Math.cos(a - w) * len * 0.3], rr = [cx + Math.sin(a + w) * len * 0.3, cy - Math.cos(a + w) * len * 0.3];
      s += `<path d="M${cx} ${cy}L${l[0].toFixed(1)} ${l[1].toFixed(1)}L${tip[0].toFixed(1)} ${tip[1].toFixed(1)}Z" fill="${i % 4 === 0 ? INK : SEPIA}"/><path d="M${cx} ${cy}L${rr[0].toFixed(1)} ${rr[1].toFixed(1)}L${tip[0].toFixed(1)} ${tip[1].toFixed(1)}Z" fill="${SAIL}" stroke="${INK}" stroke-width=".4"/>`;
    }
    return `<g><circle cx="${cx}" cy="${cy}" r="${r * 0.82}" fill="none" stroke="${SEPIA}" stroke-width=".6"/><circle cx="${cx}" cy="${cy}" r="${r * 0.3}" fill="none" stroke="${SEPIA}" stroke-width=".6"/>${s}
      <path d="M${cx} ${cy - r - 13}l-4 9h8z" fill="${RED}"/><path d="M${cx} ${cy - r - 4}v-4m-3 2h6" stroke="${INK}" stroke-width=".7"/></g>`;
  };
  const glyph = (x, y, k) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k})">
    <path d="M-9 1q1 5 4 5h10q4-1 5-6l-3 .5v-3h-3v3h-9v-2h-3v2z" fill="${SEPIA}" stroke="${INK}" stroke-width=".8"/>
    <path d="M-4 0v-12M2 0v-15M7-2v-9" stroke="${INK}" stroke-width=".8"/>
    <path d="M-8-11h8q1 4 0 8h-8q-1-4 0-8zM-2-14h9q1 5 0 10h-9q-1-5 0-10z" fill="${SAIL}" stroke="${INK}" stroke-width=".7"/>
    <path d="M2-15q4-2 7 0q-3 1-7 1z" fill="${RED}"/></g>`;
  A.glyph = glyph;

  // opts: {path:[{lat,lon,stop}], from:{lat,lon}, track:[[lat,lon]], at:{lat,lon}, err: nm, dest:{lat,lon}, ports:[{lat,lon,name}]}
  A.chart = (o) => {
    const rcx = px(-38), rcy = py(15);
    let rh = "";
    for (let i = 0; i < 32; i++) { const a = (i * Math.PI) / 16; rh += `M${rcx} ${rcy}L${(rcx + Math.sin(a) * 1400).toFixed(0)} ${(rcy - Math.cos(a) * 1400).toFixed(0)}`; }
    const land = LANDS.map(poly).join("");
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Chart of the Atlantic showing the ship's track" xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="acClip"><rect x="6" y="6" width="${W - 12}" height="${H - 12}"/></clipPath>
      <pattern id="acHatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0v5" stroke="${SEPIA}" stroke-width=".5" opacity=".35"/></pattern></defs>
      <rect width="${W}" height="${H}" fill="#e9dab4"/>
      <g clip-path="url(#acClip)">
        <path d="${rh}" stroke="${SEPIA}" stroke-width=".5" opacity=".28" fill="none"/>
        <path d="${land}" fill="none" stroke="${WASH}" stroke-width="9" stroke-linejoin="round" opacity=".55"/>
        <path d="${land}" fill="${LAND}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>
        <path d="${land}" fill="url(#acHatch)"/>
        ${ISLES.map((p) => `<circle cx="${px(p[0]).toFixed(1)}" cy="${py(p[1]).toFixed(1)}" r="2.3" fill="${LAND}" stroke="${INK}" stroke-width=".9"/>`).join("")}
        ${LABELS.map((l) => `<text x="${px(l[0]).toFixed(0)}" y="${py(l[1]).toFixed(0)}" font-size="${l[3]}" class="${l[4] ? "ct-i" : "ct"}">${l[2]}</text>`).join("")}
        <text x="${px(-61)}" y="${py(35.2)}" font-size="21" class="ct-sea">T H E &#160; W E S T E R N &#160; O C E A N</text>
        <text x="${px(-51)}" y="${py(32.6)}" font-size="12" class="ct-i" opacity=".8">or, the Atlantick Sea</text>
        ${rose(rcx, rcy, 44)}
        <g transform="translate(${px(-36)} ${py(55.3)})"><rect x="-128" y="-17" width="256" height="40" rx="3" fill="#efe3c2" stroke="${INK}" stroke-width="1"/><rect x="-124" y="-13" width="248" height="32" rx="2" fill="none" stroke="${SEPIA}" stroke-width=".6"/>
          <text x="0" y="1" font-size="13" class="ct" text-anchor="middle">A CHART of the WESTERN OCEAN</text><text x="0" y="14" font-size="10" class="ct-i" text-anchor="middle">for the use of Adventurers to the Plantations, 1620</text></g>
        <g transform="translate(${px(-22)} ${py(9.5)})"><path d="M0 0h100M0-4v8M50-3v6M100-4v8" stroke="${INK}" stroke-width="1" fill="none"/><text x="50" y="14" font-size="9" class="ct-i" text-anchor="middle">200 leagues</text></g>`;
    if (o.path && o.from) {
      const pts = [o.from].concat(o.path);
      s += `<path d="M${pts.map((p) => pt(p.lon, p.lat)).join("L")}" fill="none" stroke="${RED}" stroke-width="1.1" stroke-dasharray="2 5" opacity=".8"/>`;
      o.path.forEach((p) => { if (p.stop) s += `<circle cx="${px(p.lon).toFixed(1)}" cy="${py(p.lat).toFixed(1)}" r="4" fill="none" stroke="${RED}" stroke-width="1.2"/>`; });
    }
    (o.ports || []).forEach((p) => { s += `<circle cx="${px(p.lon).toFixed(1)}" cy="${py(p.lat).toFixed(1)}" r="${p.on ? 3.4 : 2.2}" fill="${p.on ? RED : INK}"/>`; });
    if (o.dest) { const x = px(o.dest.lon), y = py(o.dest.lat); s += `<path d="M${x - 6} ${y - 6}l12 12m0-12l-12 12" stroke="${RED}" stroke-width="2.2"/><circle cx="${x}" cy="${y}" r="9" fill="none" stroke="${RED}" stroke-width=".9"/>`; }
    if (o.track && o.track.length > 1) {
      s += `<path d="M${o.track.map((p) => pt(p[1], p[0])).join("L")}" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`;
      o.track.forEach((p, i) => { if (i && i % 7 === 0) s += `<circle cx="${px(p[1]).toFixed(1)}" cy="${py(p[0]).toFixed(1)}" r="1.9" fill="${INK}"/>`; });
    }
    if (o.at) {
      const x = px(o.at.lon), y = py(o.at.lat);
      if (o.err > 12) { const rx = (o.err / (60 * Math.cos((o.at.lat * Math.PI) / 180))) * (W / (LON1 - LON0)); s += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${Math.min(90, rx).toFixed(1)}" ry="6" fill="none" stroke="${INK}" stroke-width=".8" stroke-dasharray="3 3" opacity=".7"/>`; }
      s += glyph(x, y - 1, 1.15);
    }
    s += `</g><rect x="3" y="3" width="${W - 6}" height="${H - 6}" fill="none" stroke="${INK}" stroke-width="2"/><rect x="8" y="8" width="${W - 16}" height="${H - 16}" fill="none" stroke="${INK}" stroke-width=".7"/></svg>`;
    return s;
  };

  // ---------- vignettes ----------
  const ship = (x, y, k, heel, bare) => `<g transform="translate(${x} ${y}) rotate(${heel || 0}) scale(${k})">
    <path d="M-40-4l-16-9" stroke="${INK}" stroke-width="1.3"/>
    <path d="M-38-2q3 13 13 15h44q13-2 19-17l-9 1v-8h-11v8h-36v-5h-11v5z" fill="${SEPIA}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M-30 4h52M-27 8h46" stroke="${INK}" stroke-width=".6" opacity=".7"/>
    <path d="M-17-7v-44M5-7v-56M25-11v-34" stroke="${INK}" stroke-width="1.4"/>
    ${bare ? `<path d="M-29-38h24M-8-44h27M-27-22h22M-9-24h29M17-33l16 10" stroke="${INK}" stroke-width="1.6"/>` :
      `<path d="M-29-38h24q3 9 1 17h-26q-2-8 1-17zM-26-50h18q2 5 1 10h-20q-1-5 1-10z" fill="${SAIL}" stroke="${INK}" stroke-width="1"/>
       <path d="M-8-44h27q4 11 1 21h-29q-3-10 1-21zM-5-61h21q2 7 1 14h-23q-1-7 1-14z" fill="${SAIL}" stroke="${INK}" stroke-width="1"/>
       <path d="M17-41l18 14-15 9z" fill="${SAIL}" stroke="${INK}" stroke-width="1"/>
       <path d="M-56-13l28-22-2 22z" fill="${SAIL}" stroke="${INK}" stroke-width=".9"/>`}
    <path d="M5-63q9-5 16 0q-7 2-16 2z" fill="${RED}" stroke="${INK}" stroke-width=".5"/>
    <path d="M-17-51l-12 44M-17-51l10 44M5-63l-11 56M5-63l12 56M25-45l-6 34M25-45l7 34" stroke="${INK}" stroke-width=".4" opacity=".6"/></g>`;
  const waves = (y, amp, step, n, x0) => { let d = `M${x0 || 0} ${y}`; for (let i = 0; i < n; i++) d += `q${step / 4} ${-amp} ${step / 2} 0t${step / 2} 0`; return d; };
  const sea = (y, amp, rows) => { let s = ""; for (let i = 0; i < rows; i++) s += `<path d="${waves(y + i * 11, amp * (1 - i * 0.12), 26 + i * 5, 10, -8 - i * 9)}" fill="none" stroke="${INK}" stroke-width="${1.1 - i * 0.12}" opacity="${1 - i * 0.14}"/>`; return s; };
  const man = (x, y, k, arm) => `<g transform="translate(${x} ${y}) scale(${k || 1})" stroke="${INK}" stroke-width="1.2" fill="none" stroke-linecap="round">
    <circle cx="0" cy="-22" r="3.4" fill="${SAIL}"/><path d="M-5-25h10M-3-25q3-6 6 0" fill="${INK}"/>
    <path d="M0-18l-5 13h10z" fill="${SEPIA}"/><path d="M-2-5v7M2-5v7"/>${arm === 1 ? `<path d="M-2-15l-8-8M2-15l8-8"/>` : arm === 2 ? `<path d="M-2-15l-6 5M2-15l9-3"/>` : `<path d="M-3-15l-3 8M3-15l3 8"/>`}</g>`;
  const frame = (inner, sky) => `<svg class="vignette" viewBox="0 0 200 140" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs><clipPath id="acV"><rect x="6" y="6" width="188" height="128" rx="3"/></clipPath></defs>
    <rect width="200" height="140" rx="5" fill="${sky || "#efe3c2"}"/><g clip-path="url(#acV)">${inner}</g>
    <rect x="3" y="3" width="194" height="134" rx="4" fill="none" stroke="${INK}" stroke-width="1.6"/><rect x="6.5" y="6.5" width="187" height="127" rx="2.5" fill="none" stroke="${SEPIA}" stroke-width=".6"/></svg>`;
  const rain = () => { let d = ""; for (let i = 0; i < 26; i++) d += `M${i * 9 - 10} ${(i * 37) % 60}l-12 34`; return `<path d="${d}" stroke="${INK}" stroke-width=".6" opacity=".55"/>`; };
  const cloud = (x, y, k) => `<path transform="translate(${x} ${y}) scale(${k})" d="M0 0q-10-1-8-9q2-7 10-5q3-9 13-6q9 2 8 10q9 0 8 7q-1 5-8 4z" fill="#e3d5ae" stroke="${INK}" stroke-width=".8"/>`;
  const birds = (x, y) => `<path d="M${x} ${y}q4-5 7 0q4-5 7 0M${x + 22} ${y - 9}q3-4 6 0q3-4 6 0M${x + 9} ${y - 17}q3-3 5 0q3-3 5 0" fill="none" stroke="${INK}" stroke-width="1"/>`;

  const V = {
    storm: () => frame(`<path d="M0 0h200v70H0z" fill="#cdbf9b"/>${cloud(20, 30, 2.2)}${cloud(110, 24, 2.6)}${cloud(60, 14, 1.8)}
      <path d="M148 20l-9 22h8l-10 24" fill="none" stroke="${RED}" stroke-width="1.6"/>${rain()}
      ${ship(98, 92, 0.92, -17)}<path d="${waves(98, 13, 50, 5, -20)}V140H-20z" fill="#b9c2ad" stroke="${INK}" stroke-width="1.3"/>
      <path d="${waves(114, 10, 44, 6, -30)}V140H-30z" fill="#a9b5a2" stroke="${INK}" stroke-width="1.1"/><path d="${waves(128, 7, 36, 7, -12)}" fill="none" stroke="${INK}" stroke-width=".9"/>`),
    calm: () => frame(`<circle cx="150" cy="34" r="13" fill="#e9c979" stroke="${INK}" stroke-width="1"/>
      <path d="M150 12v-6M150 62v-6M128 34h-6M178 34h-6M134 18l-4-4M166 18l4-4M134 50l-4 4M166 50l4 4" stroke="${INK}" stroke-width="1"/>
      ${ship(86, 96, 0.95, 0)}<path d="M0 108h200v32H0z" fill="#c4cdb9"/><path d="M0 108h200" stroke="${INK}" stroke-width="1.1"/>
      <path d="M20 116h34M70 121h52M140 115h40M36 128h60M118 130h46" stroke="${INK}" stroke-width=".7" opacity=".7"/>`),
    sail: () => frame(`${cloud(24, 34, 1.6)}${cloud(130, 26, 1.3)}<path d="M0 86h200" stroke="${INK}" stroke-width=".8"/>
      ${ship(150, 84, 0.34, 0)}${ship(70, 104, 0.95, -3)}<path d="M0 86h200v54H0z" fill="#c4cdb9" opacity=".55"/>${sea(112, 5, 3)}`),
    sickness: () => frame(`<path d="M0 0h200v140H0z" fill="#d6c79f"/><path d="M0 20h200M0 26h200" stroke="${INK}" stroke-width="1.4"/>
      <path d="M30 20v120M168 20v120" stroke="${INK}" stroke-width="3"/><path d="M100 26v14" stroke="${INK}"/><path d="M94 40h12l3 14h-18z" fill="#e9c979" stroke="${INK}" stroke-width="1"/>
      <circle cx="100" cy="47" r="20" fill="#e9c979" opacity=".3"/>
      <path d="M40 96h96v10H40z" fill="${SEPIA}" stroke="${INK}" stroke-width="1.1"/><path d="M52 96q30-18 80-2" fill="${SAIL}" stroke="${INK}" stroke-width="1.1"/>
      <circle cx="50" cy="89" r="5.5" fill="${SAIL}" stroke="${INK}" stroke-width="1.1"/><path d="M40 106v14M136 106v14" stroke="${INK}" stroke-width="2"/>
      ${man(150, 116, 1.25, 2)}<path d="M136 92q6 7 12 0z" fill="${SAIL}" stroke="${INK}" stroke-width="1"/><path d="M0 122h200" stroke="${INK}" stroke-width="1"/>`, "#d6c79f"),
    burial: () => frame(`${cloud(120, 30, 1.6)}<path d="M0 78h200v62H0z" fill="#c4cdb9"/>${sea(92, 4, 4)}
      <path d="M0 70h112v70H0z" fill="${SEPIA}" stroke="${INK}" stroke-width="1.3"/><path d="M0 82h112M0 96h112M0 110h112" stroke="${INK}" stroke-width=".6" opacity=".6"/>
      <path d="M78 66l58 22" stroke="${INK}" stroke-width="3"/><path d="M92 62q20-2 36 13l-4 7q-18-12-36-12z" fill="${SAIL}" stroke="${INK}" stroke-width="1.1"/>
      ${man(22, 68, 1.2)}${man(40, 68, 1.2)}${man(58, 68, 1.2, 2)}<path d="M66 44v-12m-4 4h8" stroke="${INK}" stroke-width="1.4"/>`),
    landfall: () => frame(`<circle cx="160" cy="40" r="15" fill="#e9c979" opacity=".8"/>${birds(70, 40)}<path d="M0 92h200" stroke="${INK}" stroke-width=".8"/>
      <path d="M112 92q10-16 26-13q8-12 22-9q12-10 26-2l14 2v22z" fill="${LAND}" stroke="${INK}" stroke-width="1.2"/>
      <path d="M134 78v-10M131 70l3-6 3 6M150 70v-11M147 62l3-7 3 7M168 66v-10M165 58l3-6 3 6M182 70v-9M179 63l3-6 3 6" stroke="${INK}" stroke-width="1.1" fill="none"/>
      ${ship(58, 102, 0.9, 2)}<path d="M0 92h200v48H0z" fill="#c4cdb9" opacity=".5"/>${sea(110, 4, 3)}`),
    quarrel: () => frame(`<path d="M0 0h200v140H0z" fill="#d6c79f"/><path d="M0 18h200M0 24h200" stroke="${INK}" stroke-width="1.4"/><path d="M0 116h200M0 128h200" stroke="${INK}" stroke-width=".8"/>
      ${man(82, 114, 2.1, 1)}${man(120, 114, 2.1, 1)}<path d="M100 60l5-9M97 56l9 2" stroke="${RED}" stroke-width="1.6"/>
      ${man(30, 112, 1.5)}${man(48, 114, 1.5)}${man(160, 113, 1.5)}${man(178, 114, 1.5, 2)}
      <path d="M134 98h18v18h-18z" fill="${SEPIA}" stroke="${INK}" stroke-width="1"/><path d="M134 104h18M134 110h18" stroke="${INK}" stroke-width=".6"/>`, "#d6c79f"),
    fishing: () => frame(`${cloud(140, 28, 1.5)}<path d="M0 84h200v56H0z" fill="#c4cdb9"/>${sea(96, 4, 2)}
      <path d="M0 58h96v82H0z" fill="${SEPIA}" stroke="${INK}" stroke-width="1.3"/><path d="M0 52h100v7H0z" fill="${SEPIA}" stroke="${INK}" stroke-width="1.2"/><path d="M0 76h96M0 94h96M0 112h96" stroke="${INK}" stroke-width=".6" opacity=".6"/>
      ${man(40, 54, 1.4, 2)}${man(74, 54, 1.4, 2)}<path d="M56 30l64 70M88 30l70 86" stroke="${INK}" stroke-width=".7"/>
      <path d="M118 102q8-7 16 0q-8 7-16 0zM134 102l5-4v8zM156 118q8-7 16 0q-8 7-16 0zM172 118l5-4v8zM128 124q-7-6-14 0q7 6 14 0z" fill="#b9c2ad" stroke="${INK}" stroke-width=".9"/>`),
    repair: () => frame(`${cloud(28, 30, 1.4)}<path d="M0 104h200v36H0z" fill="${SEPIA}" stroke="${INK}" stroke-width="1.2"/><path d="M0 114h200M0 126h200M40 104v36M110 104v36M170 104v36" stroke="${INK}" stroke-width=".6" opacity=".6"/>
      <path d="M150 6v98" stroke="${INK}" stroke-width="6"/><path d="M110 30h80" stroke="${INK}" stroke-width="3"/><path d="M114 32q36 14 72 0l-4 34q-32 8-64 0z" fill="${SAIL}" stroke="${INK}" stroke-width="1.1"/>
      <path d="M136 40l10 22M150 38l-3 26" stroke="${RED}" stroke-width="1.2" stroke-dasharray="2 2"/>
      ${man(70, 102, 1.9, 2)}<path d="M90 68l14-8M100 56l9 9" stroke="${INK}" stroke-width="2.4"/><path d="M26 98l56-6 1 6-56 6z" fill="${LAND}" stroke="${INK}" stroke-width="1"/>`),
    port: () => frame(`${cloud(36, 26, 1.4)}${birds(120, 30)}<path d="M0 74q30-26 62-16q26-24 58-8q30-18 80 6v24H0z" fill="${LAND}" stroke="${INK}" stroke-width="1.2"/>
      <path d="M26 70h12v-8l-6-5-6 5zM46 72h10v-7l-5-4-5 4zM120 66h12v-9l-6-5-6 5zM140 70h10v-7l-5-4-5 4zM78 70h9v-22l-4.5-7-4.5 7z" fill="${SAIL}" stroke="${INK}" stroke-width="1"/><path d="M82.500 41v-7m-3 3h6" stroke="${INK}" stroke-width="1"/>
      <path d="M0 80h200v60H0z" fill="#c4cdb9"/><path d="M0 80h200" stroke="${INK}" stroke-width="1"/>${ship(112, 112, 0.85, 0, true)}
      <path d="M36 112q8 6 20 0z" fill="${SEPIA}" stroke="${INK}" stroke-width="1"/><path d="M46 112v-9" stroke="${INK}"/>${sea(124, 3, 2)}`),
  };
  A.vignette = (id) => (V[id] || V.sail)();

  A.title = () => `<svg class="title-art" viewBox="0 0 520 300" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A ship of the 1620s under sail">
    <circle cx="410" cy="78" r="34" fill="#e9c979" opacity=".75"/>${cloud(60, 70, 3)}${cloud(300, 52, 2.4)}${cloud(180, 36, 1.8)}${birds(380, 130)}
    <path d="M0 214h520" stroke="${INK}" stroke-width="1"/><path d="M430 214q14-12 30-9q12-10 26-4q14-6 34 2v11z" fill="${LAND}" stroke="${INK}" stroke-width="1.2"/>
    ${ship(240, 224, 2.5, -4)}
    <path d="${waves(232, 9, 64, 9, -30)}V300H-30z" fill="#b9c2ad" stroke="${INK}" stroke-width="1.4"/><path d="${waves(252, 7, 52, 11, -10)}V300H-10z" fill="#a9b5a2" stroke="${INK}" stroke-width="1.1"/>
    <path d="${waves(272, 5, 40, 14, -22)}" fill="none" stroke="${INK}" stroke-width=".9"/><path d="${waves(286, 4, 34, 17, -6)}" fill="none" stroke="${INK}" stroke-width=".7"/></svg>`;

  AC.ART = A;
})(typeof window !== "undefined" ? window : globalThis);
