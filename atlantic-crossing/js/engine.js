/* Atlantic Crossing: rules engine. No DOM here; runs in the browser and under Node for tests.
   (c) Daniel Chesla. All rights reserved. */
(function (root) {
  "use strict";
  const NODE = typeof module === "object" && module.exports;
  const D = NODE ? require("./data.js") : root.AC.DATA;
  const E = { events: [] };

  // ---------- random numbers (replaceable, so tests can fix them) ----------
  let rnd = Math.random;
  E.setRng = (f) => { rnd = f || Math.random; };
  E.seeded = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const rf = () => rnd();
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const chance = (p) => rnd() < p;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const binom = (n, p) => {
    if (n <= 0 || p <= 0) return 0;
    if (p >= 1) return n;
    let k = 0;
    for (let i = 0; i < n; i++) if (rnd() < p) k++;
    return k;
  };
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const byId = (arr, id) => arr.find((x) => x.id === id);
  const NUM = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
  const numWord = (n) => (n <= 12 ? NUM[n] : String(n));
  const lower = (t) => (t.startsWith("The ") ? "the " + t.slice(4) : t); // group titles in mid-sentence
  const lc = (t) => t.charAt(0).toLowerCase() + t.slice(1);

  // ---------- geography ----------
  const RAD = Math.PI / 180;
  const dist = (a, b) => {
    const dLat = (b.lat - a.lat) * RAD, dLon = (b.lon - a.lon) * RAD;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
    return 2 * 3440.065 * Math.asin(Math.sqrt(h));
  };
  E.dist = dist;
  E.regionAt = (lat, lon) => {
    if (lat >= 46 && lon > -9) return "channel";
    if (lat >= 40 || (lat >= 36 && lon > -55 && lon <= -12)) { // the Azores lie in the westerlies, not the calms
      if (lon <= -60) return "newengland";
      if (lon <= -44) return "banks";
      if (lon > -12 && lat < 46) return "iberian";
      return "northatl";
    }
    if (lat >= 28) {
      if (lon <= -70) return "virginia";
      if (lon <= -55) return "bermuda";
      if (lon > -22) return "iberian";
      return "horse";
    }
    return lon <= -55 ? "caribbean" : "trades";
  };
  const CHANNEL = { london: [[51.4, 1.5], [50.9, 1.3], [50.2, -1.5]], southampton: [[50.5, -1.4]], plymouth: [] };
  E.buildPath = (s) => {
    const dest = byId(D.DESTS, s.dest);
    const pts = CHANNEL[s.port].map((p) => ({ lat: p[0], lon: p[1] }));
    pts.push({ lat: D.EXIT.lat, lon: D.EXIT.lon });
    D.ROUTES[s.route].legs[s.dest].forEach((p) => pts.push(p[2] ? { lat: p[0], lon: p[1], stop: p[2] } : { lat: p[0], lon: p[1] }));
    pts.push({ lat: dest.lat, lon: dest.lon });
    return pts;
  };
  E.pathLength = (from, pts) => {
    let t = 0, p = from;
    pts.forEach((q) => { t += dist(p, q); p = q; });
    return t;
  };
  E.remaining = (s) => E.pathLength(s.pos, s.path);
  const heading = (s) => {
    const wp = s.path[0];
    if (!wp) return "w";
    const dLat = wp.lat - s.pos.lat, dLon = (wp.lon - s.pos.lon) * Math.cos(s.pos.lat * RAD);
    if (Math.abs(dLon) >= Math.abs(dLat)) return "w";
    return dLat < 0 ? "s" : "n";
  };
  const seasonOf = (m) => (m === 11 || m <= 1 ? 0 : m <= 4 ? 1 : m <= 7 ? 2 : 3);

  // ---------- names ----------
  const firstName = (female) => pick(female ? D.NAMES.female : D.NAMES.male);
  const GROUP_TITLES = {
    planters: (h) => ["Mr " + h.f + " " + h.s, "Mr " + h.s + "'s planters"],
    pilgrims: (h) => ["Elder " + h.f + " " + h.s, "Elder " + h.s + "'s congregation"],
    families: (h) => ["Goodman " + h.f + " " + h.s, "The " + h.s + " families"],
    outlaws: (h) => [h.f + " " + h.s, h.f + " " + h.s + "'s men"],
    seamen: (h) => ["Boatswain " + h.f + " " + h.s, "Boatswain " + h.s + "'s seamen"],
    farmers: (h) => ["Goodman " + h.f + " " + h.s, "Goodman " + h.s + "'s husbandmen"],
    gentlemen: (h) => ["Mr " + h.f + " " + h.s + ", gentleman", "Mr " + h.s + "'s gentlemen"],
    soldiers: (h) => ["Sergeant " + h.f + " " + h.s, "Sergeant " + h.s + "'s soldiers"],
    craftsmen: (h) => ["Master " + h.f + " " + h.s, "Master " + h.s + "'s craftsmen"],
    lawyer: (h) => ["Mr " + h.f + " " + h.s + " of Gray's Inn", "Mr " + h.s + "'s household"],
    fisherfolk: (h) => [h.f + " " + h.s, "The " + h.s + " fisher families"],
    refugees: (h) => [h.f + " " + h.s, "The " + h.s + " Walloons"],
    parish: (h) => ["Widow " + h.f + " " + h.s, "Widow " + h.s + "'s parish poor"],
  };
  const makeHead = (type, used) => {
    let s;
    do { s = type === "refugees" ? pick(D.NAMES.walloon) : pick(D.NAMES.sur); } while (used[s] && Object.keys(used).length < 40);
    used[s] = 1;
    const f = type === "parish" ? firstName(true) : type === "pilgrims" && chance(0.4) ? pick(D.NAMES.virtue) : type === "refugees" ? pick(["Jean", "Pierre", "Philippe", "Josse", "Adrien"]) : firstName(false);
    const [head, title] = GROUP_TITLES[type]({ f, s });
    return { head, title };
  };

  // ---------- new game and setup ----------
  E.newGame = () => ({
    v: 1, phase: "setup", step: 0,
    leader: { name: "", bg: "yeoman" },
    port: "southampton", dest: "capecod", route: "north", month: 3,
    shipId: null, shipName: "", crewHired: 0,
    dock: null, loan: 0, cargoOffers: null, buy: {},
    adviceBias: 0.92 + rf() * 0.18,
  });

  E.ship = (s) => byId(D.SHIPS, s.shipId);
  E.charter = (s, shipId) => {
    const changed = s.shipId !== shipId;
    s.shipId = shipId;
    const ship = E.ship(s);
    if (changed || !s.shipName) s.shipName = pick(D.NAMES.ships);
    s.crewHired = changed || !s.crewHired ? ship.crewIdeal : clamp(s.crewHired, ship.crewMin, ship.crewMax);
    if (s.dock) s.dock.groups.forEach((g) => { if (g.status === "aboard") g.status = "offered"; });
    if (changed) s.cargoOffers = null;
  };
  E.setCrew = (s, n) => { const ship = E.ship(s); s.crewHired = clamp(Math.round(n) || ship.crewMin, ship.crewMin, ship.crewMax); };

  E.makeDock = (s) => {
    const port = byId(D.PORTS, s.port);
    const used = {};
    const groups = shuffle(D.GROUPS).slice(0, port.groups).map((g, i) => {
      const h = makeHead(g.type, used);
      return { id: "g" + i, type: g.type, head: h.head, title: h.title, size: ri(g.size[0], g.size[1]), offer: ri(g.pay[0], g.pay[1]), eager: rf(), asked: false, status: "offered" };
    });
    const skilled = shuffle(D.TRADES).slice(0, port.skilled).map((t, i) => {
      const r = rf();
      const terms = r < 0.45 ? { kind: "free", amount: 0 } : r < 0.8 ? { kind: "wage", amount: ri(t.wage[0], t.wage[1]) } : { kind: "pays", amount: ri(2, 5) };
      const female = t.id === "midwife";
      let sur; do { sur = pick(D.NAMES.sur); } while (used[sur]); used[sur] = 1;
      const title = { surgeon: "Mr ", minister: "The Reverend ", soldier: "Captain ", midwife: "Goodwife " }[t.id] || "";
      return { id: "k" + i, trade: t.id, name: title + firstName(female) + " " + sur, terms, status: "offered" };
    });
    s.dock = { groups, skilled };
  };
  E.makeCargo = (s) => {
    const ship = E.ship(s);
    s.cargoOffers = shuffle(D.CARGO).slice(0, 3).map((what, i) => {
      const tons = Math.max(4, Math.round(ship.hold * (0.1 + rf() * 0.22)));
      return { id: "c" + i, what, tons, fee: tons * 3, taken: false };
    });
  };

  E.capacity = (s) => { const ship = E.ship(s); return ship ? Math.min(D.PASSENGERS_MAX, Math.floor(ship.berths * D.OVERCROWD)) : 0; };
  E.setupPassengers = (s) => {
    if (!s.dock) return 1;
    return 1 + s.dock.groups.filter((g) => g.status === "aboard").reduce((a, g) => a + g.size, 0) + s.dock.skilled.filter((k) => k.status === "aboard").length;
  };
  E.acceptGroup = (s, id) => {
    const g = byId(s.dock.groups, id);
    if (!g || g.status !== "offered") return "They are not waiting on your answer.";
    if (E.setupPassengers(s) + g.size > E.capacity(s)) return "There is no room for so many in this ship.";
    g.status = "aboard"; return "";
  };
  E.dismissGroup = (s, id) => { const g = byId(s.dock.groups, id); if (g && g.status === "aboard") g.status = "offered"; };
  E.haggle = (s, id) => {
    const g = byId(s.dock.groups, id);
    if (!g || g.asked || g.status === "left") return null;
    g.asked = true;
    const ask = g.offer + Math.max(1, Math.round(g.offer * 0.25));
    const r = rf(), yes = 0.2 + 0.5 * g.eager, walk = 0.3 * (1 - g.eager);
    if (r < yes) { g.offer = ask; return { result: "accept", text: g.head + " grumbles and agrees to £" + ask + " a head." }; }
    if (r < yes + walk) { g.status = "left"; return { result: "walk", text: g.head + " says there are other ships in the river, and goes off to find one." }; }
    return { result: "hold", text: g.head + " will not go above £" + g.offer + " a head. The offer stands." };
  };
  E.toggleSkilled = (s, id) => {
    const k = byId(s.dock.skilled, id);
    if (!k) return "";
    if (k.status === "aboard") { k.status = "offered"; return ""; }
    if (E.setupPassengers(s) + 1 > E.capacity(s)) return "There is no berth left.";
    k.status = "aboard"; return "";
  };
  E.setLoan = (s, amount) => { const bg = byId(D.BACKGROUNDS, s.leader.bg); s.loan = clamp(Math.round(amount / 10) * 10 || 0, 0, bg.loanMax); };
  E.toggleCargo = (s, id) => { const c = byId(s.cargoOffers, id); if (c) c.taken = !c.taken; };

  E.holdUsed = (s) => {
    let t = 0;
    D.GOODS.forEach((g) => { t += (s.buy[g.id] || 0) * g.tons; });
    (s.cargoOffers || []).forEach((c) => { if (c.taken) t += c.tons; });
    return Math.round(t * 100) / 100;
  };
  E.setBuy = (s, id, qty) => {
    const g = byId(D.GOODS, id);
    qty = clamp(Math.floor(qty) || 0, 0, g.max || 999);
    s.buy[id] = qty;
  };
  E.ledger = (s) => {
    const bg = byId(D.BACKGROUNDS, s.leader.bg), ship = E.ship(s);
    const lines = [{ label: bg.name + "'s purse", amount: bg.money }];
    if (s.dock) {
      const fares = s.dock.groups.filter((g) => g.status === "aboard").reduce((a, g) => a + g.size * g.offer, 0);
      if (fares) lines.push({ label: "Passage money", amount: fares });
      s.dock.skilled.filter((k) => k.status === "aboard").forEach((k) => {
        if (k.terms.kind === "wage") lines.push({ label: "Wages, " + k.name, amount: -k.terms.amount });
        if (k.terms.kind === "pays") lines.push({ label: "Passage, " + k.name, amount: k.terms.amount });
      });
    }
    if (s.loan) lines.push({ label: "Loan from the merchants", amount: s.loan });
    (s.cargoOffers || []).forEach((c) => { if (c.taken) lines.push({ label: "Freight in advance, " + c.what, amount: Math.round(c.fee / 2) }); });
    if (ship) {
      lines.push({ label: "Charter of the " + s.shipName, amount: -ship.cost });
      lines.push({ label: "Wages for " + s.crewHired + " seamen", amount: -s.crewHired * D.CREW_WAGE });
    }
    let goods = 0;
    D.GOODS.forEach((g) => { goods += (s.buy[g.id] || 0) * g.price; });
    if (goods) lines.push({ label: "The chandler's bill", amount: -Math.ceil(goods * byId(D.PORTS, s.port).price - 1e-9) });
    return { lines, balance: lines.reduce((a, l) => a + l.amount, 0) };
  };

  E.routeDistance = (s) => { const port = byId(D.PORTS, s.port); return E.pathLength({ lat: port.lat, lon: port.lon }, E.buildPath(s)); };
  E.estDays = (s) => Math.round(E.routeDistance(s) / (s.route === "north" ? 44 : 58));
  E.advice = (s) => {
    const ship = E.ship(s);
    const people = E.setupPassengers(s) + s.crewHired;
    const days = Math.round(E.estDays(s) * 1.15 * s.adviceBias);
    const pd = people * days, k = ship.id === "bark" ? 0.7 : ship.id === "great" ? 1.3 : 1;
    const pigs = Math.min(8, Math.floor(days / 9)), goats = 2, hens = 2;
    const items = {
      biscuit: Math.ceil(pd * 0.36 / 100), meat: Math.ceil(pd * 0.26 / 100), peas: Math.ceil(pd * 0.2 / 100), cheese: Math.ceil(pd * 0.1 / 100),
      fresh: Math.ceil(people * 21 * 0.4 / 100), beer: Math.ceil(pd * 0.65 / 250), water: Math.ceil(pd * 0.4 / 250),
      chest: 1, lemon: 0, sailcloth: Math.ceil(3 * k), timber: Math.ceil(2 * k), cordage: Math.ceil(4 * k), pump: 2,
      musket: Math.min(30, Math.round(people / 5)), powder: 3, gun: 0, hens, goat: goats, pig: pigs,
      fodder: Math.ceil((hens * 0.3 + goats + pigs * 0.5) * days / 30), tackle: 1,
    };
    return { days, people, items };
  };
  E.sailProblems = (s) => {
    const out = [], ship = E.ship(s);
    if (!s.leader.name.trim()) out.push("You have not given your name.");
    if (!ship) { out.push("You have not chartered a ship."); return out; }
    const n = E.setupPassengers(s);
    if (n < D.PASSENGERS_MIN) out.push("The company numbers " + n + ". No master will cross with fewer than " + D.PASSENGERS_MIN + " passengers.");
    if (n > E.capacity(s)) out.push("There are more passengers than the ship can carry.");
    if (E.holdUsed(s) > ship.hold) out.push("The hold is over-full by " + (E.holdUsed(s) - ship.hold).toFixed(1) + " tons.");
    if (E.ledger(s).balance < 0) out.push("You are £" + -E.ledger(s).balance + " short. Raise money or buy less.");
    const food = D.FOODS.reduce((a, f) => a + (s.buy[f] || 0), 0), drink = (s.buy.beer || 0) + (s.buy.water || 0);
    if (!food || !drink) out.push("You cannot sail without victuals and drink.");
    return out;
  };

  // ---------- quick start ----------
  // A whole fitting-out chosen at random but sensibly: ready to sail, and every choice can still be changed.
  const quickTry = (plain) => {
    const s = E.newGame();
    s.leader.name = firstName(false) + " " + pick(D.NAMES.sur);
    s.leader.bg = plain ? "merchant" : pick(D.BACKGROUNDS).id;
    s.port = plain ? "southampton" : pick(D.PORTS).id;
    s.dest = plain ? "capecod" : pick(D.DESTS).id;
    s.route = plain ? "north" : pick(["north", "south"]);
    s.month = ri(2, 5); // March to June: the sailing season
    E.charter(s, plain ? "merchantman" : pick(D.SHIPS).id);
    E.makeDock(s); E.makeCargo(s);
    const ship = E.ship(s);
    shuffle(s.dock.groups).forEach((g) => { if (E.setupPassengers(s) + g.size <= ship.berths) E.acceptGroup(s, g.id); });
    const stock = () => { const adv = E.advice(s); Object.keys(adv.items).forEach((id) => E.setBuy(s, id, adv.items[id])); };
    stock();
    const fits = () => E.holdUsed(s) <= ship.hold && E.setupPassengers(s) <= E.capacity(s);
    const bg = byId(D.BACKGROUNDS, s.leader.bg);
    const afford = () => { if (E.ledger(s).balance < 0) E.setLoan(s, Math.min(bg.loanMax, s.loan + Math.ceil(-E.ledger(s).balance / 10) * 10)); return E.ledger(s).balance >= 0; };
    // skilled people and freight, each kept only if there is room and money for it
    shuffle(s.dock.skilled).forEach((k) => {
      if (!chance(0.6) || E.setupPassengers(s) + 1 > ship.berths || E.toggleSkilled(s, k.id)) return;
      stock();
      if (!fits() || E.ledger(s).balance < 0) { E.toggleSkilled(s, k.id); stock(); }
    });
    shuffle(s.cargoOffers).forEach((c) => { if (chance(0.5)) { E.toggleCargo(s, c.id); if (!fits()) E.toggleCargo(s, c.id); } });
    for (let i = 0; i < 60 && E.holdUsed(s) > ship.hold && s.buy.water > 1; i++) E.setBuy(s, "water", s.buy.water - 1);
    afford();
    return s;
  };
  E.quickStart = () => {
    for (let i = 0; i < 25; i++) { const s = quickTry(false); if (!E.sailProblems(s).length) return s; }
    return quickTry(true);
  };

  // ---------- voyage start ----------
  const emptySick = () => ({ scurvy: 0, fever: 0, flux: 0, pox: 0, cons: 0, hurt: 0 });
  const sickTotal = (u) => { let t = 0; for (const k in u.sick) t += u.sick[k]; return t; };
  E.sickTotal = sickTotal;

  E.startVoyage = (s) => {
    const ship = E.ship(s), port = byId(D.PORTS, s.port);
    s.cash = E.ledger(s).balance;
    s.groups = [];
    s.dock.groups.filter((g) => g.status === "aboard").forEach((g) => {
      const def = D.GROUPS.find((x) => x.type === g.type);
      s.groups.push({ id: g.id, kind: "group", type: g.type, title: g.title, head: g.head, headAlive: true, n: g.size, start: g.size, sick: emptySick(), dead: 0, landed: 0, poxHad: 0, vuln: def.vuln });
    });
    s.dock.skilled.filter((k) => k.status === "aboard").forEach((k) => {
      s.groups.push({ id: k.id, kind: "skilled", type: k.trade, title: byId(D.TRADES, k.trade).name, head: k.name, headAlive: true, n: 1, start: 1, sick: emptySick(), dead: 0, landed: 0, poxHad: 0, vuln: 0.95 });
    });
    s.crew = { id: "crew", kind: "crew", type: "crew", title: "The ship's company", head: "", headAlive: false, n: s.crewHired, start: s.crewHired, sick: emptySick(), dead: 0, landed: 0, poxHad: 0, vuln: 0.85 };
    s.leaderSick = 0;
    const b = s.buy, amt = (id) => (b[id] || 0) * (byId(D.GOODS, id).amount || 1);
    s.stores = { biscuit: amt("biscuit"), meat: amt("meat"), peas: amt("peas"), cheese: amt("cheese"), fresh: amt("fresh"), catch: 0, beer: amt("beer"), water: amt("water"), lemon: amt("lemon") };
    s.cap = s.stores.beer + s.stores.water;
    s.age = { fresh: 0, cheese: 0, beer: 0, water: 0 };
    s.items = { chest: b.chest || 0, sailcloth: b.sailcloth || 0, timber: b.timber || 0, cordage: b.cordage || 0, pump: b.pump || 0, musket: b.musket || 0, powder: b.powder || 0, tackle: b.tackle || 0, fodder: amt("fodder") };
    s.use = { sailcloth: 0, timber: 0, cordage: 0 };
    s.guns = ship.guns + (b.gun || 0);
    s.animals = { hens: b.hens || 0, goat: b.goat || 0, pig: b.pig || 0 };
    s.cargo = (s.cargoOffers || []).filter((c) => c.taken).map((c) => ({ what: c.what, tons: c.tons, fee: c.fee, intact: true }));
    s.ship = { hull: 100, rig: 100, leak: ship.leak * 2, pumpBroken: false, forge: 0 };
    s.home = { lat: port.lat, lon: port.lon };
    s.pos = { lat: port.lat, lon: port.lon };
    s.path = E.buildPath(s);
    s.total0 = E.remaining(s);
    s.run = 0; s.navOff = 0; s.navErr = 0; s.track = [[s.pos.lat, s.pos.lon]];
    s.day = 0; s.date = { y: D.YEAR, m: s.month, d: ri(1, 6) };
    s.sail = "full"; s.rations = "full";
    s.morale = 68 + (E.hasType(s, "pilgrims") ? 4 : 0);
    s.scurvy = 0; s.fever = { active: false, days: 0, quiet: 0, rest: 0 }; s.seasick = 1; s.hunger = 0; s.thirst = 0; s.kinds = 4;
    s.badFood = 0; s.wet = 0; s.foul = 0; s.calms = 0; s.stormLeft = 0; s.tactic = 0; s.delay = 0; s.fished = false; s.lastRun = 0;
    s.wx = { str: 2, dir: "cross", temp: 0, rain: false, hurricane: false };
    s.flags = {}; s.cd = {}; s.log = []; s.pending = null; s.stop = null; s.end = null;
    s.stats = { embarked: E.passengers(s), born: 0, deadPass: 0, deadCrew: 0, landed: 0, left: 0, storms: 0, fish: 0, fights: 0 };
    s.origDest = s.dest;
    s.phase = "voyage";
    const wait = ri(port.wait[0], port.wait[1]);
    for (let i = 0; i < wait; i++) nextDate(s);
    log(s, "The " + s.shipName + " lies at " + port.name + " with " + s.stats.embarked + " passengers and " + s.crew.n + " seamen aboard, bound for " + byId(D.DESTS, s.dest).name + "." +
      (wait > 1 ? " " + numWord(wait) + " days pass waiting for a wind that will serve." : ""), "port");
    log(s, "Weighed anchor on " + E.dateText(s) + ".", "port");
  };

  // ---------- small helpers ----------
  const nextDate = (s) => {
    s.date.d++;
    if (s.date.d > D.MONTH_DAYS[s.date.m]) { s.date.d = 1; s.date.m++; if (s.date.m > 11) { s.date.m = 0; s.date.y++; } }
  };
  E.dateText = (s) => s.date.d + " " + D.MONTHS[s.date.m] + " " + s.date.y;
  const log = (s, text, kind) => { s.log.push({ day: s.day, date: s.date.d + " " + D.MONTHS[s.date.m].slice(0, 3), t: text, k: kind || "event" }); };
  E.log = log;
  E.units = (s) => s.groups.concat([s.crew]);
  E.passengers = (s) => 1 + s.groups.reduce((a, g) => a + g.n, 0);
  E.people = (s) => E.passengers(s) + s.crew.n;
  E.sickCount = (s, crewToo) => s.groups.reduce((a, g) => a + sickTotal(g), 0) + (crewToo ? sickTotal(s.crew) : 0) + (s.leaderSick > 0 ? 1 : 0);
  E.hasType = (s, type) => s.groups.some((g) => g.kind === "group" && g.type === type && g.n > 0);
  E.group = (s, type) => s.groups.find((g) => g.kind === "group" && g.type === type && g.n > 0);
  E.skilled = (s, trade) => s.groups.find((g) => g.kind === "skilled" && g.type === trade && g.n > 0);
  E.hasSkill = (s, trade) => { const k = E.skilled(s, trade); return !!k && sickTotal(k) === 0; };
  E.crowd = (s) => E.passengers(s) / E.ship(s).berths;
  E.ableCrew = (s) => {
    const ship = E.ship(s);
    let able = s.crew.n - sickTotal(s.crew);
    const sm = E.group(s, "seamen");
    if (sm && able < ship.crewIdeal) able += Math.min(ship.crewIdeal - able, (sm.n - sickTotal(sm)) * 0.8);
    return able;
  };
  E.crewEff = (s) => clamp(E.ableCrew(s) / E.ship(s).crewIdeal - s.ship.leak * 0.03, 0.3, 1.05);
  E.moraleWord = (s) => D.MORALE.find((m) => s.morale >= m[0])[1];
  E.healthWord = (s) => {
    const frac = E.sickCount(s, true) / Math.max(1, E.people(s));
    const idx = (frac > 0.3 ? 3 : frac > 0.15 ? 2 : frac > 0.05 ? 1 : 0) + (s.hunger > 3 || s.thirst > 0 ? 1 : 0);
    return D.HEALTH[Math.min(3, idx)];
  };
  const addMorale = (s, d) => { s.morale = clamp(s.morale + d, 0, 100); };
  const spend = (s, item, x) => { // use fractional amounts of a spare; false when there is none
    if (s.items[item] <= 0) return false;
    s.use[item] += x;
    while (s.use[item] >= 1 && s.items[item] > 0) { s.items[item]--; s.use[item] -= 1; }
    return true;
  };
  const damage = (s, hull, rig) => {
    const st = E.ship(s).sturdy;
    hull = Math.max(0, hull / st); rig = Math.max(0, rig / st);
    s.ship.hull = clamp(s.ship.hull - hull, 0, 100);
    s.ship.rig = clamp(s.ship.rig - rig, 5, 100);
    s.ship.leak = clamp(s.ship.leak + hull / 9, 0, 10);
  };
  const loseStore = (s, id, frac) => { const lost = Math.round(s.stores[id] * frac); s.stores[id] -= lost; return lost; };

  // deaths. unit = group or crew; cause like "of the ship fever" or "drowned".
  const kill = (s, u, count, cause, ill) => {
    count = Math.min(count, u.n);
    if (count <= 0) return 0;
    let unnamed = count;
    for (let i = 0; i < count; i++) {
      const before = u.n;
      u.n--; u.dead++;
      if (ill && u.sick[ill] > 0) u.sick[ill]--;
      for (const k in u.sick) if (sickTotal(u) > u.n && u.sick[k] > 0) u.sick[k]--;
      if (u.kind === "crew") { s.stats.deadCrew++; continue; }
      s.stats.deadPass++;
      if (u.headAlive && (u.kind === "skilled" || chance(1 / before))) {
        u.headAlive = false; unnamed--;
        const role = u.kind === "skilled" ? ", the " + lc(u.title) + "," : "";
        log(s, u.head + role + " died " + cause + ". " + (E.hasSkill(s, "minister") ? "The minister read the service and the body was committed to the deep." : "The body was committed to the deep."), "death");
      }
    }
    if (unnamed > 0) {
      const who = u.kind === "crew" ? (unnamed === 1 ? "One of the seamen" : numWord(unnamed) + " of the seamen") : (unnamed === 1 ? "One" : numWord(unnamed)) + " of " + lower(u.title);
      log(s, who + " died " + cause + ".", "death");
    }
    addMorale(s, -1.4 * count);
    return count;
  };
  // pick units at random, weighted by size, and apply fn(unit)
  const eachRandom = (s, n, crewToo, fn) => {
    for (let i = 0; i < n; i++) {
      const us = (crewToo ? E.units(s) : s.groups).filter((u) => u.n > 0);
      const total = us.reduce((a, u) => a + u.n, 0);
      if (!total) return;
      let r = rf() * total, u = us[0];
      for (const x of us) { if (r < x.n) { u = x; break; } r -= x.n; }
      fn(u);
    }
  };
  const killRandom = (s, n, cause, crewToo) => eachRandom(s, n, crewToo, (u) => kill(s, u, 1, cause));
  const hurtRandom = (s, n, crewToo, ill) => eachRandom(s, n, crewToo, (u) => { if (sickTotal(u) < u.n) u.sick[ill || "hurt"]++; });

  E.fightPower = (s) => {
    let fighters = E.ableCrew(s) * 0.5;
    s.groups.forEach((g) => {
      if (g.kind !== "group") return;
      const def = D.GROUPS.find((x) => x.type === g.type);
      fighters += (g.n - sickTotal(g)) * def.fight;
    });
    const armed = s.items.powder > 0 ? Math.min(fighters, s.items.musket + 8) : Math.min(fighters, 6);
    let power = armed * 1.5 + (fighters - armed) * 0.4 + (s.items.powder > 0 ? s.guns * 5 : 0);
    if (E.hasSkill(s, "soldier")) power *= 1.2;
    if (s.flags.drilled) power *= 1.1;
    return Math.max(4, power);
  };

  // ---------- the day ----------
  E.ctx = (s) => {
    const region = E.regionAt(s.pos.lat, s.pos.lon);
    return { region, reg: D.REGIONS[region], season: seasonOf(s.date.m), month: s.date.m, people: E.people(s), pass: E.passengers(s), crowd: E.crowd(s), head: heading(s),
      past: s.run / Math.max(1, s.total0), left: E.remaining(s) };
  };

  const rollWeather = (s, c) => {
    const odds = c.reg.wind[c.season];
    let r = rf(), str = 0;
    for (let i = 0; i < odds.length; i++) { if (r < odds[i]) { str = i; break; } r -= odds[i]; str = i; }
    if (s.cd.storm > s.day && str === 5) str = 4;
    let hurricane = false;
    if (c.reg.hurricane && !(s.cd.storm > s.day) && chance(D.HURRICANE[c.month])) { str = 5; hurricane = true; }
    let dir = s.wx.dir;
    if (!chance(0.45)) { const f = c.reg.fair[c.head], q = rf(); dir = q < f[0] ? "fair" : q < f[0] + f[1] ? "cross" : "foul"; }
    return { str, dir, temp: c.reg.temp[c.season], rain: chance([0.05, 0.12, 0.2, 0.35, 0.6, 0.9][str]), hurricane };
  };
  const windFrom = (c, dir) => {
    const t = { w: { fair: "easterly", foul: "westerly", cross: pick(["northerly", "southerly"]) }, s: { fair: "northerly", foul: "southerly", cross: "westerly" }, n: { fair: "southerly", foul: "northerly", cross: "westerly" } };
    return t[c.head][dir];
  };
  const STR_F = [0.08, 0.5, 1, 1.15, 0.55, 0];
  const DIR_F = { fair: 1, cross: 0.7, foul: 0.3 };
  const SAIL_F = { easy: 0.8, full: 1, press: 1.15 };
  const dayRun = (s) => {
    const ship = E.ship(s);
    return ship.speed * STR_F[s.wx.str] * DIR_F[s.wx.dir] * SAIL_F[s.sail] * (0.6 + 0.4 * E.crewEff(s)) * (0.5 + 0.5 * s.ship.rig / 100) * (1 - Math.min(0.3, s.ship.leak * 0.03)) * (0.92 + rf() * 0.16);
  };
  // move along the path; returns a stop id if one is reached
  const sail = (s, nm) => {
    while (nm > 0.01 && s.path.length) {
      const wp = s.path[0], d = dist(s.pos, wp);
      if (d <= nm) {
        s.pos = { lat: wp.lat, lon: wp.lon }; nm -= d; s.run += d; s.path.shift();
        if (wp.stop && s.path.length) return wp.stop;
      } else {
        const f = nm / d;
        s.pos = { lat: s.pos.lat + (wp.lat - s.pos.lat) * f, lon: s.pos.lon + (wp.lon - s.pos.lon) * f };
        s.run += nm; nm = 0;
      }
    }
    return null;
  };
  E.LEAN = [0.5, 1.2, 1.5, 2]; // short and barest allowance: how much likelier sickness is, then how much faster scurvy comes on
  E.HARD = 4; // how readily the company sickens, over all: the one figure that sets how hard the crossing is
  E.WASTE = 0.008; // the share of bread, peas and meat that spoils each day after the first fortnight
  E.reckoned = (s) => ({ lat: s.pos.lat, lon: s.pos.lon + s.navOff / (60 * Math.cos(s.pos.lat * RAD)) });

  const consume = (s, c, inPort) => {
    const st = s.stores, people = c.people;
    const rfac = { full: 1, short: 0.66, starve: 0.4 }[s.rations];
    const need = people * rfac * (E.hasSkill(s, "cook") ? 0.9 : 1);
    let rem = need, kinds = 0;
    const take = (id, max) => { const t = Math.min(st[id], max, rem); if (t > 0.5) kinds++; st[id] -= t; rem -= t; return t; };
    const catchEaten = take("catch", rem);
    const freshEaten = take("fresh", need * 0.4);
    let avail = ["biscuit", "meat", "peas", "cheese"].filter((k) => st[k] > 0);
    const eaten = {};
    while (rem > 0.01 && avail.length) {
      const share = rem / avail.length;
      avail.forEach((k) => { const t = Math.min(st[k], share); st[k] -= t; rem -= t; eaten[k] = 1; });
      avail = avail.filter((k) => st[k] > 0.01);
    }
    kinds += Object.keys(eaten).length;
    if (rem > 0.01) take("fresh", rem);
    const fed = need > 0 ? 1 - rem / need : 1;
    s.kinds = inPort ? 4 : kinds;
    s.hunger = fed < 0.5 ? s.hunger + 1 : Math.max(0, s.hunger - 2);
    s.fed = fed;

    // drink: water while it is sweet, then beer, then whatever is left
    const dneed = people * { full: 1, short: 0.75, starve: 0.5 }[s.rations];
    let drem = dneed, waterDrunk = 0;
    const order = s.age.water <= 21 ? ["water", "beer"] : ["beer", "water"];
    order.forEach((k) => { const t = Math.min(st[k], drem); st[k] -= t; drem -= t; if (k === "water") waterDrunk = t; });
    const foul = clamp((s.age.water - 21) / 35, 0, 1);
    s.drankFoul = dneed > 0 ? foul * waterDrunk / dneed : 0;
    s.thirst = drem / Math.max(1, dneed) > 0.5 ? s.thirst + 1 : 0;

    // scurvy
    let guarded = inPort || freshEaten >= need * 0.15;
    if (!guarded && st.lemon >= people * 0.5) { st.lemon -= Math.min(st.lemon, people); guarded = true; }
    const fishFed = !guarded && catchEaten >= need * 0.5; // a good dinner of fresh fish or meat answers too, more slowly than greens
    s.guarded = guarded || fishFed;
    s.scurvy = guarded ? Math.max(0, s.scurvy - (inPort ? 5 : 3)) : fishFed ? Math.max(0, s.scurvy - 1)
      : s.scurvy + { full: 1, short: E.LEAN[2], starve: E.LEAN[3] }[s.rations]; // it comes on faster in ill-fed people

    // keeping
    const hot = s.wx.temp >= 1, coop = E.hasSkill(s, "cooper") ? 0.5 : 1, step = hot ? 1.5 : 1;
    s.age.fresh += step; s.age.cheese += step; s.age.beer += 1; s.age.water += step;
    st.catch *= s.wx.temp <= -1 ? 0.7 : 0.5;
    if (s.age.fresh > 5) st.fresh *= 1 - 0.05 * step;
    if (s.age.cheese > 45) st.cheese *= 1 - 0.025 * coop;
    if (s.age.beer > 60) st.beer *= 1 - 0.012 * coop;
    if (s.ship.leak > 5) { st.biscuit *= 1 - 0.01 * coop; st.peas *= 1 - 0.006 * coop; }
    // nothing keeps for ever: after a fortnight the bread softens, the peas sprout and the pickle weakens
    if (!inPort && s.day > 14) {
      const waste = E.WASTE * coop * (hot ? 1.5 : 1);
      st.biscuit *= 1 - waste; st.peas *= 1 - waste; st.meat *= 1 - waste * 0.75;
      if (s.day === 15) log(s, "A fortnight out. The steward reminds me that from here on the stores will waste as well as be eaten: bread softens, peas sprout and pickle weakens. He will not answer for more than three parts in four of what was stowed. The rest must come out of the sea, or out of other ships.", "event");
    }
    ["catch", "fresh", "cheese", "beer", "biscuit", "meat", "peas", "water"].forEach((k) => { if (st[k] < 1) st[k] = 0; });

    // rain refills the casks
    if (s.wx.rain && !inPort) {
      const room = Math.max(0, s.cap - st.beer - st.water);
      const got = Math.min(room, ri(100, 260) * (E.ship(s).berths / 85));
      if (got > 20) { s.age.water = s.age.water * st.water / (st.water + got); st.water += got; s.rainGot = Math.round(got); }
    }

    // livestock
    const an = s.animals;
    const fodderNeed = an.hens * 0.3 + an.goat + an.pig * 0.5;
    if (fodderNeed > 0) {
      if (s.items.fodder >= fodderNeed) s.items.fodder -= fodderNeed;
      else {
        s.items.fodder = 0;
        if (an.pig > 0) { an.pig--; st.catch += 40; } else if (an.goat > 0) { an.goat--; st.catch += 25; } else if (an.hens > 0) { an.hens--; st.catch += 8; }
        if (!s.flags.fodderOut) { s.flags.fodderOut = 1; log(s, "The fodder is spent. The beasts must be killed one by one before they starve.", "bad"); }
      }
      st.catch += an.hens * 1.2 + an.goat * 2;
      st.water = Math.max(0, st.water - (an.goat + an.pig) * 0.5);
      if (s.day % 7 === 0 && an.pig > 0 && !inPort) { an.pig--; st.catch += 40; addMorale(s, 1.5); log(s, "A pig was killed and there was fresh pork for every mess.", "good"); }
    }
  };

  const frailty = (s, c) => {
    let f = 1 + { full: 0, short: E.LEAN[0], starve: E.LEAN[1] }[s.rations];
    f += 0.15 * Math.min(s.hunger, 10);
    f += s.kinds <= 1 ? 0.25 : s.kinds === 2 ? 0.1 : 0;
    if (c.crowd > 1) f += (c.crowd - 1) * 1.2;
    f += s.wx.temp <= -2 ? 0.4 : s.wx.temp === -1 ? 0.18 : s.wx.temp >= 2 ? 0.08 : 0;
    if (s.ship.leak > 4 || s.wet > 0) f += 0.14;
    f += 0.1 * s.seasick;
    if (s.morale < 32) f += 0.1;
    return f;
  };

  const health = (s, c, rest) => {
    const f = frailty(s, c), sf = Math.sqrt(f);
    const surgeon = E.hasSkill(s, "surgeon"), chest = s.items.chest > 0;
    const medic = surgeon && chest ? 0.55 : surgeon ? 0.72 : chest ? 0.88 : 1;
    const midwife = E.hasSkill(s, "midwife");
    const crowdF = Math.max(0.6, c.crowd) ** 2, cold = s.wx.temp <= -1;
    const units = E.units(s);
    const pop = c.people;
    const count = (ill) => units.reduce((a, u) => a + u.sick[ill], 0);

    // ship fever comes and goes as an outbreak
    const fv = s.fever;
    if (!fv.active) {
      if (fv.rest > 0) fv.rest--;
      else if (!rest && chance(0.007 * crowdF * (cold ? 1.6 : 1) * sf)) {
        fv.active = true; fv.days = 0; fv.quiet = 0;
        hurtRandom(s, ri(1, 3), true, "fever");
        log(s, "Ship fever has broken out between decks: a burning heat, a red rash and wandering wits." + (surgeon ? " The surgeon orders the sick berthed apart and the decks washed with vinegar." : ""), "bad");
      }
    } else {
      fv.days++;
      fv.quiet = count("fever") === 0 ? fv.quiet + 1 : 0;
      if (fv.quiet >= 4 || fv.days > 32) { fv.active = false; fv.rest = 20; log(s, "No new cases of the ship fever these four days. It seems to have burned itself out.", "good"); }
    }
    const rate = {
      scurvy: s.scurvy > 28 ? Math.min(0.035, 0.0045 * (s.scurvy - 28) / 7) * sf : 0,
      fever: fv.active ? 0.009 * crowdF * (1 + 5 * count("fever") / pop) * sf * (rest ? 0.5 : 1) : 0,
      flux: (0.0026 + 0.02 * (s.drankFoul || 0) + (s.badFood > 0 ? 0.012 : 0)) * f * (rest ? 0.5 : 1),
      pox: count("pox") > 0 ? 0.006 * (1 + 3 * count("pox") / pop) * (s.flags.poxConfined ? 0.4 : 1) : 0,
      cons: 0.001 * (cold ? 1.8 : 1) * sf,
    };
    ["scurvy", "fever", "flux", "cons"].forEach((k) => { rate[k] *= E.HARD; });
    const scurvyWas = count("scurvy");
    units.forEach((u) => {
      if (u.n <= 0) return;
      const fam = midwife && u.kind === "group" && D.GROUPS.find((x) => x.type === u.type).family ? 0.88 : 1;
      for (const ill in D.ILLS) {
        const def = D.ILLS[ill];
        if (u.sick[ill] > 0) {
          let dr = def.death * sf * medic * fam * u.vuln;
          if (ill === "scurvy") dr = s.scurvy > 45 ? dr * 6 : dr;
          if (ill === "hurt" && surgeon) dr *= 0.5;
          const deaths = binom(u.sick[ill], dr);
          if (deaths) kill(s, u, deaths, "of " + def.name, ill);
          let rr = def.recover * (rest ? 1.6 : 1);
          if (ill === "scurvy") rr = s.guarded ? 0.2 : 0;
          u.sick[ill] = Math.max(0, Math.min(u.sick[ill], u.n) - binom(Math.min(u.sick[ill], u.n), rr));
        }
        if (rate[ill] > 0) {
          const well = u.n - sickTotal(u);
          if (ill === "pox") {
            const room = Math.max(0, Math.round(u.start * 0.35) - u.poxHad);
            const nw = Math.min(room, binom(well, rate.pox * u.vuln));
            u.sick.pox += nw; u.poxHad += nw;
          } else u.sick[ill] += binom(well, rate[ill] * u.vuln);
        }
      }
    });
    if (scurvyWas === 0 && count("scurvy") > 0 && !s.flags.scurvySeen) {
      s.flags.scurvySeen = 1;
      log(s, "The scurvy has shown itself: swollen gums, loose teeth and old wounds opening. It comes on ships long without fresh food.", "bad");
    }
    // want of food and drink
    if (s.hunger > 5) { const p = Math.min(0.05, 0.004 * (s.hunger - 5)); units.forEach((u) => { const d = binom(u.n, p * u.vuln); if (d) kill(s, u, d, "of want of food"); }); }
    if (s.thirst > 1) { const p = Math.min(0.4, 0.05 * s.thirst); units.forEach((u) => { const d = binom(u.n, p); if (d) kill(s, u, d, "of thirst"); }); }
    // the leader may sicken but always mends
    if (s.leaderSick > 0) { s.leaderSick--; if (s.leaderSick === 0) log(s, "You are on your feet again after your sickness.", "good"); }
    else if (chance(0.004 * f)) { s.leaderSick = ri(6, 16); log(s, "You have taken a fever yourself and must keep to your cabin. The company is uneasy without you.", "bad"); }
    // births
    if (!rest) {
      s.groups.forEach((g) => {
        if (g.kind !== "group" || g.n < 4) return;
        if (!D.GROUPS.find((x) => x.type === g.type).family) return;
        if (!chance(0.0004 * g.n)) return;
        const girl = chance(0.5), name = c.region === "banks" || c.region === "northatl" || c.region === "trades" || c.region === "horse" ? pick(girl ? ["Oceana", "Marina", "Sea-born"] : ["Oceanus", "Peregrine", "Sea-born"]) : firstName(girl);
        g.n++; s.stats.born++; addMorale(s, 3);
        log(s, "A " + (girl ? "daughter" : "son") + " was born among " + lower(g.title) + " and named " + name + "." + (midwife ? " The midwife says mother and child do well." : ""), "birth");
        if (!midwife && chance(0.18)) kill(s, g, 1, "in childbed");
      });
    }
  };

  const shipDay = (s, c, inPort) => {
    const sh = s.ship, ship = E.ship(s);
    if (!inPort) {
      const sea = s.wx.str >= 4 ? 2.5 : s.wx.str === 3 ? 1.5 : 1;
      sh.leak = clamp(sh.leak + (0.02 + ship.leak * 0.05) * (1 + (100 - sh.hull) / 40) * sea * (sh.pumpBroken ? 2 : 1), 0, 10);
      if (s.wx.str >= 4) return;
    }
    let rate = (E.hasSkill(s, "carpenter") ? 1.5 : 0.7) + (E.hasType(s, "craftsmen") ? 0.2 : 0);
    if (inPort) rate *= 2;
    if (sh.pumpBroken) {
      if (s.items.pump > 0) { s.items.pump--; sh.pumpBroken = false; log(s, "The pump is mended with new leathers and draws again.", "good"); }
      else if (E.hasSkill(s, "blacksmith")) { sh.forge++; if (sh.forge >= 3) { sh.pumpBroken = false; sh.forge = 0; log(s, "The blacksmith has forged a new pump-box from old iron. The pump draws again.", "good"); } }
    }
    const base = ship.leak * 2;
    if (sh.leak > base + 0.05 && !sh.pumpBroken) sh.leak = Math.max(base, sh.leak - (spend(s, "cordage", rate * 0.12) ? rate * 0.5 : rate * 0.12));
    if (sh.rig < 100) {
      if (spend(s, "sailcloth", rate * 0.15) || spend(s, "cordage", rate * 0.15)) sh.rig = Math.min(100, sh.rig + rate * 4);
      else if (sh.rig < 60) sh.rig = Math.min(60, sh.rig + rate * 0.6);
    }
    const cap = inPort ? 100 : 90;
    if (sh.hull < cap && spend(s, "timber", rate * 0.1)) sh.hull = Math.min(cap, sh.hull + rate * 2);
  };

  const moraleDay = (s, c, inPort) => {
    let target = 64;
    target += { full: 0, short: -14, starve: -32 }[s.rations];
    if (s.fed < 0.5) target -= 30;
    if (c.crowd > 1) target -= (c.crowd - 1) * 30;
    target -= 5 * s.seasick;
    target -= Math.min(20, 100 * E.sickCount(s, false) / Math.max(1, c.pass) * 0.5);
    target -= Math.min(10, s.foul) + Math.min(12, s.calms * 2);
    target += s.stores.beer > 0 ? 3 : -8;
    if (E.hasSkill(s, "minister")) target += 6;
    if (E.hasSkill(s, "cook") && s.rations === "full") target += 3;
    if (c.past > 0.5) target += 4;
    if (c.left < 300) target += 8;
    if (s.leaderSick > 0) target -= 5;
    if (inPort) target += 12;
    let rest = 0, n = 0;
    s.groups.forEach((g) => { if (g.kind === "group") { rest += D.GROUPS.find((x) => x.type === g.type).restive * g.n; n += g.n; } });
    target -= 14 * (n ? rest / n : 0);
    s.morale = clamp(s.morale + (target - s.morale) * 0.07, 0, 100);
  };
  E.restive = (s) => { let rest = 0, n = 0; s.groups.forEach((g) => { if (g.kind === "group") { rest += D.GROUPS.find((x) => x.type === g.type).restive * g.n; n += g.n; } }); return n ? rest / n : 0; };

  // ---------- events and decisions ----------
  const findEvent = (id) => E.events.find((e) => e.id === id);
  E.ask = (s, id, extra) => {
    const ev = findEvent(id);
    const q = ev.ask(s, E.ctx(s), extra);
    if (!q) return false;
    s.lastAsk = s.day;
    s.pending = { id, title: q.title, art: q.art || "", text: q.text, choices: q.choices, data: q.data || {} };
    return true;
  };
  const randomEvent = (s, c) => {
    for (const ev of shuffle(E.events)) {
      if (!ev.when || (s.cd[ev.id] || 0) > s.day) continue;
      if (ev.opt && s.lastAsk != null && s.day - s.lastAsk < 2) continue; // lesser decisions never come two days running
      const p = ev.when(s, c);
      if (!(p > 0) || !chance(p)) continue;
      s.cd[ev.id] = s.day + (ev.cd || 6);
      if (ev.news) { ev.news(s, c); return; }
      if (E.ask(s, ev.id)) return;
    }
  };

  const checkEnd = (s) => {
    if (s.end) return true;
    const others = s.groups.reduce((a, g) => a + g.n, 0);
    if (others === 0) return E.finish(s, "alldead", "Every soul who took passage with you is dead. The master puts the helm over for the nearest land, and you go ashore alone.");
    if (E.ableCrew(s) < 3 && s.crew.n < 4) return E.finish(s, "adrift", "There are no longer hands enough to work the ship. She drives before the wind with her sails in rags, and is not heard of again.");
    if (s.ship.hull <= 0) return E.finish(s, "foundered", "The " + s.shipName + " opens her seams and goes down. There are not boats for a tenth of the company.");
    return false;
  };
  E.finish = (s, kind, text, place) => {
    s.end = { kind, text, place: place || "" };
    s.phase = "ended"; s.pending = null; s.stop = null;
    log(s, text, kind === "arrived" ? "good" : "bad");
    return true;
  };
  E.arrive = (s, place, extra) => {
    const dest = byId(D.DESTS, s.dest);
    place = place || s.flags.wrongPlace || "";
    const where = place || dest.name;
    const text = (place ? "The ship makes the land at " + place + ", some way from where the master reckoned. It is land, and that is enough: the company goes ashore. " : dest.arrive + " ") + (extra || "") +
      "After " + s.day + " days at sea, " + E.passengers(s) + " of the " + s.stats.embarked + " who took passage come ashore alive.";
    return E.finish(s, "arrived", text, where);
  };

  // ---------- the leader's own journal ----------
  const foodTotal = (s) => { const st = s.stores; return st.biscuit + st.meat + st.peas + st.cheese + st.fresh + st.catch; };
  E.foodDays = (s) => Math.floor(foodTotal(s) / Math.max(1, E.people(s) * { full: 1, short: 0.66, starve: 0.4 }[s.rations]));
  E.drinkDays = (s) => Math.floor((s.stores.beer + s.stores.water) / Math.max(1, E.people(s) * { full: 1, short: 0.75, starve: 0.5 }[s.rations]));
  E.daysToGo = (s) => Math.ceil(Math.max(0, E.remaining(s)) / (s.day > 5 ? clamp(s.run / s.day, 45, 110) : 75));
  const moraleBand = (s) => (s.morale >= 72 ? 0 : s.morale >= 50 ? 1 : s.morale >= 32 ? 2 : s.morale >= 18 ? 3 : 4);
  // A few sentences each day: the temper of the company, the allowance and the stores, and what to do next.
  E.reflect = (s) => {
    const band = moraleBand(s), dm = s.morale - (s.prevMorale == null ? s.morale : s.prevMorale);
    const temper = pick([
      ["The company is in good heart.", "Spirits are high between decks; there was singing at the evening meal.", "The people are cheerful and willing."],
      ["The company is steady enough.", "The people keep their temper and their patience.", "No complaint worth the name today."],
      ["Spirits are low, and there is grumbling at every mess.", "The people are sullen and slow to answer.", "There is more muttering than talk between decks."],
      ["The temper of the company is ugly. Men fall silent when I pass.", "There is open complaint now, and it is aimed at me.", "I do not like the looks I am given on deck."],
      ["The company is close to mutiny. I keep the arms chest locked and the master near me.", "They are no longer asking; they are telling. It cannot go on so."],
    ][band]) + (dm >= 4 ? " The mood is better than it was yesterday." : dm <= -4 ? " The mood is worse than it was yesterday." : "");
    const fd = E.foodDays(s), dd = E.drinkDays(s), go = E.daysToGo(s), least = Math.min(fd, dd);
    const allow = { full: "On the full allowance", short: "On short allowance", starve: "On the barest allowance" }[s.rations];
    const verdict = least < go ? ", which is not enough." : least < go * 1.1 ? ", which is close." : ".";
    const victuals = go <= 2 ? allow + " there is food for about " + fd + " days and drink for " + dd + "; the land should be very near."
      : pick([
        allow + " there is food for about " + fd + " days and drink for " + dd + "; I reckon " + go + " days yet to run" + verdict,
        "The steward counts " + fd + " days of victuals and " + dd + " of drink " + allow.toLowerCase().replace("on ", "at ") + ", against some " + go + " days still to sail" + verdict,
        "I make it " + go + " days more to the land. " + allow + " the food will last about " + fd + " days and the casks " + dd + (least < go ? ", so we are short." : least < go * 1.1 ? ", so there is little to spare." : "."),
      ]);
    const sickN = E.sickCount(s, true), ppl = E.people(s);
    let next;
    if (s.ship.leak >= 3 || s.ship.hull < 50) next = "The ship herself is my first care: she is making water, and I will carry easy sail until she is tighter.";
    else if (s.ship.rig < 50) next = "Her rigging is in a poor way. I will not press her until it has been knotted and spliced.";
    else if (least < go && s.rations === "full") next = "I must shorten the allowance soon, or we shall be chewing leather before we see land.";
    else if (least < go) next = pick(["Even so the stores will not see us in. The lines must go out whenever the weather allows, and every drop of rain be caught.", "Even so the stores will not see us in. We must fish every quiet day, and the first honest sail we meet shall be asked what victuals she will sell or trade."]);
    else if (E.fishRun(s) && s.items.tackle > 0 && s.wx.str <= 2) next = "There are fish all about the ship. The lines should go over the side today, while they last.";
    else if (s.rations !== "full" && least > go * 1.4) next = "The stores would bear the full allowance again, and the people would be the better for it.";
    else if (s.scurvy > 25 && s.stores.lemon <= 0 && s.stores.fresh <= 0) next = "The scurvy is showing itself: sore gums, and old wounds opening. Nothing answers it but fresh food, so we must fish, or find an island.";
    else if (sickN > ppl * 0.15) next = "So many are sick that I think of little else. They must be kept dry and apart, and fed the best we have.";
    else if (band >= 3) next = "I must mend their temper before it mends itself at my cost: a full allowance, a fair hearing, or a few days of fair wind.";
    else if (s.calms >= 2) next = "We lie becalmed and eat our stores to no purpose. There is nothing to do but wait, and put the lines over the side.";
    else if (s.foul >= 3) next = "The wind has been in our teeth for days. The master says it must veer, and I have nothing better than his word.";
    else if (go <= 6) next = "The land cannot be far. I have asked the master to double the lookouts and keep the lead going.";
    else if (s.sail === "press" && s.wx.str >= 3) next = "We carry a great deal of sail for this weather. I will have it eased if the wind hardens.";
    else if (s.sail === "easy" && s.wx.str <= 2 && s.ship.hull > 70) next = "We are under easy sail in a kind wind. I think she would bear more.";
    else {
      const part = s.total0 ? s.run / s.total0 : 0;
      const where = part < 0.2 ? "We are barely clear of the land, and the long part is all before us." : part < 0.45 ? "The master reckons us not yet half way over." : part < 0.6 ? "The master reckons us about half way over, as near as he can tell." : "The master reckons the greater part of the ocean is behind us.";
      const plain = ["For now there is nothing to do but hold the course.", "I mean to keep on as we are.", "If this wind holds we shall make a good week of it.", "Tomorrow the same again, God willing.", where,
        "I will go the rounds between decks tomorrow and hear what is said.", "The stores should be looked over again before the week is out.", "I have nothing to alter, and am glad of it.",
        E.fishWhy(s) === "The lines have been out already today." || s.items.tackle > 0 ? "When the weather serves, the lines should go over the side; fresh fish is worth more than its weight." : "I wish now that I had bought fishing lines."];
      do { next = pick(plain); } while (next === s.lastThought);
      s.lastThought = next;
    }
    return temper + " " + victuals + " " + next;
  };
  // The state a decision can change, taken before and after, so the log can say what came of it.
  const snap = (s) => ({ morale: s.morale, people: E.people(s), dead: E.units(s).reduce((a, u) => a + u.dead, 0), sick: E.sickCount(s, true), hull: s.ship.hull, rig: s.ship.rig, food: foodTotal(s), drink: s.stores.beer + s.stores.water, cash: s.cash, day: s.day, delay: s.delay });
  const upshot = (s, a) => {
    const numWord = (n) => E._h.numWord(n).toLowerCase();
    const b = snap(s), parts = [], ppl = Math.max(1, b.people);
    const dead = b.dead - a.dead, more = b.people - a.people + dead, sick = b.sick - a.sick;
    if (dead > 0) parts.push(dead === 1 ? "one of our people is dead by it" : numWord(dead) + " of our people are dead by it");
    if (more > 0) parts.push("we are " + numWord(more) + " more aboard");
    if (sick > 0) parts.push(sick === 1 ? "one more is sick or hurt" : numWord(sick) + " more are sick or hurt");
    else if (sick < 0 && !dead) parts.push("the sick are fewer");
    const hull = b.hull - a.hull, rig = b.rig - a.rig;
    if (hull <= -3 || rig <= -3) parts.push("the ship has taken hurt in her " + (hull <= -3 && rig <= -3 ? "hull and rigging" : hull <= -3 ? "hull" : "rigging"));
    else if (hull >= 3 || rig >= 3) parts.push("the ship is the sounder for it");
    const days = (x) => { const n = Math.max(1, Math.round(Math.abs(x) / ppl)); return n === 1 ? "a day" : numWord(n) + " days"; };
    const food = b.food - a.food, drink = b.drink - a.drink;
    const fLost = food <= -ppl * 0.5, dLost = drink <= -ppl * 0.5;
    if (fLost && dLost) parts.push("it cost about " + days(Math.min(food, drink)) + " of victuals and drink");
    else if (fLost) parts.push("it cost about " + days(food) + " of victuals");
    else if (dLost) parts.push("it cost about " + days(drink) + " of drink");
    if (food >= ppl * 0.5) parts.push("the victuals are the better by about " + days(food));
    if (drink >= ppl * 0.5) parts.push("the casks are the better by about " + days(drink));
    const cash = b.cash - a.cash;
    if (cash < 0) parts.push("£" + -cash + " is gone from the chest"); else if (cash > 0) parts.push("the chest is £" + cash + " the heavier");
    const lost = b.day - a.day + Math.max(0, b.delay - a.delay);
    if (lost > 0) parts.push("it has cost us " + (lost === 1 ? "a day" : numWord(lost) + " days"));
    const m = b.morale - a.morale;
    if (m >= 8) parts.push("the company is much the better pleased"); else if (m >= 2) parts.push("the company likes it well enough");
    else if (m <= -8) parts.push("the company takes it very ill"); else if (m <= -2) parts.push("the company likes it ill");
    return parts.length ? "What came of it: " + parts.join("; ") + "." : ""; // nothing measurable: the event's own account stands
  };

  const daySummary = (s, c, nm) => {
    const w = D.WIND_NAMES[s.wx.str];
    const wind = s.wx.str === 0 ? "Calm." : w + ", " + windFrom(c, s.wx.dir) + (s.wx.dir === "fair" ? " and fair." : s.wx.dir === "foul" ? " and foul." : ".");
    log(s, wind + (s.wx.rain ? " Rain." : "") + " Ran " + (Math.round(nm / 3) === 1 ? "1 league." : Math.round(nm / 3) + " leagues.") + (s.rainGot ? " Caught rain water to fill the casks." : ""), "day");
  };

  // one day at sea. Returns the log entries added.
  E.advanceDay = (s) => {
    if (s.phase !== "voyage" || s.pending || s.stop || s.end) return [];
    const mark = s.log.length;
    s.day++; nextDate(s); s.fished = false; s.rainGot = 0;
    const c = E.ctx(s);

    // weather
    let nm = 0;
    if (s.stormLeft > 0) { s.stormLeft--; s.wx = Object.assign({}, s.wx, { str: 5, rain: true }); E.stormDay(s, s.tactic, true); }
    else {
      s.wx = rollWeather(s, c);
      if (s.wx.str === 5) {
        s.stats.storms++; s.cd.storm = s.day + 6; s.stormLeft = ri(0, 2);
        E.ask(s, "storm");
      } else if (s.delay > 0) { s.delay--; nm = 0; }
      else {
        nm = dayRun(s);
        if (s.wx.str >= 3 && s.sail !== "easy") {
          const risk = (s.wx.str === 4 ? 0.3 : 0.08) * (s.sail === "press" ? 2.2 : 1);
          if (chance(risk)) { const r = ri(3, 10) * (s.sail === "press" ? 1.5 : 1); damage(s, ri(0, 3), r); log(s, pick(["A topsail blew out of its bolt-ropes.", "The fore-yard sprang in a heavy gust.", "A sea came aboard and carried away part of the rail.", "The main topmast is strained and the shrouds slack."]) + (s.sail === "press" ? " The master says she is carrying too much sail." : ""), "bad"); }
          if (s.sail === "press" && s.wx.str === 4 && chance(0.12)) { hurtRandom(s, 1, true); log(s, "A man was thrown across the deck and badly hurt.", "bad"); }
        }
      }
    }

    if (s.end) return s.log.slice(mark);

    // movement, held short of the land until the approach has been decided
    if (nm > 0) {
      if (s.path.length === 1 && !s.flags.approach) nm = Math.min(nm, Math.max(0, E.remaining(s) - 40));
      const stop = sail(s, nm);
      if (stop && !s.pending) E.ask(s, "stopOffer", stop);
    }
    s.lastRun = nm;
    const mate = E.hasSkill(s, "mate") ? 0.6 : 1;
    const drift = (s.wx.str >= 4 || s.wx.rain ? 11 : 4) * mate;
    s.navOff += (rf() + rf() + rf() - 1.5) * 1.6 * drift;
    s.navErr = Math.sqrt(s.navErr * s.navErr + drift * drift * 0.6);
    const rk = E.reckoned(s);
    s.track.push([Math.round(rk.lat * 100) / 100, Math.round(rk.lon * 100) / 100]);
    s.foul = s.wx.dir === "foul" && s.wx.str >= 1 ? s.foul + 1 : Math.max(0, s.foul - 2);
    s.calms = s.wx.str === 0 ? s.calms + 1 : 0;
    s.wet = s.wx.str >= 4 ? 3 : Math.max(0, s.wet - 1);
    s.seasick = clamp(s.seasick + (s.wx.str >= 4 ? 0.4 : -0.1) - (s.day > 10 ? 0.05 : 0), 0, 1);
    if (s.badFood > 0) s.badFood--;
    if (s.wx.str < 5) daySummary(s, c, nm);

    consume(s, c, false);
    health(s, c, false);
    shipDay(s, c, false);
    moraleDay(s, c, false);

    if (s.stores.biscuit + s.stores.meat + s.stores.peas + s.stores.cheese + s.stores.fresh < 1 && !s.flags.foodOut) { s.flags.foodOut = 1; log(s, "The last of the victuals has been served out. There is nothing left but what can be caught.", "bad"); }
    if (s.stores.beer + s.stores.water < 1 && !s.flags.drinkOut) { s.flags.drinkOut = 1; log(s, "The last cask is dry. Unless it rains there is nothing to drink.", "bad"); }
    if (s.stores.beer + s.stores.water > 50) s.flags.drinkOut = 0;

    if (checkEnd(s)) return s.log.slice(mark);
    if (s.ship.leak >= 8 && chance((s.ship.leak - 7.5) * 0.06 * (s.ship.pumpBroken ? 2 : 1))) {
      E.finish(s, "foundered", "The water gains on the pumps faster than weary men can work them. In the middle watch the " + s.shipName + " settles and goes down.");
      return s.log.slice(mark);
    }

    if (!s.pending) {
      if (s.path.length === 1 && !s.flags.approach && E.remaining(s) <= 45) E.ask(s, "landfall");
      else if (s.path.length === 0) E.arrive(s);
      else randomEvent(s, c);
    }
    if (!s.end && !s.pending) log(s, E.reflect(s), "note");
    s.prevMorale = s.morale;
    return s.log.slice(mark);
  };

  // a day of storm. tactic: 0 heave to, 1 run before it, 2 press on
  E.stormDay = (s, tactic, continuing) => {
    const h = s.wx.hurricane ? 1.8 : 1;
    const farm = E.hasType(s, "farmers") ? 0.5 : 1;
    let text = continuing ? "The storm blows on. " : "";
    let nm = 0;
    if (tactic === 0) {
      damage(s, ri(2, 7) * h, ri(2, 7) * h);
      if (chance(0.25 * h)) hurtRandom(s, 1, true);
      text += "Lay to under bare poles with the helm lashed, drifting to leeward.";
    } else if (tactic === 1) {
      damage(s, ri(3, 11) * h, ri(3, 9) * h);
      s.navOff += (rf() - 0.5) * 140;
      s.navErr = Math.sqrt(s.navErr * s.navErr + 1600);
      nm = s.wx.dir === "foul" ? 0 : ri(40, 100);
      if (chance(0.3 * h)) hurtRandom(s, ri(1, 2), true);
      if (chance(0.1 * h)) { killRandom(s, 1, "when a following sea swept the deck", true); }
      text += "Scudded before the storm under a rag of foresail. " + (nm ? "She made " + Math.round(nm / 3) + " leagues, though where to, the master will not swear." : "It drove her back the way she came.");
    } else {
      damage(s, ri(6, 16) * h, ri(9, 24) * h);
      nm = dayRun(s) + E.ship(s).speed * 0.25;
      hurtRandom(s, ri(1, 3), true);
      if (chance(0.3 * h)) killRandom(s, 1, "when he was washed overboard", true);
      text += "Carried sail through it and held the course, the ship labouring fearfully and the seas breaking over her.";
    }
    const an = s.animals;
    let lostBeasts = 0;
    ["hens", "goat", "pig"].forEach((k) => { const d = binom(an[k], 0.15 * h * farm); an[k] -= d; lostBeasts += d; });
    if (lostBeasts) text += " " + numWord(lostBeasts) + " of the beasts " + (lostBeasts === 1 ? "was" : "were") + " killed in the pens.";
    if (s.wx.hurricane && s.ship.hull < 30 && chance(0.4)) { log(s, text, "bad"); return E.finish(s, "foundered", "The hurricane tears the weakened ship apart. She broaches, fills and is gone in minutes."); }
    addMorale(s, -4 * h);
    s.seasick = 1; s.wet = 3;
    log(s, text, "bad");
    if (nm > 0) {
      if (s.path.length === 1 && !s.flags.approach) nm = Math.min(nm, Math.max(0, E.remaining(s) - 40));
      sail(s, nm);
    }
    s.lastRun = nm;
    if (s.stormLeft === 0) log(s, "The wind has eased and the sea is going down. The ship's company counts the damage.", "good");
  };

  E.resolve = (s, i) => {
    if (!s.pending) return [];
    const mark = s.log.length;
    const p = s.pending, ev = findEvent(p.id);
    s.pending = null;
    const before = snap(s);
    log(s, p.title + ". I chose to " + lc(p.choices[i] || p.choices[0]) + ".", "decision");
    s.stats.decisions = (s.stats.decisions || 0) + 1;
    ev.answer(s, i, p.data);
    const came = s.end ? "" : upshot(s, before);
    if (came) log(s, came, "upshot");
    if (!s.end) checkEnd(s);
    if (!s.end && !s.pending && s.phase === "voyage" && !s.stop && s.path.length === 0) E.arrive(s);
    return s.log.slice(mark);
  };

  // ---------- player controls at sea ----------
  E.setSail = (s, v) => { if (SAIL_F[v]) s.sail = v; };
  E.setRations = (s, v) => {
    if (!{ full: 1, short: 1, starve: 1 }[v] || v === s.rations) return;
    const order = ["starve", "short", "full"];
    const down = order.indexOf(v) < order.indexOf(s.rations);
    s.rations = v;
    if (down) { addMorale(s, -4); if (s.flags.promised > s.day) { addMorale(s, -12); s.flags.promised = 0; log(s, "You promised the full allowance and have broken your word. The company will remember it.", "bad"); } }
    log(s, { full: "The full allowance is served out to every mess.", short: "The company is put on short allowance: two-thirds of meat and bread.", starve: "The company is put on the barest allowance that will keep life in." }[v], down ? "bad" : "good");
  };
  E.canTurnBack = (s) => s.phase === "voyage" && !s.pending && !s.stop && !s.flags.turnedBack && s.run < s.total0 * 0.45 && s.run > 30;
  E.turnBack = (s) => {
    if (!E.canTurnBack(s)) return false;
    const days = Math.max(2, Math.ceil(s.run / 85));
    log(s, "You have ordered the ship put about for England. With the wind behind her she is " + numWord(days) + " days running home.", "bad");
    for (let i = 0; i < days && !s.end; i++) { s.day++; nextDate(s); const c = E.ctx(s); s.wx = Object.assign({}, s.wx, { str: 2, rain: false, hurricane: false }); consume(s, c, false); health(s, c, false); shipDay(s, c, false); }
    if (checkEnd(s)) return true;
    s.flags.turnedBack = 1;
    let left = 0;
    s.groups.forEach((g) => { if (g.kind !== "group") return; const q = binom(g.n - sickTotal(g), 0.08); g.n -= q; g.landed += q; left += q; });
    s.stats.left += left;
    const ship = E.ship(s), cost = Math.min(s.cash, Math.round(ship.cost * 0.1));
    s.cash -= cost; s.ship.hull = 100; s.ship.rig = 100; s.ship.leak = ship.leak * 2; s.ship.pumpBroken = false;
    addMorale(s, -6);
    E.enterStop(s, "home");
    log(s, "Back at " + byId(D.PORTS, s.port).name + ". The shipwrights make her good for £" + cost + "." + (left ? " " + numWord(left) + " of the passengers have had enough of the sea and go ashore for good." : ""), "port");
    return true;
  };

  // ---------- fishing ----------
  // Why the lines cannot go out just now; an empty string means they can.
  E.fishWhy = (s) => {
    if (s.phase !== "voyage" || s.pending || s.stop || s.end) return "Not now.";
    if (!(s.items.tackle > 0)) return "There are no fishing lines aboard.";
    if (s.day < 1) return "Not until the ship is at sea.";
    if (s.fished) return "The lines have been out already today.";
    if (s.wx.str > 2) return "Too much wind to fish: " + D.WIND_NAMES[s.wx.str].toLowerCase() + ".";
    return "";
  };
  E.canFish = (s) => !E.fishWhy(s);
  E.fishYield = (s, hooks) => {
    const c = E.ctx(s);
    let pd = hooks * c.reg.rich * (1 + 0.25 * (s.items.tackle - 1)) * 0.75;
    if (E.hasSkill(s, "fisherman")) pd *= 1.4;
    if (E.hasType(s, "fisherfolk")) pd *= 1.2;
    if (E.fishRun(s)) pd *= 4; // a shoal about the ship
    return Math.round(pd);
  };
  E.fishRun = (s) => (s.flags.run || 0) >= s.day;
  // Are the stores likely to give out before the land? Many events turn on it.
  E.shortOfFood = (s) => E.foodDays(s) < E.daysToGo(s) * 1.1 && E.daysToGo(s) > 3;
  E.applyCatch = (s, hooks) => {
    if (!E.canFish(s)) return 0;
    s.fished = true; s.flags.lastFished = s.day;
    if (hooks < 0) hooks = ri(2, 4); // the hands fish without you
    const pd = E.fishYield(s, hooks);
    s.stores.catch += pd; s.stats.fish += pd;
    if (pd > 0) addMorale(s, 1.5);
    log(s, pd > 0 ? "The lines were out all the watch. Fish enough for " + pd + " dinners came over the rail." : "The lines were out all the watch and nothing took.", pd > 0 ? "good" : "event");
    return pd;
  };

  // ---------- stops ----------
  E.stopDef = (s) => { const d = Object.assign({}, D.STOPS[s.stop.id]); if (s.stop.id === "home") d.name = byId(D.PORTS, s.port).name; return d; };
  E.enterStop = (s, id) => {
    s.stop = { id, days: 0 };
    s.navOff = 0; s.navErr = 0; s.stormLeft = 0; s.delay = 0;
    s.stores.water = Math.max(s.stores.water, s.cap - s.stores.beer); s.age.water = 0;
    s.flags.drinkOut = 0;
    const rk = E.reckoned(s); s.track.push([rk.lat, rk.lon]);
  };
  E.stopPrice = (s, id, qty) => { const g = byId(D.GOODS, id), m = E.stopDef(s).goods[id]; return Math.ceil(qty * g.price * m - 1e-9); };
  E.stopBuy = (s, id, qty) => {
    const def = E.stopDef(s), g = byId(D.GOODS, id);
    if (!s.stop || !def.goods[id] || qty <= 0) return "That is not to be had here.";
    const cost = E.stopPrice(s, id, qty);
    if (cost > s.cash) return "You have not the money.";
    if (E.holdNow(s) + g.tons * qty > E.ship(s).hold + 0.01) return "There is no room in the hold.";
    s.cash -= cost;
    const amt = (g.amount || 1) * qty;
    if (id in s.stores) {
      if (s.age[id] !== undefined) s.age[id] = s.age[id] * s.stores[id] / (s.stores[id] + amt);
      s.stores[id] += amt;
      if (id === "beer") { s.cap = Math.max(s.cap, s.stores.beer + s.stores.water); }
    } else if (id in s.animals) s.animals[id] += qty;
    else if (id === "gun") s.guns += qty;
    else s.items[id] += amt;
    return "";
  };
  E.holdNow = (s) => {
    const st = s.stores, it = s.items;
    let t = (st.biscuit + st.meat + st.peas + st.cheese + st.fresh) / 1000 + (st.beer + st.water) * 1.1 / 250 + st.lemon * 0.1 / 400;
    t += it.chest * 0.1 + it.sailcloth * 0.1 + it.timber * 0.5 + it.cordage * 0.2 + it.pump * 0.05 + it.musket * 0.01 + it.powder * 0.05 + it.fodder * 0.1 / 30;
    t += s.animals.hens * 0.05 + s.animals.goat * 0.05 + s.animals.pig * 0.1 + Math.max(0, s.guns - E.ship(s).guns) * 1.2;
    s.cargo.forEach((cg) => { if (cg.intact) t += cg.tons; });
    return Math.round(t * 10) / 10;
  };
  E.portDay = (s) => {
    s.day++; nextDate(s); s.stop.days++;
    const def = E.stopDef(s);
    s.cash = Math.max(0, s.cash - def.due);
    const c = E.ctx(s);
    s.wx = { str: 1, dir: "cross", temp: c.reg.temp[c.season], rain: false, hurricane: false };
    s.seasick = 0; s.wet = 0; s.foul = 0; s.calms = 0;
    s.stores.catch += c.people * 0.35;
    consume(s, c, true); health(s, c, true); shipDay(s, c, true); moraleDay(s, c, true);
  };
  E.stopRest = (s, days) => {
    if (!s.stop) return;
    for (let i = 0; i < days && !s.end; i++) E.portDay(s);
    log(s, "Lay " + (days === 1 ? "a day" : numWord(days).toLowerCase() + " days") + " at anchor. The company went ashore by turns and ate fresh meat and greens.", "port");
    checkEnd(s);
  };
  E.repairCost = (s) => Math.round(E.ship(s).cost * 0.04);
  E.stopRepair = (s) => {
    if (!s.stop) return "";
    const cost = E.repairCost(s);
    if (cost > s.cash) return "You have not the money.";
    s.cash -= cost;
    for (let i = 0; i < 3 && !s.end; i++) E.portDay(s);
    s.ship.hull = Math.max(s.ship.hull, 95); s.ship.rig = Math.max(s.ship.rig, 95); s.ship.leak = E.ship(s).leak * 2; s.ship.pumpBroken = false;
    log(s, "The ship was hove down and her seams caulked and payed; the rigging was set up afresh. Three days' work, and £" + cost + ".", "port");
    return "";
  };
  E.stopLandSick = (s) => {
    if (!s.stop) return 0;
    let n = 0;
    s.groups.forEach((g) => {
      const q = Math.min(g.n, sickTotal(g));
      if (!q) return;
      g.n -= q; g.landed += q; n += q; g.sick = emptySick();
      if (g.kind === "skilled") g.headAlive = false;
    });
    if (n) { s.stats.landed += n; addMorale(s, -3); log(s, numWord(n) + " too sick to go on " + (n === 1 ? "was" : "were") + " carried ashore and left in the care of the town, with money for their keep.", "port"); }
    return n;
  };
  E.leaveStop = (s) => {
    if (!s.stop) return;
    const def = E.stopDef(s), home = s.stop.id === "home";
    s.stop = null;
    if (home) { s.pos = { lat: s.home.lat, lon: s.home.lon }; s.path = E.buildPath(s); s.total0 = E.remaining(s); s.run = 0; s.track = [[s.pos.lat, s.pos.lon]]; s.seasick = 0.6; }
    log(s, "Weighed from " + def.name + " on " + E.dateText(s) + ".", "port");
  };

  // ---------- the reckoning ----------
  E.score = (s) => {
    const bg = byId(D.BACKGROUNDS, s.leader.bg), dest = byId(D.DESTS, s.dest);
    const arrived = s.end && s.end.kind === "arrived";
    const alive = arrived ? E.passengers(s) : s.end && s.end.kind === "alldead" ? 1 : 0;
    const share = alive / Math.max(1, s.stats.embarked);
    const owed = Math.round(s.loan * 1.25);
    const paid = Math.min(s.cash, owed), cash = s.cash - paid, debt = owed - paid;
    const lines = [];
    lines.push({ label: alive + " passengers landed alive, at 50 each", pts: alive * 50 });
    lines.push({ label: Math.round(Math.min(1, share) * 100) + " in the hundred of those who embarked", pts: Math.round(600 * Math.min(1, share) ** 2) });
    if (arrived) {
      lines.push({ label: "Money in hand, £" + cash, pts: cash });
      const st = s.stores;
      const stores = Math.min(150, Math.round(((st.biscuit + st.peas + st.fresh) / 100 + (st.meat + st.cheese) / 50 + st.beer * 3 / 250) / 2));
      lines.push({ label: "Victuals and drink left over", pts: stores });
      lines.push({ label: "Condition of the ship", pts: Math.round((s.ship.hull + s.ship.rig) / 2 * 1.5) });
      s.cargo.forEach((cg) => lines.push({ label: cg.intact ? "Freight delivered: " + cg.what : "Freight lost: " + cg.what, pts: cg.intact ? cg.fee : -cg.fee }));
      if (E.skilled(s, "blacksmith")) lines.push({ label: "A blacksmith for the settlement", pts: 40 });
    }
    const sub = lines.reduce((a, l) => a + l.pts, 0);
    const mult = Math.round(bg.mult * dest.mult * (s.flags.diverted ? 0.8 : 1) * 100) / 100;
    let total = Math.round(sub * mult);
    const after = [{ label: bg.name + ", bound for " + dest.short + (s.flags.diverted ? " (not the port intended)" : "") + ": times " + mult, pts: total - sub }];
    if (debt) { after.push({ label: "Unpaid debt to the merchants, £" + debt + ", counted double", pts: -debt * 2 }); total -= debt * 2; }
    total = Math.max(0, total);
    const grade = !arrived ? "A voyage that did not reach its port" : share >= 0.95 ? "A crossing to be spoken of for years" : share >= 0.85 ? "A good passage" : share >= 0.7 ? "A hard passage" : share >= 0.5 ? "A grievous passage" : "A calamity";
    return { lines, after, sub, mult, total, alive, share, grade, arrived, debt };
  };

  E._h = { D, rf, ri, pick, chance, clamp, binom, shuffle, byId, numWord, lower, lc, firstName, emptySick, log, addMorale, damage, loseStore, kill, killRandom, hurtRandom, sickTotal, spend, sail, nextDate, dist };

  if (NODE) module.exports = E;
  else (root.AC = root.AC || {}).ENGINE = E;
})(typeof window !== "undefined" ? window : globalThis);
