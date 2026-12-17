/* Atlantic Crossing: static game data. (c) Daniel Chesla. All rights reserved. */
(function (root) {
  "use strict";
  const D = {};

  D.YEAR = 1620;
  D.MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  D.MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // 1620 was a leap year

  D.BACKGROUNDS = [
    { id: "merchant", name: "Merchant adventurer", money: 800, mult: 1.0, loanMax: 300,
      blurb: "You have a full purse and friends in the City. The easiest start, and the least credit for it." },
    { id: "yeoman", name: "Yeoman farmer", money: 500, mult: 1.5, loanMax: 200,
      blurb: "You have sold a good farm. Enough to fit out a voyage if you count every pound." },
    { id: "elder", name: "Elder of a poor congregation", money: 250, mult: 2.0, loanMax: 150,
      blurb: "Your people have pooled what little they own. The hardest start, and the most credit if you land them." },
  ];

  D.PORTS = [
    { id: "london", name: "London", lat: 51.5, lon: 0.6, price: 0.9, groups: 10, skilled: 8, wait: [2, 9],
      blurb: "Cheapest stores and the most people looking for a passage. A long way down the Thames and the Channel before open sea, and often a long wait for a wind." },
    { id: "southampton", name: "Southampton", lat: 50.8, lon: -1.3, price: 1.0, groups: 9, skilled: 7, wait: [1, 6],
      blurb: "Fair prices and a fair number of passengers. Halfway down the Channel already." },
    { id: "plymouth", name: "Plymouth", lat: 50.35, lon: -4.15, price: 1.15, groups: 8, skilled: 6, wait: [0, 4],
      blurb: "The last good harbour before the ocean. Dearest stores and fewest passengers, but you are at sea in a day." },
  ];
  D.EXIT = { lat: 49.6, lon: -6.6 }; // off the Scilly Isles

  D.DESTS = [
    { id: "newfoundland", name: "Cupids, Newfoundland", short: "Newfoundland", lat: 47.55, lon: -53.2, mult: 1.0, hazard: 0.35, island: false,
      wrong: ["Cape Race", "Bonavista Bay", "the Bay of Bulls"],
      blurb: "The shortest crossing, to the English fishing plantation on Conception Bay. Cold, fog and, early in the year, ice.",
      arrive: "The ship comes to anchor in Conception Bay, under the fish flakes of the plantation at Cupids." },
    { id: "capecod", name: "Cape Cod, New England", short: "Cape Cod", lat: 42.0, lon: -70.1, mult: 1.15, hazard: 0.35, island: false,
      wrong: ["the coast of Maine", "the shoals of Nantucket", "Cape Ann"],
      blurb: "A straight crossing to a coast with no English settlement on it. Shoals guard the Cape.",
      arrive: "The ship rounds the hook of Cape Cod and anchors in the wide harbour behind it." },
    { id: "bermuda", name: "St George's, Bermuda", short: "Bermuda", lat: 32.35, lon: -64.7, mult: 1.25, hazard: 0.5, island: true,
      wrong: [],
      blurb: "An English colony these eight years, with a mild air. A speck in the ocean ringed with reefs, and easy to miss.",
      arrive: "A pilot brings the ship through the reefs to the anchorage at St George's." },
    { id: "jamestown", name: "Jamestown, Virginia", short: "Virginia", lat: 37.0, lon: -76.0, mult: 1.3, hazard: 0.25, island: false,
      wrong: ["the Outer Banks", "the Bay of Delaware", "Cape Charles"],
      blurb: "The chief English colony, thirteen years old. A long passage, and Cape Hatteras lies in wait south of the Chesapeake.",
      arrive: "The ship passes between the capes into the Chesapeake and works up the James River to the town." },
    { id: "barbados", name: "Barbados", short: "Barbados", lat: 13.15, lon: -59.6, mult: 1.6, hazard: 0.15, island: true,
      wrong: [],
      blurb: "An empty island far to the south, by way of Bermuda for supplies. The longest voyage of all, through Spanish waters.",
      arrive: "The ship anchors in an open bay on the leeward side of Barbados, off a beach no English company has landed on before." },
  ];

  // Waypoints after the Channel exit. {stop:"id"} marks a place the ship may put in.
  D.ROUTES = {
    north: {
      id: "north", name: "The northern route",
      blurb: "Straight west across the North Atlantic. The shortest way, but against the prevailing westerlies: cold, wet and stormy, with nowhere to stop.",
      legs: {
        newfoundland: [[48, -20], [47, -35], [46.5, -48]],
        capecod: [[48, -20], [46, -35], [44, -50], [42.5, -62]],
        jamestown: [[48, -20], [46, -35], [43, -50], [39.5, -66]],
        bermuda: [[48, -20], [44, -35], [38, -52]],
        barbados: [[48, -20], [44, -35], [38, -52], [32.35, -64.7, "bermuda"], [22, -62]],
      },
    },
    south: {
      id: "south", name: "The southern route",
      blurb: "Down to Madeira, then west on the trade winds. Longer, warmer and calmer, with a place to take on fresh food. Spanish ships and corsairs work these waters, and summer brings hurricanes.",
      legs: {
        newfoundland: [[43.5, -11], [32.6, -16.9, "madeira"], [26, -24], [25, -45], [33, -58], [44, -52]],
        capecod: [[43.5, -11], [32.6, -16.9, "madeira"], [26, -24], [24, -45], [27, -62], [35, -69]],
        jamestown: [[43.5, -11], [32.6, -16.9, "madeira"], [26, -24], [24, -45], [26, -64], [33, -74]],
        bermuda: [[43.5, -11], [32.6, -16.9, "madeira"], [26, -24], [24, -45], [28, -60]],
        barbados: [[43.5, -11], [32.6, -16.9, "madeira"], [26, -24], [24, -45], [28, -60], [32.35, -64.7, "bermuda"], [22, -62]],
      },
    },
  };

  // goods: id -> price multiplier on the home price
  D.STOPS = {
    madeira: { id: "madeira", name: "Funchal, Madeira", lat: 32.6, lon: -16.9, due: 2,
      blurb: "A Portuguese island under the Spanish crown, glad enough of English silver. Wine, fruit and fresh meat.",
      goods: { fresh: 0.8, lemon: 0.6, beer: 1.2, water: 0, meat: 1.4, biscuit: 1.5, pig: 1.2, goat: 1.2, hens: 1.2, fodder: 1.3, cordage: 1.6, sailcloth: 1.8, timber: 1.5 } },
    azores: { id: "azores", name: "Angra, in the Azores", lat: 38.65, lon: -27.2, due: 2,
      blurb: "The islands where the Indies fleets water on their way home. Fresh food and good anchorage.",
      goods: { fresh: 0.9, lemon: 0.8, beer: 1.4, water: 0, meat: 1.4, biscuit: 1.5, cheese: 1.2, pig: 1.2, goat: 1.2, hens: 1.2, fodder: 1.3, cordage: 1.6, sailcloth: 1.8, timber: 1.5 } },
    bermuda: { id: "bermuda", name: "St George's, Bermuda", lat: 32.35, lon: -64.7, due: 1,
      blurb: "A small English colony. Fish, hogs, cedar timber and sweet water; little else to spare.",
      goods: { fresh: 1.2, water: 0, meat: 1.3, pig: 0.8, hens: 1.3, fodder: 1.5, timber: 0.9, cordage: 2.2 } },
    home: { id: "home", name: "", lat: 0, lon: 0, due: 0,
      blurb: "Back where you began. The chandlers are glad to see you again.",
      goods: { biscuit: 1.1, meat: 1.1, peas: 1.1, cheese: 1.1, fresh: 1.1, beer: 1.1, water: 0, chest: 1.1, lemon: 1.1, sailcloth: 1.1, timber: 1.1, cordage: 1.1, pump: 1.1, musket: 1.1, powder: 1.1, hens: 1.1, goat: 1.1, pig: 1.1, fodder: 1.1, tackle: 1.1 } },
  };

  D.SHIPS = [
    { id: "bark", name: "A bark of 60 tons", cost: 110, hold: 36, berths: 40, sturdy: 0.75, speed: 100, guns: 2, crewMin: 8, crewIdeal: 14, crewMax: 18, leak: 0.5,
      blurb: "Small, cheap and quick, and she works her seams in any sea. Forty souls in comfort." },
    { id: "merchantman", name: "A merchantman of 180 tons", cost: 210, hold: 82, berths: 85, sturdy: 1.0, speed: 95, guns: 6, crewMin: 14, crewIdeal: 24, crewMax: 30, leak: 0.25,
      blurb: "The common sort of ship for the wine and cloth trades. Sound enough, and berths for eighty-five." },
    { id: "great", name: "A great ship of 300 tons", cost: 360, hold: 135, berths: 130, sturdy: 1.25, speed: 98, guns: 10, crewMin: 22, crewIdeal: 36, crewMax: 45, leak: 0.15,
      blurb: "Stout, dry and well gunned. She costs a great deal and wants a great many hands." },
  ];
  D.CREW_WAGE = 2;
  D.PASSENGERS_MIN = 20;
  D.PASSENGERS_MAX = 120;
  D.OVERCROWD = 1.3;

  // amount = person-days of food or drink per unit, or doses for lemon
  D.GOODS = [
    { id: "biscuit", cat: "Victuals", name: "Ship's biscuit", unit: "barrel", price: 1, tons: 0.1, amount: 100, note: "Keeps the whole voyage if it stays dry." },
    { id: "meat", cat: "Victuals", name: "Salt beef, pork and fish", unit: "barrel", price: 2, tons: 0.1, amount: 100, note: "Keeps well in a sound cask." },
    { id: "peas", cat: "Victuals", name: "Dried peas and oatmeal", unit: "barrel", price: 1, tons: 0.1, amount: 100, note: "Keeps the whole voyage." },
    { id: "cheese", cat: "Victuals", name: "Cheese and butter", unit: "barrel", price: 2, tons: 0.1, amount: 100, note: "Good for seven weeks or so; less in the heat." },
    { id: "fresh", cat: "Victuals", name: "Roots, onions, cabbages and apples", unit: "barrel", price: 1, tons: 0.1, amount: 100, note: "Gone in three or four weeks." },
    { id: "beer", cat: "Drink", name: "Beer", unit: "tun", price: 3, tons: 1.1, amount: 250, note: "Wholesome for two months before it sours." },
    { id: "water", cat: "Drink", name: "Water", unit: "tun", price: 1, tons: 1.1, amount: 250, note: "Sweet for three weeks, then it grows foul in the cask." },
    { id: "chest", cat: "Physic", name: "Surgeon's chest", unit: "chest", price: 12, tons: 0.1, max: 2, note: "Of most use in a surgeon's hands." },
    { id: "lemon", cat: "Physic", name: "Juice of lemons", unit: "cask", price: 3, tons: 0.1, amount: 400, note: "Some East India captains swear by it on long voyages." },
    { id: "sailcloth", cat: "Ship's stores", name: "Spare sailcloth", unit: "bolt", price: 3, tons: 0.1, note: "For split and blown-out sails." },
    { id: "timber", cat: "Ship's stores", name: "Spare spars and timber", unit: "load", price: 4, tons: 0.5, note: "For sprung masts, cracked beams and stove planking." },
    { id: "cordage", cat: "Ship's stores", name: "Cordage and pitch", unit: "coil", price: 2, tons: 0.2, note: "For rigging and for stopping leaks." },
    { id: "pump", cat: "Ship's stores", name: "Pump leathers and boxes", unit: "set", price: 3, tons: 0.05, note: "A ship with a broken pump is a ship in danger." },
    { id: "musket", cat: "Arms", name: "Muskets with match", unit: "musket", price: 1, tons: 0.01, note: "One for each man who can use it." },
    { id: "powder", cat: "Arms", name: "Powder and shot", unit: "barrel", price: 3, tons: 0.05, note: "Guns and muskets are useless without it." },
    { id: "gun", cat: "Arms", name: "A minion, with carriage", unit: "gun", price: 18, tons: 1.2, max: 6, note: "A four-pounder, added to the guns the ship already carries." },
    { id: "hens", cat: "Livestock", name: "Hens", unit: "coop", price: 1, tons: 0.05, note: "A few eggs each day." },
    { id: "goat", cat: "Livestock", name: "Milch goats", unit: "goat", price: 1, tons: 0.05, note: "Milk, which is a comfort to the children." },
    { id: "pig", cat: "Livestock", name: "Pigs", unit: "pig", price: 1, tons: 0.1, note: "Fresh meat, killed one a week." },
    { id: "fodder", cat: "Livestock", name: "Fodder", unit: "bale", price: 1, tons: 0.1, amount: 30, note: "Thirty days' feed for one beast." },
    { id: "tackle", cat: "Fishing", name: "Fishing lines and hooks", unit: "set", price: 2, tons: 0.01, max: 3, note: "Without them there is no fishing." },
  ];
  D.FOODS = ["biscuit", "meat", "peas", "cheese", "fresh"];

  // vuln: sickness multiplier. restive: trouble when morale is low (0 calm .. 1 troublesome). fight: worth in a fight per head.
  D.GROUPS = [
    { type: "planters", label: "Planters for a trading company", size: [8, 20], pay: [7, 9], vuln: 1.0, restive: 0.25, fight: 0.25,
      blurb: "Commercial settlers with a company's backing. They pay well and keep the peace." },
    { type: "pilgrims", label: "A separatist congregation", size: [12, 30], pay: [3, 4], vuln: 1.05, restive: 0.05, fight: 0.1, family: true,
      blurb: "Poor, devout and patient. They will bear almost anything without complaint." },
    { type: "families", label: "Colonist families", size: [10, 24], pay: [5, 6], vuln: 1.2, restive: 0.3, fight: 0.15, family: true,
      blurb: "Husbands, wives and a good many children. Steady folk; the young ones sicken easily." },
    { type: "outlaws", label: "Men with reasons to leave England", size: [6, 14], pay: [2, 3], vuln: 0.9, restive: 0.95, fight: 0.8,
      blurb: "Nobody asks what they have done. Light-fingered and quarrelsome, and very handy if it comes to a fight." },
    { type: "seamen", label: "Seamen bound for the fisheries", size: [5, 10], pay: [2, 2], vuln: 0.8, restive: 0.45, fight: 0.5,
      blurb: "They pay little, but they can hand, reef and steer if your crew runs short." },
    { type: "farmers", label: "Husbandmen and their households", size: [8, 18], pay: [4, 5], vuln: 0.95, restive: 0.2, fight: 0.2, family: true,
      blurb: "Country people. Peaceable, and good with beasts." },
    { type: "gentlemen", label: "Gentlemen adventurers", size: [4, 10], pay: [10, 12], vuln: 1.0, restive: 0.6, fight: 0.6,
      blurb: "Younger sons with swords and opinions. They pay handsomely and complain the moment the allowance is cut." },
    { type: "soldiers", label: "Disbanded soldiers", size: [6, 12], pay: [3, 3], vuln: 0.85, restive: 0.6, fight: 1.0,
      blurb: "Back from the Low Countries wars with nothing to do. Rough company; the best men aboard in a fight." },
    { type: "craftsmen", label: "Craftsmen and apprentices", size: [6, 14], pay: [5, 5], vuln: 0.95, restive: 0.25, fight: 0.2,
      blurb: "Joiners, sawyers, smiths' boys. Peaceable, and useful when something breaks." },
    { type: "lawyer", label: "A lawyer and his household", size: [3, 6], pay: [8, 9], vuln: 1.05, restive: 0.3, fight: 0.05,
      blurb: "A man of the Inns of Court with clerks and servants. Tiresome at table, useful when tempers need binding by a paper." },
    { type: "fisherfolk", label: "West Country fisher families", size: [6, 12], pay: [3, 3], vuln: 0.9, restive: 0.3, fight: 0.25, family: true,
      blurb: "They have fished the Banks before. Lines over the side whenever the ship slows." },
    { type: "refugees", label: "Walloon refugees", size: [8, 16], pay: [4, 4], vuln: 1.0, restive: 0.15, fight: 0.15, family: true,
      blurb: "Protestant weavers driven out of the Spanish Netherlands. Quiet, sober and grateful for a berth." },
    { type: "parish", label: "Widows and orphans sent by a parish", size: [6, 12], pay: [3, 3], vuln: 1.35, restive: 0.1, fight: 0,
      blurb: "The parish pays their passage to be rid of them. They ask for nothing and fall sick first." },
  ];

  D.TRADES = [
    { id: "surgeon", name: "Surgeon", wage: [10, 18], blurb: "Fewer deaths from sickness and injury, the more so with a chest." },
    { id: "carpenter", name: "Ship's carpenter", wage: [6, 12], blurb: "Repairs go twice as fast." },
    { id: "cook", name: "Cook", wage: [3, 6], blurb: "Makes the victuals go a tenth further and keeps spirits up." },
    { id: "cooper", name: "Cooper", wage: [4, 8], blurb: "Tight casks: half the spoilage and leakage." },
    { id: "minister", name: "Minister", wage: [2, 5], blurb: "Steadies the company and buries the dead decently." },
    { id: "soldier", name: "Captain of arms", wage: [6, 12], blurb: "Drills the men and directs the fight." },
    { id: "mate", name: "Navigator's mate", wage: [6, 12], blurb: "A second hand with the cross-staff: a truer reckoning." },
    { id: "fisherman", name: "Fisherman of the Banks", wage: [2, 5], blurb: "Better catches whenever the lines are out." },
    { id: "blacksmith", name: "Blacksmith", wage: [4, 8], blurb: "Mends pump and ironwork without spares, and is worth much ashore." },
    { id: "midwife", name: "Midwife", wage: [2, 5], blurb: "Safer births, and fewer children lost to fevers." },
  ];

  D.CARGO = [
    "ironware and nails", "broadcloth and kersey", "salt for the fisheries", "window glass and lead", "casks of wine",
    "brass kettles and tools", "bricks and lime", "millstones", "tin and pewter", "canvas and cordage",
  ];

  D.NAMES = {
    male: ["John", "William", "Thomas", "Richard", "Robert", "Edward", "Henry", "George", "Francis", "Nicholas", "Samuel", "Stephen", "Giles", "Humphrey", "Edmund", "Christopher", "Gabriel", "Roger", "Miles", "Isaac", "Bartholomew", "Anthony", "Walter", "Ralph", "Simon", "Matthew", "Peter", "Hugh", "Nathaniel", "Josias"],
    female: ["Mary", "Elizabeth", "Anne", "Joan", "Margaret", "Alice", "Agnes", "Katherine", "Susanna", "Dorothy", "Ellen", "Bridget", "Priscilla", "Sarah", "Martha", "Rose", "Judith", "Frances", "Grace", "Joyce"],
    virtue: ["Resolved", "Remember", "Wrestling", "Love", "Humility", "Desire", "Patience", "Constance", "Fear", "Thankful", "Increase", "Hopestill", "Comfort", "Mercy", "Prudence"],
    sur: ["Alden", "Ashby", "Barlow", "Brewer", "Carver", "Chilton", "Cooke", "Crackston", "Dunham", "Eaton", "Fletcher", "Fuller", "Gardiner", "Goodman", "Hawkins", "Holbeck", "Howland", "Kempe", "Langmore", "Martin", "Mullins", "Norris", "Pring", "Rigsdale", "Rogers", "Sowle", "Standfast", "Tilley", "Tinker", "Thorpe", "Underhill", "Warren", "Whitlock", "Winter", "Wright", "Yardley", "Hobson", "Peckham", "Lyford", "Blossom", "Cushman", "Deane", "Fenner", "Gorham", "Hicks", "Jenney", "Kendall", "Lathrop", "Morton", "Nash"],
    walloon: ["de Forest", "du Trieux", "Rapalje", "Vigne", "Monfort", "de la Mot", "Campion", "Cornille"],
    ships: ["Providence", "Hopewell", "Swallow", "Blessing", "Bona Nova", "Supply", "Seaflower", "Charity", "Diligence", "Gift of God", "Marigold", "Trial", "Falcon", "Abigail", "Truelove", "Jonathan", "Temperance", "Sparrow", "Little James", "Fortune", "Elizabeth and Anne", "Margaret and John", "Good Intent", "Dove", "Starre", "Tiger", "Primrose", "Welcome", "Handmaid", "Lion's Whelp"],
  };

  // Daily wind strength odds [calm, light, fresh, strong, gale, storm] by season (0 winter .. 3 autumn)
  const NORTH = [[0.03, 0.12, 0.31, 0.31, 0.17, 0.06], [0.05, 0.2, 0.39, 0.25, 0.09, 0.02], [0.08, 0.27, 0.41, 0.19, 0.04, 0.01], [0.04, 0.15, 0.34, 0.28, 0.14, 0.05]];
  const IBER = [[0.05, 0.2, 0.36, 0.25, 0.11, 0.03], [0.07, 0.27, 0.41, 0.2, 0.04, 0.01], [0.1, 0.3, 0.42, 0.15, 0.03, 0], [0.06, 0.22, 0.39, 0.22, 0.09, 0.02]];
  const TRADE = [[0.04, 0.2, 0.56, 0.17, 0.03, 0], [0.04, 0.2, 0.56, 0.17, 0.03, 0], [0.05, 0.22, 0.55, 0.15, 0.03, 0], [0.05, 0.22, 0.55, 0.15, 0.03, 0]];
  const HORSE = [[0.2, 0.33, 0.3, 0.12, 0.04, 0.01], [0.25, 0.35, 0.28, 0.09, 0.03, 0], [0.3, 0.36, 0.25, 0.07, 0.02, 0], [0.22, 0.34, 0.29, 0.11, 0.035, 0.005]];
  const WEST = [[0.05, 0.18, 0.35, 0.26, 0.12, 0.04], [0.08, 0.26, 0.4, 0.2, 0.05, 0.01], [0.14, 0.32, 0.38, 0.13, 0.03, 0], [0.07, 0.22, 0.39, 0.22, 0.08, 0.02]];
  // fair: odds the wind serves [fair, cross] when heading west / south / north (rest is foul)
  // temp by season: -2 bitter, -1 cold, 0 mild, 1 warm, 2 hot. rich: fishing. hostile / friendly: sails sighted per day.
  D.REGIONS = {
    channel: { name: "the Channel and its approaches", wind: NORTH, fair: { w: [0.25, 0.3], s: [0.4, 0.3], n: [0.35, 0.3] }, temp: [-1, 0, 0, 0], rich: 12, hurricane: false,
      hostile: { corsair: 0.012, pirate: 0.006 }, friendly: 0.07 },
    northatl: { name: "the Western Ocean", wind: NORTH, fair: { w: [0.2, 0.3], s: [0.4, 0.35], n: [0.4, 0.35] }, temp: [-2, -1, 0, -1], rich: 8, hurricane: false,
      hostile: { pirate: 0.002 }, friendly: 0.012 },
    banks: { name: "the Banks of Newfoundland", wind: NORTH, fair: { w: [0.25, 0.3], s: [0.4, 0.3], n: [0.35, 0.3] }, temp: [-2, -1, 0, -1], rich: 40, hurricane: false,
      hostile: { pirate: 0.003 }, friendly: 0.07 },
    newengland: { name: "the coast of New England", wind: WEST, fair: { w: [0.3, 0.3], s: [0.4, 0.3], n: [0.4, 0.3] }, temp: [-2, -1, 1, -1], rich: 25, hurricane: true,
      hostile: { pirate: 0.002 }, friendly: 0.015 },
    iberian: { name: "the coasts of Spain and Barbary", wind: IBER, fair: { w: [0.35, 0.3], s: [0.55, 0.3], n: [0.2, 0.3] }, temp: [0, 0, 1, 1], rich: 10, hurricane: false,
      hostile: { corsair: 0.02, spanish: 0.008 }, friendly: 0.04 },
    trades: { name: "the trade winds", wind: TRADE, fair: { w: [0.8, 0.15], s: [0.6, 0.3], n: [0.3, 0.4] }, temp: [1, 1, 2, 2], rich: 10, hurricane: true,
      hostile: { spanish: 0.004, pirate: 0.004 }, friendly: 0.008 },
    horse: { name: "the calms of the mid-ocean", wind: HORSE, fair: { w: [0.35, 0.35], s: [0.4, 0.35], n: [0.4, 0.35] }, temp: [0, 1, 2, 1], rich: 6, hurricane: false,
      hostile: { pirate: 0.002 }, friendly: 0.008 },
    bermuda: { name: "the seas about Bermuda", wind: WEST, fair: { w: [0.35, 0.3], s: [0.45, 0.3], n: [0.45, 0.3] }, temp: [0, 1, 2, 1], rich: 14, hurricane: true,
      hostile: { pirate: 0.004, spanish: 0.004 }, friendly: 0.012 },
    virginia: { name: "the Virginia coast", wind: WEST, fair: { w: [0.3, 0.3], s: [0.4, 0.3], n: [0.45, 0.3] }, temp: [-1, 0, 2, 0], rich: 12, hurricane: true,
      hostile: { pirate: 0.004, spanish: 0.004 }, friendly: 0.015 },
    caribbean: { name: "the Caribbee seas", wind: TRADE, fair: { w: [0.75, 0.2], s: [0.55, 0.35], n: [0.3, 0.4] }, temp: [1, 2, 2, 2], rich: 14, hurricane: true,
      hostile: { spanish: 0.02, pirate: 0.01 }, friendly: 0.008 },
  };
  D.HURRICANE = [0, 0, 0, 0, 0, 0.002, 0.005, 0.012, 0.016, 0.009, 0.002, 0]; // per day, by month
  D.WIND_NAMES = ["Calm", "Light airs", "Fresh breeze", "Strong wind", "Gale", "Storm"];

  // infect: base rate per well person per day; death / recover: per sick person per day
  D.ILLS = {
    scurvy: { name: "the scurvy", death: 0.004, recover: 0.0 },
    fever: { name: "the ship fever", death: 0.016, recover: 0.07 },
    flux: { name: "the bloody flux", death: 0.011, recover: 0.12 },
    pox: { name: "the smallpox", death: 0.02, recover: 0.06 },
    cons: { name: "a consumption", death: 0.02, recover: 0.012 },
    hurt: { name: "injuries", death: 0.012, recover: 0.1 },
  };

  D.MORALE = [[72, "High"], [50, "Steady"], [32, "Low"], [18, "Ugly"], [-1, "Mutinous"]];
  D.HEALTH = ["Good", "Fair", "Poor", "Very poor"];

  if (typeof module === "object" && module.exports) module.exports = D;
  else (root.AC = root.AC || {}).DATA = D;
})(typeof window !== "undefined" ? window : globalThis);
