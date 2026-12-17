/* Atlantic Crossing: events and decisions. (c) Daniel Chesla. All rights reserved.
   news events happen and are logged; ask/answer events stop the voyage for a decision. */
(function (root) {
  "use strict";
  const NODE = typeof module === "object" && module.exports;
  const E = NODE ? require("./engine.js") : root.AC.ENGINE;
  const { D, rf, ri, pick, chance, clamp, binom, byId, numWord, lower, firstName, emptySick, log, addMorale, damage, loseStore, kill, killRandom, hurtRandom, sickTotal, dist } = E._h;
  const add = (ev) => E.events.push(ev);
  const unit = (s, id) => E.units(s).find((u) => u.id === id);
  const randomUnit = (s, crewWeight) => {
    const us = E.units(s).filter((u) => u.n > 0);
    const w = us.map((u) => u.n * (u.kind === "crew" ? crewWeight : 1));
    let r = rf() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < us.length; i++) { if (r < w[i]) return us[i]; r -= w[i]; }
    return us[0];
  };
  const oneOf = (u) => (u.kind === "crew" ? "one of the seamen" : u.kind === "skilled" ? u.head : "one of " + lower(u.title));
  const coop = (s) => (E.hasSkill(s, "cooper") ? 0.5 : 1);

  // ================= decisions the voyage itself brings on =================
  add({
    id: "storm",
    ask(s) {
      const ship = E.ship(s), hur = s.wx.hurricane;
      const favour = s.ship.hull < 55 || ship.sturdy < 1 || s.wx.dir === "foul" ? 0 : 1;
      return {
        title: hur ? "A hurricane" : "A storm", art: "storm",
        text: (hur ? "The sky to the south-east has gone the colour of copper and the swell is running against the wind. By nightfall it is blowing harder than any man aboard has seen. " : "The glass of the sky has been wrong since dawn. By the first dog watch the wind is shrieking in the shrouds and the seas are grey hills with their tops blown off. ") +
          "The master comes aft with the water running from his coat. \"" + (favour === 0 ? "My counsel is to lie to and let it blow over us. She is not a ship to be driven." : "The wind is with us and she is a stout ship. I would put her before it and run.") + "\"",
        choices: ["Heave to and ride it out", "Run before it", "Press on under sail"],
      };
    },
    answer(s, i) { s.tactic = i; E.stormDay(s, i, false); },
  });

  add({
    id: "stopOffer",
    ask(s, c, stop) {
      const def = D.STOPS[stop];
      if (s.flags.autoStop === stop) {
        s.flags.autoStop = "";
        E.enterStop(s, stop);
        log(s, "Came to anchor at " + def.name + ".", "port");
        return null;
      }
      return {
        title: "Land in sight", art: "port",
        text: "The lookout has raised " + def.name + ". " + def.blurb + " You may put in for water, fresh food and rest, or keep the sea and save the days.",
        choices: ["Put in at " + def.name, "Sail on"], data: { stop },
      };
    },
    answer(s, i, data) {
      const def = D.STOPS[data.stop];
      if (i === 0) { E.enterStop(s, data.stop); log(s, "Came to anchor at " + def.name + ". The casks were filled with sweet water.", "port"); }
      else { s.navOff *= 0.2; s.navErr *= 0.2; log(s, "Passed " + def.name + " without anchoring. The master took a fresh departure from the land.", "event"); }
    },
  });

  add({
    id: "landfall",
    ask(s) {
      const dest = byId(D.DESTS, s.dest);
      if (s.delay > 0) return null;
      if (dest.island && Math.abs(s.navOff) > 60 && !s.flags.searched) {
        s.flags.searched = 1;
        s.delay = Math.min(8, Math.ceil(Math.abs(s.navOff) / 40));
        s.navOff = 0; s.navErr = 15;
        log(s, "By the master's reckoning the island should lie under the bow, and there is nothing but sea. He runs along the latitude to find it, which will cost some days.", "bad");
        return null;
      }
      return {
        title: "The land is near", art: "landfall",
        text: "The lead finds bottom, the sea has changed its colour and there are land birds about the ship. " + dest.short + " cannot be far, but night is coming on" +
          (s.navErr > 60 ? " and the master owns he does not rightly know how far off the shore lies" : "") + ". " +
          (dest.hazard >= 0.35 ? "This is a coast with a bad name for shoals and reefs." : "The approach is said to be a fair one."),
        choices: ["Stand off until daylight", "Feel the way in with the lead", "Run straight in"],
      };
    },
    answer(s, i) {
      const dest = byId(D.DESTS, s.dest);
      s.flags.approach = 1;
      const danger = dest.hazard * (0.5 + s.navErr / 120) * (s.wx.str >= 3 ? 1.5 : 1);
      const risk = clamp(danger * [0.1, 0.35, 0.9][i], 0, 0.85);
      if (!dest.island && chance(Math.min(0.6, s.navErr / 160 + (s.wx.str >= 4 ? 0.2 : 0)))) s.flags.wrongPlace = pick(dest.wrong);
      if (i === 0) { s.delay = 1; log(s, "Stood off and on through the night under short sail, waiting for the light.", "event"); }
      else if (i === 1) log(s, "Crept in under topsails with a man in the chains calling the depth.", "event");
      else log(s, "Stood boldly in for the land with all plain sail set.", "event");
      if (!chance(risk)) return;
      if (chance(i === 2 ? 0.4 : 0.2)) {
        const drowned = Math.max(1, Math.round(E.people(s) * (0.05 + rf() * 0.2)));
        log(s, "In the dark the ship drove onto a reef and would not come off. She broke up as the tide made.", "bad");
        killRandom(s, drowned, "by drowning in the surf", true);
        s.ship.hull = 3; s.ship.rig = 10; s.ship.leak = 10;
        s.cargo.forEach((cg) => { cg.intact = false; });
        ["biscuit", "meat", "peas", "cheese", "fresh", "beer", "water"].forEach((k) => loseStore(s, k, 0.8));
        s.cash = Math.round(s.cash * 0.5);
        if (!s.end) E.arrive(s, s.flags.wrongPlace || "", "The ship is a wreck on the reef, but the boats and the wreckage carried the living to the beach. ");
      } else {
        damage(s, ri(15, 35), ri(3, 10));
        log(s, "She struck on a shoal with a shock that threw men from their feet, hung there a quarter of an hour, and beat over it into deep water, leaking badly.", "bad");
      }
    },
  });

  // ================= weather and the sea =================
  add({ id: "becalmed", cd: 6, when: (s) => (s.calms >= 3 ? 0.5 : 0),
    news(s) { addMorale(s, -2); log(s, "Becalmed these " + numWord(s.calms).toLowerCase() + " days. The sails hang dead and the sea is like glass. A time for the fishing lines, if there are any aboard.", "event"); } });
  add({ id: "fog", cd: 5, when: (s, c) => ((c.region === "banks" || c.region === "newengland") && c.season !== 0 ? 0.09 : 0),
    news(s) { s.navErr += 15; s.navOff += (rf() - 0.5) * 40; log(s, "Thick fog on the water. The bell is rung every glass and nothing is seen beyond the bowsprit.", "event"); } });
  add({ id: "iceberg", cd: 10, when: (s, c) => (c.region === "banks" && c.month >= 2 && c.month <= 6 ? 0.04 : 0),
    ask: () => ({ title: "Islands of ice", art: "calm",
      text: "At dusk the lookout reports ice: great white islands drifting down from the north, and smaller pieces awash that cannot be seen until they are under the bow. The air has turned bitter.",
      choices: ["Lie to until daylight", "Hold the course with the lookouts doubled"] }),
    answer(s, i) {
      if (i === 0) { s.delay = 1; log(s, "Lay to through the night among the ice and passed it safely by daylight.", "event"); }
      else if (chance(0.22)) { damage(s, ri(15, 35), ri(0, 8)); log(s, "In the middle watch she struck a piece of ice a glancing blow. Planks are started on the larboard bow.", "bad"); }
      else log(s, "Held on through the ice in the dark, and by God's mercy touched none of it.", "good");
    } });
  add({ id: "squall", cd: 4, when: (s) => (s.wx.str >= 2 && s.wx.str <= 3 ? 0.035 : 0),
    news(s) { const easy = s.sail === "easy"; damage(s, 0, easy ? ri(1, 3) : ri(4, 10)); log(s, easy ? "A black squall came down on the ship. Under easy sail she took no great harm." : "A black squall struck with no warning and split the main course from head to foot.", "bad"); } });
  add({ id: "beam", cd: 9999, when: (s) => (s.day > 8 && s.wx.str >= 3 ? 0.012 / E.ship(s).sturdy : 0),
    ask(s) {
      const choices = ["Shore it up with spare timber", "Carry on under easy sail"];
      if (E.canTurnBack(s)) choices.push("Put back for England");
      return { title: "A cracked beam", art: "repair",
        text: "With a report like a gun, one of the main beams amidships has cracked and bowed. The deck above it is working and letting in water. " +
          (E.hasSkill(s, "carpenter") ? "The carpenter believes he can raise it and set a post under it, given timber." : "There is no carpenter aboard; the seamen will do what they can.") +
          (s.items.timber > 0 ? "" : " There is no spare timber in the ship."), choices };
    },
    answer(s, i) {
      if (i === 2) { E.turnBack(s); return; }
      if (i === 0) {
        const carp = E.hasSkill(s, "carpenter");
        if (s.items.timber > 0) { s.items.timber--; damage(s, carp ? 2 : 6, 0); log(s, "The beam was forced back into its place and a stout post set under it. " + (carp ? "The carpenter says it will hold to the journey's end." : "It is rough work, but it holds."), "good"); }
        else if (carp) { damage(s, 8, 4); log(s, "Having no timber, the carpenter cut down a spare yard to make a post. The beam holds; the ship is a spar the poorer.", "event"); }
        else { damage(s, 16, 0); log(s, "Without timber or a carpenter nothing could be made to hold. The deck leaks on the people below.", "bad"); }
      } else { s.sail = "easy"; damage(s, 11, 0); log(s, "Sail was shortened to ease the ship. The cracked beam works with every sea.", "bad"); }
    } });
  add({ id: "leak", cd: 6, when: (s) => 0.012 * (1 + (100 - s.ship.hull) / 40) * (E.ship(s).leak * 4),
    news(s) { s.ship.leak = clamp(s.ship.leak + 1 + rf() * 1.5, 0, 10); log(s, "The ship has sprung a leak somewhere forward. The pump is going every watch.", "bad"); } });
  add({ id: "pump", cd: 12, when: (s) => (s.ship.pumpBroken ? 0 : s.ship.leak > 2 ? 0.02 : 0.008),
    news(s) { s.ship.pumpBroken = true; s.ship.forge = 0; log(s, "The pump-box has split and the pump sucks air. " + (s.items.pump > 0 ? "There are spare leathers and boxes in the stores." : E.hasSkill(s, "blacksmith") ? "There are no spares; the blacksmith has set up his forge to make a new box." : "There are no spares aboard. The water must be baled by hand with buckets."), "bad"); } });
  add({ id: "overboard", cd: 15, when: (s) => 0.01 * (s.wx.str >= 3 ? 2 : 1),
    ask(s) {
      const u = randomUnit(s, 3);
      return { title: "Man overboard", art: "storm",
        text: "A cry from the waist: " + oneOf(u) + " has gone over the side" + (s.wx.str >= 3 ? " in a heavy sea" : "") + ". To save " + (u.type === "midwife" || u.type === "parish" ? "her" : "him") + " the ship must be brought to the wind and a boat lowered." + (s.wx.str >= 3 ? " In this sea the boat's crew will be in danger themselves." : ""),
        choices: ["Bring the ship to and lower a boat", "Sail on"], data: { u: u.id } };
    },
    answer(s, i, data) {
      const u = unit(s, data.u) || s.crew;
      if (i === 0) {
        if (chance(s.wx.str <= 2 ? 0.7 : 0.35)) { addMorale(s, 4); log(s, "The boat reached " + oneOf(u) + " and brought the poor soul back half drowned. An hour was lost, and nobody grudged it.", "good"); }
        else { kill(s, u, 1, "by drowning, though the boat searched an hour"); if (s.wx.str >= 3 && chance(0.2)) hurtRandom(s, 1, true); }
      } else { kill(s, u, 1, "by drowning. The ship did not stop"); addMorale(s, -5); }
    } });
  add({ id: "stelmo", cd: 30, when: (s) => (s.wx.str >= 3 ? 0.02 : 0),
    news(s) { const good = E.hasType(s, "pilgrims") || E.hasSkill(s, "minister"); addMorale(s, good ? 3 : -2); log(s, "In the night a pale fire burned on the mastheads and yardarms without consuming them. " + (good ? "The godly take it for a sign of Providence watching over the ship." : "The seamen call it a corposant, and cannot agree whether it bodes well or ill."), "event"); } });
  add({ id: "creatures", cd: 8, when: () => 0.03,
    news(s, c) { addMorale(s, 2); log(s, c.region === "trades" || c.region === "caribbean" || c.region === "horse" ? pick(["Flying fish came aboard in the night and were fried for breakfast.", "A school of porpoises kept company with the ship all the forenoon.", "A great turtle was seen sleeping on the water."]) : pick(["Whales were blowing all about the ship, some longer than her keel.", "A school of porpoises kept company with the ship all the forenoon.", "Sea birds in great numbers, and a grampus spouting to windward."]), "good"); } });
  add({ id: "birds", cd: 9999, when: (s, c) => (s.path.length === 1 && c.left < 260 && c.left > 60 ? 0.4 : 0),
    news(s) { addMorale(s, 6); s.navErr *= 0.6; s.navOff *= 0.6; log(s, "Land birds were seen, and weed and a green branch floating. The colour of the sea has changed. The company crowds the rail.", "good"); } });
  add({ id: "fairrun", cd: 6, when: (s) => (s.wx.dir === "fair" && s.wx.str === 3 ? 0.15 : 0),
    news(s) { addMorale(s, 2); log(s, "A noble day's run with the wind on the quarter and every sail drawing.", "good"); } });
  add({ id: "weed", cd: 9999, when: (s, c) => (c.region === "horse" || c.region === "bermuda" ? 0.05 : 0),
    news(s) { log(s, "The sea is covered with yellow weed in long lines, like a drowned meadow. The seamen say it means nothing, and that there is no land within three hundred leagues.", "event"); } });
  add({ id: "overcast", cd: 8, when: (s) => (s.wx.str >= 2 ? 0.03 : 0),
    news(s) { s.navErr += 18; s.navOff += (rf() - 0.5) * 50; log(s, "No sight of sun or star these several days. The master keeps his reckoning by log and compass alone, and trusts it less each day.", "event"); } });

  // ================= stores =================
  add({ id: "spoiledMeat", cd: 10, when: (s) => (s.stores.meat > 100 && s.day > 6 ? 0.016 : 0),
    news(s) { const lost = loseStore(s, "meat", (0.1 + rf() * 0.14) * coop(s)); const cook = E.hasSkill(s, "cook"); if (!cook) s.badFood = 4; log(s, "Several casks of salt meat were opened and found stinking: the pickle had leaked away. " + Math.round(lost) + " rations went over the side." + (cook ? "" : " Some of it had been served out before anyone noticed."), "bad"); } });
  add({ id: "rats", cd: 12, when: (s) => (s.stores.biscuit > 100 ? 0.012 : 0),
    news(s) { loseStore(s, "biscuit", 0.05 + rf() * 0.05); loseStore(s, "peas", 0.04); log(s, "Rats have been at the bread room. A good deal of biscuit and peas is fouled and must be thrown out.", "bad"); } });
  add({ id: "beerLeak", cd: 12, when: (s) => (s.stores.beer > 250 ? 0.012 : 0),
    news(s) { loseStore(s, "beer", (0.06 + rf() * 0.08) * coop(s)); log(s, "A tier of beer casks worked loose in the hold and started their staves. The bilge smells like a brewhouse." + (coop(s) < 1 ? " The cooper saved what he could." : ""), "bad"); } });
  add({ id: "weevils", cd: 15, when: (s) => (s.day > 25 && s.stores.biscuit > 100 ? 0.015 : 0),
    news(s) { loseStore(s, "biscuit", 0.04 + rf() * 0.04); addMorale(s, -1); log(s, "The biscuit is alive with weevils. The old hands rap it on the table and eat it in the dark.", "event"); } });
  add({ id: "galleyFire", cd: 9999, when: (s) => (s.day > 5 ? 0.006 : 0),
    ask: (s) => ({ title: "Fire in the cook-room", art: "repair",
      text: "The ship has lurched and thrown the coals from the hearth. The cook-room is alight and the fire is licking at the deck beams. There are a few moments in which to choose.",
      choices: ["Drown it with water from the casks", s.items.sailcloth > 0 ? "Smother it with wet sailcloth" : "Smother it with blankets and bedding", "Fight it with buckets from over the side"] }),
    answer(s, i) {
      if (i === 0) { s.stores.water = Math.max(0, s.stores.water - 150); log(s, "The nearest water casks were stove in over the flames. The fire is out, and so is a good deal of drinking water.", "event"); }
      else if (i === 1) { if (s.items.sailcloth > 0) { s.items.sailcloth--; log(s, "A bolt of wet canvas was thrown over the fire and trodden down. It is out, with no great harm done.", "good"); } else { damage(s, 7, 0); hurtRandom(s, 1, true); addMorale(s, -2); log(s, "The bedding caught as well. It was put out at last, with one man burned and the people's blankets gone.", "bad"); } }
      else if (chance(0.5)) { damage(s, 2, 3); log(s, "A bucket chain from the rail beat the fire down before it reached the tar. Scorched timber and a great fright.", "good"); }
      else { damage(s, 11, 8); hurtRandom(s, 2, true); log(s, "The buckets came too slowly. The fire ran up the tarred rigging before it was mastered. Two men are burned and the foresail is gone.", "bad"); }
    } });

  // ================= sickness and the company =================
  add({ id: "pox", cd: 9999, when: (s) => (s.day > 3 && s.day < 25 ? 0.006 : 0),
    ask(s) {
      const u = randomUnit(s, 0.5);
      u.sick.pox += Math.min(u.n - sickTotal(u), ri(1, 2)); u.poxHad += 2;
      return { title: "The smallpox", art: "sickness",
        text: "Someone among " + (u.kind === "crew" ? "the seamen" : lower(u.title)) + " came aboard with the smallpox in the blood, and now it has shown itself. Everyone below knows what it means in a crowded ship.",
        choices: ["Berth the sick apart in the forecastle", "Leave them among their own people"] };
    },
    answer(s, i) {
      if (i === 0) { s.flags.poxConfined = 1; addMorale(s, -4); log(s, "The smallpox is aboard. The sick are berthed apart, with a guard on the door, and their families may not go to them.", "bad"); }
      else log(s, "The smallpox is aboard. The sick are left to be nursed by their own people in the common berth.", "bad");
    } });
  add({ id: "childFever", cd: 20, when: (s) => (E.hasType(s, "families") || E.hasType(s, "parish") ? 0.012 : 0),
    news(s) { const g = E.group(s, "parish") || E.group(s, "families"); g.sick.flux += Math.min(g.n - sickTotal(g), ri(2, 3)); log(s, "A looseness and fever is going among the children of " + lower(g.title) + ".", "bad"); } });
  add({ id: "quarrel", cd: 8, when: (s) => (s.morale < 55 ? 0.05 * (0.5 + E.restive(s)) : 0.006),
    ask(s) {
      const gs = s.groups.filter((g) => g.kind === "group" && g.n > 1);
      if (!gs.length) return null;
      const g = gs.sort((a, b) => D.GROUPS.find((x) => x.type === b.type).restive - D.GROUPS.find((x) => x.type === a.type).restive)[chance(0.7) ? 0 : gs.length - 1];
      return { title: "A quarrel below", art: "quarrel",
        text: "Knives have been drawn in the 'tween decks. Two of " + lower(g.title) + " have fallen out over " + pick(["a berth by the hatch, where the air is better", "a missing cheese", "a game of dice", "a word spoken against a man's wife", "whose turn it was at the cook-room fire"]) + ", and half the deck has taken sides.",
        choices: ["Have the master put them in irons", "Let the elders of the company settle it", "Let them fight it out"], data: { g: g.id } };
    },
    answer(s, i, data) {
      const g = unit(s, data.g) || s.groups[0];
      if (i === 0) { if (chance(0.75)) { addMorale(s, 1); log(s, "Both men spent two days in the bilboes and came out quieter. The deck took the lesson.", "event"); } else { addMorale(s, -5); log(s, "Both men were put in irons. Their friends call it tyranny, and say so loudly.", "bad"); } }
      else if (i === 1) {
        const wise = E.hasSkill(s, "minister") || E.hasType(s, "pilgrims") || E.hasType(s, "lawyer");
        if (chance(wise ? 0.85 : 0.5)) { addMorale(s, 4); log(s, "The heads of households sat on the matter and made the two men shake hands before the whole company.", "good"); }
        else { addMorale(s, -4); hurtRandom(s, 1, false); log(s, "The elders talked and nobody listened. It ended with a broken head.", "bad"); }
      } else {
        addMorale(s, -3);
        if (chance(0.12)) kill(s, g, 1, "of a knife wound got in a quarrel"); else hurtRandom(s, ri(1, 2), false);
        log(s, "They were left to it. It was settled with fists and a belaying pin, and the deck is sullen.", "bad");
      }
    } });
  add({ id: "theft", cd: 10, when: (s) => (s.flags.guard > s.day ? 0 : 0.012 * (E.hasType(s, "outlaws") ? 2.2 : 1) * (s.morale < 45 ? 2 : 0.7) * (s.rations === "full" ? 1 : 1.6)),
    ask(s) {
      loseStore(s, "meat", 0.03 + rf() * 0.03); loseStore(s, "beer", 0.02 + rf() * 0.03); loseStore(s, "cheese", 0.05);
      return { title: "Theft from the hold", art: "quarrel",
        text: "The steward reports the hold broken into in the night: a cask of beer broached, and meat and cheese gone. " + (E.hasType(s, "outlaws") ? "Everyone looks at " + lower(E.group(s, "outlaws").title) + ", and nobody says it aloud." : "Nobody saw anything."),
        choices: ["Search the ship and punish the thief", "Set a guard on the hold", "Let it pass"] };
    },
    answer(s, i) {
      if (i === 0) {
        if (chance(0.6)) { addMorale(s, 2); const o = E.group(s, "outlaws"); log(s, "The search turned up the stolen meat in the bedding of " + (o ? "one of " + lower(o.title) : "a young man of the company") + ". He was ducked from the yardarm, which most thought fair.", "event"); }
        else { addMorale(s, -3); log(s, "Every chest and bed was turned out and nothing found. The honest are affronted and the thief is laughing.", "bad"); }
      } else if (i === 1) { s.flags.guard = s.day + 25; addMorale(s, -1); log(s, "Two seamen now stand guard on the hold hatch every night. It is two men fewer for the watch.", "event"); }
      else { addMorale(s, -4); s.cd.theft = s.day + 4; log(s, "Nothing was done about the theft. Whoever it was will try again.", "bad"); }
    } });

  const giveIn = (s) => {
    if (s.run < s.total0 * 0.45 && !s.flags.turnedBack) {
      E.finish(s, "abandoned", "The company will go no further. The ship is put about for England, and the voyage is abandoned. Those who paid their passage will want it back.");
      return;
    }
    let best = null, bd = 1e9;
    D.DESTS.forEach((d) => { const x = dist(s.pos, d); if (x < bd) { bd = x; best = d; } });
    if (best.id !== s.dest) { s.dest = best.id; s.flags.diverted = 1; s.flags.wrongPlace = ""; s.flags.searched = 0; }
    s.path = [{ lat: best.lat, lon: best.lon }]; s.flags.approach = 0; s.morale = 36;
    log(s, "You have yielded. The ship's head is laid for the nearest land, which the master says is " + best.short + ".", "bad");
  };
  add({ id: "demand", cd: 10, when: (s) => (s.morale < 30 ? 0.12 : 0),
    ask(s) {
      const early = s.run < s.total0 * 0.45 && !s.flags.turnedBack;
      return { title: "A deputation", art: "quarrel",
        text: "A dozen heads of households come aft in a body. They have had enough of sickness, short commons and foul weather, and they " + (early ? "demand that the ship be put about for England while there is still time." : "demand that the master make for the nearest land, wherever it may be."),
        choices: ["Refuse them", "Promise the full allowance for a fortnight", "Give them their way"] };
    },
    answer(s, i) {
      if (i === 0) {
        const p = 0.45 + (E.hasSkill(s, "minister") ? 0.1 : 0) + (E.hasSkill(s, "soldier") ? 0.1 : 0) - (s.leaderSick > 0 ? 0.15 : 0);
        if (chance(p)) { addMorale(s, 5); log(s, "You heard them out and told them plainly the ship would hold her course. They went forward muttering, and some were ashamed.", "event"); }
        else { addMorale(s, -8); log(s, "You refused them. They went forward in a black humour, and there is talk at night of taking the ship.", "bad"); }
      } else if (i === 1) { s.rations = "full"; s.flags.promised = s.day + 14; addMorale(s, 9); log(s, "You gave your word that every mess shall have the full allowance for fourteen days. They hold you to it.", "event"); }
      else giveIn(s);
    } });
  add({ id: "mutiny", cd: 8, when: (s) => (s.morale < 18 ? 0.15 : 0),
    ask: (s) => ({ title: "Mutiny", art: "quarrel",
      text: "It has come to it. Armed with handspikes and knives, a body of the passengers has seized the hatchways and the bread room and sent word that the ship will go where they say. The master, the mates and such men as will stand by you are gathered on the half-deck.",
      choices: ["Face them down", "Bargain: full allowance and a hearing of their grievances", "Yield"] }),
    answer(s, i) {
      if (i === 0) {
        const p = clamp(0.35 + (E.hasSkill(s, "soldier") ? 0.2 : 0) + (E.hasSkill(s, "minister") ? 0.1 : 0) + (E.hasType(s, "gentlemen") ? 0.08 : 0) - 0.35 * E.restive(s) + (s.items.powder > 0 && s.items.musket > 5 ? 0.1 : 0), 0.1, 0.85);
        if (chance(p)) { hurtRandom(s, ri(0, 2), true); s.morale = 30; log(s, "You went down among them with the master at your side and called on each man by name. The ringleaders were given up and put in irons. It was a near thing.", "good"); }
        else { killRandom(s, ri(1, 4), "in the fighting on the half-deck", true); hurtRandom(s, ri(2, 5), true); log(s, "It came to blows and the half-deck was carried. There are dead on both sides.", "bad"); if (!s.end) giveIn(s); }
      } else if (i === 1) {
        if (s.fed < 0.5) { log(s, "You offered the full allowance, and they laughed: there is no allowance left to give.", "bad"); giveIn(s); }
        else { s.rations = "full"; s.flags.promised = s.day + 14; s.morale = 28; loseStore(s, "beer", 0.05); log(s, "After a long parley through the hatch, it was agreed: full allowance, a cask of beer broached at once, and no man punished. They laid down their handspikes.", "event"); }
      } else giveIn(s);
    } });

  // ----- the passenger groups you chose -----
  add({ id: "crewFriction", cd: 20, when: (s) => (E.hasType(s, "pilgrims") ? 0.02 : 0),
    news(s) { addMorale(s, -2); log(s, "A profane young seaman mocks " + lower(E.group(s, "pilgrims").title) + " at their prayers, and tells the sick he hopes to heave half of them overboard. They bear it meekly; their friends do not.", "event"); } });
  add({ id: "service", cd: 12, when: (s) => (E.hasType(s, "pilgrims") || E.hasSkill(s, "minister") ? 0.035 : 0),
    news(s) { addMorale(s, 4); log(s, "A day of prayer and thanksgiving was kept on the open deck, with psalms sung to the wind. Even the watch on deck stood quiet.", "good"); } });
  add({ id: "compact", cd: 9999, when: (s) => (E.hasType(s, "lawyer") && s.morale < 40 ? 0.25 : 0),
    news(s) { addMorale(s, 12); log(s, E.group(s, "lawyer").head + " has drawn up articles for the government of the company, in a fair hand: to keep the peace, share alike, and obey such orders as the heads of households agree. Every man who can write has set his name to it.", "good"); } });
  add({ id: "gentlemen", cd: 10, when: (s) => (E.hasType(s, "gentlemen") && s.rations !== "full" ? 0.09 : 0),
    news(s) { addMorale(s, -3); log(s, E.group(s, "gentlemen").title + " protest that they paid for a gentleman's table and are fed like galley slaves. They say it where everyone can hear.", "bad"); } });
  add({ id: "drill", cd: 9999, when: (s) => ((E.hasType(s, "soldiers") || E.hasSkill(s, "soldier")) && s.items.musket > 5 && s.wx.str <= 2 ? 0.05 : 0),
    news(s) { s.flags.drilled = 1; log(s, "The men were mustered on deck and exercised at the musket and the great guns. They are clumsy, but they know their stations now.", "good"); } });
  add({ id: "brawl", cd: 14, when: (s) => ((E.hasType(s, "soldiers") || E.hasType(s, "outlaws")) && s.stores.beer > 0 ? 0.014 : 0),
    news(s) { const g = E.group(s, "soldiers") || E.group(s, "outlaws"); hurtRandom(s, 1, false); addMorale(s, -2); log(s, "Some of " + lower(g.title) + " got at the beer and ended the night fighting in the waist. One has a broken arm.", "bad"); } });
  add({ id: "seamenWatch", cd: 9999, when: (s) => (E.hasType(s, "seamen") && s.crew.n - sickTotal(s.crew) < E.ship(s).crewIdeal ? 0.12 : 0),
    news(s) { log(s, "With the crew short-handed, " + lower(E.group(s, "seamen").title) + " have been taken into the watches. They go aloft like men glad of the work.", "good"); } });
  add({ id: "craftsmen", cd: 15, when: (s) => (E.hasType(s, "craftsmen") && (s.ship.rig < 80 || s.ship.leak > 2) ? 0.07 : 0),
    news(s) { s.ship.rig = Math.min(100, s.ship.rig + 8); s.ship.leak = Math.max(0, s.ship.leak - 0.6); log(s, E.group(s, "craftsmen").title + " turned to with their own tools and made good a deal of the damage.", "good"); } });
  add({ id: "planters", cd: 9999, when: (s) => (E.hasType(s, "planters") && s.day > 10 && s.morale > 45 ? 0.012 : 0),
    news(s) { const n = ri(8, 20); s.cash += n; log(s, "The planters' factor, satisfied with the conduct of the voyage, has advanced £" + n + " from his company's chest toward the common charges.", "good"); } });
  add({ id: "fisherfolk", cd: 4, when: (s, c) => (E.hasType(s, "fisherfolk") && s.wx.str <= 2 ? 0.09 : 0),
    news(s, c) { const pd = Math.round(c.reg.rich * 1.3); s.stores.catch += pd; s.stats.fish += pd; log(s, E.group(s, "fisherfolk").title + " had their own lines over the stern and shared out what they caught.", "good"); } });
  add({ id: "refugees", cd: 9999, when: (s) => (E.hasType(s, "refugees") && E.sickCount(s, false) > 3 ? 0.03 : 0),
    news(s) { addMorale(s, 2); s.groups.forEach((g) => { g.sick.flux = Math.max(0, g.sick.flux - 1); }); log(s, "The Walloon women have been nursing the sick of every company with broths and a decoction of their own. Several are the better for it.", "good"); } });
  add({ id: "parishBoy", cd: 9999, when: (s) => (E.hasType(s, "parish") && s.day > 8 ? 0.02 : 0),
    news(s) { addMorale(s, 3); log(s, "The boatswain has taken one of the parish orphans for a ship's boy. The lad can already name every rope, and the seamen have made him a jacket.", "good"); } });
  add({ id: "outlawDeed", cd: 9999, when: (s) => (E.hasType(s, "outlaws") && s.wx.str >= 3 ? 0.03 : 0),
    news(s) { addMorale(s, 3); log(s, "A child was washed into the scuppers by a boarding sea. One of " + lower(E.group(s, "outlaws").title) + " went after her on a rope's end and brought her back. Nobody has a word to say against him today.", "good"); } });
  add({ id: "sailorFall", cd: 12, when: (s) => 0.007 * (s.wx.str >= 3 ? 2.2 : 1),
    news(s) { if (chance(0.5)) kill(s, s.crew, 1, "of a fall from the main yard"); else { if (sickTotal(s.crew) < s.crew.n) s.crew.sick.hurt++; log(s, "A seaman fell from the shrouds to the deck and lies with a broken leg.", "bad"); } } });
  add({ id: "crewShort", cd: 15, when: (s) => (E.ableCrew(s) < E.ship(s).crewMin ? 0.5 : 0),
    news(s) { log(s, "The master reports too few hands fit for duty to work the ship as she should be worked. She will be slow, and slow to shorten sail in a blow.", "bad"); } });

  // ================= other ships =================
  const HOSTILE = {
    corsair: { run: 0.35, parley: 0.08, seize: 0.25, power: [60, 120],
      sight: "a long, low vessel under lateen sails and many oars, coming up fast from the south. The master knows the rig: a rover out of Sallee or Algiers, who take ships for their cargo and Christians for the slave market." },
    spanish: { run: 0.45, parley: 0.55, seize: 0.1, power: [70, 150],
      sight: "a tall ship with the red ragged cross of Burgundy at her mainmast: a Spaniard of force. England and Spain are at peace, on paper. In these waters the Spaniards hold that no other nation has any business." },
    pirate: { run: 0.4, parley: 0.3, seize: 0.08, power: [40, 100],
      sight: "a ship that shows no colours, alters course when you do, and has too many men on her deck for an honest trader." },
  };
  const plunder = (s, heavy) => {
    const took = Math.round(s.cash * (heavy ? 0.6 + rf() * 0.3 : 0.3 + rf() * 0.2));
    s.cash -= took;
    let freight = 0;
    s.cargo.forEach((cg) => { if (cg.intact && chance(heavy ? 0.7 : 0.3)) { cg.intact = false; freight++; } });
    ["meat", "beer", "biscuit", "cheese"].forEach((k) => loseStore(s, k, heavy ? 0.3 : 0.12));
    if (heavy) { s.items.powder = Math.floor(s.items.powder / 2); s.items.musket = Math.floor(s.items.musket / 2); }
    addMorale(s, heavy ? -10 : -5);
    log(s, "They rummaged the ship from stem to stern and took £" + took + (freight ? ", " + numWord(freight).toLowerCase() + " lot" + (freight > 1 ? "s" : "") + " of the merchants' freight" : "") + " and what victuals and drink they fancied.", "bad");
  };
  const hostileAsk = (s, data) => {
    const h = HOSTILE[data.type];
    const labels = { run: "Crowd on sail and run", fight: "Clear for action and fight", parley: "Heave to and parley", pay: "Offer money to be let alone" };
    return { title: data.caught ? "She has the legs of you" : "A strange sail", art: "sail",
      text: data.caught ? "For two glasses the " + s.shipName + " ran with everything set, and the stranger gained at every cast of the log. She is within gunshot now, and running is at an end."
        : "The lookout hails the deck: " + h.sight + " " + (s.guns ? "The " + s.shipName + " mounts " + s.guns + " guns" : "The ship has no guns") + (s.items.powder > 0 ? "" : ", and there is no powder aboard") + ", and there are " + s.items.musket + " muskets in the arms chest.",
      choices: data.opts.map((o) => labels[o]), data };
  };
  add({ id: "hostile", cd: 7,
    when: (s, c) => (s.day < 2 ? 0 : Object.values(c.reg.hostile).reduce((a, b) => a + b, 0) * (s.flags.consort > s.day ? 0.3 : 1)),
    ask(s, c, again) {
      if (again) return hostileAsk(s, again);
      const types = Object.keys(c.reg.hostile);
      let r = rf() * types.reduce((a, t) => a + c.reg.hostile[t], 0), type = types[0];
      for (const t of types) { if (r < c.reg.hostile[t]) { type = t; break; } r -= c.reg.hostile[t]; }
      const h = HOSTILE[type];
      return hostileAsk(s, { type, power: ri(h.power[0], h.power[1]), opts: ["run", "fight", "parley", "pay"], caught: false });
    },
    answer(s, i, data) {
      const h = HOSTILE[data.type], opt = data.opts[i], ship = E.ship(s);
      const lost = (noFight) => {
        if (!noFight) { killRandom(s, ri(1, 5), "in the fight", true); hurtRandom(s, ri(2, 6), true); damage(s, ri(8, 20), ri(10, 25)); }
        if (s.end) return;
        if (chance(h.seize)) { E.finish(s, "seized", data.type === "corsair" ? "The rovers put a prize crew aboard and carry the ship into Barbary. The voyage ends in the slave market of Sallee." : "The ship is declared a lawful prize and carried into a Spanish port. The company is put ashore with what they stand up in, to beg their way home."); return; }
        plunder(s, true);
      };
      if (opt === "run") {
        const p = clamp(h.run + (ship.id === "bark" ? 0.12 : ship.id === "great" ? -0.05 : 0) + (s.ship.rig - 80) / 200 + (E.crewEff(s) - 0.8) * 0.3 - s.ship.leak * 0.02, 0.05, 0.9);
        if (chance(p)) { damage(s, 0, ri(1, 4)); log(s, "Every stitch was set and the guns run aft to trim her. By sunset the stranger was hull down astern, and in the night she was lost.", "good"); }
        else { E.ask(s, "hostile", { type: data.type, power: data.power, opts: ["fight", "parley", "pay"], caught: true }); }
      } else if (opt === "fight") {
        s.stats.fights++;
        const ours = E.fightPower(s);
        if (s.items.powder > 0) s.items.powder--;
        if (chance(ours / (ours + data.power))) {
          hurtRandom(s, ri(0, 3), true); if (chance(0.3)) killRandom(s, 1, "in the fight", true);
          damage(s, ri(2, 10), ri(4, 14)); addMorale(s, 8);
          const who = E.group(s, "soldiers") || E.group(s, "outlaws");
          log(s, "She ranged alongside and was met with round shot and a volley from the waist. " + (who ? "The men of " + lower(who.title) + " fought like tigers at the rail. " : "") + "After an hour of it she sheered off to look for easier meat.", "good");
        } else { log(s, "They boarded in the smoke over the quarter. The fight on deck was short and bloody, and the colours were struck.", "bad"); lost(false); }
      } else if (opt === "parley") {
        let p = h.parley;
        if (data.type === "spanish" && (s.dest === "barbados" || E.ctx(s).region === "caribbean")) p -= 0.25;
        if (data.type === "pirate" && !s.cargo.some((cg) => cg.intact) && s.cash < 100) p += 0.2;
        if (chance(p)) log(s, data.type === "spanish" ? "A Spanish officer came aboard, read the ship's papers with a sour face, drank a cup of wine, and allowed that the two crowns are at peace. The ship was suffered to go on." : "Their captain looked over a ship full of sick emigrants and bedding and judged her not worth his powder. He took a cask of beer for his trouble and left.", "good");
        else if (data.type === "corsair") { log(s, "The parley was a trick to come alongside. They were over the rail before a gun could be fired.", "bad"); lost(true); }
        else { log(s, "They came aboard under a show of friendship and then did as they pleased.", "bad"); plunder(s, false); }
      } else {
        if (s.cash < 20) { log(s, "You offered what was in the chest, and they laughed at it.", "bad"); plunder(s, false); return; }
        const demand = Math.max(20, Math.round(s.cash * (0.35 + rf() * 0.25)));
        if (data.type !== "corsair" || chance(0.65)) { s.cash -= demand; addMorale(s, -3); log(s, "A boat was sent across with £" + demand + " in a bag. They counted it, fired a gun to leeward in mockery, and bore away.", "event"); }
        else { log(s, "They took the money and then took the ship.", "bad"); lost(true); }
      }
    } });

  add({ id: "friendly", cd: 6, when: (s, c) => (s.day < 2 ? 0 : c.reg.friendly * (c.region === "banks" && c.season === 0 ? 0.2 : 1)),
    ask(s, c) {
      const banks = c.region === "banks";
      const cost = Math.max(2, Math.ceil(c.people / (banks ? 25 : 8)));
      return { title: "A sail in company", art: "sail",
        text: banks ? "The ship is among the fishing fleet on the Banks: West Country men, Bretons and Portuguese, riding to their lines with the cod coming aboard as fast as it can be hauled. One hails to ask the news from England."
          : "A sail has been closing all the forenoon and proves an honest one: " + pick(["a Bristol ship homeward bound from the fishery", "a Dutch fluyt with salt from the Isle of May", "an English ship carrying planters like yourselves", "a London ship homeward bound from Virginia with tobacco", "a Hamburg trader blown far off her course"]) + ". Her master is willing to speak.",
        choices: ["Compare reckonings with her master", banks ? "Buy fresh cod for the company (£" + cost + ")" : "Buy a week's victuals from her (£" + cost + ")", "Exchange courtesies and sail on"], data: { banks, cost } };
    },
    answer(s, i, data) {
      if (i === 0) { s.navOff *= 0.35; s.navErr = s.navErr * 0.35 + 5; addMorale(s, 1); log(s, "The two masters compared their reckonings across the water. " + (Math.abs(s.navOff) > 10 ? "They differed by a good many leagues, and ours has amended his." : "They agreed tolerably well, which is a comfort."), "good"); }
      else if (i === 1) {
        if (s.cash < data.cost) { log(s, "They would sell, but you have not the money.", "event"); return; }
        s.cash -= data.cost; const p = E.people(s);
        if (data.banks) { s.stores.catch += p * 3; s.stores.meat += p * 4; addMorale(s, 3); log(s, "For £" + data.cost + " the fishermen filled the boat with cod. Fresh fish for three days, and the rest split and salted down.", "good"); }
        else { s.stores.biscuit += p * 4; s.stores.meat += p * 3; addMorale(s, 1); log(s, "For £" + data.cost + " her master spared bread and meat enough for a week. He did not sell cheap.", "good"); }
      } else log(s, "Spoke a passing ship, gave her the news, and parted with three cheers.", "event");
    } });
  add({ id: "distress", cd: 9999, when: (s, c) => (s.day > 12 && c.region !== "channel" ? 0.006 : 0),
    ask: () => ({ title: "A ship in distress", art: "sail",
      text: "A small ship lies wallowing under a jury mast with a flag made fast in her shrouds, upside down. Her people hail that they have been eleven weeks at sea, dismasted in a storm, and are down to a biscuit a day and a pint of water. They beg for whatever can be spared.",
      choices: ["Spare them a week of bread and water", "Give them nothing"] }),
    answer(s, i) {
      if (i === 0) { s.stores.biscuit = Math.max(0, s.stores.biscuit - 250); s.stores.water = Math.max(0, s.stores.water - 250); addMorale(s, 5); s.flags.charity = 1; log(s, "Bread and two casks of water were sent across in the boat. Their master wept, and called down blessings on the ship as long as he could be heard.", "good"); }
      else { addMorale(s, E.hasType(s, "pilgrims") || E.hasSkill(s, "minister") ? -8 : -4); log(s, "The ship held her course and left them astern. Nobody on deck would look at anybody else.", "bad"); }
    } });

  // Castaways: a decision whose consequences come back some days later.
  const nw = (n) => numWord(n).toLowerCase();
  add({ id: "castaways", cd: 9999, when: (s, c) => (s.day > 8 && c.region !== "channel" && !s.flags.castaways ? 0.012 : 0),
    ask(s) {
      const n = ri(4, 9), full = E.passengers(s) + n > E.ship(s).berths;
      return { title: "Castaways", art: "sail", data: { n },
        text: "The lookout hails a boat: a ship's longboat under a rag of sail, with " + nw(n) + " men in her waving their shirts. They are seamen of a Bristol ship that foundered in a gale nine days since, and they have had no water for two. " + (full ? "There is not a berth to spare for them, and they would eat from stores laid in for others. " : "They would eat from stores laid in for others. ") + "The master says men in that state must be taken up or left, and it is for you to say.",
        choices: ["Take them all aboard", "Give them water, bread and a compass course, and sail on", "Leave them"] };
    },
    answer(s, i, d) {
      const n = (d && d.n) || 6;
      if (i === 0) {
        const full = E.passengers(s) + n > E.ship(s).berths;
        const kind = chance(0.28) ? "fever" : !E.skilled(s, "surgeon") && chance(0.3) ? "surgeon" : full && chance(0.6) ? "crowd" : "hands";
        s.flags.castaways = { day: s.day, choice: 0, kind, n };
        addMorale(s, 6);
        log(s, "The boat was brought alongside and " + nw(n) + " men were helped over the side, too weak to climb. They were given water by the spoonful, and the company cheered them aboard.", "good");
        if (kind === "surgeon") {
          const name = "Mr " + firstName(false) + " " + pick(D.NAMES.sur);
          s.flags.castaways.name = name;
          s.crew.n += n - 1; s.crew.start += n - 1; s.stats.embarked++;
          s.groups.push({ id: "k-castaway", kind: "skilled", type: "surgeon", title: byId(D.TRADES, "surgeon").name, head: name, headAlive: true, n: 1, start: 1, sick: emptySick(), dead: 0, landed: 0, poxHad: 0, vuln: 0.95 });
          log(s, "One of them, " + name + ", was the lost ship's surgeon. He asks for nothing but to be of use, and the sick are in his hands already.", "good");
        } else {
          s.crew.n += n; s.crew.start += n;
          if (kind === "fever") { s.crew.sick.fever += Math.min(2, n); log(s, "Two of them were in a fever when they came aboard. They have been berthed forward, but the forecastle is a small place.", "bad"); }
          else if (kind === "crowd") { addMorale(s, -3); log(s, "There is no berth for them. They sleep on deck in fair weather and among the passengers in foul, and both sides resent it.", "bad"); }
          else log(s, "They are prime seamen, and as soon as they could stand they asked to be put in a watch.", "good");
        }
      } else if (i === 1) {
        s.flags.castaways = { day: s.day, choice: 1, n };
        s.stores.biscuit = Math.max(0, s.stores.biscuit - n * 12); s.stores.water = Math.max(0, s.stores.water - n * 12);
        addMorale(s, E.hasType(s, "pilgrims") || E.hasSkill(s, "minister") ? -2 : 1);
        log(s, "A breaker of water, a bag of bread and the master's spare compass were lowered into the boat, with a course for the nearest land. They took them and said nothing. The boat was in sight astern until dark.", "event");
      } else {
        s.flags.castaways = { day: s.day, choice: 2, n };
        addMorale(s, E.hasType(s, "pilgrims") || E.hasSkill(s, "minister") ? -10 : -6);
        log(s, "The ship held her course. The men in the boat stopped waving after a while and only watched. Nobody on deck would look at anybody else.", "bad");
      }
    } });
  add({ id: "castawaysAfter", cd: 9999, when: (s) => (s.flags.castaways && !s.flags.castaways.done && s.day >= s.flags.castaways.day + 4 ? 1 : 0),
    news(s) {
      const f = s.flags.castaways || (s.flags.castaways = { day: s.day, choice: 2, n: 6 });
      f.done = 1;
      const since = "It is " + nw(Math.max(1, s.day - f.day)) + " days since ";
      if (f.choice === 0 && f.kind === "surgeon") {
        let cured = 0;
        E.units(s).forEach((u) => ["fever", "flux", "hurt"].forEach((k) => { while (u.sick[k] > 0 && cured < 4) { u.sick[k]--; cured++; } }));
        addMorale(s, 3);
        log(s, since + "I chose to take the castaways aboard, and " + f.name + " has more than paid for their bread" + (cured ? ": " + nw(cured) + " of the sick are on their feet again under his care." : ": he has the sick berths clean and the sick hopeful.") + " It was a good day's work to bring that boat alongside.", "good");
      } else if (f.choice === 0 && f.kind === "fever") {
        const room = Math.max(0, s.crew.n - sickTotal(s.crew)), more = Math.min(room, ri(1, 3));
        s.crew.sick.fever += more; addMorale(s, -3);
        log(s, since + "I chose to take the castaways aboard. The fever that came over the side with them has taken hold in the forecastle" + (more ? ": " + nw(more) + " more of the seamen are down with it." : ".") + " I would not have left them, but this is the price of it.", "bad");
      } else if (f.choice === 0 && f.kind === "crowd") {
        addMorale(s, -4);
        log(s, since + "I chose to take the castaways aboard, and there are more bodies than beds. There are quarrels over every dry corner, and the victuals go faster than I reckoned. I do not repent taking them up, but the company is paying for my charity.", "bad");
      } else if (f.choice === 0) {
        addMorale(s, 4);
        log(s, since + "I chose to take the castaways aboard, and they have earned their bread. With " + nw(f.n) + " more hands the watches are easier and sail is handled smartly. The master says he has not had so good a crew since we left England.", "good");
      } else if (f.choice === 1) {
        log(s, since + "we gave the men in the boat bread and a course and left them. The people still talk of it, and whether what we gave was enough. Most think I did right; some will not say.", "event");
      } else {
        addMorale(s, -4);
        log(s, since + "I chose to leave the men in the boat, and they are not forgotten. The seamen say it is ill luck to pass by a drowning man, and every mishap since has been laid to it.", "bad");
      }
    } });

  // ================= more decisions: the daily government of a crowded ship =================
  // opt: these never come two days running (see randomEvent), so the voyage is not all questions.
  const opt = (ev) => add(Object.assign({ opt: true, cd: 9999 }, ev));
  const cure = (s, kinds, max) => { let n = 0; E.units(s).forEach((u) => kinds.forEach((k) => { while (u.sick[k] > 0 && n < max) { u.sick[k]--; n++; } })); return n; };
  const godly = (s) => E.hasType(s, "pilgrims") || E.hasSkill(s, "minister");
  const warm = (c) => ["trades", "horse", "caribbean", "bermuda", "iberian"].includes(c.region);
  const anyGroup = (s, types) => { for (const t of types) { const g = E.group(s, t); if (g) return g; } return null; };
  const bigGroup = (s) => s.groups.filter((g) => g.kind === "group" && g.n > 0).sort((a, b) => b.n - a.n)[0] || null;
  const deadSoFar = (s) => E.units(s).reduce((a, u) => a + u.dead, 0);
  const sickShare = (s) => E.sickCount(s, true) / Math.max(1, E.people(s));

  // ----- the sea -----
  opt({ id: "waterspout", when: (s, c) => (warm(c) && s.wx.str <= 2 && s.day > 6 ? 0.03 : 0),
    ask(s) {
      const gun = s.guns > 0 && s.items.powder > 0;
      return { title: "A waterspout", art: "storm", data: { gun },
        text: "A black funnel has let itself down from a cloud to leeward and stands on the sea like a pillar, with the water boiling white at its foot. It is walking toward the ship. The seamen say a great gun fired into a spout will break it. The master says he has seen that tried, and would sooner trust the helm.",
        choices: ["Bear away from it under all sail", gun ? "Fire a gun into it" : "Take in sail and batten the hatches", "Hold the course and hope it passes"] };
    },
    answer(s, i, d) {
      if (i === 0) { s.navErr += 8; if (chance(0.9)) log(s, "The helm was put up and the ship ran from it. The spout passed a mile astern and fell back into the sea with a noise like a mill race.", "good"); else { damage(s, 2, ri(6, 12)); log(s, "The ship ran, and the spout turned after her as if it had eyes. Its skirt caught the mizzen and took the sail out of the bolt-ropes.", "bad"); } }
      else if (i === 1 && d.gun) { s.items.powder--; if (chance(0.5)) { addMorale(s, 4); log(s, "A gun was laid and fired. Whether by the shot or by its own time, the spout broke and fell, and the gunner has been a great man ever since.", "good"); } else { damage(s, 4, ri(8, 16)); hurtRandom(s, 1, true); log(s, "The gun was fired and the spout took no notice. It crossed the forecastle, carried away the spritsail yard and threw a man against the capstan.", "bad"); } }
      else if (i === 1) { if (chance(0.7)) log(s, "Sail was taken in and the hatches battened. The spout passed close enough to wet the deck, and did no more.", "event"); else { damage(s, 3, ri(3, 8)); log(s, "The spout came aboard over the bow. With the sails furled it found little to carry away, but it left the deck a wreck of rope.", "bad"); } }
      else if (chance(0.55)) log(s, "The ship held her course. The spout wandered off to the northward and thinned to nothing.", "event");
      else { damage(s, 6, ri(12, 22)); hurtRandom(s, ri(1, 2), true); addMorale(s, -3); log(s, "The ship held her course and the spout crossed her amidships with every sail set. The main topmast went over the side.", "bad"); }
    } });

  opt({ id: "calmDays", cd: 10, when: (s) => (s.calms >= 2 ? 0.3 : 0),
    ask: () => ({ title: "Becalmed", art: "calm",
      text: "There is not a breath. The ship lies with her head all round the compass and the pitch is soft in the seams. The people are idle, hot and beginning to pick at one another. The master suggests the time be put to some use.",
      choices: ["Have the 'tween decks emptied, scrubbed and aired", "Let the people bathe and wash their linen over the side", "Put the boats out and tow her toward the wind", "Let them rest"] }),
    answer(s, i) {
      if (i === 0) { const n = cure(s, ["fever", "flux"], 3); addMorale(s, -1); s.wet = 0; log(s, "Every bed and chest was brought on deck and the berths scrubbed with vinegar and sea water. It was hot work and nobody thanked me for it" + (n ? ", but the sick are easier in the clean air." : "."), "good"); }
      else if (i === 1) { addMorale(s, 5); if (chance(0.1)) { const u = bigGroup(s) || s.crew; kill(s, u, 1, "by drowning while bathing in the calm"); } else log(s, "A sail was let down into the water for a bath and the people went in by turns. The rigging is hung with shirts. It has done more for their temper than a sermon.", "good"); }
      else if (i === 2) { if (sickTotal(s.crew) < s.crew.n && chance(0.4)) s.crew.sick.hurt++; addMorale(s, -2); s.calms = 0; log(s, "The boats towed her for six hours toward a dark line on the water. The seamen came back with their hands in ribbons. The master allows we gained a league.", "event"); }
      else { addMorale(s, -1); log(s, "The people were left to their idleness. There is nothing so wearing as a calm.", "event"); }
    } });

  opt({ id: "wreckage", when: (s) => (s.day > 5 && s.wx.str <= 3 ? 0.015 : 0),
    ask: (s) => ({ title: "Wreckage", art: "sail",
      text: "The ship is passing through the wreck of another: spars, a hatch cover, a hen coop and a number of casks riding low in the water. There is no boat and no living thing. A boat's crew could pick over it in two or three hours" + (s.wx.str >= 3 ? ", though the sea is high for boat work." : "."),
      choices: ["Lower a boat and take what is worth taking", "Sail on"] }),
    answer(s, i) {
      if (i === 1) { log(s, "The wreckage was left astern. The seamen looked at it a long time.", "event"); return; }
      if (s.wx.str >= 3 && chance(0.3)) { hurtRandom(s, 1, true); log(s, "The boat was stove against a spar in the swell and her crew pulled out of the water. Nothing was got but a wetting.", "bad"); return; }
      const r = rf();
      if (r < 0.35) { s.items.timber++; s.items.cordage++; log(s, "The boat brought back a good topmast, a quantity of rope and a studding-sail boom. The carpenter's store is the better for it.", "good"); }
      else if (r < 0.6) { addMorale(s, 4); s.stores.beer += 120; log(s, "Two of the casks proved to be Canary wine, a little brackish. It was served out to all hands at supper.", "good"); }
      else if (r < 0.8) { const p = E.people(s); s.stores.meat += p * 2; log(s, "Three casks of salt pork were got aboard, sound enough when the outside was cut away.", "good"); }
      else { addMorale(s, -2); log(s, "The casks were empty and the spars rotten. In the hen coop was a drowned cat. The seamen take it for an omen.", "event"); }
    } });

  opt({ id: "sprungMast", when: (s) => (s.day > 5 && s.wx.str >= 3 ? 0.03 : 0),
    ask: (s) => ({ title: "A sprung topmast", art: "repair",
      text: "The boatswain reports the fore topmast sprung: a crack a yard long, opening and closing as she pitches. " + (s.items.timber > 0 ? "There is spare timber to fish it with, which means sending men aloft in this wind." : "There is no spare timber aboard to fish it with.") + " Struck down on deck it will be safe, and the ship the slower for want of it.",
      choices: [s.items.timber > 0 ? "Fish it with a spare spar" : "Woold it round with rope", "Strike it down on deck", "Carry on and watch it"] }),
    answer(s, i) {
      if (i === 0) {
        if (s.items.timber > 0) { s.items.timber--; if (chance(0.12) && sickTotal(s.crew) < s.crew.n) { s.crew.sick.hurt++; log(s, "The topmast was fished with a spare spar and wedged tight. One of the men aloft was thrown against the cap and has broken ribs.", "event"); } else log(s, "The topmast was fished with a spare spar and wedged tight. The boatswain says it is stronger than before.", "good"); }
        else if (s.items.cordage > 0) { s.items.cordage--; damage(s, 0, 3); log(s, "The crack was woolded round with new rope, hove taut with a heaver. It will serve in moderate weather.", "event"); }
        else { damage(s, 0, 7); log(s, "There was neither timber nor rope to spare. Old rope was used, and it gives.", "bad"); }
      } else if (i === 1) { damage(s, 0, 9); log(s, "The fore topmast was struck and lashed on deck. She looks a lame duck, and sails like one.", "event"); }
      else if (chance(0.5)) log(s, "The topmast was left standing and watched. It held.", "good");
      else { damage(s, 0, ri(16, 26)); hurtRandom(s, 1, true); log(s, "In the middle watch the fore topmast went at the crack and came down with its yard and sail, taking the topgallant with it. A man was struck by the wreck.", "bad"); }
    } });

  opt({ id: "leakSearch", cd: 12, when: (s) => (s.ship.leak >= 2.5 ? 0.15 : 0),
    ask: (s) => ({ title: "The leak gains", art: "repair",
      text: "The well is sounded every hour and the water gains a little on the pump each watch. The master believes the leak is low down on the bow, where it cannot be reached from within while the hold is full. " + (s.items.sailcloth > 0 ? "A sail drawn under her with oakum stitched to it might be sucked into the place." : "There is no spare canvas to draw under her."),
      choices: [s.items.sailcloth > 0 ? "Heave to and fother a sail over it" : "Heave to and dive for it with tallow and lead", "Shift the stores and come at it from inside", "Keep the pump going"] }),
    answer(s, i) {
      if (i === 0) {
        s.delay += 1;
        if (s.items.sailcloth > 0) { s.items.sailcloth--; s.ship.leak = Math.max(0, s.ship.leak - (1.6 + rf())); log(s, "The ship was hove to and a sail thick with oakum and tar hauled under her forefoot. The sea pressed it into the leak, and the pump sucked dry within the hour.", "good"); }
        else if (chance(0.45)) { s.ship.leak = Math.max(0, s.ship.leak - 1.2); log(s, "A seaman went down on a rope with a sheet of lead and a lump of tallow, and found the place at the third dive. It is not tight, but it is better.", "good"); }
        else log(s, "A seaman dived six times and found nothing but weed and copper nails. A day was lost by it.", "bad");
      } else if (i === 1) {
        loseStore(s, "biscuit", 0.05); loseStore(s, "peas", 0.05); addMorale(s, -2);
        s.ship.leak = Math.max(0, s.ship.leak - (E.hasSkill(s, "carpenter") ? 1.5 : 0.8));
        log(s, "The forward hold was broken out, with casks and bags passed from hand to hand all day. " + (E.hasSkill(s, "carpenter") ? "The carpenter found a started butt and drove it full of oakum." : "The seamen found the place and stuffed it as best they knew.") + " Some bread was wetted in the business.", "event");
      } else { addMorale(s, -3); if (sickTotal(s.crew) < s.crew.n && chance(0.5)) s.crew.sick.hurt++; log(s, "The pump was kept going. The men at the brakes are worn out, and say so.", "bad"); }
    } });

  opt({ id: "pumpDuty", cd: 15, when: (s) => (s.ship.leak >= 1.8 && s.day > 4 ? 0.08 : 0),
    ask: () => ({ title: "Hands for the pump", art: "repair",
      text: "The ship makes more water than she did, and the pump takes four men every watch that the master wants on deck. He asks that the passengers take their turn at it. The passengers answer that they paid for their passage and did not ship as seamen.",
      choices: ["Order every able man to pump in his turn", "Offer sixpence a day to those who will pump", "Leave it to the seamen"] }),
    answer(s, i) {
      if (i === 0) { const calm = E.restive(s) < 0.35; addMorale(s, calm ? -2 : -5); s.ship.leak = Math.max(0, s.ship.leak - 0.5); log(s, "A pump roll was drawn up and read out, every able man in his turn and no exceptions for quality. " + (calm ? "They grumbled and went to it." : "There were hard words, and one gentleman had to be shown the pump twice."), "event"); }
      else if (i === 1) { const cost = Math.min(s.cash, ri(4, 8)); s.cash -= cost; s.ship.leak = Math.max(0, s.ship.leak - 0.4); addMorale(s, 1); log(s, "Sixpence a day was offered and there were more takers than pump handles. It will cost some £" + cost + " before we see land.", "good"); }
      else { damage(s, 2, 3); addMorale(s, -1); log(s, "The seamen were left to pump as well as work the ship. Something must be neglected, and it is the rigging.", "bad"); }
    } });

  opt({ id: "fogBanks", cd: 12, when: (s, c) => ((c.region === "banks" || c.region === "newengland") && c.season !== 0 ? 0.07 : 0),
    ask: () => ({ title: "Thick fog", art: "calm",
      text: "The fog has come down so thick that the forecastle cannot be seen from the helm. These waters are full of fishing vessels riding at anchor, and by the lead the bottom is shoaling. The master asks how you would have him go on.",
      choices: ["Lie to and ring the bell until it lifts", "Stand on slowly with the lead going", "Stand on under full sail"] }),
    answer(s, i) {
      if (i === 0) { s.delay += 1; log(s, "The ship lay to with the bell going and a gun fired every hour. Twice a bell answered out of the fog, quite near.", "event"); return; }
      s.navErr += 10;
      if (chance(i === 1 ? 0.08 : 0.3)) { damage(s, ri(6, 14), ri(4, 10)); addMorale(s, -2); log(s, "A fishing ship at anchor loomed out of the fog under the bow, too close to clear. The two ground together their whole length, with a great deal of bad language in two tongues.", "bad"); }
      else log(s, i === 1 ? "The ship crept on under topsails with the lead going. Nothing was seen and nothing struck." : "The ship stood on under all plain sail and met nothing. The master did not leave the deck all night.", i === 1 ? "event" : "good");
    } });

  opt({ id: "reckoning", cd: 30, when: (s) => (s.navErr > 35 && s.day > 10 ? 0.07 : 0),
    ask(s) {
      const mate = E.hasSkill(s, "mate"), n = Math.round(clamp(s.navErr * 0.6, 20, 90));
      return { title: "Two reckonings", art: "calm", data: { mate },
        text: "After days without a clean sight the master and " + (mate ? "the navigator's mate" : "an old seaman who has made this passage four times") + " have worked the ship's place and differ by " + n + " leagues. Each is certain. The course to be steered depends on which is believed.",
        choices: ["Trust the master", mate ? "Trust the navigator's mate" : "Trust the old seaman", "Steer between the two"] };
    },
    answer(s, i, d) {
      if (i === 0) { addMorale(s, 1); log(s, "I told the master his reckoning should stand. He is the one who answers for the ship.", "event"); }
      else if (i === 1) {
        if (chance(d.mate ? 0.75 : 0.45)) { s.navOff *= 0.3; s.navErr *= 0.5; log(s, "The course was altered by the other reckoning. Two days later a sight of the sun at noon proved it nearly right. The master has said nothing about it.", "good"); }
        else { s.navOff = s.navOff * 1.5 + (rf() - 0.5) * 60; s.navErr += 15; addMorale(s, -2); log(s, "The course was altered by the other reckoning, against the master's judgement. He obeys, and enters his protest in the log.", "bad"); }
      } else { s.navOff *= 0.75; s.navErr *= 0.9; log(s, "A course was steered between the two reckonings, which pleases neither man and cannot be far wrong.", "event"); }
    } });

  opt({ id: "masterSick", when: (s) => (s.day > 10 ? 0.01 : 0),
    ask(s) {
      const mate = E.hasSkill(s, "mate");
      return { title: "The master is ill", art: "sickness", data: { mate },
        text: "The master has taken to his cot with a fever and cannot stand. " + (mate ? "The navigator's mate can keep the reckoning; he has not commanded a ship." : "The first mate is a good seaman who can barely figure, and has never kept a reckoning alone.") + " The ship must be sailed by somebody.",
        choices: [mate ? "Give the ship to the navigator's mate" : "Give the ship to the first mate", "Have the master carried on deck each noon", "Lie to until he mends"] };
    },
    answer(s, i, d) {
      if (i === 0) { if (d.mate) { s.navErr += 6; log(s, "The navigator's mate has the ship. He is young and careful, and the people have noticed no difference.", "good"); } else { s.navErr += 28; s.navOff += (rf() - 0.5) * 70; log(s, "The first mate has the ship. He handles her well and keeps the reckoning with a piece of chalk and a great deal of sighing.", "event"); } }
      else if (i === 1) { s.navErr += 10; if (chance(0.3)) { s.delay += 1; addMorale(s, -2); log(s, "The master was carried up in a chair each noon to take his sight. On the third day he fainted at the rail, and the ship lay to until he could be asked the course.", "bad"); } else log(s, "The master was carried up in a chair each noon, took his sight, gave his orders, and was carried down. In a week he was on his legs.", "good"); }
      else { s.delay += 2; addMorale(s, -2); log(s, "The ship lay to under a reefed main course for two days until the master's fever broke. The people ate their stores and watched a fair wind go to waste.", "event"); }
    } });

  opt({ id: "turtle", cd: 20, when: (s, c) => (warm(c) && c.region !== "iberian" && s.wx.str <= 1 && s.day > 10 ? 0.06 : 0),
    ask: () => ({ title: "Turtles", art: "fishing",
      text: "In the light air the ship is passing among great sea turtles asleep on the surface, each as broad as a table. The seamen say one would feed the whole company a day, and that the flesh is a sovereign thing against the scurvy. A boat would be an afternoon about it.",
      choices: ["Lower a boat and take what they can", "Keep the ship on her course"] }),
    answer(s, i) {
      if (i === 1) { log(s, "The turtles were left asleep. There was some looking over the side at supper.", "event"); return; }
      const n = ri(0, 3);
      if (!n) { log(s, "The boat pulled about all afternoon. Every turtle woke and sounded as the oars came near, and the crew came back with nothing but sunburn.", "event"); return; }
      s.stores.catch += n * E.people(s) * 0.8; s.scurvy = Math.max(0, s.scurvy - 5 * n); addMorale(s, 4);
      log(s, numWord(n) + " turtle" + (n > 1 ? "s were" : " was") + " turned on the back and hoisted aboard. Fresh meat for all hands, and a broth for the sick.", "good");
    } });

  opt({ id: "isle", when: (s, c) => (warm(c) && c.region !== "iberian" && s.day > 12 && c.left > 300 ? 0.015 : 0),
    ask: () => ({ title: "An island not on the chart", art: "port",
      text: "At dawn there is land where the chart shows none: a low island, a mile long, white with sea birds, with surf breaking all round it and one gap in the reef. There may be water on it. There will certainly be eggs. The master will not take the ship within a league, but he will lend the boat.",
      choices: ["Send the boat in through the reef", "Stand on"] }),
    answer(s, i) {
      if (i === 1) { s.navErr += 4; log(s, "The island was marked on the chart with a query against it and left astern.", "event"); return; }
      s.delay += 1;
      if (chance(0.2)) { hurtRandom(s, ri(1, 2), true); if (chance(0.3)) kill(s, s.crew, 1, "by drowning when the boat overset in the surf"); log(s, "The boat was caught by a sea in the gap of the reef and rolled over. Her crew were got back, cut about by the coral, and nothing with them.", "bad"); return; }
      const p = E.people(s), water = chance(0.5);
      s.stores.catch += p * 1.5; if (water) s.stores.water += 250; s.scurvy = Math.max(0, s.scurvy - 6); addMorale(s, 5);
      log(s, "The boat made three journeys and came back loaded to the gunwale with eggs and young birds" + (water ? ", and four casks filled at a pool of rain water." : ". There was no water on the island but what lay in the rocks.") + " The people ate as they have not eaten since England.", "good");
    } });

  // ----- the stores -----
  opt({ id: "foulWater", when: (s) => (s.day > 18 && s.stores.water > 200 ? 0.05 : 0),
    ask: (s) => ({ title: "The water has turned", art: "sickness",
      text: "The cooper has started a fresh tier of water casks and found them all alike: green, ropy, and stinking so that men hold their noses to drink. The old hands say water goes bad and comes good again, given time. " + (s.stores.beer > 100 ? "There is beer that could be mixed with it." : "There is little beer left to mix with it."),
      choices: ["Boil it and serve it out with vinegar", s.stores.beer > 100 ? "Mix it half and half with beer" : "Strain it through cloth and serve it", "Serve it as it is", "Start the worst casks over the side"] }),
    answer(s, i) {
      if (i === 0) { addMorale(s, -1); if (s.items.timber > 0 && chance(0.4)) s.items.timber--; log(s, "The water is boiled in the cook-room coppers a kettle at a time, which burns a deal of firewood, and served out with a dash of vinegar. It is flat and wholesome.", "good"); }
      else if (i === 1) { if (s.stores.beer > 100) { loseStore(s, "beer", 0.2); log(s, "The water is served mixed with beer, which hides the taste and uses the beer a good deal faster than I had reckoned.", "event"); } else { hurtRandom(s, 1, true, "flux"); log(s, "The water is strained through a cloth, which takes out the worst of what swims in it and none of the smell.", "event"); } }
      else if (i === 2) { hurtRandom(s, ri(2, 4), true, "flux"); addMorale(s, -3); log(s, "The water was served out as it came from the cask. By the second day there was a flux among those who drank most of it.", "bad"); }
      else { loseStore(s, "water", 0.3); addMorale(s, 1); log(s, "The worst of the casks were started over the side. What is left is drinkable, and there is a third less of it.", "event"); }
    } });

  opt({ id: "wetBread", when: (s) => (s.day > 5 && s.wx.str >= 3 && s.stores.biscuit > 300 ? 0.03 : 0),
    ask: () => ({ title: "Water in the bread room", art: "repair",
      text: "A sea has found its way into the bread room through a started seam, and a good part of the biscuit is sodden. Wet bread will be blue with mould inside a week. It may be saved if it can be dried, and it cannot be dried in this weather.",
      choices: ["Serve the wet bread first, a double allowance while it lasts", "Bake it dry again in the cook-room, batch by batch", "Throw out what is wet"] }),
    answer(s, i) {
      if (i === 0) { loseStore(s, "biscuit", 0.08); addMorale(s, 3); log(s, "The wet bread is served out first and freely. The people are well pleased with a double allowance, and do not ask why.", "event"); }
      else if (i === 1) { const cook = E.hasSkill(s, "cook"); loseStore(s, "biscuit", cook ? 0.02 : 0.06); log(s, cook ? "The cook has baked the wet biscuit over again, a tray at a time, for three days and nights. Hardly any is lost." : "The wet biscuit was baked over again by whoever could be spared. A good deal was burned and some went mouldy waiting its turn.", cook ? "good" : "event"); }
      else { loseStore(s, "biscuit", 0.12); log(s, "The wet bread went over the side, some twelve parts in the hundred of all we have. The gulls had the benefit.", "bad"); }
    } });

  opt({ id: "ratHunt", when: (s) => (s.day > 8 && s.stores.biscuit > 100 ? 0.025 : 0),
    ask: () => ({ title: "Rats", art: "quarrel",
      text: "The rats have multiplied past bearing. They run over the sleepers at night, they have gnawed a hole in a water cask, and the steward says they eat as much bread as a mess of six. The master knows two remedies, and neither is pleasant.",
      choices: ["Offer a penny for every tail", "Clear the people on deck and smoke the hold with brimstone", "Put up with them"] }),
    answer(s, i) {
      if (i === 0) { const cost = Math.min(s.cash, ri(1, 3)); s.cash -= cost; s.cd.rats = s.day + 30; addMorale(s, 3); log(s, "A penny a tail was cried through the ship. The boys have made a trade of it, and one orphan is said to be worth four shillings. The bread room is quieter.", "good"); }
      else if (i === 1) { s.cd.rats = s.day + 60; s.cd.weevils = s.day + 30; addMorale(s, -2); if (chance(0.08)) { damage(s, 4, 0); log(s, "The brimstone pots were lit and the hatches sealed. One pot overset and charred a beam before it was got at. The rats are dead, at least.", "bad"); } else log(s, "The people spent a wet day on deck while brimstone burned below. Dead rats were shovelled out by the basket. The berths stink of the pit, and nobody slept.", "event"); }
      else { loseStore(s, "biscuit", 0.04); addMorale(s, -2); log(s, "Nothing was done about the rats. They are bolder every night.", "bad"); }
    } });

  opt({ id: "hoard", when: (s) => (s.rations !== "full" && s.day > 10 ? 0.08 : 0),
    ask(s) {
      const g = anyGroup(s, ["gentlemen", "planters", "lawyer", "families"]) || bigGroup(s);
      if (!g) return null;
      return { title: "A private store", art: "quarrel", data: { g: g.id },
        text: "While the rest of the ship is on short allowance, it has come out that " + lower(g.title) + " have a private store in their chests: hams, a keg of butter, raisins and several dozen of wine, brought aboard as baggage. The messes forward are loud that it should be shared.",
        choices: ["Take it into the common stock", "Buy it from them at a fair price", "Leave them what is their own"] };
    },
    answer(s, i, d) {
      const g = unit(s, d.g) || bigGroup(s), p = E.people(s);
      if (i === 0) { s.stores.meat += p * 1.5; s.stores.cheese += p * 0.5; addMorale(s, E.restive(s) > 0.5 ? -4 : 1); log(s, "The private store was carried to the steward's room and entered in his book. The messes cheered. Its owners have told me what they think of me, at length.", "event"); }
      else if (i === 1) { const cost = Math.min(s.cash, ri(5, 10)); s.cash -= cost; s.stores.meat += p * 1.5; s.stores.cheese += p * 0.5; addMorale(s, 3); log(s, "I bought the hams and butter for £" + cost + " and put them in the common stock. " + (g ? "The owners" : "They") + " kept the wine, which seemed to me a fair division.", "good"); }
      else { addMorale(s, -5); log(s, "I ruled that a man's baggage is his own. It is good law, and it is not liked. The smell of frying ham has become a grievance.", "bad"); }
    } });

  opt({ id: "steward", when: (s) => (s.day > 10 ? 0.02 : 0),
    ask: () => ({ title: "False weights", art: "quarrel",
      text: "A deputation of the messes charges the steward with serving short weight: they say his pound is fourteen ounces and the difference goes to his friends. The steward says the beam is true and the people are liars. The master says every ship hears the same complaint by the third week.",
      choices: ["Have the weights tried on deck before everybody", "Set a passenger chosen by the messes to watch the serving out", "Dismiss the complaint"] }),
    answer(s, i) {
      if (i === 0) { if (chance(0.5)) { addMorale(s, 5); s.stores.meat += E.people(s); log(s, "The weights were tried against the gunner's shot. The steward's pound was an ounce and a half light. He has been put before the mast, and a keg he had laid by has gone back into the store.", "good"); } else { addMorale(s, 2); log(s, "The weights were tried against the gunner's shot and found true to a hair. The complainers looked foolish, and the steward has been unbearable since.", "event"); } }
      else if (i === 1) { addMorale(s, 4); log(s, "The messes chose a sober man of their own to stand by at the serving out. Nothing has changed but the grumbling, which has stopped.", "good"); }
      else { addMorale(s, -4); log(s, "I told them I would hear no more of it. They went forward convinced that I have my share of the missing ounces.", "bad"); }
    } });

  opt({ id: "halfway", when: (s, c) => (c.past >= 0.5 && c.past < 0.7 && s.day > 15 ? 0.5 : 0),
    ask: (s) => ({ title: "Half way over", art: "calm",
      text: "By the master's reckoning the ship has run half her distance. It is the custom to mark it, and the people have been asking. " + (s.animals.pig > 0 ? "There is a pig that could be killed" : "There is no pig left to kill") + ", and there is beer that could be broached. There is also the other half of the ocean to be fed across.",
      choices: [s.animals.pig > 0 ? "Kill a pig and broach a cask for all hands" : "Broach a cask and serve a double allowance", "Allow a dance on deck and an extra cheese to each mess", "Let the day pass like any other"] }),
    answer(s, i) {
      const p = E.people(s);
      if (i === 0) { if (s.animals.pig > 0) { s.animals.pig--; s.stores.catch += 40; } else { ["biscuit", "meat"].forEach((k) => { s.stores[k] = Math.max(0, s.stores[k] - p * 0.4); }); } s.stores.beer = Math.max(0, s.stores.beer - p * 0.8); addMorale(s, 10); log(s, "The day was kept as a feast. There was fresh meat or double measure at every mess, the beer went round, and the seamen danced a hornpipe on the main hatch. I have not seen so many of them smile since we left England.", "good"); }
      else if (i === 1) { s.stores.cheese = Math.max(0, s.stores.cheese - p * 0.4); addMorale(s, 6); log(s, "A fiddle was found and there was dancing on deck until the light went, with a cheese to every mess. It cost little and was worth a good deal.", "good"); }
      else { addMorale(s, -3); log(s, "The day passed like any other. The people had expected something, and noted that they did not get it.", "event"); }
    } });

  opt({ id: "tobacco", when: (s) => (s.day > 4 ? 0.02 : 0),
    ask: () => ({ title: "Tobacco below", art: "quarrel",
      text: "The master has found men drinking tobacco in their berths at night, with a lit pipe passing from hand to hand among straw bedding. He wants it forbidden through the ship. The smokers answer that it is the one comfort they have, and that it keeps off the infection.",
      choices: ["Allow it on the open deck only, by daylight", "Forbid it altogether", "Let them be"] }),
    answer(s, i) {
      if (i === 0) { addMorale(s, -1); log(s, "Tobacco may be taken on the forecastle by daylight and nowhere else. A tub of water stands by for the ashes. It is grumbled at and obeyed.", "event"); }
      else if (i === 1) { addMorale(s, -4); log(s, "Tobacco is forbidden in the ship and the pipes are locked in the steward's room. Half the men aboard are out of temper, and I suspect it is smoked in the dark all the same.", "bad"); }
      else if (chance(0.25)) { damage(s, 4, 0); hurtRandom(s, 1, false); addMorale(s, -4); log(s, "They were let be. On the fourth night a mattress took fire from a dropped coal. It was dragged up and thrown overboard burning, with the man's hands scorched who did it.", "bad"); }
      else { addMorale(s, 2); log(s, "They were let be. The 'tween decks is blue with smoke of an evening, and nothing has caught yet.", "event"); }
    } });

  opt({ id: "brazier", cd: 25, when: (s) => (s.wx.temp <= -1 && s.day > 4 ? 0.04 : 0),
    ask: () => ({ title: "Cold between decks", art: "sickness",
      text: "It is bitter cold. The people lie in their berths in every stitch they own, the children cry with it, and nothing below has been dry for a week. The mothers ask for a pan of coals in the 'tween decks. The master says fire below hatches is the thing he fears most at sea.",
      choices: ["Allow one brazier, with a seaman to watch it", "Serve out hot broth and a dram instead", "Refuse"] }),
    answer(s, i) {
      if (i === 0) { addMorale(s, 4); s.wet = 0; cure(s, ["fever"], 1); if (chance(0.08)) { damage(s, 6, 0); hurtRandom(s, 1, false); addMorale(s, -6); log(s, "A brazier was allowed. In the night the ship lurched and threw the coals into the bedding. It was put out with the loss of a berth and a great deal of screaming.", "bad"); } else log(s, "A brazier was set on a bed of sand amidships with a seaman sitting over it. The people dry their clothes by turns, and the coughing is less.", "good"); }
      else if (i === 1) { const p = E.people(s); s.stores.peas = Math.max(0, s.stores.peas - p * 0.3); s.stores.beer = Math.max(0, s.stores.beer - p * 0.3); addMorale(s, 3); log(s, "Hot pease broth is carried below morning and night, with a dram of spirits for the grown people. It warms them for an hour.", "good"); }
      else { addMorale(s, -4); hurtRandom(s, ri(1, 2), false, "fever"); log(s, "I would not have fire below. The cold has got into the weakest of them, and there is more sickness for it.", "bad"); }
    } });

  opt({ id: "hatches", cd: 20, when: (s, c) => (s.wx.str >= 3 && c.crowd > 0.75 && s.day > 5 ? 0.04 : 0),
    ask: () => ({ title: "Battened down", art: "storm",
      text: "The hatches have been closed three days against the weather. Below, the air is so thick that a candle burns blue, the sick lie in their own filth, and people have fainted. The master says that with the hatches off, every sea that comes aboard will go down among them.",
      choices: ["Open the lee hatch between the seas", "Bring the people up by twenties for a quarter of an hour", "Keep all fast until the weather eases"] }),
    answer(s, i) {
      if (i === 0) { addMorale(s, 2); if (chance(0.4)) { s.wet = (s.wet || 0) + 3; loseStore(s, "biscuit", 0.02); log(s, "The lee hatch was opened. Within the hour a sea came over the weather rail and poured down it, a ton of green water into the beds. The air is sweeter and everything is soaked.", "bad"); } else log(s, "The lee hatch was opened and a seaman stood by to clap it on at a shout. The foul air went out of her like smoke.", "good"); }
      else if (i === 1) { addMorale(s, 3); if (chance(0.15)) hurtRandom(s, 1, false); log(s, "The people were brought up by twenties to hold on to the life lines and breathe. They went down again wet through and grateful.", "good"); }
      else { addMorale(s, -4); hurtRandom(s, ri(1, 3), false, "fever"); log(s, "The hatches stayed on. The ship is dry below and the air is poison. More have sickened.", "bad"); }
    } });

  // ----- the company -----
  opt({ id: "stowaway", when: (s) => (s.day >= 2 && s.day <= 7 ? 0.14 : 0),
    ask: () => ({ title: "A stowaway", art: "quarrel",
      text: "The boatswain has pulled a boy of fourteen or so out of the cable tier, half starved and green with sea-sickness. He says he is a prentice run from a master who beat him, and that he would sooner drown than go back. He has no money and is on nobody's list.",
      choices: ["Give him to the boatswain for a ship's boy", "Find a family to take him in as a passenger", "Keep him in irons on bread and water"] }),
    answer(s, i) {
      s.flags.stowaway = { day: s.day, choice: i };
      if (i === 0) { s.crew.n++; s.crew.start++; log(s, "The boy was entered on the ship's books without wages. The boatswain has promised to make a seaman of him or kill him.", "event"); }
      else if (i === 1) { const g = anyGroup(s, ["families", "farmers", "pilgrims", "fisherfolk", "refugees"]) || bigGroup(s); if (g) { g.n++; g.start++; s.stats.embarked++; } else { s.crew.n++; s.crew.start++; } addMorale(s, 2); log(s, "A household that lost a son last winter has taken the boy in. He is one more mouth and pays nothing, and the women of the company think the better of me.", "good"); }
      else { s.crew.n++; s.crew.start++; addMorale(s, -3); log(s, "The boy was put in the bilboes as a warning to others, though there are no others. The people think it hard.", "bad"); }
    } });
  add({ id: "stowawayAfter", cd: 9999, when: (s) => (s.flags.stowaway && !s.flags.stowaway.done && s.day >= s.flags.stowaway.day + 9 ? 1 : 0),
    news(s) {
      const f = s.flags.stowaway || (s.flags.stowaway = { day: s.day, choice: 0 });
      f.done = 1;
      if (f.choice === 0) { if (chance(0.7)) { addMorale(s, 2); log(s, "The stowaway I gave to the boatswain goes aloft like a cat and has the makings of a topman. The master says he has paid for his bread already.", "good"); } else { loseStore(s, "cheese", 0.04); log(s, "The stowaway I gave to the boatswain was caught with a cheese under his jacket. The boatswain dealt with it, and tells me the boy will do well enough once he is fed.", "event"); } }
      else if (f.choice === 1) { addMorale(s, 2); log(s, "The stowaway boy I placed with a family now fetches their water and minds their children, and answers to their name. Nobody remembers that he was not on the list.", "good"); }
      else { addMorale(s, 1); log(s, "I had the stowaway let out of irons after a week; the people's looks were more than I cared to bear. He has gone to the boatswain, thin and silent, and works.", "event"); }
    } });

  opt({ id: "wedding", when: (s) => (s.day > 15 && s.morale > 30 ? 0.02 : 0),
    ask(s) {
      const g = bigGroup(s);
      if (!g) return null;
      const a = firstName(false) + " " + pick(D.NAMES.sur), b = firstName(true) + " " + pick(D.NAMES.sur);
      return { title: "A marriage at sea", art: "calm", data: { a, b },
        text: a + " and " + b + ", of " + lower(g.title) + ", ask leave to be married without waiting for the land. " + (E.hasSkill(s, "minister") ? "The minister is willing." : "There is no minister aboard; the master says he may do it by the custom of the sea.") + " Her father is against it and his mother for it, and the whole 'tween decks has an opinion.",
        choices: ["Marry them, with a supper for the company", "Marry them plainly and at once", "Bid them wait until they are ashore"] };
    },
    answer(s, i, d) {
      const p = E.people(s);
      if (i === 0) { s.stores.beer = Math.max(0, s.stores.beer - p * 0.6); s.stores.cheese = Math.max(0, s.stores.cheese - p * 0.3); addMorale(s, 8); log(s, d.a + " and " + d.b + " were married on the quarter-deck under an awning, and the company supped on the best the steward could find. Even her father danced.", "good"); }
      else if (i === 1) { addMorale(s, 3); log(s, d.a + " and " + d.b + " were married at noon in a few words, with the ship's company for witnesses, and the watch was called directly after.", "good"); }
      else { addMorale(s, -2); log(s, "I told " + d.a + " and " + d.b + " that the land would be time enough. They took it quietly. Their friends did not.", "event"); }
    } });

  opt({ id: "gaming", when: (s) => (s.day > 6 ? 0.02 * (anyGroup(s, ["soldiers", "outlaws", "gentlemen", "seamen"]) ? 2 : 1) : 0),
    ask(s) {
      const sharp = anyGroup(s, ["soldiers", "outlaws", "gentlemen", "seamen"]), loser = anyGroup(s, ["craftsmen", "farmers", "families", "planters"]) || bigGroup(s);
      if (!loser) return null;
      return { title: "Dice", art: "quarrel",
        text: "There has been gaming every night under the forecastle, and now a young man of " + lower(loser.title) + " has lost everything he owns at it: his money, his tools, and the coat off his back, to " + (sharp && sharp !== loser ? "one of " + lower(sharp.title) : "one of the seamen") + ". His wife has come to you weeping. The winner says the dice were fair and a debt is a debt.",
        choices: ["Make the winner give back the tools and the coat", "Forbid all gaming for money in the ship", "Leave it as their own affair"] };
    },
    answer(s, i) {
      if (i === 0) { addMorale(s, 2); log(s, "I ruled that a man may lose his money but not his living. The tools and the coat went back, the money stayed where it was, and both sides think themselves wronged, which is usually a sign of justice.", "event"); }
      else if (i === 1) { const rough = E.restive(s) > 0.45; addMorale(s, rough ? -4 : 1); log(s, "Gaming for money is forbidden and the dice went over the side. " + (rough ? "The rougher sort say that I mean to make a meeting-house of the ship." : "The sober part of the company is glad of it."), rough ? "bad" : "event"); }
      else { addMorale(s, -3); if (chance(0.35)) hurtRandom(s, 1, false); log(s, "I would not meddle. The young man's friends have taken it up for him with their fists.", "bad"); }
    } });

  opt({ id: "sabbath", when: (s) => (godly(s) && s.day > 5 ? 0.035 : 0),
    ask(s) {
      const g = E.group(s, "pilgrims");
      return { title: "The Sabbath", art: "calm",
        text: (g ? "The elders of " + lower(g.title) : "The minister and some of the graver passengers") + " ask that Sunday be kept through the whole ship: no fishing, no gaming, no fiddle, and the seamen to do no work that can wait. The boatswain replies that the wind does not know what day it is, and nor will he.",
        choices: ["Keep it among the passengers; the ship's work goes on", "Keep it through the whole ship", "Leave each to his own conscience"] };
    },
    answer(s, i) {
      if (i === 0) { addMorale(s, 2); log(s, "Sunday will be kept quietly between decks, and the seamen left to the master. Both parties accept it without enthusiasm.", "event"); }
      else if (i === 1) { const rough = E.restive(s) > 0.4; addMorale(s, rough ? -3 : 4); log(s, "Sunday is to be kept by all hands. " + (rough ? "The godly are content. The rest spend the day yawning, and the seamen call me the Bishop." : "The ship is as quiet on that day as a country church, and seems the better for the rest."), rough ? "event" : "good"); }
      else { addMorale(s, -3); log(s, "I told them every man must answer for his own Sunday. The elders bowed and withdrew, and prayed for me that evening by name.", "event"); }
    } });

  opt({ id: "sickBerth", cd: 20, when: (s) => (sickShare(s) > 0.1 ? 0.12 : 0),
    ask: (s) => ({ title: "The sick", art: "sickness",
      text: "There are " + E.sickCount(s, true) + " sick in the ship, lying among the well in the common berths. " + (E.hasSkill(s, "surgeon") ? "The surgeon asks for a place apart where he can come at them, and names the great cabin, which is yours." : "There is no surgeon. The women who nurse them ask for a place apart with light and air, and the only such place is the great cabin, which is yours.") + " The other course is to cleanse the whole deck.",
      choices: ["Give up the great cabin for a sick berth", "Wash down the 'tween decks with vinegar and burn pitch", "Leave the sick with their own people"] }),
    answer(s, i) {
      if (i === 0) { const n = cure(s, ["fever", "flux"], E.hasSkill(s, "surgeon") ? 5 : 3); addMorale(s, 5); log(s, "The sick were carried aft to the great cabin, and I have slung a hammock in the steerage with the mates. " + (n ? "With light, air and room, " + nw(n) + " of them mended within the week." : "They are no better yet, but they are cleaner and quieter.") + " The people have seen where I sleep.", "good"); }
      else if (i === 1) { const n = cure(s, ["flux"], 3); s.badFood = 0; s.wet = 0; addMorale(s, 1); log(s, "The decks were washed with vinegar and pans of pitch burned fore and aft until nobody could see." + (n ? " The flux has eased." : " Whether it does good the surgeons dispute; it smells better than what was there before."), "event"); }
      else { addMorale(s, -2); hurtRandom(s, ri(1, 3), false, "fever"); log(s, "The sick stay with their own people, who will not be parted from them. The sickness goes from berth to berth.", "bad"); }
    } });

  opt({ id: "amputation", cd: 15, when: (s) => (E.units(s).some((u) => u.sick.hurt > 0) ? 0.07 : 0),
    ask(s) {
      const u = E.units(s).find((x) => x.sick.hurt > 0);
      if (!u) return null;
      const surgeon = E.hasSkill(s, "surgeon");
      return { title: "A leg to come off", art: "sickness", data: { u: u.id, surgeon },
        text: "The wound of " + oneOf(u) + ", a leg crushed some days since, has turned black and stinks. " + (surgeon ? "The surgeon says it must come off above the knee today, or the patient will be dead in three." : "There is no surgeon. The carpenter has a saw and the cook a hot iron, and the boatswain has seen it done.") + " The patient begs to be let alone.",
        choices: [surgeon ? "Let the surgeon take the leg" : "Have the leg taken off", "Poultice it and wait"] };
    },
    answer(s, i, d) {
      const u = unit(s, d.u) || s.crew;
      if (u.sick.hurt <= 0) { log(s, "The matter settled itself before anything was done.", "event"); return; }
      if (i === 0) { if (chance(d.surgeon ? (s.items.chest > 0 ? 0.8 : 0.65) : 0.4)) { u.sick.hurt--; addMorale(s, 1); log(s, "The leg was taken off in four minutes, with six men to hold. The stump is clean, and the patient asked for beer this morning.", "good"); } else kill(s, u, 1, "under the knife, of the loss of blood", "hurt"); }
      else if (chance(0.3)) { u.sick.hurt--; addMorale(s, 2); log(s, "The leg was poulticed with bread and wine and left to nature. Against all reason the blackness has gone back, and the patient will keep the leg.", "good"); }
      else if (chance(0.7)) kill(s, u, 1, "of a mortified wound", "hurt");
      else log(s, "The leg was poulticed and left. It is no better and no worse.", "event");
    } });

  opt({ id: "mateBlow", when: (s) => (s.day > 7 ? 0.018 : 0),
    ask(s) {
      const g = bigGroup(s);
      if (!g) return null;
      return { title: "A blow struck", art: "quarrel",
        text: "The second mate, hurrying men to the braces, found a passenger of " + lower(g.title) + " in his way and knocked him down with a rope's end, laying his cheek open. The passengers say they are not dogs. The master says his officers must be obeyed on deck, and that a ship where they are not is a ship in danger.",
        choices: ["Uphold the mate; passengers must keep clear of the work", "Require the mate to ask pardon before the company", "Pay the man a crown for his hurt and say no more"] };
    },
    answer(s, i) {
      if (i === 0) { addMorale(s, -4); log(s, "I upheld the mate. The deck is clear when sail is handled now, and the passengers speak to the officers only when spoken to.", "event"); }
      else if (i === 1) { if (chance(0.6)) { addMorale(s, 4); log(s, "The mate asked pardon, in few words and a very red face. The master was displeased with me for a day and has got over it.", "good"); } else { addMorale(s, 1); damage(s, 0, 4); log(s, "The mate asked pardon before them all, and the seamen have worked to the letter of their orders since and no further. Some rope has chafed through that a willing man would have seen.", "event"); } }
      else { s.cash = Math.max(0, s.cash - 1); addMorale(s, 1); log(s, "A crown changed hands and the matter was let drop. It is cheap, and it settles nothing.", "event"); }
    } });

  opt({ id: "crewWages", when: (s) => (s.day > 15 && (s.crew.dead > 0 || E.ableCrew(s) < E.ship(s).crewIdeal) ? 0.04 : 0),
    ask(s) {
      const cost = Math.max(4, Math.round(s.crew.n * 0.5));
      return { title: "The seamen come aft", art: "quarrel", data: { cost },
        text: "The seamen have come aft in a body, caps in hand and civil. They are fewer than signed, they say, and do the work of the full number, watch and watch, pumping besides. They ask ten shillings a man over their wages, to be paid at the landing, or they will work the ship and do no more than that.",
        choices: ["Promise the ten shillings (£" + cost + ")", "Give them a double allowance of beer instead", "Refuse"] };
    },
    answer(s, i, d) {
      if (i === 0) { s.cash -= Math.min(s.cash, d.cost); addMorale(s, 3); s.ship.rig = Math.min(100, s.ship.rig + 3); log(s, "I gave my word for ten shillings a man and set the sum aside in the chest. They gave three cheers and went forward, and the ship has been handled smartly since.", "good"); }
      else if (i === 1) { loseStore(s, "beer", 0.1); addMorale(s, 1); log(s, "They were offered beer in place of money and took it, being seamen. The casks will feel it.", "event"); }
      else if (chance(0.4)) log(s, "I refused them. They heard it in silence, and to their credit the work has gone on as before.", "event");
      else { addMorale(s, -4); damage(s, 0, 6); log(s, "I refused them. They do what they are ordered and not a hand's turn more, and the rigging shows it.", "bad"); }
    } });

  opt({ id: "deadGoods", when: (s) => (deadSoFar(s) >= 1 && s.day > 6 ? 0.05 : 0),
    ask: () => ({ title: "A dead man's chest", art: "burial",
      text: "One of those who have died left a sea chest: clothes, a good cloak, bedding, some tools and a purse with a few pounds in it. By the custom of the sea such things are sold at the mainmast to the highest bidder. There may be kin at home; and there are people aboard shivering for want of a blanket.",
      choices: ["Sell them at the mast and keep the money for the heirs", "Give the clothes and bedding to those in most need", "Lock the chest up as it is"] }),
    answer(s, i) {
      if (i === 0) { addMorale(s, 1); log(s, "The chest was sold at the mast. A cloak worth ten shillings fetched thirty, as such things do at sea. The money is sealed in a bag with the man's name on it.", "event"); }
      else if (i === 1) { addMorale(s, 3); if (chance(0.25)) { hurtRandom(s, ri(1, 2), false, "fever"); log(s, "The clothes and bedding were given to the poorest of the company. It seems the sickness went with them: those who had the blankets are down with the same fever.", "bad"); } else log(s, "The clothes and bedding were given to those who had least. The purse I keep for the heirs.", "good"); }
      else { addMorale(s, -1); log(s, "The chest was corded and put in the hold for the heirs, if any are found. A widow with two children and one blanket watched it go down.", "event"); }
    } });

  opt({ id: "duel", when: (s) => (E.hasType(s, "gentlemen") || E.hasType(s, "soldiers") ? 0.025 : 0),
    ask(s) {
      const g = anyGroup(s, ["gentlemen", "soldiers"]);
      if (!g || g.n < 2) return null;
      return { title: "A challenge", art: "quarrel", data: { g: g.id },
        text: "Two of " + lower(g.title) + " have quarrelled over " + pick(["a point of precedence at table", "a hand of cards", "something said about a lady in Kent", "the conduct of a siege neither was at"]) + ", and one has given the other the lie. They mean to fight with swords on the forecastle at first light, and have asked the master, very politely, to keep his men out of the way.",
        choices: ["Forbid it and lock up their swords", "Make them swear to put it off until the land", "Let them fight"] };
    },
    answer(s, i, d) {
      const g = unit(s, d.g) || bigGroup(s);
      if (i === 0) { addMorale(s, -2); log(s, "Their swords are in the arms chest and the two are forbidden the same side of the deck. They hold me no gentleman, and are both alive to say it.", "event"); }
      else if (i === 1) { if (chance(0.7)) log(s, "Both gave their word to wait for dry land, where I suppose they will have forgotten it. They dine at opposite ends of the table.", "good"); else { hurtRandom(s, 1, false); addMorale(s, -2); log(s, "Both gave their word, and broke it two nights after with knives in the dark of the steerage. One is cut to the bone.", "bad"); } }
      else if (g && chance(0.35)) { kill(s, g, 1, "of a sword thrust got in a duel"); addMorale(s, -3); }
      else { hurtRandom(s, 1, false); addMorale(s, 1); log(s, "They fought at sunrise with half the ship looking on from the rigging. One was run through the sword arm, honour was declared satisfied, and they breakfasted together.", "event"); }
    } });

  opt({ id: "jonah", cd: 30, when: (s) => ((s.calms >= 3 || s.foul >= 4) && s.morale < 55 ? 0.15 : 0),
    ask(s) {
      const g = anyGroup(s, ["parish", "refugees", "lawyer", "pilgrims"]) || bigGroup(s);
      if (!g) return null;
      return { title: "A Jonah", art: "quarrel",
        text: "The wind has been wrong for days and the seamen have found the reason: one of " + lower(g.title) + ", who they say whistled on deck, came aboard on a Friday, and looks at the sky. They will not go aloft while that person is on deck, and some of the passengers have begun to repeat it.",
        choices: ["Speak to all hands and put the nonsense down", "Keep the person below until the wind changes", "Say nothing and let it blow over"] };
    },
    answer(s, i) {
      if (i === 0) { if (chance(godly(s) ? 0.75 : 0.5)) { addMorale(s, 4); log(s, "I had all hands aft and asked which of them would stand up and say he feared a poor passenger in a shawl. Nobody would. The wind is the wind.", "good"); } else { addMorale(s, -3); log(s, "I spoke to all hands. They heard me out, and believe exactly what they believed before, and now also that I am in it.", "bad"); } }
      else if (i === 1) { addMorale(s, -1); log(s, "The poor soul keeps below, at my asking, for peace. It is an injustice, and it has quieted the ship.", "event"); }
      else if (chance(0.5)) log(s, "I said nothing. The talk went on for some days and wore itself out.", "event");
      else { addMorale(s, -5); hurtRandom(s, 1, false); log(s, "I said nothing, and it did not blow over. The person was jostled at the hatch and fell the height of the ladder.", "bad"); }
    } });

  opt({ id: "lookout", when: (s) => (s.day > 8 ? 0.02 : 0),
    ask: () => ({ title: "Asleep on watch", art: "quarrel",
      text: "In the middle watch the mate found the lookout asleep at the foremast head. On a king's ship it is a flogging matter. The man has stood watch and watch for a fortnight because of the sick, and says so. The master leaves it to you, since you pay the wages.",
      choices: ["Stop his beer for a week", "Have him flogged at the capstan", "Let it go with a warning"] }),
    answer(s, i) {
      if (i === 0) { addMorale(s, 1); log(s, "The lookout loses his beer for a week. The seamen think it fair, and the mast-head has been wide awake since.", "event"); }
      else if (i === 1) { addMorale(s, -4); if (sickTotal(s.crew) < s.crew.n) s.crew.sick.hurt++; log(s, "The lookout had a dozen at the capstan. The passengers were made to go below, and heard it. He is in his hammock, and the forecastle is silent when I pass.", "bad"); }
      else if (chance(0.6)) { addMorale(s, 2); log(s, "I let him off with a warning. He looked as if he had been reprieved from the gallows, and is the keenest pair of eyes in the ship.", "good"); }
      else { damage(s, ri(2, 5), ri(2, 6)); log(s, "I let him off with a warning. A week later another man slept, and the ship was taken aback in a squall before anyone called the watch.", "bad"); }
    } });

  // ----- other sails -----
  opt({ id: "consort", when: (s, c) => (s.day > 3 && c.left > 500 && !s.flags.consort ? 0.006 + c.reg.friendly * 0.3 : 0),
    ask: () => ({ title: "Company offered", art: "sail",
      text: "A ship of Dartmouth bound the same way has spoken you. Her master proposes to sail in company: two ships are a harder mouthful for a rover than one, and each may help the other in distress. She is a dull sailer, and you would have to shorten sail to keep her in sight.",
      choices: ["Sail in company with her", "Thank him and go on alone"] }),
    answer(s, i) {
      if (i === 0) { s.flags.consort = s.day + ri(8, 14); s.delay += 1; addMorale(s, 4); log(s, "We sail in company with the Dartmouth ship, a lantern at each stern by night. It is a comfort to see another light on the sea. We lose some way waiting for her.", "good"); }
      else { s.flags.consort = -1; log(s, "We wished the Dartmouth ship a good passage and left her astern by evening.", "event"); }
    } });
  add({ id: "consortPart", cd: 9999, when: (s) => (s.flags.consort > 0 && s.day >= s.flags.consort ? 1 : 0),
    news(s) {
      s.flags.consort = -1;
      if (chance(0.5)) { addMorale(s, -2); log(s, "The Dartmouth ship I chose to sail with was not in sight at dawn. We lay to half the forenoon and fired a gun, and had no answer. We go on alone.", "event"); }
      else { s.navOff *= 0.5; s.navErr *= 0.6; log(s, "The Dartmouth ship I chose to sail with has borne away for her own port. Before we parted the two masters compared reckonings, and her boat brought across a cheese with her master's compliments.", "good"); }
    } });

  opt({ id: "homeward", when: (s, c) => (s.day > 6 && c.region !== "channel" && c.past < 0.8 && E.sickCount(s, false) >= 3 ? 0.03 : 0),
    ask(s) {
      const n = Math.min(6, s.groups.reduce((a, g) => a + sickTotal(g), 0)), cost = Math.max(2, n * 2);
      if (n < 1 || E.passengers(s) - n < 3) return null;
      return { title: "A ship bound home", art: "sail", data: { n, cost },
        text: "A Bristol ship homeward bound has hove to within hail. Her master will carry letters, and for £" + cost + " he will take " + (n === 1 ? "the worst of your sick" : "the " + nw(n) + " worst of your sick") + " back to England, where they may live. They would be lost to the plantation, and some would sooner die than turn back.",
        choices: ["Send the worst of the sick home in her (£" + cost + ")", "Send letters only", "Send nothing"] };
    },
    answer(s, i, d) {
      if (i === 0) {
        if (s.cash < d.cost) { log(s, "Her master would take them, but not for nothing, and the chest would not bear it. Letters went across instead.", "event"); return; }
        let moved = 0;
        s.groups.forEach((g) => ["cons", "scurvy", "pox", "fever", "flux", "hurt"].forEach((k) => { while (g.sick[k] > 0 && moved < d.n && g.n > 0) { g.sick[k]--; g.n--; g.landed++; moved++; } }));
        s.cash -= d.cost; s.stats.landed += moved; addMorale(s, -2);
        log(s, numWord(moved) + " of the sick " + (moved === 1 ? "was" : "were") + " lowered into her boat in a chair, with £" + d.cost + " for their keep. Their people wept to see them go. They are out of my hands, and I think more likely to live.", "event");
      } else if (i === 1) { addMorale(s, 3); log(s, "A bag of letters went across to her, every one written in haste on a knee. It is something to know that word of us will reach England.", "good"); }
      else log(s, "We gave her the news and let her go.", "event");
    } });

  opt({ id: "prize", when: (s, c) => (s.day > 5 && anyGroup(s, ["soldiers", "outlaws", "gentlemen"]) && ["iberian", "trades", "caribbean", "bermuda", "virginia"].includes(c.region) ? 0.02 : 0),
    ask(s) {
      const g = anyGroup(s, ["soldiers", "outlaws", "gentlemen"]);
      if (!g) return null;
      return { title: "A temptation", art: "sail", data: { g: g.id, power: ri(15, 55) },
        text: "A small Spanish bark lies becalmed a mile off, deep laden and with few men showing. Some of " + lower(g.title) + " have come aft to point out that she could be had for the asking, that nobody in England would inquire, and that her cargo would pay for the whole plantation. England and Spain are at peace, and the word for it is piracy.",
        choices: ["Forbid it", "Let them take her"] };
    },
    answer(s, i, d) {
      const g = unit(s, d.g) || bigGroup(s);
      if (i === 0) { addMorale(s, godly(s) ? 2 : -2); log(s, "I told them that I came out to plant a colony and not to be hanged at Wapping. The bark got a breeze at sunset and was gone.", "event"); return; }
      s.stats.fights++;
      if (s.items.powder > 0) s.items.powder--;
      const ours = E.fightPower(s) * 0.6;
      if (chance(ours / (ours + d.power))) { const took = ri(40, 120); s.cash += took; s.stores.beer += 200; addMorale(s, godly(s) ? -6 : 5); log(s, "The boats went away full of armed men and the bark struck without a shot. She had wine, hides and £" + took + " in silver. Her people were left their ship and their lives. " + (godly(s) ? "The godly will not touch the wine, and pray for us aloud." : "Nobody aboard seems troubled in conscience."), "good"); }
      else { if (g) kill(s, g, Math.min(g.n, ri(1, 3)), "in an attempt on a Spanish bark"); hurtRandom(s, ri(1, 3), true); addMorale(s, -6); log(s, "The bark had more men than she showed, and a pair of swivel guns. The boats were beaten off with loss. We have made an enemy, and deserved to.", "bad"); }
    } });

  // ================= optional detours =================
  const detour = (id, title, ready, text, wp, yes, no) => add({ id, cd: 9999, when: (s, c) => (!s.flags[id] && ready(s, c) ? 1 : 0),
    ask(s, c) { s.flags[id] = 1; return { title, art: "port", text: text(s, c), choices: [yes, "Hold the course"] }; },
    answer(s, i) {
      if (i === 0) {
        while (s.path.length > 1 && !s.path[0].stop && Math.abs(s.path[0].lon - wp.lon) < 12) s.path.shift(); // no doubling back to rejoin the old track
        s.path.unshift({ lat: wp.lat, lon: wp.lon, stop: wp.id }); s.flags.autoStop = wp.id; log(s, "The helm was put up for " + wp.name + ".", "event");
      } else log(s, no, "event");
    } });
  detour("azoresOffer", "The Azores", (s) => s.route === "north" && s.pos.lon < -19 && s.pos.lon > -27 && s.pos.lat > 43,
    (s) => "By the master's reckoning the Azores lie some hundred and fifty leagues to the south. He can bear away for them if you wish it: fresh food, sweet water and a rest for the sick, at a cost of a week or more.",
    D.STOPS.azores, "Bear away for the Azores", "The master held his course to the westward and left the Azores to the south.");
  detour("bermudaOffer", "Bermuda", (s, c) => s.dest === "jamestown" && dist(s.pos, D.STOPS.bermuda) < 380 && (s.ship.hull < 65 || s.scurvy > 30 || E.sickCount(s, true) / c.people > 0.15 || s.fed < 0.9),
    () => "The ship is in a poor way, and the master reminds you that Bermuda lies within a few days' sail: an English colony where the sick could be landed and the ship made good. Finding so small an island is its own hazard.",
    D.STOPS.bermuda, "Bear away for Bermuda", "The master held his course for the Chesapeake.");

  if (NODE) module.exports = E;
})(typeof window !== "undefined" ? window : globalThis);
