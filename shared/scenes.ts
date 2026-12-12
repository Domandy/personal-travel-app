/**
 * Landscape scenes for trip cards. A trip shows the scene the owner picked,
 * or one guessed from its destination and time zone.
 */
export const SCENES = {
  mountains: "Mountains",
  tropics: "Tropical coast",
  coast: "Coast",
  city: "City",
  lakes: "Lakes",
  countryside: "Countryside",
  forest: "Forest",
  snow: "Snow",
  desert: "Desert",
} as const;

export type Scene = keyof typeof SCENES;
export const isScene = (v: unknown): v is Scene => typeof v === "string" && v in SCENES;

/** Keyword hints, checked in order: the first match wins. */
const HINTS: [Scene, RegExp][] = [
  ["snow", /\b(ski|snow|niseko|hakuba|whistler|thredbo|perisher|falls creek|hotham|aspen|zermatt|chamonix|st\.? moritz|courchevel|val d'is[eè]re|lapland|tromsø|tromso)s?\b/i],
  ["desert", /\b(desert|outback|uluru|alice springs|ayers rock|sahara|dubai|abu dhabi|petra|wadi rum|marrakech|atacama|death valley|sedona|moab|broken hill|coober pedy|namib|gobi)s?\b/i],
  ["tropics", /\b(tropic|tropical|whitsunday|cairns|port douglas|daintree|fiji|bali|phuket|maldives|hawaii|maui|samoa|tahiti|bora bora|vanuatu|caribbean|cancun|tulum|seychelles|mauritius|langkawi|boracay|palawan|koh|ko samui|noosa|darwin|broome|magnetic island|great barrier reef)s?\b/i],
  ["lakes", /\b(lake|lakes|loch|lago|queenstown|wanaka|taupo|como|garda|bled|hallstatt|annecy|tahoe|fjord|fiord|milford|te anau)s?\b/i],
  ["forest", /\b(forest|rainforest|blue mountains|otway|tarkine|black forest|redwood|national park|bush|daintree)s?\b/i],
  ["mountains", /\b(mount|tasmania|mt|mountain|alps|alpine|dolomite|himalaya|everest|kathmandu|patagonia|rockies|banff|jasper|andes|cusco|machu picchu|pyrenees|cradle|kosciuszko|grampians)s?\b/i],
  ["coast", /\b(coast|beach|bay|harbour|harbor|island|cape|peninsula|great ocean road|byron|jervis|mornington|south coast|sunshine coast|gold coast|amalfi|cinque terre|algarve|cornwall|sicily|sardinia|croatia|santorini|mykonos|positano)s?\b/i],
  ["countryside", /\b(vineyard|wine|valley|tuscany|toscana|provence|cotswolds|umbria|barossa|hunter|yarra|mudgee|orange|countryside|farm|rural|douro|bordeaux|burgundy|champagne|napa|sonoma)s?\b/i],
  ["city", /\b(city|tokyo|kyoto|osaka|seoul|singapore|hong kong|shanghai|beijing|bangkok|new york|nyc|london|paris|rome|berlin|madrid|barcelona|amsterdam|vienna|prague|lisbon|melbourne|sydney|brisbane|perth|adelaide|canberra|hobart|auckland|wellington|chicago|san francisco|los angeles|vancouver|toronto|montreal|dubai|istanbul)s?\b/i],
];

/** Time zones that are mostly arid or mostly tropical, for when the name gives no hint. */
const ZONE_HINTS: [Scene, RegExp][] = [
  ["tropics", /^(Pacific\/(Fiji|Honolulu|Tahiti|Apia|Efate|Guadalcanal|Rarotonga)|Indian\/(Maldives|Mauritius|Mahe)|America\/(Cancun|Jamaica|Barbados|Puerto_Rico)|Asia\/(Makassar)|Australia\/Darwin)$/],
  ["desert", /^(Asia\/(Dubai|Riyadh|Qatar|Muscat)|Africa\/(Cairo|Windhoek))$/],
  ["city", /^(Asia\/(Tokyo|Seoul|Singapore|Hong_Kong|Shanghai)|America\/New_York|Europe\/(London|Paris))$/],
];

/** Picks a scene from what we know about a trip. Always returns something. */
export function pickScene(trip: { scene?: string | null; destination?: string | null; name?: string | null; timeZone?: string | null }): Scene {
  if (isScene(trip.scene)) return trip.scene;
  const text = `${trip.destination ?? ""} ${trip.name ?? ""}`;
  for (const [scene, re] of HINTS) if (re.test(text)) return scene;
  for (const [scene, re] of ZONE_HINTS) if (trip.timeZone && re.test(trip.timeZone)) return scene;
  return "countryside";
}
