// Rule tests for Atlantic Crossing. Run with: node --test atlantic-crossing/tests/
// Random numbers are fixed with a seed, so every run sees the same voyage.
const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../js/engine.js");
require("../js/events.js");
const D = require("../js/data.js");

// A company fitted out the way the master advises, ready to sail.
function ready(seed, over) {
  E.setRng(E.seeded(seed));
  const s = E.newGame();
  Object.assign(s, { port: "southampton", dest: "capecod", route: "north", month: 3 }, over || {});
  s.leader.name = "Tester";
  s.leader.bg = (over && over.bg) || "merchant";
  E.charter(s, (over && over.ship) || "merchantman");
  E.makeDock(s);
  E.makeCargo(s);
  const ship = E.ship(s);
  s.dock.groups.forEach((g) => { if (E.setupPassengers(s) + g.size <= ship.berths) E.acceptGroup(s, g.id); });
  const adv = E.advice(s);
  Object.keys(adv.items).forEach((id) => E.setBuy(s, id, adv.items[id]));
  while (E.holdUsed(s) > ship.hold) E.setBuy(s, "water", s.buy.water - 1);
  return s;
}
function afloat(seed, over) { const s = ready(seed, over); E.startVoyage(s); return s; }
// Play to the end, taking the first choice (but holding the course when offered a detour) and leaving every port at once.
function playOut(s, limit) {
  let n = 0;
  while (!s.end && n++ < (limit || 500)) {
    if (s.pending) E.resolve(s, /Offer$/.test(s.pending.id) && s.pending.id !== "stopOffer" ? 1 : 0);
    else if (s.stop) E.leaveStop(s);
    else E.advanceDay(s);
  }
  return s;
}

test("regions of the ocean are told apart", () => {
  assert.equal(E.regionAt(50, -5), "channel");
  assert.equal(E.regionAt(47, -30), "northatl");
  assert.equal(E.regionAt(45, -50), "banks");
  assert.equal(E.regionAt(42, -69), "newengland");
  assert.equal(E.regionAt(36, -75), "virginia");
  assert.equal(E.regionAt(32, -64), "bermuda");
  assert.equal(E.regionAt(24, -40), "trades");
  assert.equal(E.regionAt(14, -59), "caribbean");
  assert.equal(E.regionAt(33, -17), "iberian");
});

test("every port, route and destination makes a sensible passage", () => {
  for (const port of D.PORTS) for (const dest of D.DESTS) for (const route of ["north", "south"]) {
    const s = E.newGame();
    Object.assign(s, { port: port.id, dest: dest.id, route });
    const nm = E.routeDistance(s);
    assert.ok(nm > 1800 && nm < 7000, `${port.id} ${route} ${dest.id}: ${Math.round(nm)} nm`);
    const path = E.buildPath(s), last = path[path.length - 1];
    assert.equal(last.lat, dest.lat);
    if (dest.id === "barbados") assert.ok(path.some((p) => p.stop === "bermuda"), "Barbados goes by way of Bermuda");
    if (route === "south") assert.ok(path.some((p) => p.stop === "madeira"), "the southern route touches Madeira");
  }
  const s = E.newGame();
  Object.assign(s, { port: "plymouth", dest: "capecod", route: "north" });
  assert.ok(Math.abs(E.routeDistance(s) - 2800) < 250, "Plymouth to Cape Cod is about 2,800 nautical miles");
});

test("the account adds fares, loan and freight and takes off charter, wages and stores", () => {
  E.setRng(E.seeded(5));
  const s = E.newGame();
  s.leader.bg = "yeoman"; s.port = "plymouth";
  E.charter(s, "bark");
  E.makeDock(s); E.makeCargo(s);
  const g = s.dock.groups.find((x) => x.size <= 30);
  assert.equal(E.acceptGroup(s, g.id), "");
  E.setLoan(s, 100);
  E.toggleCargo(s, s.cargoOffers[0].id);
  E.setBuy(s, "biscuit", 10); // 10 barrels at £1, plus Plymouth's 15 in the hundred = £12 (rounded up)
  const ship = E.ship(s);
  const expected = 500 + g.size * g.offer + 100 + Math.round(s.cargoOffers[0].fee / 2) - ship.cost - s.crewHired * D.CREW_WAGE - 12;
  assert.equal(E.ledger(s).balance, expected);
});

test("a loan cannot exceed what the merchants will lend", () => {
  const s = E.newGame();
  s.leader.bg = "elder";
  E.setLoan(s, 9999);
  assert.equal(s.loan, 150);
});

test("a ship cannot be filled past what she can stow", () => {
  E.setRng(E.seeded(11));
  const s = E.newGame();
  s.port = "london";
  E.charter(s, "bark");
  E.makeDock(s);
  let refused = 0;
  s.dock.groups.forEach((g) => { if (E.acceptGroup(s, g.id)) refused++; });
  assert.ok(refused > 0, "some group is turned away for want of room");
  assert.ok(E.setupPassengers(s) <= E.capacity(s));
  assert.equal(E.capacity(s), Math.floor(40 * D.OVERCROWD));
});

test("each group can be asked for more only once", () => {
  E.setRng(E.seeded(3));
  const s = E.newGame();
  E.charter(s, "great"); E.makeDock(s);
  const g = s.dock.groups[0], before = g.offer;
  const r = E.haggle(s, g.id);
  assert.ok(["accept", "hold", "walk"].includes(r.result));
  if (r.result === "accept") assert.ok(g.offer > before);
  if (r.result === "hold") assert.equal(g.offer, before);
  if (r.result === "walk") assert.equal(g.status, "left");
  assert.equal(E.haggle(s, g.id), null);
});

test("the ship will not sail unready", () => {
  E.setRng(E.seeded(8));
  const s = E.newGame();
  assert.ok(E.sailProblems(s).length >= 2, "no name and no ship");
  s.leader.name = "Tester";
  E.charter(s, "merchantman"); E.makeDock(s); E.makeCargo(s);
  let p = E.sailProblems(s).join(" ");
  assert.match(p, /fewer than 20/);
  assert.match(p, /victuals/);
  const r = ready(8);
  assert.deepEqual(E.sailProblems(r), []);
  E.setBuy(r, "beer", 500);
  p = E.sailProblems(r).join(" ");
  assert.match(p, /hold is over-full/);
});

test("weighing anchor turns purchases into stores", () => {
  const s = ready(21);
  const bought = Object.assign({}, s.buy), balance = E.ledger(s).balance;
  E.startVoyage(s);
  assert.equal(s.phase, "voyage");
  assert.equal(s.cash, balance);
  assert.equal(s.stores.biscuit, bought.biscuit * 100);
  assert.equal(s.stores.beer, bought.beer * 250);
  assert.equal(s.items.fodder, bought.fodder * 30);
  assert.equal(s.guns, 6);
  assert.equal(s.stats.embarked, E.passengers(s));
  assert.equal(s.log.length, 2);
});

test("a day at sea eats a day's food, and short allowance eats less", () => {
  const total = (s) => ["biscuit", "meat", "peas", "cheese", "fresh", "catch"].reduce((a, k) => a + s.stores[k], 0);
  const eaten = (rations) => {
    const s = afloat(33);
    s.cd.storm = 99; s.animals = { hens: 0, goat: 0, pig: 0 }; // nothing but people eating
    s.events = null;
    E.setRations(s, rations);
    const before = total(s), people = E.people(s);
    E.advanceDay(s);
    return (before - total(s)) / people;
  };
  const full = eaten("full"), short = eaten("short"), bare = eaten("starve");
  assert.ok(full > 0.9 && full < 1.2, "full allowance is about one ration a head, got " + full.toFixed(2));
  assert.ok(short < full * 0.8 && bare < short * 0.8, `short ${short.toFixed(2)} and bare ${bare.toFixed(2)} are less than full ${full.toFixed(2)}`);
});

test("scurvy creeps up without fresh food, and lemons hold it off", () => {
  const run = (lemon) => {
    const s = afloat(44);
    s.stores.fresh = 0; s.stores.lemon = lemon; s.cd.hostile = 999; s.animals.pig = 0;
    for (let i = 0; i < 20 && !s.end; i++) { if (s.pending) E.resolve(s, 0); else if (s.stop) E.leaveStop(s); else E.advanceDay(s); }
    return s.scurvy;
  };
  assert.ok(run(0) >= 12, "the scurvy clock runs with no fresh food or lemons");
  assert.equal(run(100000), 0, "lemon juice keeps the clock at nothing");
});

test("water is drunk while sweet, then the beer", () => {
  const s = afloat(55);
  const b0 = s.stores.beer, w0 = s.stores.water;
  s.cd.storm = 99;
  E.advanceDay(s);
  if (s.pending) E.resolve(s, 0);
  assert.ok(s.stores.water < w0, "sweet water goes first");
  assert.ok(s.stores.beer >= b0 * 0.99, "the beer is left alone");
  s.age.water = 40;
  const b1 = s.stores.beer;
  E.advanceDay(s);
  assert.ok(s.stores.beer < b1, "once the water turns, the beer is drunk");
});

test("a storm offers three ways to meet it and always costs the ship something", () => {
  const s = afloat(66);
  s.wx = { str: 5, dir: "foul", temp: 0, rain: true, hurricane: false };
  assert.ok(E.ask(s, "storm"));
  assert.equal(s.pending.choices.length, 3);
  E.resolve(s, 0);
  assert.equal(s.pending, null);
  assert.ok(s.ship.hull < 100 && s.ship.rig < 100);
  assert.ok(s.log.some((l) => /Lay to under bare poles/.test(l.t)));
});

test("pressing on in a storm does more damage than lying to", () => {
  const hurt = (tactic) => {
    let total = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = afloat(seed);
      s.wx = { str: 5, dir: "fair", temp: 0, rain: true, hurricane: false };
      E.stormDay(s, tactic, false);
      total += 200 - s.ship.hull - s.ship.rig;
    }
    return total / 40;
  };
  assert.ok(hurt(2) > hurt(0) * 1.5, `press on ${hurt(2).toFixed(1)} against heave to ${hurt(0).toFixed(1)}`);
});

test("putting back for England is allowed early, and only once", () => {
  const s = afloat(77);
  assert.equal(E.canTurnBack(s), false, "not before the ship has left");
  s.cd.storm = 999;
  while (s.run < 200 && !s.end) { if (s.pending) E.resolve(s, 0); else if (s.stop) E.leaveStop(s); else E.advanceDay(s); }
  s.pending = null;
  assert.equal(E.canTurnBack(s), true);
  assert.equal(E.turnBack(s), true);
  assert.equal(s.stop.id, "home");
  assert.equal(s.ship.hull, 100);
  E.leaveStop(s);
  assert.equal(s.run, 0);
  s.run = 200;
  assert.equal(E.canTurnBack(s), false, "only once");
  const far = afloat(78);
  far.run = far.total0 * 0.6;
  assert.equal(E.canTurnBack(far), false, "not past the middle of the voyage");
});

test("at a stop you can buy, rest, repair and land the sick", () => {
  const s = afloat(88);
  s.cash = 200; s.stores.water = 10; s.ship.hull = 50; s.ship.leak = 6;
  E.enterStop(s, "madeira");
  assert.ok(s.stores.water > 1000, "the casks are filled");
  const fresh = s.stores.fresh, cash = s.cash;
  assert.equal(E.stopBuy(s, "fresh", 5), "");
  assert.equal(s.stores.fresh, fresh + 500);
  assert.ok(s.cash < cash);
  assert.notEqual(E.stopBuy(s, "pump", 1), "", "pump leathers are not sold at Madeira");
  assert.notEqual(E.stopBuy(s, "beer", 1000), "", "cannot buy what cannot be paid for");
  const day = s.day;
  E.stopRest(s, 3);
  assert.equal(s.day, day + 3);
  assert.equal(E.stopRepair(s), "");
  assert.ok(s.ship.hull >= 95 && s.ship.leak < 1);
  const g = s.groups.find((x) => x.kind === "group");
  Object.keys(g.sick).forEach((k) => { g.sick[k] = 0; });
  g.sick.flux = 3;
  const n = g.n;
  assert.ok(E.stopLandSick(s) >= 3);
  assert.equal(g.n, n - 3);
  assert.equal(g.landed, 3);
  E.leaveStop(s);
  assert.equal(s.stop, null);
});

test("fishing needs lines and a quiet day, and the Banks are richest", () => {
  const s = afloat(99);
  s.day = 5; s.wx.str = 1; s.items.tackle = 1;
  assert.equal(E.canFish(s), true);
  s.pos = { lat: 45, lon: -50 };
  const banks = E.fishYield(s, 6);
  s.pos = { lat: 47, lon: -30 };
  const ocean = E.fishYield(s, 6);
  assert.ok(banks > ocean * 3, `Banks ${banks} against mid-ocean ${ocean}`);
  const before = s.stores.catch;
  assert.ok(E.applyCatch(s, 6) > 0);
  assert.ok(s.stores.catch > before);
  assert.equal(E.canFish(s), false, "once a day");
  s.fished = false; s.wx.str = 3;
  assert.equal(E.canFish(s), false, "not in a strong wind");
  assert.match(E.fishWhy(s), /Too much wind/);
  s.wx.str = 2;
  assert.equal(E.canFish(s), true, "a fresh breeze is not too much");
  s.wx.str = 1; s.items.tackle = 0;
  assert.equal(E.canFish(s), false, "not without lines");
  assert.match(E.fishWhy(s), /no fishing lines/);
});

test("every decision is well formed and every choice can be taken", () => {
  let asked = 0;
  for (const ev of E.events) {
    if (!ev.ask) continue;
    for (let seed = 1; seed <= 3; seed++) {
      let choices = 4;
      for (let i = 0; i < choices; i++) {
        const s = afloat(seed * 7, { dest: "jamestown", route: "south" });
        s.day = 12; s.run = 300; s.morale = 10;
        s.wx = { str: 3, dir: "foul", temp: 0, rain: true, hurricane: false };
        if (ev.id === "landfall") { s.path = [s.path[s.path.length - 1]]; }
        const extra = ev.id === "stopOffer" ? "madeira" : undefined;
        if (!E.ask(s, ev.id, extra)) { choices = 0; break; }
        const p = s.pending;
        assert.ok(p.title && p.text.length > 40, ev.id + " has a title and a description");
        assert.ok(p.choices.length >= 2 && p.choices.length <= 4, ev.id + " offers two to four choices");
        assert.ok(!/undefined|NaN|\[object/.test(p.title + p.text + p.choices.join(" ")), ev.id + " text is clean: " + p.text);
        choices = p.choices.length;
        E.resolve(s, i);
        assert.ok(!s.log.some((l) => /undefined|NaN|\[object/.test(l.t)), ev.id + " choice " + i + " logs clean text");
        asked++;
      }
    }
  }
  assert.ok(asked > 60);
  assert.ok(E.events.filter((e) => e.ask).length >= 13, "a third or so of events ask for a decision");
  assert.ok(E.events.length >= 40, "about forty events in all, got " + E.events.length);
});

test("every news event can happen without breaking anything", () => {
  for (const ev of E.events) {
    if (!ev.news) continue;
    const s = afloat(123, { port: "london" });
    // put every kind of company aboard so group events have someone to act on
    D.GROUPS.forEach((g, i) => { if (!E.hasType(s, g.type)) s.groups.push({ id: "x" + i, kind: "group", type: g.type, title: "The Test " + g.type, head: "Test Head", headAlive: true, n: 8, start: 8, sick: { scurvy: 0, fever: 0, flux: 0, pox: 0, cons: 0, hurt: 0 }, dead: 0, landed: 0, poxHad: 0, vuln: g.vuln }); });
    s.day = 30; s.calms = 4; s.wx.str = 3;
    const before = s.log.length;
    ev.news(s, E.ctx(s));
    assert.ok(s.log.length > before, ev.id + " writes to the log");
    assert.ok(!s.log.some((l) => /undefined|NaN|\[object/.test(l.t)), ev.id + " logs clean text: " + s.log[s.log.length - 1].t);
    assert.ok(s.morale >= 0 && s.morale <= 100);
  }
});

test("the leader never dies, whatever happens to the company", () => {
  for (let seed = 1; seed <= 25; seed++) {
    const s = ready(seed, { month: 11 });
    ["biscuit", "meat", "peas", "cheese", "fresh", "beer", "water"].forEach((k) => E.setBuy(s, k, Math.ceil(s.buy[k] * 0.3)));
    E.startVoyage(s);
    playOut(s);
    assert.ok(s.end, "the voyage ends, seed " + seed);
    assert.ok(E.passengers(s) >= 1);
    s.groups.forEach((g) => assert.ok(g.n >= 0 && E.sickTotal(g) <= g.n, "counts stay sane"));
  }
});

test("a voyage plays the same way twice from the same numbers, and ends", () => {
  const a = playOut(afloat(2024)), b = playOut(afloat(2024));
  assert.ok(a.end && b.end);
  assert.equal(a.end.kind, b.end.kind);
  assert.equal(a.day, b.day);
  assert.equal(a.log.length, b.log.length);
  assert.equal(E.passengers(a), E.passengers(b));
  assert.ok(a.day > 30 && a.day < 400);
});

// These voyages take the first choice every time and never fish or shorten the allowance, so they fare worse than a careful player.
test("most well-found spring voyages arrive, and it is a hard crossing", () => {
  let arrived = 0, share = 0;
  const N = 60;
  for (let seed = 1; seed <= N; seed++) {
    const s = playOut(afloat(seed * 13));
    if (s.end.kind === "arrived") { arrived++; share += E.score(s).share; }
  }
  assert.ok(arrived >= N * 0.85, arrived + " of " + N + " arrived");
  const mean = share / arrived;
  assert.ok(mean > 0.5 && mean < 0.8, "mean share landed alive " + mean.toFixed(3));
});

test("the score counts survivors first, multiplies for difficulty and doubles unpaid debt", () => {
  const s = afloat(31, { bg: "elder" });
  s.loan = 100; s.cash = 25; s.cargo = [{ what: "tin", tons: 5, fee: 15, intact: true }, { what: "glass", tons: 5, fee: 12, intact: false }];
  s.ship.hull = 80; s.ship.rig = 60;
  ["biscuit", "meat", "peas", "cheese", "fresh", "beer", "water"].forEach((k) => { s.stores[k] = 0; });
  const alive = E.passengers(s);
  E.arrive(s);
  const sc = E.score(s);
  assert.equal(sc.arrived, true);
  assert.equal(sc.alive, alive);
  assert.equal(sc.debt, 100); // owes 125, has 25
  const sub = alive * 50 + 600 + 0 + 0 + Math.round(70 * 1.5) + 15 - 12;
  assert.equal(sc.sub, sub);
  assert.equal(sc.mult, 2.3); // elder 2.0 x Cape Cod 1.15
  assert.equal(sc.total, Math.round(sub * 2.3) - 200);
  assert.equal(sc.grade, "A crossing to be spoken of for years");
});

test("a decision is written in the log with what was chosen and what came of it", () => {
  const s = afloat(41);
  s.day = 20; s.wx = { str: 2, dir: "fair", temp: 0, rain: false, hurricane: false };
  assert.ok(E.ask(s, "distress"));
  const added = E.resolve(s, 0);
  assert.equal(added[0].k, "decision");
  assert.equal(added[0].t, "A ship in distress. I chose to spare them a week of bread and water.");
  const last = added[added.length - 1];
  assert.equal(last.k, "upshot");
  assert.match(last.t, /^What came of it: it cost about .* of victuals and drink; the company likes it well enough\.$/);
});

test("each day's entry reflects on temper, the allowance and what to do next", () => {
  const s = afloat(42);
  s.cd.storm = 999;
  let notes = 0;
  for (let i = 0; i < 12 && !s.end; i++) {
    if (s.pending) { E.resolve(s, 0); continue; }
    if (s.stop) { E.leaveStop(s); continue; }
    const added = E.advanceDay(s);
    const note = added.find((l) => l.k === "note");
    if (s.pending) { assert.equal(note, undefined, "no reflection while a decision waits"); continue; }
    assert.ok(note, "a reflection on day " + s.day);
    assert.match(note.t, /full allowance/);
    assert.match(note.t, /\d+ days/);
    assert.ok(note.t.split(". ").length >= 3, "three sentences or more: " + note.t);
    notes++;
  }
  assert.ok(notes >= 8);
  // the thought for tomorrow follows the state of things
  s.pending = null; s.stop = null;
  s.rations = "full"; ["biscuit", "meat", "peas", "cheese", "fresh", "catch"].forEach((k) => { s.stores[k] = k === "biscuit" ? E.people(s) * 5 : 0; });
  assert.match(E.reflect(s), /not enough|short\./);
  assert.match(E.reflect(s), /shorten the allowance/);
  s.morale = 10;
  assert.match(E.reflect(s), /mutiny|telling/);
});

test("castaways taken aboard come back in the log some days later, for good or ill", () => {
  const kinds = {};
  for (let seed = 1; seed <= 60; seed++) {
    const s = afloat(seed);
    s.day = 15; s.cd.storm = 9999;
    assert.ok(E.ask(s, "castaways"));
    const crew = s.crew.n, people = E.people(s);
    const added = E.resolve(s, 0);
    assert.equal(added[0].t, "Castaways. I chose to take them all aboard.");
    const f = s.flags.castaways;
    kinds[f.kind] = 1;
    assert.equal(E.people(s), people + f.n);
    if (f.kind === "surgeon") { assert.ok(E.skilled(s, "surgeon")); assert.equal(s.crew.n, crew + f.n - 1); }
    else assert.equal(s.crew.n, crew + f.n);
    if (f.kind === "fever") assert.ok(s.crew.sick.fever >= 2);
    assert.match(added[added.length - 1].t, /^What came of it: we are (\w+) more aboard/);
    const ev = E.events.find((e) => e.id === "castawaysAfter");
    assert.equal(ev.when(s, E.ctx(s)), 0, "not yet");
    s.day += 4;
    assert.equal(ev.when(s, E.ctx(s)), 1);
    ev.news(s, E.ctx(s));
    assert.match(s.log[s.log.length - 1].t, /since I chose to take the castaways aboard/);
    assert.equal(ev.when(s, E.ctx(s)), 0, "only once");
    assert.ok(E.sickTotal(s.crew) <= s.crew.n);
  }
  assert.deepEqual(Object.keys(kinds).sort(), ["crowd", "fever", "hands", "surgeon"].filter((k) => kinds[k]).sort());
  assert.ok(kinds.fever && kinds.hands && kinds.surgeon, "the outcomes vary: " + Object.keys(kinds));
  // leaving them is remembered too
  const s = afloat(3);
  s.day = 15; E.ask(s, "castaways"); const m = s.morale; E.resolve(s, 2);
  assert.ok(s.morale < m);
  s.day += 4; E.events.find((e) => e.id === "castawaysAfter").news(s, E.ctx(s));
  assert.match(s.log[s.log.length - 1].t, /I chose to leave the men in the boat/);
});

test("quick start gives a random fitting-out that is always ready to sail", () => {
  const seen = { bg: {}, port: {}, dest: {}, route: {}, ship: {} };
  let arrived = 0, share = 0;
  for (let seed = 1; seed <= 80; seed++) {
    E.setRng(E.seeded(seed * 3));
    const s = E.quickStart();
    assert.deepEqual(E.sailProblems(s), [], "ready to sail, seed " + seed);
    assert.ok(s.leader.name.includes(" "));
    assert.ok(s.month >= 2 && s.month <= 5, "sails in spring");
    assert.ok(E.setupPassengers(s) >= 20 && E.setupPassengers(s) <= E.ship(s).berths, "berths are not overfilled");
    assert.ok(E.holdUsed(s) <= E.ship(s).hold);
    assert.ok(E.ledger(s).balance >= 0);
    assert.ok(s.buy.tackle >= 1, "fishing lines are aboard");
    seen.bg[s.leader.bg] = seen.port[s.port] = seen.dest[s.dest] = seen.route[s.route] = seen.ship[s.shipId] = 1;
    E.startVoyage(s);
    playOut(s);
    if (s.end.kind === "arrived") { arrived++; share += E.score(s).share; }
  }
  assert.equal(Object.keys(seen.bg).length, 3);
  assert.equal(Object.keys(seen.port).length, 3);
  assert.equal(Object.keys(seen.dest).length, 5);
  assert.equal(Object.keys(seen.route).length, 2);
  assert.equal(Object.keys(seen.ship).length, 3);
  assert.ok(arrived >= 68, arrived + " of 80 quick starts arrived");
  assert.ok(share / arrived > 0.5 && share / arrived < 0.8, "mean share landed alive " + (share / arrived).toFixed(3));
});

test("there are a great many decisions, and the lesser ones never come two days running", () => {
  const asks = E.events.filter((e) => e.ask), lesser = E.events.filter((e) => e.opt);
  assert.ok(asks.length >= 50, "at least fifty decisions, got " + asks.length);
  assert.ok(lesser.length >= 30 && lesser.every((e) => e.ask && e.when));
  assert.equal(new Set(E.events.map((e) => e.id)).size, E.events.length, "every event has its own name");
  let total = 0, kinds = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const s = afloat(seed * 17);
    let n = 0, lastLesser = -9;
    while (!s.end && n++ < 600) {
      if (s.pending) {
        const p = s.pending, ev = E.events.find((e) => e.id === p.id);
        kinds.add(p.id);
        assert.ok(/^[A-Z]/.test(p.choices[0]) && p.choices.every((c) => !/^(A|An|The|It|Each) /.test(c)), p.id + " choices read as things to do: " + p.choices.join(" | "));
        if (ev.opt) { assert.ok(s.day - lastLesser >= 2, p.id + " came the day after another lesser decision"); lastLesser = s.day; }
        E.resolve(s, /Offer$/.test(p.id) && p.id !== "stopOffer" ? 1 : (seed + n) % p.choices.length);
      } else if (s.stop) E.leaveStop(s);
      else E.advanceDay(s);
    }
    assert.ok(s.end, "the voyage ends, seed " + seed);
    total += s.stats.decisions || 0;
  }
  assert.ok(total / 30 >= 14 && total / 30 <= 32, "about a score of decisions in a voyage, got " + (total / 30).toFixed(1));
  assert.ok(kinds.size >= 35, "a wide variety turns up, got " + kinds.size);
});

test("a stowaway is heard of again, and a ship in company keeps rovers off", () => {
  for (let i = 0; i < 3; i++) {
    const s = afloat(77 + i);
    s.day = 3;
    assert.ok(E.ask(s, "stowaway"));
    const people = E.people(s);
    E.resolve(s, i);
    assert.equal(E.people(s), people + 1, "the boy is one more aboard");
    const after = E.events.find((e) => e.id === "stowawayAfter");
    assert.equal(after.when(s, E.ctx(s)), 0, "not yet");
    s.day = 13;
    assert.equal(after.when(s, E.ctx(s)), 1);
    after.news(s, E.ctx(s));
    assert.match(s.log[s.log.length - 1].t, /stowaway/);
    assert.equal(after.when(s, E.ctx(s)), 0, "only once");
  }
  const s = afloat(90);
  s.day = 10;
  const hostile = E.events.find((e) => e.id === "hostile"), c = E.ctx(s), alone = hostile.when(s, c);
  assert.ok(alone > 0);
  assert.ok(E.ask(s, "consort"));
  E.resolve(s, 0);
  assert.ok(hostile.when(s, c) < alone * 0.5, "fewer rovers trouble two ships");
  s.day = s.flags.consort;
  const part = E.events.find((e) => e.id === "consortPart");
  assert.equal(part.when(s, E.ctx(s)), 1);
  part.news(s, E.ctx(s));
  assert.equal(hostile.when(s, c), alone);
});

test("a voyage that does not arrive scores nothing for survivors", () => {
  const s = afloat(32);
  E.finish(s, "foundered", "She went down.");
  const sc = E.score(s);
  assert.equal(sc.arrived, false);
  assert.equal(sc.alive, 0);
  assert.equal(sc.total, 0);
});

// ---------- victuals: want, fishing and trade ----------
// Keep every chance event away, so a day at sea changes only what the daily rules change.
function quiet(s) { E.events.forEach((e) => { s.cd[e.id] = 9999; }); s.cd.storm = 9999; return s; }
const food = (s) => s.stores.biscuit + s.stores.meat + s.stores.peas + s.stores.cheese + s.stores.fresh + s.stores.catch;

test("stores waste as well as being eaten once the ship is a fortnight out", () => {
  const lossOn = (day) => {
    const s = quiet(afloat(91));
    s.day = day; s.stores.biscuit = 1000000;
    E.advanceDay(s);
    return 1000000 - s.stores.biscuit;
  };
  assert.ok(lossOn(5) < 500, "early on, bread goes only as fast as it is eaten");
  assert.ok(lossOn(30) > 3000, "later some of it spoils every day");
  const s = quiet(afloat(91));
  s.day = 14;
  E.advanceDay(s);
  assert.ok(s.log.some((l) => /stores will waste/.test(l.t)), "the steward gives warning of it");
});

test("a shoal fills the lines for a day or two", () => {
  const s = afloat(92);
  s.day = 10; s.wx.str = 1;
  const plain = E.fishYield(s, 5);
  const shoal = E.events.find((e) => e.id === "shoal");
  assert.ok(shoal.when(s, E.ctx(s)) > 0);
  shoal.news(s, E.ctx(s));
  assert.match(s.log[s.log.length - 1].t, /Lines put over today or tomorrow/);
  assert.equal(E.fishRun(s), true);
  assert.ok(E.fishYield(s, 5) >= plain * 3.5, "four times the catch while it lasts");
  s.day = 12;
  assert.equal(E.fishRun(s), false, "and then they are gone");
});

test("a good dinner of fresh fish holds the scurvy off, and short allowance brings it on faster", () => {
  const after = (set) => { const s = quiet(afloat(93)); s.day = 20; s.stores.fresh = 0; s.stores.lemon = 0; s.animals.pig = 0; s.scurvy = 20; set(s); E.advanceDay(s); return s.scurvy; };
  assert.equal(after(() => {}), 21, "a day nearer the scurvy on salt provisions");
  assert.equal(after((s) => { s.stores.catch = E.people(s) * 2; }), 19, "a day further from it on fresh fish");
  assert.equal(after((s) => { s.stores.catch = E.people(s) * 0.2; }), 21, "a taste of fish is not enough");
  assert.equal(after((s) => { s.rations = "short"; }), 21.5, "and it comes on faster in ill-fed people");
});

test("a great catch can be salted down to keep", () => {
  const s = afloat(94);
  s.day = 12; s.stores.catch = 800;
  const meat = s.stores.meat;
  assert.ok(E.ask(s, "greatCatch"));
  E.resolve(s, 0);
  assert.equal(s.stores.catch, 0);
  assert.ok(s.stores.meat >= meat + 500, "most of it goes into the casks");
});

test("victuals can be had from other ships for spares, for silver or for the freight", () => {
  let s = afloat(95);
  s.day = 12; s.items.sailcloth = 2; s.items.cordage = 0; s.items.timber = 0; s.items.powder = 0;
  let before = food(s);
  assert.ok(E.ask(s, "barter"));
  assert.match(s.pending.choices[0], /^Trade a bolt of sailcloth/);
  E.resolve(s, 0);
  assert.equal(s.items.sailcloth, 1);
  assert.ok(food(s) >= before + E.people(s) * 1.5, "victuals for a bolt of canvas: a week's worth when the bargain is kept");

  s = afloat(95);
  s.day = 12; s.items.sailcloth = 0; s.items.cordage = 0; s.items.timber = 0; s.items.powder = 0; s.cash = 100;
  before = food(s);
  assert.ok(E.ask(s, "barter"));
  assert.match(s.pending.choices[0], /^Buy what he will sell for silver/);
  E.resolve(s, 0);
  assert.ok(s.cash < 100 && food(s) > before, "with no spares it costs silver");

  let full = 0;
  for (let seed = 1; seed <= 40; seed++) {
    s = afloat(seed);
    s.day = 12; s.cargo = [{ what: "casks of wine", tons: 5, fee: 60, intact: true }];
    before = food(s);
    assert.ok(E.ask(s, "freightForFood"));
    E.resolve(s, 0);
    assert.equal(s.cargo[0].intact, false, "the freight is gone, and will be counted against the reckoning");
    assert.ok(food(s) > before + E.people(s) * 3, "something always comes back");
    if (food(s) >= before + E.people(s) * 12) full++;
  }
  assert.ok(full >= 26 && full <= 37, "about four in five bring the full fortnight, got " + full + " of 40");
  s.cargo = [];
  assert.equal(E.ask(s, "freightForFood"), false, "no freight, no bargain");
});

test("food events wait on want: a day's fishing is offered only when the stores will not last", () => {
  const s = afloat(96);
  s.day = 20; s.wx.str = 1; s.pos = { lat: 45, lon: -30 }; // mid-ocean
  const fishDay = E.events.find((e) => e.id === "fishDay"), farSail = E.events.find((e) => e.id === "farSail");
  s.stores.biscuit = E.people(s) * 400; // bread for a year
  assert.equal(E.shortOfFood(s), false);
  assert.equal(fishDay.when(s, E.ctx(s)), 0);
  ["biscuit", "meat", "peas", "cheese", "fresh"].forEach((k) => { s.stores[k] = E.people(s); }); // and now for five days
  assert.equal(E.shortOfFood(s), true);
  assert.ok(fishDay.when(s, E.ctx(s)) > 0 && farSail.when(s, E.ctx(s)) > 0);
  const before = food(s);
  assert.ok(E.ask(s, "fishDay"));
  E.resolve(s, 0);
  assert.equal(s.delay, 1, "lying to costs a day");
  assert.ok(food(s) > before, "and brings in fish");
  s.items.tackle = 0;
  assert.equal(fishDay.when(s, E.ctx(s)), 0, "there is no fishing without lines");
  assert.ok(E.events.find((e) => e.id === "makeLines").when(s, E.ctx(s)) > 0, "but hooks can be made");
});

test("running down to a strange sail costs a day, and she is not always honest", () => {
  const met = new Set();
  for (let seed = 1; seed <= 80; seed++) {
    const s = afloat(seed);
    s.day = 15;
    assert.ok(E.ask(s, "farSail"));
    const before = food(s);
    E.resolve(s, 0);
    assert.equal(s.delay, 1);
    met.add(s.pending && s.pending.id === "hostile" ? "rover" : food(s) > before ? "trader" : "gone");
  }
  assert.deepEqual([...met].sort(), ["gone", "rover", "trader"]);
});

test("a great fish can carry away a set of lines", () => {
  const s = afloat(97);
  s.day = 9; s.items.tackle = 2; s.flags.lastFished = 9;
  const ev = E.events.find((e) => e.id === "linesLost");
  assert.ok(ev.when(s, E.ctx(s)) > 0);
  ev.news(s, E.ctx(s));
  assert.equal(s.items.tackle, E.hasSkill(s, "blacksmith") ? 2 : 1);
  s.flags.lastFished = 2;
  assert.equal(ev.when(s, E.ctx(s)), 0, "only when the lines have been out");
});

// ---------- bargains with other ships ----------
test("one bargain in five at sea goes wrong", () => {
  let kept = 0, light = 0;
  const N = 300;
  for (let seed = 1; seed <= N; seed++) {
    const s = afloat(seed);
    s.day = 14; s.items.musket = 20; s.items.powder = 3;
    const cash = s.cash;
    assert.ok(E.ask(s, "armsBuyer"));
    E.resolve(s, 0);
    assert.equal(s.items.musket, 10);
    assert.equal(s.items.powder, 2);
    if (s.cash === cash + 14) kept++; else { light++; assert.ok(s.cash > cash && s.cash < cash + 14, "bad coin is worth something, and less"); assert.match(s.log.map((l) => l.t).join(" "), /clipped|pewter/); }
  }
  assert.ok(kept / N > 0.72 && kept / N < 0.88, "about four in five are kept, got " + kept + " of " + N);
  assert.ok(light > 0);
});

test("water can be bought when the casks are low, and sold when they are not", () => {
  const s = afloat(101);
  s.day = 20; s.pos = { lat: 45, lon: -30 };
  const buy = E.events.find((e) => e.id === "waterShip"), sell = E.events.find((e) => e.id === "thirstyShip");
  s.stores.water = E.people(s) * 300; s.stores.beer = 0;
  assert.equal(buy.when(s, E.ctx(s)), 0, "nobody sells water to a ship that has it");
  assert.ok(sell.when(s, E.ctx(s)) > 0);
  assert.ok(E.ask(s, "thirstyShip"));
  const cash = s.cash, water = s.stores.water;
  E.resolve(s, 0);
  assert.ok(s.cash > cash && s.stores.water === water - E.people(s) * 4);
  s.stores.water = E.people(s) * 3;
  assert.ok(buy.when(s, E.ctx(s)) > 0);
  assert.equal(sell.when(s, E.ctx(s)), 0);
  assert.ok(E.ask(s, "waterShip"));
  s.cash = 50;
  E.resolve(s, 0);
  assert.ok(s.cash < 50 && s.stores.water > E.people(s) * 3);
});

test("goods bought at sea as a venture count in the reckoning only if landed", () => {
  const s = afloat(102);
  s.day = 10; s.cash = 60; s.cargo = [];
  assert.ok(E.ask(s, "venture"));
  E.resolve(s, 0);
  assert.equal(s.cash, 45);
  assert.equal(s.cargo.length, 1);
  assert.ok(s.cargo[0].fee > 0 && s.cargo[0].fee <= 40 && s.cargo[0].intact);
  s.cash = 3;
  assert.equal(E.events.find((e) => e.id === "venture").when(s, E.ctx(s)), 0, "not offered to an empty chest");
});

test("a pilot is offered only near the coast, and may or may not know it", () => {
  const ev = E.events.find((e) => e.id === "pilot");
  const s = afloat(103);
  s.day = 10;
  assert.equal(ev.when(s, E.ctx(s)), 0, "not in the Channel");
  const out = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const v = afloat(seed);
    v.day = 60; v.navOff = 80; v.navErr = 60; v.cash = 20;
    assert.ok(E.ask(v, "pilot"));
    E.resolve(v, 0);
    assert.equal(v.cash, 12);
    out.add(v.navErr <= 5 ? "true pilot" : "false pilot");
  }
  assert.deepEqual([...out].sort(), ["false pilot", "true pilot"]);
});

test("a floating chandler sells spares and lines, and a sick ship buys physic", () => {
  let s = afloat(104);
  s.day = 12; s.cash = 30; s.items.tackle = 0;
  assert.ok(E.ask(s, "chandlerShip"));
  E.resolve(s, 2);
  assert.equal(s.cash, 26);
  assert.ok(s.items.tackle >= 0 && s.items.tackle <= 2);
  s = afloat(104);
  s.day = 12; s.items.chest = 1;
  const cash = s.cash;
  assert.ok(E.ask(s, "sickShip"));
  E.resolve(s, 0);
  assert.equal(s.items.chest, 0);
  assert.ok(s.cash > cash);
  assert.match(s.log[s.log.length - 2].t + s.log[s.log.length - 1].t, /no physic left/);
});
