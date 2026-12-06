import { useId } from "react";
import type { Load } from "@contracts/types";

const cities: Record<string, [number, number]> = {
  Chicago: [225, 137], Toronto: [262, 126], Laredo: [150, 252], Dallas: [184, 218],
  Vancouver: [57, 97], Calgary: [104, 86], Montreal: [291, 100], Mississauga: [255, 132],
  Fresno: [55, 180], Portland: [55, 120], Atlanta: [254, 209], Jacksonville: [273, 231],
  Winnipeg: [159, 87], Fargo: [164, 117], Detroit: [247, 147], Columbus: [260, 158],
  Houston: [190, 254], "Kansas City": [194, 162], Saskatoon: [130, 66], Regina: [137, 86],
  Buffalo: [276, 139], Albany: [298, 134], Seattle: [52, 105], Boise: [88, 139],
};

function point(city: string, country: "US" | "CA"): [number, number] {
  if (cities[city]) return cities[city];
  const sum = city.split("").reduce((total, char) => total + char.charCodeAt(0), 0);
  return [65 + sum % 230, country === "CA" ? 70 + sum % 45 : 145 + sum % 95];
}

export function RouteMap({ load, compact = false }: { load: Load; compact?: boolean }) {
  const id = useId().replace(/:/g, "");
  const [ox, oy] = point(load.originCity, load.originCountry);
  const [dx, dy] = point(load.destinationCity, load.destinationCountry);
  const path = `M ${ox} ${oy} Q ${(ox + dx) / 2} ${Math.min(oy, dy) - 42} ${dx} ${dy}`;
  return <div className={`route-map ${compact ? "route-map-compact" : ""}`}>
    <div className="map-topline"><span>ROUTE / {load.reference}</span><span><i className="live-dot" />{load.status.toUpperCase()}</span></div>
    <svg viewBox="0 0 340 300" role="img" aria-label={`Route from ${load.originCity} to ${load.destinationCity}`}>
      <defs><pattern id={`grid-${id}`} width="28" height="28" patternUnits="userSpaceOnUse"><path d="M 28 0 L 0 0 0 28" fill="none" stroke="#1a2540" strokeWidth="0.7" /></pattern></defs>
      <rect width="340" height="300" fill={`url(#grid-${id})`} />
      <path className="map-land" d="M33 87 58 49 108 38 151 53 183 40 234 53 285 71 316 112 291 133 266 125 246 148 214 140 188 152 160 141 131 151 104 128 75 135 51 112Z" />
      <path className="map-land" d="M75 136 110 127 139 145 170 138 194 151 224 143 251 151 272 179 284 211 267 244 233 244 214 269 178 273 158 247 125 239 103 211 76 194 60 164Z" />
      <path d="M56 140H286" stroke="#33415e" strokeWidth="0.8" strokeDasharray="3 5" />
      <text x="165" y="91" className="map-country">CANADA</text><text x="143" y="199" className="map-country">UNITED STATES</text>
      <path d={path} fill="none" stroke="#1a2540" strokeWidth="7" strokeLinecap="round" />
      <path className="route-flow" d={path} fill="none" stroke="#22d3ee" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="7 7" />
      <circle cx={ox} cy={oy} r="10" fill="#22d3ee" opacity="0.12" className="map-pulse" /><circle cx={ox} cy={oy} r="4.5" fill="#22d3ee" />
      <circle cx={dx} cy={dy} r="10" fill="#0064e6" opacity="0.2" className="map-pulse" /><circle cx={dx} cy={dy} r="4.5" fill="#ffffff" stroke="#0064e6" strokeWidth="3" />
      <text x={ox} y={oy - 15} textAnchor="middle" className="map-city">{load.originCity.toUpperCase()}</text>
      <text x={dx} y={dy + 23} textAnchor="middle" className="map-city">{load.destinationCity.toUpperCase()}</text>
    </svg>
    <div className="map-bottomline"><span>{load.distanceMiles} loaded mi</span><span>{load.deadheadMiles} mi deadhead</span><span>{load.equipment}</span></div>
  </div>;
}
