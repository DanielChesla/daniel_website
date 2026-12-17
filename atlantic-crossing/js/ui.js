/* Atlantic Crossing: interface. (c) Daniel Chesla. All rights reserved. */
(function () {
  "use strict";
  const AC = window.AC, E = AC.ENGINE, D = AC.DATA, ART = AC.ART;
  const SAVE = "atlantic-crossing.save.v1", SCORES = "atlantic-crossing.scores.v1", PREFS = "atlantic-crossing.prefs.v1";
  const app = document.getElementById("app");
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const byId = (arr, id) => arr.find((x) => x.id === id);
  const slug = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: play on without saving */ } };

  let G = null;
  const prefs = Object.assign({ sound: false }, load(PREFS) || {});
  const ui = { screen: "title", tab: "company", entries: null, modal: null, note: "", advice: null, fish: null };
  const STEPS = ["Yourself", "The voyage", "The ship", "The company", "Money", "The chandler", "Muster"];
  const save = () => { if (G) store(SAVE, G); };

  // ---------- sound: generated in the browser, off until switched on ----------
  let actx = null;
  const audio = () => { if (!actx) { const C = window.AudioContext || window.webkitAudioContext; if (C) actx = new C(); } return actx; };
  const tone = (freq, dur, type, vol, delay) => {
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + (delay || 0);
    o.type = type || "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur);
  };
  const noise = (dur, freq, vol) => {
    const a = audio(); if (!a) return;
    const buf = a.createBuffer(1, a.sampleRate * dur, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime;
    src.buffer = buf; f.type = "bandpass"; f.frequency.setValueAtTime(freq, t); f.frequency.linearRampToValueAtTime(freq * 2.2, t + dur * 0.5); f.frequency.linearRampToValueAtTime(freq, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.4); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(a.destination); src.start(t);
  };
  const SND = {
    bell: () => { tone(880, 1.3, "sine", 0.16); tone(1318, 1.1, "sine", 0.07); tone(880, 1.3, "sine", 0.16, 0.45); tone(1318, 1.1, "sine", 0.07, 0.45); },
    knell: () => { tone(196, 2.2, "sine", 0.2); tone(294, 1.8, "sine", 0.06); },
    wind: () => noise(2.6, 320, 0.22),
    creak: () => { tone(92, 0.35, "sawtooth", 0.05); tone(120, 0.3, "sawtooth", 0.04, 0.25); },
    tune: () => [392, 494, 587, 494, 587, 659, 784].forEach((f, i) => tone(f, 0.5, "triangle", 0.13, i * 0.22)),
  };
  const sound = (name) => { if (prefs.sound && SND[name]) { try { SND[name](); } catch (e) { /* no audio device */ } } };

  // ---------- small builders ----------
  let keyN = 0;
  const btn = (label, act, arg, o) => {
    o = o || {};
    const key = o.key === true ? ++keyN : o.key || 0;
    return `<button type="button" class="btn ${o.cls || ""}" data-act="${act}"${arg !== undefined && arg !== null ? ` data-arg="${esc(arg)}"` : ""}${key ? ` data-key="${key}"` : ""}${o.def ? " data-default" : ""}${o.off ? " disabled" : ""} data-f="${act}-${esc(arg === undefined ? "" : arg)}" data-testid="ac-${slug(o.id || act + (arg !== undefined && arg !== null ? "-" + arg : ""))}-button-1"${o.title ? ` title="${esc(o.title)}"` : ""}>${key ? `<span class="k">${key}</span>` : ""}${label}</button>`;
  };
  const money = (n) => (n < 0 ? "−£" + -n : "£" + n);
  const pct = (n) => Math.round(n) + "%";
  const cond = (n) => (n >= 85 ? "Sound" : n >= 65 ? "Strained" : n >= 40 ? "Damaged" : n >= 20 ? "Badly damaged" : "Failing");
  const leakWord = (n) => (n < 1 ? "Tight" : n < 2.5 ? "Weeping" : n < 5 ? "Leaking" : n < 8 ? "Leaking badly" : "Sinking");
  const tempWord = (t) => ["Bitter cold", "Cold", "Mild", "Warm", "Hot"][t + 2];
  const foodDays = (s) => { const st = s.stores, f = { full: 1, short: 0.66, starve: 0.4 }[s.rations]; return Math.floor((st.biscuit + st.meat + st.peas + st.cheese + st.fresh + st.catch) / Math.max(1, E.people(s) * f)); };
  const drinkDays = (s) => Math.floor((s.stores.beer + s.stores.water) / Math.max(1, E.people(s) * { full: 1, short: 0.75, starve: 0.5 }[s.rations]));

  // ---------- title and pages ----------
  const credits = `<p class="credits">© 2026 Daniel Chesla. All rights reserved. Atlantic Crossing is an original game and is not affiliated with any other title.<br>Set in IM Fell English and Crimson Text, used under the SIL Open Font Licence.</p>`;
  const titleScreen = () => {
    const sv = load(SAVE), can = sv && sv.phase !== "ended";
    return `<main class="title" data-testid="ac-title-main-1">
      <p class="over">In the year of our Lord 1620</p>
      <h1 data-testid="ac-atlantic-crossing-h1-1">Atlantic Crossing</h1>
      <p class="sub">Being the fitting-out of a ship, and her passage to the plantations beyond the Western Ocean</p>
      ${ART.title()}
      <nav class="menu">
        ${can ? btn("Continue the voyage", "continue", null, { key: true, def: true }) : ""}
        ${btn("Begin a new voyage", "new", null, { key: true, def: !can })}
        ${btn("Quick start", "quick", null, { key: true, title: "A ship, company and stores chosen for you at random, ready to sail" })}
        ${btn("How to sail", "page", "how", { key: true })}
        ${btn("About the history", "page", "history", { key: true })}
        ${btn("The roll of voyages", "page", "scores", { key: true })}
      </nav>
      <p class="back"><a href="/" data-testid="ac-back-to-site-link-1">← Back to danielchesla.com</a></p>
      ${credits}</main>`;
  };
  const PAGES = {
    how: () => `<h2>How to sail</h2>
      <p>You are the leader of a company of emigrants. A hired master sails the ship; you decide everything else. <strong>The aim is to reach land with as many of your passengers alive as you can.</strong></p>
      <h3>Before you sail</h3>
      <ul><li><strong>When, where and which way.</strong> Spring and early summer are kindest. The northern route is short, cold and stormy. The southern is long and mild, with a stop at Madeira, and has corsairs, Spaniards and summer hurricanes.</li>
      <li><strong>The ship.</strong> A bigger ship carries more and rides a storm better, and costs more to hire and to man.</li>
      <li><strong>The company.</strong> Each group on the quay offers a price per head. You may ask each once for more; they may agree, hold, or walk away. Groups differ in temper and in what they are good for. Skilled people name their own terms.</li>
      <li><strong>Money.</strong> Passage money, a loan and freight carried for merchants all pay for stores. The loan comes back out of your score, with a quarter added.</li>
      <li><strong>Stores.</strong> Food of several kinds keeps people healthier than biscuit alone. Fresh food spoils in weeks, water goes foul, beer lasts. Ask the master what he would carry; he is usually about right.</li></ul>
      <p><strong>Quick start</strong> on the title screen does all of this for you at random and leaves you at the muster, ready to weigh anchor. You can still go back and change anything.</p>
      <h3>At sea</h3>
      <ul><li>Each day's entry in the log is shown as it is written, with your own note on the company's temper, the stores and what to do next. Decisions are entered with what you chose and what came of it; some come back days later. <kbd>Space</kbd> puts it away and sails the next day; <kbd>Esc</kbd> puts it away and keeps the deck, so you can change sail or allowance first. Number keys choose; <kbd>Enter</kbd> takes the marked choice.</li>
      <li><strong>Sail:</strong> easy sail is slow and safe; pressing on is fast and breaks things in heavy weather.</li>
      <li><strong>Allowance:</strong> cutting it stretches the stores and costs health and temper.</li>
      <li><strong>Fishing:</strong> with lines aboard you may fish once a day, in anything up to a fresh breeze. When you cannot, the reason is shown beside the button. Press <kbd>Space</kbd> or click as a fish takes the hook. When the log speaks of a shoal about the ship, the lines bring in four times as much for a day or two. A full dinner of fresh fish or meat holds the scurvy off, where salt provisions bring it on. Fresh fish will not keep; a great catch can be salted down when the chance is offered.</li>
      <li><strong>Trading at sea:</strong> stores are lost to rot, rats and dishonest chandlers, so do not count on what you bought lasting the voyage. Other ships will sell or trade victuals, some for silver and some for spare sailcloth, rope, timber or powder. Silver in the chest and spares in the hold can be eaten, in that sense; paying freight can too, at a cost to the reckoning. A bargain struck boat to boat between strangers goes wrong about one time in five: short measure, bad goods or light coin.</li>
      <li><strong>The chart</strong> shows where the master <em>reckons</em> you are. Nobody in 1620 can measure longitude, so the dotted ring grows until land or another ship corrects it.</li>
      <li>You may <strong>put back for England</strong> once, in the first part of the voyage.</li>
      <li>The game saves itself each day. There is one voyage at a time, and no taking back a decision.</li></ul>`,
    history: () => `<h2>About the history</h2>
      <p>Atlantic Crossing is a game first. The ports, routes, ships, victuals and sicknesses are those of English voyages around 1620, and the dangers are weighted roughly as they were. Here is where it follows the record and where it does not.</p>
      <h3>True to the time</h3>
      <ul><li>Jamestown was founded in 1607, Cupids in Newfoundland in 1610, and Bermuda was settled from 1612. A ship of separatists reached Cape Cod late in 1620 after 66 days at sea.</li>
      <li>Ships sailed either straight west against the wind, or south to the latitude of the Canaries and across on the trade winds.</li>
      <li>Latitude could be measured and longitude could not, so a master knew how far north he was and guessed how far west.</li>
      <li>Scurvy, ship fever (typhus), the bloody flux (dysentery), smallpox and consumption were the common killers at sea. Beer kept better than water.</li>
      <li>Barbary corsairs raided as far as the English Channel, Spain treated the Caribbean as closed to other nations, and England and Spain had been at peace since 1604.</li>
      <li>A child born at sea in 1620 was named Oceanus, and another, born at anchor, Peregrine.</li></ul>
      <h3>Liberties taken</h3>
      <ul><li><strong>Barbados</strong> was not settled by the English until 1627. Here you may try it seven years early.</li>
      <li><strong>Lemon juice</strong> was known to a few East India captains as a guard against scurvy, but nobody understood why, and a chandler would not commonly have sold it.</li>
      <li>All <strong>people and ships are invented</strong>, as are the groups on the quay. Nobody bought a berth as an outlaw.</li>
      <li><strong>Money</strong> is in whole pounds; real accounts ran in pounds, shillings and pence. Prices are simplified.</li>
      <li>The <strong>chart</strong> is drawn freehand, as a chart of the time would have been.</li>
      <li>The game ends when the anchor goes down. What became of the settlements, and of the peoples whose lands they were planted on, is outside its scope.</li></ul>`,
    scores: () => {
      const list = load(SCORES) || [];
      return `<h2>The roll of voyages</h2>${list.length ? `<table class="tbl" data-testid="ac-scores-table-1"><thead><tr><th></th><th>Leader</th><th>Ship</th><th>Bound for</th><th class="n">Landed</th><th class="n">Days</th><th class="n">Score</th></tr></thead><tbody>
        ${list.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td><em>${esc(r.ship)}</em></td><td>${esc(r.dest)}</td><td class="n">${r.alive} of ${r.embarked}</td><td class="n">${r.days}</td><td class="n"><strong>${r.score}</strong></td></tr>`).join("")}</tbody></table>` : "<p>No voyage has been completed on this device yet.</p>"}
        <p class="fine">The ten best voyages are kept in this browser only. Nothing is sent anywhere.</p>`;
    },
  };
  const pageScreen = () => `<main class="page" data-testid="ac-page-main-1">${PAGES[ui.page]()}<div class="nav">${btn("Back", "title", null, { key: true, def: true })}</div></main>`;

  // ---------- setup ----------
  const cardPick = (items, cur, act, body) => `<div class="cards">${items.map((it) => `<button type="button" class="card ${cur === it.id ? "on" : ""}" data-act="${act}" data-arg="${it.id}" ${++keyN <= 9 ? `data-key="${keyN}"` : ""} data-f="${act}-${it.id}" aria-pressed="${cur === it.id}" data-testid="ac-${slug(act + "-" + it.id)}-button-1">${keyN <= 9 ? `<span class="k">${keyN}</span>` : ""}${body(it)}</button>`).join("")}</div>`;
  const master = (t) => `<aside class="master"><span class="who">The master</span>${t}</aside>`;
  const sidePanel = (s) => {
    const ship = E.ship(s), L = E.ledger(s);
    return `<aside class="side" data-testid="ac-ledger-aside-1">
      <h3>${ship ? "The <em>" + esc(s.shipName) + "</em>" : "No ship yet"}</h3>
      ${ship ? `<p class="meter">Passengers <strong>${E.setupPassengers(s)}</strong> of ${ship.berths} berths<br>Hold <strong>${E.holdUsed(s).toFixed(1)}</strong> of ${ship.hold} tons</p>` : ""}
      <h3>The account</h3>
      <table class="ledger">${L.lines.map((l) => `<tr><td>${esc(l.label)}</td><td class="n ${l.amount < 0 ? "neg" : ""}">${money(l.amount)}</td></tr>`).join("")}
      <tr class="total"><td>In hand</td><td class="n ${L.balance < 0 ? "neg" : ""}" data-testid="ac-balance-td-1">${money(L.balance)}</td></tr></table></aside>`;
  };
  const setupBody = {
    0: (s) => master("\"Good day to you. Before we talk of ships I must know who is venturing, and how deep the purse is.\"") +
      `<label class="field">Your name <input type="text" maxlength="30" value="${esc(s.leader.name)}" data-in="name" data-f="name" placeholder="As it will stand in the ship's book" data-testid="ac-your-name-text-1" autocomplete="off"></label>
      <h3>Your condition</h3>` +
      cardPick(D.BACKGROUNDS, s.leader.bg, "bg", (b) => `<strong>${b.name}</strong><span class="stat">£${b.money} in hand · score × ${b.mult}</span><span>${b.blurb}</span>`),
    1: (s) => {
      const port = byId(D.PORTS, s.port), dest = byId(D.DESTS, s.dest);
      keyN = 0;
      return master(`"From ${port.name} to ${dest.short} by ${D.ROUTES[s.route].name.toLowerCase()}, leaving in ${D.MONTHS[s.month]}: I should reckon on ${E.estDays(s)} days or thereabouts, if God sends weather. ${[11, 0, 1].includes(s.month) ? "It is a hard season to be on that ocean." : s.route === "south" && s.month >= 6 && s.month <= 9 ? "You will be in the hurricane latitudes at the worst of the year." : s.month >= 8 && s.month <= 10 ? "You will meet the autumn gales." : "It is a fair season for it."}"`) +
        `<div class="voyage-pick"><div>
        <h3>Sailing from</h3>${cardPick(D.PORTS, s.port, "port", (p) => `<strong>${p.name}</strong><span>${p.blurb}</span>`)}
        <h3>Bound for</h3>${cardPick(D.DESTS, s.dest, "dest", (d) => `<strong>${d.name}</strong><span class="stat">score × ${d.mult}</span><span>${d.blurb}</span>`)}
        <h3>By way of</h3>${cardPick(Object.values(D.ROUTES), s.route, "route", (r) => `<strong>${r.name}</strong><span>${r.blurb}</span>`)}
        <h3>Leaving in</h3><div class="months">${D.MONTHS.map((m, i) => `<button type="button" class="btn sm ${s.month === i ? "on" : ""}" data-act="month" data-arg="${i}" data-f="month-${i}" aria-pressed="${s.month === i}" data-testid="ac-month-${slug(m)}-button-1">${m}</button>`).join("")}</div>
        </div><div class="preview">${ART.chart({ from: { lat: port.lat, lon: port.lon }, path: E.buildPath(s), dest, ports: D.PORTS.map((p) => ({ lat: p.lat, lon: p.lon, on: p.id === s.port })) })}</div></div>`;
    },
    2: (s) => {
      const ship = E.ship(s);
      return master(ship ? `"The ${esc(s.shipName)}. ${ship.id === "bark" ? "A lively little vessel. She will be wet, and I would not crowd her." : ship.id === "great" ? "As fine a ship as swims. See that you can fill her and feed her." : "An honest ship. She has carried wine to Bordeaux these ten years and never drowned a man."} She wants ${ship.crewIdeal} hands to be well worked, and I will not sail with fewer than ${ship.crewMin}."` : "\"There are three ships to be had on charter this season. Choose with care: you will live in her for two months and more.\"") +
        cardPick(D.SHIPS, s.shipId, "ship", (h) => `<strong>${h.name}</strong><span class="stat">£${h.cost} charter · ${h.berths} berths · ${h.hold} tons of hold · ${h.guns} guns</span><span>${h.blurb}</span>`) +
        (ship ? `<h3>Seamen</h3><label class="field range">Hire <output data-out="crew">${s.crewHired}</output> seamen at £${D.CREW_WAGE} each for the voyage
          <input type="range" min="${ship.crewMin}" max="${ship.crewMax}" value="${s.crewHired}" data-in="crew" data-f="crew" data-testid="ac-crew-range-1"></label>
          <p class="fine">They eat from your stores. A short-handed ship is slow, and slower still when men fall sick.</p>` : "");
    },
    3: (s) => {
      const ship = E.ship(s), n = E.setupPassengers(s);
      return master(`"There are berths for ${ship.berths}. I can stow as many as ${E.capacity(s)} if they lie close, but crowded ships breed fever. You have ${n} so far${n < D.PASSENGERS_MIN ? ", and I will not cross with fewer than " + D.PASSENGERS_MIN : ""}."`) +
        (ui.note ? `<p class="note" role="status" data-testid="ac-note-p-1">${esc(ui.note)}</p>` : "") +
        `<h3>Companies seeking passage</h3><table class="tbl dock"><tbody>${s.dock.groups.map((g) => {
          const def = D.GROUPS.find((x) => x.type === g.type);
          const st = g.status;
          return `<tr class="${st}"><td><strong>${esc(g.title)}</strong><br><span class="fine">${def.label}, under ${esc(g.head)}. ${def.blurb}</span></td>
            <td class="n">${g.size} souls</td><td class="n">£${g.offer} a head<br><span class="fine">£${g.size * g.offer} in all</span></td>
            <td class="acts">${st === "left" ? "<em>Gone elsewhere</em>" : st === "aboard" ? `<em class="ok">Aboard</em> ${btn("Put ashore", "gdrop", g.id, { cls: "sm" })}` : btn("Take aboard", "gtake", g.id, { cls: "sm" }) + (g.asked ? "" : btn("Ask for more", "ghaggle", g.id, { cls: "sm" }))}</td></tr>`;
        }).join("")}</tbody></table>
        <h3>Persons of skill</h3><table class="tbl dock"><tbody>${s.dock.skilled.map((k) => {
          const t = byId(D.TRADES, k.trade);
          const terms = k.terms.kind === "free" ? "Asks a free passage" : k.terms.kind === "wage" ? "Asks £" + k.terms.amount + " wages" : "Will pay £" + k.terms.amount;
          return `<tr class="${k.status}"><td><strong>${esc(k.name)}</strong>, ${t.name.toLowerCase().replace("banks", "Banks")}<br><span class="fine">${t.blurb}</span></td><td class="n">${terms}</td>
            <td class="acts">${k.status === "aboard" ? `<em class="ok">Aboard</em> ${btn("Put ashore", "ktoggle", k.id, { cls: "sm" })}` : btn("Take aboard", "ktoggle", k.id, { cls: "sm" })}</td></tr>`;
        }).join("")}</tbody></table>`;
    },
    4: (s) => {
      const bg = byId(D.BACKGROUNDS, s.leader.bg);
      return master("\"I have known voyages ruined for want of twenty pounds' worth of beer, and others ruined by the debt they sailed under. The merchants' freight pays well, and takes room in the hold that victuals might have had.\"") +
        `<h3>A loan from the merchants</h3><label class="field range">Borrow <output data-out="loan">£${s.loan}</output> (they will lend a ${bg.name.toLowerCase()} up to £${bg.loanMax})
          <input type="range" min="0" max="${bg.loanMax}" step="10" value="${s.loan}" data-in="loan" data-f="loan" data-testid="ac-loan-range-1"></label>
        <p class="fine">To be repaid with a quarter added. Whatever you cannot repay from money in hand at the voyage's end counts double against your score.</p>
        <h3>Freight for merchants</h3><table class="tbl dock"><tbody>${s.cargoOffers.map((c) => `<tr class="${c.taken ? "aboard" : ""}"><td><strong>${c.tons} tons of ${c.what}</strong><br><span class="fine">£${Math.round(c.fee / 2)} paid now. Delivered sound, it adds ${c.fee} to your score; lost, it takes ${c.fee} away.</span></td>
          <td class="acts">${c.taken ? `<em class="ok">Stowed</em> ${btn("Refuse it", "cargo", c.id, { cls: "sm" })}` : btn("Carry it", "cargo", c.id, { cls: "sm" })}</td></tr>`).join("")}</tbody></table>`;
    },
    5: (s) => {
      const port = byId(D.PORTS, s.port), ship = E.ship(s), adv = ui.advice;
      let cat = "";
      const rows = D.GOODS.map((g) => {
        const q = s.buy[g.id] || 0;
        const head = g.cat !== cat ? `<tr class="cat"><th colspan="${adv ? 5 : 4}">${(cat = g.cat)}</th></tr>` : "";
        return head + `<tr><td><strong>${g.name}</strong><br><span class="fine">${g.note}</span></td><td class="n">£${g.price} the ${g.unit}</td>
          <td class="qty"><button type="button" class="btn sm" data-act="qty" data-arg="${g.id}:-1" data-f="qm-${g.id}" aria-label="One fewer ${g.name}">−</button><input type="number" min="0" max="${g.max || 999}" value="${q}" data-in="buy" data-id="${g.id}" data-f="buy-${g.id}" aria-label="${g.name}, number of ${g.unit}s" data-testid="ac-buy-${g.id}-number-1"><button type="button" class="btn sm" data-act="qty" data-arg="${g.id}:1" data-f="qp-${g.id}" aria-label="One more ${g.name}">+</button></td>
          <td class="n">${q ? "£" + q * g.price : ""}</td>${adv ? `<td class="n adv">${adv.items[g.id] || "none"}</td>` : ""}</tr>`;
      }).join("");
      return master(adv ? `"For ${adv.people} mouths and a passage of ${adv.days} days, with something in hand, I should lay in what I have marked. It is a rule of thumb, mind, and no more. ${(s.buy.lemon || 0) ? "" : "Lemons? I never carried them. The East India men talk of them."}"` : "\"The chandler will sell you anything and tell you nothing. Ask me, if you want to know what a voyage like this eats.\"") +
        `<p class="fine">${port.price < 1 ? "London chandlers undercut the outports: a tenth comes off the whole bill." : port.price > 1 ? "Plymouth knows you have nowhere else to buy: fifteen in the hundred goes on the whole bill." : "Southampton prices are as marked."} Hold: <strong data-testid="ac-hold-strong-1">${E.holdUsed(s).toFixed(1)}</strong> of ${ship.hold} tons.</p>
        <div class="row">${btn("Ask the master", "advise", null, { id: "ask-the-master" })}${adv ? btn("Lay in what he says", "takeadvice", null, { id: "take-advice" }) : ""}</div>
        <table class="tbl shop"><thead><tr><th>Item</th><th class="n">Price</th><th>Quantity</th><th class="n">Cost</th>${adv ? '<th class="n">Master says</th>' : ""}</tr></thead><tbody>${rows}</tbody></table>`;
    },
    6: (s) => {
      const ship = E.ship(s), port = byId(D.PORTS, s.port), dest = byId(D.DESTS, s.dest), probs = E.sailProblems(s);
      const people = E.setupPassengers(s) + s.crewHired;
      const food = D.FOODS.reduce((a, f) => a + (s.buy[f] || 0) * 100, 0), drink = ((s.buy.beer || 0) + (s.buy.water || 0)) * 250;
      return master(probs.length ? "\"We are not ready for sea. See to what is written below.\"" : `"All's aboard that's coming aboard. Give the word and we will warp out on the next tide."`) +
        `<table class="tbl"><tbody>
          <tr><th>Leader</th><td>${esc(s.leader.name || "?")}, ${byId(D.BACKGROUNDS, s.leader.bg).name.toLowerCase()}</td></tr>
          <tr><th>Voyage</th><td>${port.name} to ${dest.name}, by ${D.ROUTES[s.route].name.toLowerCase()}, in ${D.MONTHS[s.month]} 1620</td></tr>
          <tr><th>Ship</th><td>The <em>${esc(s.shipName)}</em>, ${ship.name.toLowerCase()}, with ${s.crewHired} seamen</td></tr>
          <tr><th>Company</th><td>${E.setupPassengers(s)} passengers for ${ship.berths} berths</td></tr>
          <tr><th>Victuals</th><td>Food for about ${Math.floor(food / people)} days and drink for about ${Math.floor(drink / people)} days at the full allowance. The master reckons the passage at ${E.estDays(s)} days.</td></tr>
        </tbody></table>
        ${s.quick ? `<p class="note" role="status" data-testid="ac-quick-note-p-1">All of this was chosen for you at random. Weigh anchor as you are, or go back through the steps and change anything you like.</p>` : ""}
        ${probs.length ? `<ul class="problems" data-testid="ac-problems-ul-1">${probs.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}`;
    },
  };
  const setupScreen = () => {
    const s = G, i = s.step;
    if (i >= 3 && !s.dock) E.makeDock(s);
    if (i >= 4 && !s.cargoOffers) E.makeCargo(s);
    keyN = 0;
    const body = setupBody[i](s);
    const last = i === STEPS.length - 1, blocked = (i === 0 && !s.leader.name.trim()) || (i === 2 && !s.shipId) || (last && E.sailProblems(s).length > 0);
    return `<main class="setup" data-testid="ac-setup-main-1">
      <ol class="steps">${STEPS.map((t, k) => `<li class="${k === i ? "on" : k < i ? "done" : ""}">${t}</li>`).join("")}</ol>
      <div class="cols ${i < 2 ? "one" : ""}"><section class="main"><h2 data-testid="ac-step-h2-1">${STEPS[i]}</h2>${body}</section>${i < 2 ? "" : sidePanel(s)}</div>
      <div class="nav">${btn(i === 0 ? "Abandon" : "Back", i === 0 ? "title" : "back", null, { id: "back" })}${btn(last ? "Weigh anchor" : "Next", last ? "sail" : "next", null, { def: true, off: blocked, id: last ? "weigh-anchor" : "next", cls: "primary" })}</div></main>`;
  };

  // ---------- voyage ----------
  const chartFor = (s) => ART.chart({ from: E.reckoned(s), path: s.path, track: s.track, at: s.end ? null : E.reckoned(s), err: s.navErr, dest: byId(D.DESTS, s.dest), ports: [] });
  const tabs = {
    company: (s) => `<table class="tbl tight"><thead><tr><th>Company</th><th class="n">Aboard</th><th class="n">Sick</th><th class="n">Dead</th></tr></thead><tbody>
      <tr><td><strong>${esc(s.leader.name)}</strong>, leader</td><td class="n">1</td><td class="n">${s.leaderSick > 0 ? 1 : ""}</td><td></td></tr>
      ${s.groups.filter((g) => g.kind === "group").map((g) => `<tr><td>${esc(g.title)}<br><span class="fine">${esc(g.head)}${g.headAlive ? "" : " †"}</span></td><td class="n">${g.n}</td><td class="n">${E.sickTotal(g) || ""}</td><td class="n">${g.dead || ""}</td></tr>`).join("")}
      ${s.groups.filter((g) => g.kind === "skilled").map((g) => `<tr><td>${esc(g.head)}, ${g.title.toLowerCase().replace("banks", "Banks")}</td><td class="n" colspan="3">${g.dead ? "Dead †" : g.landed ? "Left ashore" : E.sickTotal(g) ? "Sick" : "Well"}</td></tr>`).join("")}
      <tr><td>The ship's company (seamen)</td><td class="n">${s.crew.n}</td><td class="n">${E.sickTotal(s.crew) || ""}</td><td class="n">${s.crew.dead || ""}</td></tr></tbody></table>`,
    stores: (s) => {
      const st = s.stores, b = (n, per) => (n / per).toFixed(1);
      return `<table class="tbl tight"><tbody>
        <tr><th colspan="2">Victuals: about ${foodDays(s)} days at this allowance</th></tr>
        <tr><td>Ship's biscuit</td><td class="n">${b(st.biscuit, 100)} barrels</td></tr><tr><td>Salt meat and fish</td><td class="n">${b(st.meat, 100)} barrels</td></tr>
        <tr><td>Peas and oatmeal</td><td class="n">${b(st.peas, 100)} barrels</td></tr><tr><td>Cheese and butter</td><td class="n">${b(st.cheese, 100)} barrels</td></tr>
        <tr><td>Roots, greens and fruit</td><td class="n">${b(st.fresh, 100)} barrels</td></tr><tr><td>Fresh fish, eggs, milk and meat</td><td class="n">${Math.round(st.catch)} dinners</td></tr>
        <tr><th colspan="2">Drink: about ${drinkDays(s)} days</th></tr>
        <tr><td>Beer${s.age.beer > 60 ? " (souring)" : ""}</td><td class="n">${b(st.beer, 250)} tuns</td></tr><tr><td>Water${s.age.water > 40 ? " (foul)" : s.age.water > 21 ? " (turning)" : " (sweet)"}</td><td class="n">${b(st.water, 250)} tuns</td></tr>
        <tr><th colspan="2">Physic</th></tr><tr><td>Surgeon's chests</td><td class="n">${s.items.chest}</td></tr><tr><td>Juice of lemons</td><td class="n">${b(st.lemon, 400)} casks</td></tr>
        <tr><th colspan="2">Livestock</th></tr><tr><td>Hens (coops), goats, pigs</td><td class="n">${s.animals.hens}, ${s.animals.goat}, ${s.animals.pig}</td></tr><tr><td>Fodder</td><td class="n">${b(s.items.fodder, 30)} bales</td></tr>
        <tr><th colspan="2">Money</th></tr><tr><td>In the chest</td><td class="n">£${s.cash}</td></tr>${s.loan ? `<tr><td>Owed to the merchants</td><td class="n">£${Math.round(s.loan * 1.25)}</td></tr>` : ""}</tbody></table>`;
    },
    ship: (s) => `<table class="tbl tight"><tbody>
      <tr><td>Hull</td><td class="n">${cond(s.ship.hull)} (${pct(s.ship.hull)})</td></tr><tr><td>Masts and rigging</td><td class="n">${cond(s.ship.rig)} (${pct(s.ship.rig)})</td></tr>
      <tr><td>Leak</td><td class="n">${leakWord(s.ship.leak)}</td></tr><tr><td>Pump</td><td class="n">${s.ship.pumpBroken ? "Broken" : "Working"}</td></tr>
      <tr><td>Seamen fit for duty</td><td class="n">${Math.round(E.ableCrew(s))} (she wants ${E.ship(s).crewIdeal})</td></tr>
      <tr><th colspan="2">Spares</th></tr><tr><td>Sailcloth, timber, cordage, pump sets</td><td class="n">${s.items.sailcloth}, ${s.items.timber}, ${s.items.cordage}, ${s.items.pump}</td></tr>
      <tr><th colspan="2">Arms</th></tr><tr><td>Guns, muskets, powder barrels</td><td class="n">${s.guns}, ${s.items.musket}, ${s.items.powder}</td></tr><tr><td>Fishing lines</td><td class="n">${s.items.tackle} sets</td></tr>
      ${s.cargo.length ? `<tr><th colspan="2">Freight</th></tr>${s.cargo.map((c) => `<tr><td>${c.tons} tons of ${c.what}</td><td class="n">${c.intact ? "Sound" : "Lost"}</td></tr>`).join("")}` : ""}</tbody></table>`,
  };
  const logHtml = (s, n) => s.log.slice(n ? -n : 0).map((l) => `<li class="k-${l.k}"><span class="d">${l.date}</span> ${esc(l.t)}</li>`).join("");
  const voyageScreen = () => {
    const s = G, c = E.ctx(s);
    const togo = Math.max(0, Math.round((E.remaining(s) - s.navOff) / 15) * 5);
    const seg = (label, opts, cur, act) => `<div class="seg" role="group" aria-label="${label}"><span class="lbl">${label}</span>${opts.map((o) => `<button type="button" class="btn sm ${cur === o[0] ? "on" : ""}" data-act="${act}" data-arg="${o[0]}" data-f="${act}-${o[0]}" aria-pressed="${cur === o[0]}" title="${o[2]}" data-testid="ac-${act}-${o[0]}-button-1">${o[1]}</button>`).join("")}</div>`;
    return `<main class="voyage" data-testid="ac-voyage-main-1">
      <header class="bar"><div><strong>The <em>${esc(s.shipName)}</em></strong> · <span data-testid="ac-date-span-1">${E.dateText(s)}</span> · day <span data-testid="ac-day-span-1">${s.day}</span> · in ${c.reg.name}</div>
        <div class="row">${btn("Sail on <kbd>Space</kbd>", "nextday", null, { id: "next-day", cls: "primary" })}${btn(prefs.sound ? "Sound on" : "Sound off", "sound", null, { id: "sound" })}${btn("Leave", "quit", null, { id: "leave" })}</div></header>
      <div class="chartwrap">${chartFor(s)}</div>
      <dl class="strip">
        <div><dt>Weather</dt><dd>${D.WIND_NAMES[s.wx.str]}${s.wx.str ? ", " + s.wx.dir : ""}${s.wx.rain ? ", rain" : ""} · ${tempWord(s.wx.temp)}</dd></div>
        <div><dt>Day's run</dt><dd>${Math.round(s.lastRun / 3)} leagues</dd></div>
        <div><dt>Reckoned to go</dt><dd>about ${togo} leagues</dd></div>
        <div><dt>Health</dt><dd data-testid="ac-health-dd-1">${E.healthWord(s)}</dd></div>
        <div><dt>Temper</dt><dd data-testid="ac-morale-dd-1">${E.moraleWord(s)}</dd></div>
        <div><dt>Passengers</dt><dd><span data-testid="ac-passengers-span-1">${E.passengers(s)}</span> of ${s.stats.embarked}${E.sickCount(s, false) ? ", " + E.sickCount(s, false) + " sick" : ""}</dd></div>
        <div><dt>Food · drink</dt><dd>${foodDays(s)} · ${drinkDays(s)} days</dd></div>
      </dl>
      <div class="controls">
        ${seg("Sail", [["easy", "Easy", "Slow and safe"], ["full", "Full", "The ordinary press of sail"], ["press", "Press on", "Fast; breaks things in heavy weather"]], s.sail, "setsail")}
        ${seg("Allowance", [["full", "Full", "Everyone eats and drinks their fill"], ["short", "Short", "Two-thirds: stretches the stores, costs health and temper"], ["starve", "Bare", "Enough to keep life in"]], s.rations, "rations")}
        ${btn("Fish", "fish", null, { off: !E.canFish(s), title: "Once a day, in anything up to a fresh breeze", id: "fish" })}${E.canFish(s) ? (E.fishRun(s) ? `<span class="fine fishwhy" data-testid="ac-fish-run-span-1">A shoal is about the ship: the lines will fill today.</span>` : "") : `<span class="fine fishwhy" data-testid="ac-fish-why-span-1">${E.fishWhy(s)}</span>`}
        ${E.canTurnBack(s) ? btn("Put back for England", "askback", null, { id: "turn-back" }) : ""}
      </div>
      <div class="lower">
        <section class="logbox"><h3>The log</h3><ol class="log" data-testid="ac-log-ol-1" aria-live="polite">${logHtml(s, 9)}</ol></section>
        <section class="tabbox"><div class="tabs" role="tablist">${["company", "stores", "ship"].map((t) => `<button type="button" role="tab" class="tab ${ui.tab === t ? "on" : ""}" aria-selected="${ui.tab === t}" data-act="tab" data-arg="${t}" data-f="tab-${t}" data-testid="ac-tab-${t}-button-1">${{ company: "The company", stores: "Stores", ship: "The ship" }[t]}</button>`).join("")}</div>
          <div class="tabpane">${tabs[ui.tab](s)}</div></section>
      </div></main>`;
  };

  // ---------- modals ----------
  const modalHtml = () => {
    const s = G;
    keyN = 0;
    let inner = "";
    if (ui.modal === "confirmNew") inner = `<h2>Begin a new voyage?</h2><p>The voyage in progress will be given up and cannot be recovered.</p><div class="choices">${btn("Begin anew", ui.quick ? "quickyes" : "newyes", null, { key: true, id: "newyes" })}${btn("Keep the voyage I have", "closemodal", null, { key: true, def: true })}</div>`;
    else if (ui.modal === "confirmBack") inner = `<div class="art">${ART.vignette("port")}</div><h2>Put back for England?</h2><p>The master can have her home in about ${Math.max(2, Math.ceil(s.run / 85))} days. She will be repaired and you may buy stores, but the season will be later, some passengers will go ashore for good, and you may do this only once.</p><div class="choices">${btn("Put the ship about", "backyes", null, { key: true })}${btn("Hold the course", "closemodal", null, { key: true, def: true })}</div>`;
    else if (ui.modal === "fish") inner = fishHtml();
    else if (ui.entries && ui.screen === "voyage") inner = entryHtml(s);
    else if (s && s.pending) {
      const p = s.pending;
      inner = `<div class="art">${ART.vignette(p.art)}</div><h2 data-testid="ac-decision-h2-1">${esc(p.title)}</h2><p>${esc(p.text)}</p><div class="choices">${p.choices.map((c, i) => btn(esc(c), "choose", i, { key: true, id: "choice-" + (i + 1) })).join("")}</div>`;
    } else if (s && s.stop && s.phase === "voyage") inner = stopHtml(s);
    if (!inner) return "";
    return `<div class="veil"><div class="modal ${s && s.stop && !s.pending && !ui.modal && !ui.entries ? "wide" : ""}" role="dialog" aria-modal="true" data-testid="ac-modal-div-1">${inner}</div></div>`;
  };
  // The day's log entries, shown one day at a time. Space puts them away and sails the next day.
  const entryHtml = (s) => {
    const es = ui.entries, has = (k) => es.some((l) => l.k === k);
    const art = has("death") ? "burial" : s.end ? (s.end.kind === "arrived" ? "landfall" : "storm") : has("port") || s.stop ? "port" : s.wx.str >= 4 ? "storm" : s.wx.str === 0 ? "calm" : "sail";
    const waits = s.end || s.pending || s.stop; // something else follows before another day can pass
    return `<div class="art">${ART.vignette(art)}</div><p class="over">The log of the <em>${esc(s.shipName)}</em></p><h2 class="entryhead" data-testid="ac-entry-h2-1">${es[0].date} 1620${es[0].day ? " · day " + es[0].day : ""}</h2>
      <div class="entries" data-testid="ac-entry-div-1" aria-live="polite">${es.map((l) => `<p class="k-${l.k}">${esc(l.t)}</p>`).join("")}</div>
      <div class="choices rowwrap">${btn((waits ? "Continue" : "Next day") + " <kbd>Space</kbd>", "nextday", null, { id: "entry-next", cls: "primary", def: true })}${waits ? "" : btn("Stay on deck <kbd>Esc</kbd>", "closeentry", null, { id: "entry-close" })}</div>`;
  };
  const stopHtml = (s) => {
    const def = E.stopDef(s), sick = s.groups.reduce((a, g) => a + E.sickTotal(g), 0);
    const rows = Object.keys(def.goods).filter((id) => def.goods[id] > 0).map((id) => {
      const g = byId(D.GOODS, id);
      const have = id in s.stores ? (s.stores[id] / (g.amount || 1)).toFixed(1) : id in s.animals ? s.animals[id] : id === "fodder" ? (s.items.fodder / 30).toFixed(1) : s.items[id];
      return `<tr><td>${g.name}</td><td class="n">${have}</td><td class="n">£${E.stopPrice(s, id, 1)} the ${g.unit}</td><td class="acts">${btn("Buy 1", "sbuy", id + ":1", { cls: "sm" })}${btn("Buy 5", "sbuy", id + ":5", { cls: "sm" })}</td></tr>`;
    }).join("");
    return `<div class="stophead"><div class="art">${ART.vignette("port")}</div><div><h2 data-testid="ac-stop-h2-1">At anchor: ${esc(def.name)}</h2><p>${def.blurb} The water casks have been filled. ${def.due ? "Harbour dues are £" + def.due + " a day." : ""}</p>
      <p><strong>£${s.cash}</strong> in the chest · food for ${foodDays(s)} days, drink for ${drinkDays(s)} · hold ${E.holdNow(s).toFixed(1)} of ${E.ship(s).hold} tons · ${E.dateText(s)}</p>
      ${ui.note ? `<p class="note" role="status">${esc(ui.note)}</p>` : ""}</div></div>
      <table class="tbl tight shop"><thead><tr><th>To be had here</th><th class="n">Aboard</th><th class="n">Price</th><th></th></tr></thead><tbody>${rows}</tbody></table>
      <div class="choices rowwrap">
        ${s.stop.id === "home" ? "" : btn("Rest a day", "srest", 1, { key: true }) + btn("Rest three days", "srest", 3, { key: true })}
        ${btn("Careen and repair (3 days, £" + E.repairCost(s) + ")", "srepair", null, { key: true, off: s.ship.hull > 94 && s.ship.rig > 94 && s.ship.leak < 1 })}
        ${s.stop.id === "home" ? "" : btn(sick ? "Land the " + sick + " sick" : "Land the sick (none)", "sland", null, { key: true, off: !sick })}
        ${btn("Weigh anchor", "sleave", null, { key: true, def: true, cls: "primary", id: "leave-port" })}
      </div>`;
  };

  // ---------- the fishing game ----------
  const fishHtml = () => {
    const f = ui.fish;
    if (f.done) return `<div class="art">${ART.vignette("fishing")}</div><h2>The catch</h2><p>${f.caught ? f.caught + " good fish came over the rail" : "Nothing took the hook"}: ${E.fishYield(G, Math.min(10, f.caught))} dinners for the company.</p><div class="choices">${btn("Back to the ship's business", "fishdone", null, { key: true, def: true, id: "fish-done" })}</div>`;
    return `<h2>Lines over the side</h2><p class="fine">A shadow under the float means a fish at the bait. Press <kbd>Space</kbd> or click the water to strike. Strike at nothing and you frighten them off.</p>
      <canvas id="fishc" width="640" height="300" data-testid="ac-fishing-canvas-1" aria-label="Fishing: press Space to strike when a fish is at the hook"></canvas>
      <div class="choices rowwrap">${btn("Strike <kbd>Space</kbd>", "strike", null, { id: "strike", cls: "primary" })}${btn("Leave it to the hands", "fishskip", null, { id: "fish-skip" })}</div>`;
  };
  const startFishing = () => {
    ui.fish = { t0: performance.now(), dur: 30000, fish: [], caught: 0, lock: 0, next: 400, last: performance.now(), splash: 0, done: false };
    ui.modal = "fish"; render();
    requestAnimationFrame(fishFrame);
  };
  const HOOK = { x: 320, y: 196 };
  const atHook = (f) => Math.abs(f.x - HOOK.x) < 20 && Math.abs(f.y - HOOK.y) < 26;
  const strike = () => {
    const f = ui.fish, now = performance.now();
    if (!f || f.done || now < f.lock) return;
    const hit = f.fish.find(atHook);
    if (hit) { f.fish.splice(f.fish.indexOf(hit), 1); f.caught++; f.splash = now + 350; sound("creak"); }
    else { f.lock = now + 700; f.fish.forEach((x) => { x.v *= 2.3; }); }
  };
  const fishFrame = (now) => {
    const f = ui.fish, cv = document.getElementById("fishc");
    if (!f || f.done || ui.modal !== "fish" || !cv) return;
    const dt = Math.min(0.05, (now - f.last) / 1000); f.last = now;
    const left = f.dur - (now - f.t0);
    if (left <= 0) { f.done = true; render(); return; }
    f.next -= dt * 1000;
    if (f.next <= 0) { const dir = Math.random() < 0.5 ? 1 : -1; f.fish.push({ x: dir > 0 ? -30 : 670, y: 150 + Math.random() * 110, v: dir * (70 + Math.random() * 100), s: 0.8 + Math.random() * 0.7 }); f.next = 700 + Math.random() * 1000; }
    f.fish.forEach((x) => { x.x += x.v * dt; if (Math.abs(x.x - HOOK.x) < 90 && Math.abs(x.v) < 190) x.y += (HOOK.y - x.y) * dt * 1.6; });
    f.fish = f.fish.filter((x) => x.x > -50 && x.x < 690);
    const g = cv.getContext("2d"), bite = f.fish.some(atHook);
    g.fillStyle = "#e9dab4"; g.fillRect(0, 0, 640, 300);
    g.fillStyle = "#b9c7ba"; g.fillRect(0, 96, 640, 204);
    g.strokeStyle = "#3b2a1a"; g.lineWidth = 1;
    for (let r = 0; r < 5; r++) { g.beginPath(); for (let x = -20; x < 660; x += 8) { const y = 100 + r * 42 + Math.sin(x / 26 + now / 700 + r) * 3; x === -20 ? g.moveTo(x, y) : g.lineTo(x, y); } g.globalAlpha = 0.5 - r * 0.08; g.stroke(); }
    g.globalAlpha = 1;
    g.fillStyle = "#6b4a2b"; g.fillRect(0, 40, 640, 22); g.strokeRect(0, 40, 640, 22);
    for (let x = 30; x < 640; x += 60) { g.fillRect(x, 62, 9, 34); g.strokeRect(x, 62, 9, 34); }
    const bob = bite ? Math.sin(now / 40) * 5 : Math.sin(now / 400) * 1.5;
    g.beginPath(); g.moveTo(HOOK.x, 40); g.lineTo(HOOK.x, HOOK.y); g.stroke();
    g.fillStyle = "#8c2f1b"; g.beginPath(); g.arc(HOOK.x, 98 + bob, 6, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.arc(HOOK.x + 4, HOOK.y, 4, 0, Math.PI); g.stroke();
    f.fish.forEach((x) => {
      const d = x.v > 0 ? 1 : -1, w = 18 * x.s, h = 7 * x.s;
      g.fillStyle = atHook(x) ? "#3b2a1a" : "rgba(59,42,26,.55)";
      g.beginPath(); g.ellipse(x.x, x.y, w, h, 0, 0, 7); g.fill();
      g.beginPath(); g.moveTo(x.x - d * w, x.y); g.lineTo(x.x - d * (w + 11 * x.s), x.y - 7 * x.s); g.lineTo(x.x - d * (w + 11 * x.s), x.y + 7 * x.s); g.closePath(); g.fill();
    });
    if (now < f.splash) { g.strokeStyle = "#3b2a1a"; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(HOOK.x, 96); g.lineTo(HOOK.x + (i - 2.5) * 10, 70 + Math.abs(i - 2.5) * 5); g.stroke(); } }
    if (now < f.lock) { g.fillStyle = "#8c2f1b"; g.font = "italic 18px 'IM Fell English', serif"; g.fillText("You struck at nothing. They scatter.", 190, 284); }
    g.fillStyle = "#3b2a1a"; g.font = "18px 'IM Fell English', serif";
    g.fillText("Fish landed: " + f.caught, 14, 26); g.fillText("Time: " + Math.ceil(left / 1000), 560, 26);
    requestAnimationFrame(fishFrame);
  };

  // ---------- the end ----------
  const endScreen = () => {
    const s = G, sc = E.score(s), arrived = s.end.kind === "arrived";
    const list = load(SCORES) || [];
    return `<main class="end" data-testid="ac-end-main-1">
      <div class="endhead"><div class="art">${ART.vignette(arrived ? "landfall" : s.end.kind === "seized" ? "sail" : s.end.kind === "abandoned" ? "port" : "storm")}</div>
        <div><p class="over">${arrived ? "Landfall at " + esc(s.end.place) : "The voyage of the " + esc(s.shipName)}</p><h1 data-testid="ac-end-h1-1">${sc.grade}</h1><p>${esc(s.end.text)}</p></div></div>
      <div class="cols2"><section><h3>The company</h3>
        <table class="tbl tight"><thead><tr><th></th><th class="n">Embarked</th><th class="n">Died</th><th class="n">Put ashore</th><th class="n">${arrived ? "Landed" : "Living"}</th></tr></thead><tbody>
        <tr><td>${esc(s.leader.name)}, leader</td><td class="n">1</td><td></td><td></td><td class="n">1</td></tr>
        ${s.groups.map((g) => `<tr><td>${g.kind === "skilled" ? esc(g.head) + ", " + g.title.toLowerCase().replace("banks", "Banks") : esc(g.title)}</td><td class="n">${g.start}</td><td class="n">${g.dead || ""}</td><td class="n">${g.landed || ""}</td><td class="n">${g.n}</td></tr>`).join("")}
        <tr><td>Seamen</td><td class="n">${s.crew.start}</td><td class="n">${s.crew.dead || ""}</td><td></td><td class="n">${s.crew.n}</td></tr></tbody></table>
        <p class="fine">${s.day} days out. ${s.stats.storms} storm${s.stats.storms === 1 ? "" : "s"} weathered${s.stats.born ? ", " + s.stats.born + " born at sea" : ""}${s.stats.fights ? ", " + s.stats.fights + " fight" + (s.stats.fights > 1 ? "s" : "") : ""}.</p></section>
      <section><h3>The reckoning</h3><table class="tbl tight score"><tbody>
        ${sc.lines.concat(sc.after).map((l) => `<tr><td>${esc(l.label)}</td><td class="n ${l.pts < 0 ? "neg" : ""}">${l.pts}</td></tr>`).join("")}
        <tr class="total"><td>Score</td><td class="n" data-testid="ac-score-td-1">${sc.total}</td></tr></tbody></table>
        ${list.length ? `<h3>The roll of voyages</h3><ol class="roll">${list.map((r) => `<li>${esc(r.name)}, the <em>${esc(r.ship)}</em>, ${esc(r.dest)}: ${r.alive} of ${r.embarked} · <strong>${r.score}</strong></li>`).join("")}</ol>` : ""}</section></div>
      <div class="nav">${btn("Save a card of this voyage", "card", null, { id: "save-card" })}${btn("Begin a new voyage", "newyes", null, { key: 1, def: true, cls: "primary", id: "new-voyage" })}${btn("Title", "title", null, { id: "to-title" })}</div>
      <section><h3>The ship's log</h3><ol class="log full" data-testid="ac-full-log-ol-1">${logHtml(s, 0)}</ol></section>${credits}</main>`;
  };
  const recordScore = () => {
    if (G.scored) return;
    G.scored = true;
    const sc = E.score(G), list = load(SCORES) || [];
    list.push({ name: G.leader.name, ship: G.shipName, dest: byId(D.DESTS, G.dest).short, alive: sc.alive, embarked: G.stats.embarked, days: G.day, score: sc.total });
    list.sort((a, b) => b.score - a.score);
    store(SCORES, list.slice(0, 10)); save();
  };
  const saveCard = () => {
    const s = G, sc = E.score(s), cv = document.createElement("canvas"), g = cv.getContext("2d");
    cv.width = 1200; cv.height = 630;
    const img = new Image();
    img.onload = () => {
      g.fillStyle = "#e9dab4"; g.fillRect(0, 0, 1200, 630);
      g.strokeStyle = "#3b2a1a"; g.lineWidth = 5; g.strokeRect(14, 14, 1172, 602); g.lineWidth = 1.5; g.strokeRect(26, 26, 1148, 578);
      g.drawImage(img, 620, 150, 540, 312);
      g.fillStyle = "#3b2a1a"; g.textBaseline = "alphabetic";
      g.font = "64px 'IM Fell English SC', 'IM Fell English', serif"; g.fillText("Atlantic Crossing", 60, 118);
      g.font = "italic 30px 'IM Fell English', serif"; g.fillText("The " + s.shipName + ", " + byId(D.PORTS, s.port).name + " to " + byId(D.DESTS, s.dest).short + ", " + s.date.y, 62, 168);
      g.font = "44px 'IM Fell English', serif"; g.fillStyle = "#8c2f1b"; g.fillText(sc.grade, 60, 258);
      g.fillStyle = "#3b2a1a"; g.font = "34px 'Crimson Text', serif";
      [sc.alive + " of " + s.stats.embarked + " passengers landed alive", s.day + " days at sea, " + s.stats.storms + " storm" + (s.stats.storms === 1 ? "" : "s"), "Led by " + s.leader.name + ", " + byId(D.BACKGROUNDS, s.leader.bg).name.toLowerCase()].forEach((t, i) => g.fillText(t, 62, 330 + i * 50));
      g.font = "76px 'IM Fell English', serif"; g.fillText("Score " + sc.total, 60, 540);
      g.font = "italic 22px 'Crimson Text', serif"; g.fillText("danielchesla.com/atlantic-crossing", 62, 584);
      cv.toBlob((blob) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "atlantic-crossing-" + slug(s.shipName) + ".png"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }, "image/png");
    };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(ART.title());
  };

  // ---------- render ----------
  const render = () => {
    const act = document.activeElement, fkey = act && act.dataset ? act.dataset.f : null;
    let caret = null;
    try { if (act && act.type === "text") caret = act.selectionStart; } catch (e) { /* not a text field */ }
    keyN = 0;
    if (G && G.end && ui.screen === "voyage" && !ui.entries) { ui.screen = "end"; recordScore(); }
    const html = ui.screen === "title" ? titleScreen() : ui.screen === "page" ? pageScreen() : ui.screen === "setup" ? setupScreen() : ui.screen === "end" ? endScreen() : voyageScreen();
    app.innerHTML = html + (ui.screen === "voyage" || ui.modal ? modalHtml() : "");
    document.body.dataset.screen = ui.screen;
    const veil = app.querySelector(".veil");
    let target = fkey ? (veil || app).querySelector(`[data-f="${CSS.escape(fkey)}"]`) : null;
    if (!target && veil) target = veil.querySelector("[data-default]") || veil.querySelector("button");
    if (target && !target.disabled) { target.focus({ preventScroll: true }); if (caret !== null) { try { target.setSelectionRange(caret, caret); } catch (e) { /* ignore */ } } }
  };

  // ---------- the clock ----------
  const blocked = () => !G || G.phase !== "voyage" || G.pending || G.stop || G.end || ui.modal || ui.entries || ui.screen !== "voyage";
  const cue = (entries) => {
    if (G.end) return sound(G.end.kind === "arrived" ? "tune" : "knell");
    if (entries.some((l) => l.k === "death")) return sound("knell");
    if (G.pending) return sound(G.pending.id === "storm" ? "wind" : "bell");
    if (G.wx.str >= 4) return sound("wind");
    if (entries.some((l) => l.k === "bad")) return sound("creak");
  };

  // ---------- actions ----------
  const ACT = {
    title: () => { ui.screen = "title"; ui.modal = null; ui.entries = null; },
    page: (a) => { ui.screen = "page"; ui.page = a; },
    new: () => { const sv = load(SAVE); ui.quick = false; if (sv && sv.phase !== "ended") ui.modal = "confirmNew"; else ACT.newyes(); },
    quick: () => { const sv = load(SAVE); ui.quick = true; if (sv && sv.phase !== "ended") ui.modal = "confirmNew"; else ACT.quickyes(); },
    quickyes: () => {
      G = E.quickStart(); G.step = STEPS.length - 1; G.quick = true;
      ui.screen = "setup"; ui.modal = null; ui.advice = null; ui.entries = null; window.scrollTo(0, 0);
      ui.note = "";
      save();
    },
    newyes: () => { G = E.newGame(); ui.screen = "setup"; ui.modal = null; ui.advice = null; ui.note = ""; ui.entries = null; save(); },
    continue: () => { G = load(SAVE); if (!G) return ACT.newyes(); ui.modal = null; ui.entries = null; ui.screen = G.phase === "setup" ? "setup" : G.phase === "ended" ? "end" : "voyage"; },
    closemodal: () => { ui.modal = null; },
    back: () => { G.step = Math.max(0, G.step - 1); ui.note = ""; },
    next: () => { G.step = Math.min(STEPS.length - 1, G.step + 1); ui.note = ""; window.scrollTo(0, 0); },
    bg: (a) => { G.leader.bg = a; E.setLoan(G, G.loan); },
    port: (a) => { if (G.port !== a) { G.port = a; G.dock = null; } },
    dest: (a) => { G.dest = a; }, route: (a) => { G.route = a; }, month: (a) => { G.month = +a; },
    ship: (a) => { E.charter(G, a); },
    gtake: (a) => { ui.note = E.acceptGroup(G, a); }, gdrop: (a) => { E.dismissGroup(G, a); ui.note = ""; },
    ghaggle: (a) => { const r = E.haggle(G, a); ui.note = r ? r.text : ""; },
    ktoggle: (a) => { ui.note = E.toggleSkilled(G, a); },
    cargo: (a) => { E.toggleCargo(G, a); },
    qty: (a) => { const [id, d] = a.split(":"); E.setBuy(G, id, (G.buy[id] || 0) + +d); },
    advise: () => { ui.advice = E.advice(G); },
    takeadvice: () => { const adv = E.advice(G); ui.advice = adv; Object.keys(adv.items).forEach((id) => E.setBuy(G, id, adv.items[id])); },
    sail: () => { if (E.sailProblems(G).length) return; E.startVoyage(G); ui.screen = "voyage"; ui.tab = "company"; window.scrollTo(0, 0); sound("bell"); },
    nextday: () => { ui.entries = null; if (!blocked()) E.advanceDay(G); },
    closeentry: () => { ui.entries = null; },
    sound: () => { prefs.sound = !prefs.sound; store(PREFS, prefs); if (prefs.sound) sound("bell"); },
    quit: () => { ui.entries = null; ui.screen = "title"; },
    tab: (a) => { ui.tab = a; },
    setsail: (a) => { E.setSail(G, a); }, rations: (a) => { E.setRations(G, a); },
    choose: (a) => { ui.note = ""; E.resolve(G, +a); },
    fish: () => { if (E.canFish(G)) { startFishing(); return true; } },
    strike: () => { strike(); return true; },
    fishskip: () => { ui.modal = null; ui.fish = null; E.applyCatch(G, -1); },
    fishdone: () => { const n = Math.min(10, ui.fish.caught); ui.modal = null; ui.fish = null; E.applyCatch(G, n); },
    askback: () => { ui.modal = "confirmBack"; },
    backyes: () => { ui.modal = null; E.turnBack(G); },
    sbuy: (a) => { const [id, q] = a.split(":"); ui.note = E.stopBuy(G, id, +q); save(); render(); return true; },
    srest: (a) => { E.stopRest(G, +a); }, srepair: () => { ui.note = E.stopRepair(G); save(); render(); return true; },
    sland: () => { E.stopLandSick(G); }, sleave: () => { E.leaveStop(G); },
    card: () => { saveCard(); return true; },
  };
  const run = (act, arg) => {
    if (!ACT[act]) return;
    const game = G, n0 = G && G.log ? G.log.length : 0;
    const handled = ACT[act](arg);
    // whatever the action wrote in the log is shown as a pop-up
    if (G && G === game && G.log && G.log.length > n0 && ui.screen === "voyage") { ui.entries = G.log.slice(n0); cue(ui.entries); }
    if (!handled) { save(); render(); }
  };

  app.addEventListener("click", (e) => {
    const cv = e.target.closest("#fishc"); if (cv) { strike(); return; }
    const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
    run(b.dataset.act, b.dataset.arg);
  });
  app.addEventListener("input", (e) => {
    const t = e.target, kind = t.dataset.in;
    if (!kind || !G) return;
    if (kind === "name") { G.leader.name = t.value; save(); const nx = app.querySelector('[data-act="next"]'); if (nx) nx.disabled = !t.value.trim(); }
    else if (kind === "crew") { E.setCrew(G, +t.value); app.querySelector('[data-out="crew"]').textContent = G.crewHired; }
    else if (kind === "loan") { E.setLoan(G, +t.value); app.querySelector('[data-out="loan"]').textContent = "£" + G.loan; }
  });
  app.addEventListener("change", (e) => {
    const t = e.target, kind = t.dataset.in;
    if (!kind || !G) return;
    if (kind === "buy") E.setBuy(G, t.dataset.id, +t.value);
    if (kind !== "name") { save(); render(); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const typing = e.target.matches && e.target.matches("input[type=text], input[type=number]");
    const layer = app.querySelector(".veil") || app;
    if (e.key === " " || e.code === "Space") {
      if (typing) return;
      if (ui.modal === "fish" && ui.fish && !ui.fish.done) { e.preventDefault(); strike(); return; }
      if (ui.screen === "voyage" && !ui.modal && (ui.entries || !app.querySelector(".veil"))) { e.preventDefault(); if (!e.repeat) run("nextday"); }
      return;
    }
    if (e.key === "Enter") {
      if (e.target.matches && e.target.matches("button, a")) return;
      const d = layer.querySelector("[data-default]:not([disabled])");
      if (d) { e.preventDefault(); d.click(); }
      return;
    }
    if (e.key === "Escape" && (ui.modal === "confirmNew" || ui.modal === "confirmBack")) { run("closemodal"); return; }
    if (e.key === "Escape" && ui.entries && !ui.modal && G && !G.end && !G.pending && !G.stop) { run("closeentry"); return; }
    if (!typing && /^[1-9]$/.test(e.key)) { const b = layer.querySelector(`[data-key="${e.key}"]:not([disabled])`); if (b) { e.preventDefault(); b.click(); } }
  });
  document.addEventListener("keyup", (e) => { // a focused button would otherwise fire on Space as well
    if ((e.key === " " || e.code === "Space") && (ui.screen === "voyage" || ui.modal === "fish") && !(e.target.matches && e.target.matches("input"))) e.preventDefault();
  });

  AC.debug = { state: () => G, ui };
  const ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  render();
  ready.then(render);
})();
