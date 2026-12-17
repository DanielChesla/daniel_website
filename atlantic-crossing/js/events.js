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
    when: (s, c) => (s.day < 2 ? 0 : Object.values(c.reg.hostile).reduce((a, b) => a + b, 0)),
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
