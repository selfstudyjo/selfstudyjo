/**
 * src/utils/avatarCommands.ts - what a player TELLS the avatar to do in Studio's Play, typed or
 * spoken ("go to the skyscraper, take the elevator to the top floor, then go up to the roof"),
 * turned into the avatar's actions (sceneStage.runShots). The AI reads any language and answers
 * the closed list of actions below; without it (offline, or no answer in time) the sentence is
 * read by rules, clause by clause. Plain: no Vue, no DOM.
 */
import type { Shot } from './sceneStage';

const DOS = new Set(['walk', 'run', 'go', 'enter', 'elevator', 'roof', 'getin', 'getout', 'drive', 'camera', 'wander', 'event', 'crowd', 'wait', 'start', 'zoom']);
const AFTER = new Set(['building', 'skyscraper', 'enter', 'roof', 'top', 'elevator', 'vehicle', 'car', 'arrive', 'city']);
const NUM: Record<string, number> = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30 };
const MODES = new Set(['follow', 'aerial', 'interior', 'orbit', 'side', 'pov', 'wide']);
const EVENTS = new Set(['missile', 'tornado', 'earthquake', 'storm', 'fire']);
const VEHICLES = new Set(['car', 'boat', 'plane', 'helicopter']);
const ORD: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

/** The prompt for the AI: the player's words and every action the avatar can do. */
export function commandPrompt(text: string, areas: string[]): { role: 'system' | 'user'; content: string }[] {
  return [
    { role: 'system', content: 'You control a Roblox-style player character. Reply with a JSON array only. Keys and values in English.' },
    { role: 'user', content: `The player says: "${text.slice(0, 600)}"
The world's places (sub-maps, by index): ${areas.length ? areas.map((a, i) => `#${i} ${a}`).join(', ') : 'one map'}.
Answer the actions in order, each one object:
{"do":"go","to":"skyscraper|building|car|tree|road|park|water|door"}  walk (on the streets) to the nearest such thing
{"do":"run","to":"..."}  same, running
{"do":"enter","tall":true}  walk into the nearest building (tall: a skyscraper)
{"do":"elevator","floor":8}  ride the lift (99 = top floor)
{"do":"roof"}  go out onto the roof
{"do":"getin","vehicle":"car|boat|plane|helicopter"}  {"do":"getout"}
{"do":"drive","vehicle":"car","to":"#2"}  travel in a vehicle to a place by index ("other" = the farthest place)
{"do":"wander","seconds":6}  walk around
{"do":"camera","mode":"follow|aerial|interior|orbit|side|pov|wide"}  how it is filmed
{"do":"event","event":"missile|tornado|earthquake|storm|fire","area":1}  now; or timed: add "after":"skyscraper|building|roof|top|vehicle|arrive" and "delay":5 (seconds after the hero reaches that moment)
{"do":"zoom","zoom":0.5}  closer (0.5) or farther (2) shots
{"do":"crowd","n":15}  people in the streets
{"do":"wait","seconds":2}
Before an elevator, the character must enter a building. Example for "go to the skyscraper, take the elevator to the top floor, then to the roof":
[{"do":"camera","mode":"follow"},{"do":"go","to":"building"},{"do":"enter"},{"do":"camera","mode":"interior"},{"do":"elevator","floor":99},{"do":"roof"},{"do":"camera","mode":"wide"}]` },
  ];
}

/** An AI answer made safe: known actions only, numbers clamped. */
export function cleanShots(raw: unknown): Shot[] {
  let arr: unknown = raw;
  if (typeof raw === 'string') {
    const a = raw.indexOf('['), b = raw.lastIndexOf(']');
    try { arr = a >= 0 ? JSON.parse(raw.slice(a, b + 1)) : []; } catch { arr = []; }
  }
  if (!Array.isArray(arr)) return [];
  const out: Shot[] = [];
  for (const x of arr.slice(0, 30)) {
    if (!x || typeof x !== 'object') continue;
    const o = x as Record<string, unknown>;
    const d = String(o.do || '').toLowerCase();
    if (!DOS.has(d)) continue;
    const s: Shot = { do: d as Shot['do'] };
    if (typeof o.to === 'string') s.to = o.to.slice(0, 40);
    if (o.floor != null) s.floor = Math.max(1, Math.min(99, Math.round(Number(o.floor)) || 2));
    if (typeof o.mode === 'string' && MODES.has(o.mode)) s.mode = o.mode as Shot['mode'];
    if (typeof o.vehicle === 'string' && VEHICLES.has(o.vehicle)) s.vehicle = o.vehicle;
    if (typeof o.event === 'string' && EVENTS.has(o.event)) s.event = o.event;
    if (o.area != null && Number.isFinite(Number(o.area))) s.area = Math.max(0, Math.min(7, Math.round(Number(o.area))));
    if (o.seconds != null) s.seconds = Math.max(0, Math.min(30, Number(o.seconds) || 0));
    if (o.n != null) s.n = Math.max(1, Math.min(40, Number(o.n) || 10));
    if (o.delay != null) s.delay = Math.max(0, Math.min(120, Number(o.delay) || 0));
    if (typeof o.after === 'string' && AFTER.has(o.after)) s.after = o.after;
    if (o.zoom != null) s.zoom = Math.max(0.3, Math.min(3, Number(o.zoom) || 1));
    if (o.tall === true) s.tall = true;
    if (d === 'zoom' && !s.zoom) continue;
    if (d === 'camera' && !s.mode) continue;
    out.push(s);
  }
  return out;
}

/** No AI: the sentence read by rules, clause by clause (English; "then", commas and "and" split it). */
export function ruleShots(text: string, areas: string[] = []): Shot[] {
  const out: Shot[] = [];
  let inside = false;
  const t = text.toLowerCase().replace(/[“”"]/g, '');
  const raw = t.split(/\s*(?:[.;!?]|,\s*(?:and\s+)?then|,|\band then\b|\bthen\b|\bafter that\b|\band\b(?=\s+(?:go|walk|run|take|ride|drive|fly|sail|get|climb|enter|launch|fire|look|show|watch)))\s*/).filter(Boolean);
  // "five seconds after reaching the skyscraper, a missile strikes": the timing belongs to the next part
  const parts: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const p = raw[i]!;
    if (/\b(seconds?|secs?)\s+(after|later)\b|^after\b/.test(p) && !/missile|nuclear|rocket|bomb|tornado|earthquake|storm|fire/.test(p) && raw[i + 1]) { raw[i + 1] = p + ' ' + raw[i + 1]; continue; }
    parts.push(p);
  }
  let inVehicle = false;
  const place = (p: string): string | undefined => {
    if (/\b(other|another|next|far|farthest)\s+(city|town|map|place|island)/.test(p)) return 'other';
    const m = p.match(/\b(first|second|third|fourth|fifth|\d)\s+(?:city|town|map|place|island|village)|(?:city|town|map|place)\s+(\d|one|two|three|four|five)/);
    if (m) return `#${Math.max(0, (ORD[m[1] || m[2] || ''] ?? Number(m[1] || m[2])) - 1)}`;
    const named = areas.findIndex((a) => a && p.includes(a.toLowerCase().split(/[ ·]/)[0]!));
    if (named >= 0) return `#${named}`;
    if (/\b(other|another|next|far|farthest)\s+(city|town|map|place|island)/.test(p)) return 'other';
    for (const w of ['island', 'farm', 'harbour', 'harbor', 'airfield', 'airport', 'military', 'base', 'forest', 'desert', 'village', 'town', 'city']) if (p.includes(w)) return w;
    return undefined;
  };
  for (const p of parts) {
    // on foot again: out of the vehicle first
    if (inVehicle && /\b(enter|walk|go to the|head to the|skyscraper|building|tower|elevator|lift|roof|stairs)\b/.test(p) && !/\b(drive|travel|fly|sail)\b/.test(p)) { out.push({ do: 'getout' }); inVehicle = false; }
    const veh = /\b(plane|jet|fly|flies)\b/.test(p) ? 'plane' : /\bhelicopter\b/.test(p) ? 'helicopter' : /\b(boat|ship|sail)\b/.test(p) ? 'boat' : /\b(car|drive|taxi|vehicle)\b/.test(p) ? 'car' : '';
    const ev = /missile|nuclear|rocket|bomb/.test(p) ? 'missile' : /tornado|twister/.test(p) ? 'tornado' : /earthquake/.test(p) ? 'earthquake' : /storm|rain/.test(p) ? 'storm' : /\bfire\b|explosion/.test(p) ? 'fire' : '';
    if (/\b(above|aerial|bird|from the sky)\b/.test(p)) out.push({ do: 'camera', mode: 'aerial' });
    else if (/first[- ]person|his eyes|her eyes|\bpov\b/.test(p)) out.push({ do: 'camera', mode: 'pov' });
    else if (/\bside\b/.test(p)) out.push({ do: 'camera', mode: 'side' });
    else if (/\b(wide|whole|all the cities|overview)\b/.test(p)) out.push({ do: 'camera', mode: 'wide' });
    else if (/\b(orbit|around him|around her|circle)\b/.test(p) && !/walk/.test(p)) out.push({ do: 'camera', mode: 'orbit' });
    if (/\bzoom(ed)?\s+in\b|close[- ]?up|closer/.test(p)) out.push({ do: 'zoom', zoom: 0.5 });
    else if (/\bzoom(ed)?\s+out\b|farther|further away|from far/.test(p)) out.push({ do: 'zoom', zoom: 2 });
    if (ev && /\b(launch|fire|send|strike|strikes|hit|hits|start|make|cause|nuclear|comes?|tornado|earthquake|storm|should)\b/.test(p)) {
      const pl = place(p);
      // "five seconds after reaching the skyscraper, a missile strikes": tied to that moment
      const dm = p.match(/\b(\d+|a|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty)\s+(?:seconds?|secs?)\s+(?:after|later)/);
      const am = p.match(/\bafter\s+(?:he\s+|she\s+|the player\s+|reaching|arriving at|getting to|he reaches|she reaches|entering|getting in)?\s*(?:the\s+)?(skyscraper|tower|building|roof|top|car|vehicle|city|town)/);
      const after = am ? ({ tower: 'skyscraper', top: 'top', car: 'vehicle', town: 'city' } as Record<string, string>)[am[1]!] || am[1] : dm ? 'arrive' : undefined;
      out.push({ do: 'event', event: ev, ...(pl && pl.startsWith('#') ? { area: Number(pl.slice(1)) } : {}), ...(dm ? { delay: NUM[dm[1]!] ?? Number(dm[1]) } : {}), ...(after ? { after } : {}) }); continue;
    }
    if (/\b(people|crowd|citizens)\b/.test(p)) { out.push({ do: 'crowd', n: 16 }); continue; }
    if (/\b(get|got|gets|step)\s+out\b|\bexit\b|\bleave the (car|vehicle|boat|plane)/.test(p)) { out.push({ do: 'getout' }); continue; }
    if ((veh || inVehicle) && /\b(drive|drives|fly|flies|sail|travel|travels|go|goes|head|to)\b/.test(p) && place(p)) {
      out.push({ do: 'camera', mode: 'follow' }, { do: 'drive', ...(veh ? { vehicle: veh } : {}), to: place(p) }); inside = false; inVehicle = true; continue;
    }
    if ((veh || /nearest vehicle|closest vehicle/.test(p)) && /\b(get|gets|got|jump|climb|hop|go to)\b.*\b(in|into|on|vehicle|car)\b/.test(p)) { out.push({ do: 'camera', mode: 'follow' }, { do: 'getin', ...(veh && !/nearest vehicle|closest vehicle/.test(p) ? { vehicle: veh } : {}) }); inVehicle = true; continue; }
    if (/^(get|gets|got)\s+(in|into)\b/.test(p.trim()) && out.some((x) => x.do === 'getin')) { inVehicle = true; continue; }
    const floorM = p.match(/(\d+)(?:st|nd|rd|th)?\s+floor|floor\s+(\d+)|\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+floor/);
    const floor = /\b(top|last|highest)\s+floor\b/.test(p) ? 99 : floorM ? Number(floorM[1] || floorM[2] || ORD[floorM[3] || '']) : 0;
    if (/elevator|\blift\b/.test(p) || floor) {
      if (!inside) out.push({ do: 'camera', mode: 'follow' }, { do: 'go', to: 'skyscraper', tall: true }, { do: 'enter', tall: true });
      if (inVehicle) { out.push({ do: 'getout' }); inVehicle = false; }
      out.push({ do: 'camera', mode: 'interior' }, { do: 'elevator', floor: floor || 99 }); inside = true;
      if (/\broof\b/.test(p)) out.push({ do: 'roof' }, { do: 'camera', mode: 'wide' });
      continue;
    }
    if (/\broof\b|\bstairs\b|\btop of the (building|skyscraper|tower)/.test(p)) {
      if (!inside) out.push({ do: 'go', to: 'skyscraper', tall: true }, { do: 'enter', tall: true }, { do: 'elevator', floor: 99 });
      out.push({ do: 'roof' }, { do: 'camera', mode: 'wide' }); inside = false; continue;
    }
    if (/\b(enter|enters|go inside|goes inside|go into|goes into|walk into|inside)\b/.test(p)) {
      const tall = /skyscraper|tower/.test(p);
      out.push({ do: 'camera', mode: 'follow' }, { do: 'go', to: tall ? 'skyscraper' : 'building', ...(tall ? { tall } : {}) }, { do: 'enter', ...(tall ? { tall } : {}) }); inside = true; continue;
    }
    const goal = /skyscraper|tower/.test(p) ? 'skyscraper' : /building|hotel|office/.test(p) ? 'building' : /\bcar\b/.test(p) ? 'car' : /\btree|forest|park\b/.test(p) ? 'park' : /\broad|street\b/.test(p) ? 'road' : /water|beach|sea|river|pier/.test(p) ? 'water' : '';
    if (goal && /\b(go|goes|walk|walks|head|heads|run|runs|move|to)\b/.test(p)) { out.push({ do: 'camera', mode: 'follow' }, { do: /\brun/.test(p) ? 'run' : 'go', to: goal, ...(goal === 'skyscraper' ? { tall: true } : {}) }); continue; }
    if (/\b(walk|explore|look around|wander|stroll)\b/.test(p)) { out.push({ do: 'camera', mode: 'follow' }, { do: 'wander', seconds: 8 }); continue; }
    if (/\brun\b/.test(p)) { out.push({ do: 'run' }); continue; }
    if (/\b(wait|stop|stay)\b/.test(p)) out.push({ do: 'wait', seconds: 2 });
  }
  return out;
}
