// src/services/robloxKit.service.ts
//
// The Roblox Creator Kit on app 31: fixed blueprints (items + maps), the
// deterministic builders, the validator and .rbxmx import/export. The AI on the
// server only CHOOSES VALUES inside a blueprint - see selfstudy_roblox/robloxkit.py.
import { apiService } from './api';
import { serviceRegistry } from './config';
import { aiLanguageHeaders } from '@/i18n/runtime';
import { useAuthStore } from '@/store/auth';

export interface Vec3 { x: number; y: number; z: number }
export interface KitPart {
  name: string; partType: string; shape: string;
  size: Vec3; position: Vec3; rotation: Vec3;
  color: string; material: string; transparency: number; reflectance: number;
  anchored: boolean; canCollide: boolean;
  effects: Array<{ type: string; properties: Record<string, unknown> }>;
  scripts: KitScript[]; prompt: Record<string, unknown> | null;
  decal: string | null; folder: string | null; children: KitPart[];
  [extra: string]: unknown;
}
export interface KitScript { name: string; class: string; source: string }
export interface KitDesign {
  name: string; description: string; className: 'Model' | 'Tool'; primary: string | null;
  parts: KitPart[]; scripts: KitScript[]; config: Record<string, number | string>;
  models: KitDesign[]; humanoid: Record<string, unknown> | null; toolProps: Record<string, unknown> | null;
  meta: Record<string, any>;
  [extra: string]: unknown;
}
export interface ParamSpec { type: 'number' | 'int' | 'color' | 'choice' | 'theme' | 'text'; min?: number; max?: number; default: any; options?: string[] }
export interface StatSpec { min: number; max: number; base: number; lower_is_better?: boolean }
export interface ItemBlueprint {
  id: string; name: string; group: string; icon: string; class: string; description: string;
  keywords: string[]; params: Record<string, ParamSpec>; stats: Record<string, StatSpec>;
  power: { mul: string[]; div: string[]; caps: Record<string, number> } | null;
  requires: string[]; sell: string[]; max_parts: number; kit_class?: string; decal_parts?: string[];
}
export interface MapBlueprint {
  id: string; name: string; icon: string; description: string; keywords: string[];
  params: Record<string, ParamSpec>; standards: string[]; budget: number;
}
export interface Rarity { id: string; multiplier: number; accent: string; glow: boolean; sparkles: boolean }
export interface KitCatalogue {
  versions: Record<string, string>;
  rules: { rarities: Rarity[]; units: Record<string, number | string>; pricing: Record<string, any>; [k: string]: any };
  themes: Record<string, { floor: string; primary: string; secondary: string; danger: string; accent: string; material: string; lighting: Record<string, any> }>;
  items: ItemBlueprint[]; maps: MapBlueprint[];
  classes?: Array<{ id: string; label: string; category: string; blueprints: string[]; locked: string[]; design: string;
                    intents: Record<string, { label: string; ops: Array<[string, string, number]> }> }>;
  quality_floor?: { min_score: number; never_below_baseline: boolean; max_steps: number };
}
export interface KitIssue { level: 'error' | 'warning' | 'info'; code: string; message: string }
export interface KitReport { score: number; passed: boolean; issues: KitIssue[]; parts: number; budget?: number }
export interface KitResult { design: KitDesign; report: KitReport; source: string; blueprint: string }
export interface GameSpec { mode: string; id: string; name: string; icon: string; theme?: string | null; size: string; about: string; seed: number; levels?: number; options: Record<string, unknown> }
export interface GameEntry extends GameSpec { mode_name: string; genre: string; mode_about: string; controls: string; guis: string[]; camera: string; nuke: boolean; disasters: string[] }
export interface GameGuide { download: string[]; studio: string[]; publish: string[]; friends: string[] }
export interface GamesList { games: GameEntry[]; modes: Array<{ id: string; name: string; genre: string; about: string }>; cameras: string[]; guide: GameGuide; version: string }
export interface GameBuildResult { game: GameEntry; spec: GameSpec; source: string; design: KitDesign; report: KitReport; guide: GameGuide }
export interface ConflictMode { id: string; name: string; team: boolean; minutes: number; about: string }
export interface ConflictWorld { id: string; name: string; icon: string; maps: number; themes: string[]; theme_names: string[]; weather: string; events: string; tagline: string; layout: string; starter: boolean; free?: { tier: string; nukes: number; vehicles: number } }
export interface ConflictBuild { state: string; error?: string; parts?: number; worlds?: number; bytes?: number }
export interface ConflictItem { id: string; name: string; cat: string; kind: string; robux: number; coins: number; icon: string; about: string; free: boolean }
export interface ConflictGuideSection { title: string; icon: string; steps: string[] }
export interface ConflictInfo { title: string; version: string; modes: ConflictMode[]; worlds: ConflictWorld[]; starter: string; shop: ConflictItem[]; config: Record<string, unknown>; guide: Record<string, ConflictGuideSection>; build?: ConflictBuild }
export interface KitExport { filename: string; mime: string; content?: string; base64?: string }
export interface KitAdvice {
  title: string; description: string; tags: string[]; selling_points: string[];
  thumbnail: string[]; launch: string[]; price: { currency: string; low: number; high: number }; notes: string;
}
export interface KitLibraryEntry {
  id: string; name: string; blueprint: string; class: string; category: string; type: string;
  identity: string | null; rarity: string; icon: string; source: 'library' | 'user'; score?: number; params?: Record<string, unknown>;
  description?: string;
}
/** A Sound the kit attached from its FIXED sound map (app 31 blueprints/sounds.json). */
export interface KitSound { name: string; part?: string; sound: string; library: string; soundId: string; looped: boolean; status: 'uploaded' | 'builtin' | 'needs_upload' }
export interface KitLibraryPage { total: number; offset: number; limit: number; items: KitLibraryEntry[]; categories: Record<string, number>; library_size: number }
export interface KitClassView {
  id: string; label: string; locked: string[]; design: string;
  intents: Record<string, { label: string; ops: Array<[string, string, number]> }>;
  design_params: string[]; decal_parts: string[];
}
export interface KitPlan { intents?: Record<string, number>; params?: Record<string, unknown>; decals?: Array<{ part: string; face?: string; asset: string }>; rarity?: string | null; name?: string }
export interface KitChange { what: string; from?: unknown; to?: unknown; label?: string; steps?: number; status?: string; stats?: Record<string, [number, number]>; reason?: string }
export interface KitCreateResult {
  design: KitDesign; report: KitReport; base_report?: KitReport; source: string; source_kind?: 'library' | 'new';
  added_to_library?: boolean; entry?: { id: string; name: string; blueprint: string; category: string; type: string; rarity: string } | null;
  changes: KitChange[]; rejected: Array<{ what: string; value?: unknown; reason: string }>; floor: number; class: KitClassView;
}
/** Maps built FROM THE ASSET LIBRARY (app 31 robloxmaps.py). */
export interface MapTheme { id: string; name: string; icon: string; about: string; weather: string | null }
export interface MapThemes { themes: MapTheme[]; sizes: string[]; counts: string[]; max_count: number; budget: number }
export interface MapCatalogueEntry {
  id: string; name: string; theme: string; theme_name: string; icon: string; size: string; grid: string; plots: number;
  seed: number; description: string; studs: number; weather: string | null; tags: string[];
}
export interface MapPlan { theme: string; size: string; counts: Record<string, number>; name?: string | null }
/** An animated effect placed in a map or world (Parts & Animations), with its timing. */
export interface MapEffect {
  effect: string; name?: string; icon?: string; section?: string; theme?: string | null; values: Record<string, any>;
  mode?: 'always' | 'periodic' | 'event'; active?: number; pause?: number; scale?: number; radius?: number; damage?: number;
}
export interface ComposeRequest { prompt?: string; theme?: string; size?: string; counts?: Record<string, number>; seed?: number; use_ai?: boolean; name?: string; effects?: MapEffect[] }
export interface ComposeResult { design: KitDesign; report: KitReport; plan: MapPlan; seed: number; source: string; effects?: MapEffect[] }
/** A sub-map of a full map (world). A resolved one carries its plan and seed; a new request
 *  carries map_id (from the ready-made library), or theme/size/counts, or a prompt. */
export interface WorldSection {
  label?: string | null; plan?: MapPlan; seed?: number; source?: string; map_id?: string | null;
  theme?: string; size?: string; counts?: Record<string, number>; prompt?: string;
  placed?: Record<string, number>; size_studs?: number; parts?: number;
}
export type WorldLink = 'random' | 'bridge' | 'harbour' | 'land' | 'mountain' | 'water' | 'road' | 'river';
/** A weapon every player starts the game with: a library id, or a kind the service resolves. */
export interface WorldLoadoutItem { id?: string; name?: string; blueprint: string; identity?: string | null }
export interface WorldRequest { sections?: WorldSection[]; prompt?: string; layout?: 'grid' | 'row'; seed?: number; name?: string; use_ai?: boolean; links?: WorldLink; loadout?: WorldLoadoutItem[]; clouds?: boolean; effects?: MapEffect[]; nukes?: boolean; nuke_sites?: string[] }
export interface WorldResult { design: KitDesign; report: KitReport; sections: WorldSection[]; seed: number; layout: 'grid' | 'row'; links?: WorldLink; link_kinds?: string[]; max_sections: number; loadout?: WorldLoadoutItem[]; clouds?: boolean; effects?: MapEffect[]; nukes?: boolean; nuke_sites?: string[]; nuke_themes?: string[] }

export type SellChannel ='game_pass' | 'developer_product' | 'creator_store' | 'ugc' | 'experience';

let catalogueCache: Promise<KitCatalogue> | null = null;

class RobloxKitService {
  private async base(): Promise<string> {
    const url = await serviceRegistry.getRandomRobloxReplica();
    if (!url) throw new Error('No Roblox service replicas available');
    return url;
  }

  catalogue(): Promise<KitCatalogue> {
    if (!catalogueCache) {
      catalogueCache = this.base().then((b) => apiService.get<KitCatalogue>(b, '/api/roblox/kit/catalogue'));
      catalogueCache.catch(() => { catalogueCache = null; });
    }
    return catalogueCache;
  }

  async item(req: { blueprint?: string; prompt?: string; rarity?: string; params?: Record<string, unknown>; stats?: Record<string, unknown>; seed?: number; name?: string; use_ai?: boolean }): Promise<KitResult> {
    return apiService.post<KitResult>(await this.base(), '/api/roblox/kit/item', req, aiLanguageHeaders());
  }

  async map(req: { blueprint?: string; prompt?: string; params?: Record<string, unknown>; seed?: number; name?: string; use_ai?: boolean }): Promise<KitResult> {
    return apiService.post<KitResult>(await this.base(), '/api/roblox/kit/map', req, aiLanguageHeaders());
  }

  async validate(design: KitDesign): Promise<KitReport> {
    return apiService.post<KitReport>(await this.base(), '/api/roblox/kit/validate', { design });
  }

  async export(design: KitDesign, format: 'rbxmx' | 'zip' | 'lua' | 'json'): Promise<KitExport> {
    return apiService.post<KitExport>(await this.base(), '/api/roblox/kit/export', { design, format });
  }

  async import(content: string): Promise<{ design: KitDesign; report: KitReport }> {
    return apiService.post(await this.base(), '/api/roblox/kit/import', { content });
  }

  /** The asset library (1,000+ ready assets, plus what students created). */
  async library(q: { q?: string; category?: string; blueprint?: string; rarity?: string; offset?: number; limit?: number } = {}): Promise<KitLibraryPage> {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== '' && v !== null) p.set(k, String(v));
    return apiService.get<KitLibraryPage>(await this.base(), '/api/roblox/kit/library?' + p.toString());
  }

  async libraryItem(id: string): Promise<{ entry: KitLibraryEntry; design: KitDesign; report: KitReport; class: KitClassView }> {
    return apiService.get(await this.base(), '/api/roblox/kit/library/' + encodeURIComponent(id));
  }

  /** Library first: found -> retrieved and enhanced to match; not found -> built and added. */
  async create(req: { prompt: string; rarity?: string; use_ai?: boolean }): Promise<KitCreateResult> {
    return apiService.post<KitCreateResult>(await this.base(), '/api/roblox/kit/create', req, aiLanguageHeaders());
  }

  /** Enhance an object inside its class rules (intents, design params, images), never below the quality floor. */
  async enhance(req: { design: KitDesign; request?: string; plan?: KitPlan; use_ai?: boolean }): Promise<KitCreateResult> {
    return apiService.post<KitCreateResult>(await this.base(), '/api/roblox/kit/enhance', req, aiLanguageHeaders());
  }

  async advise(design: KitDesign, channel: SellChannel): Promise<{ advice: KitAdvice; source: string }> {
    return apiService.post(await this.base(), '/api/roblox/kit/advise', { design, channel }, aiLanguageHeaders());
  }

  async mapThemes(): Promise<MapThemes> {
    return apiService.get<MapThemes>(await this.base(), '/api/roblox/kit/maps/themes');
  }

  async mapLibrary(q = '', theme = '', size = ''): Promise<{ total: number; maps: MapCatalogueEntry[]; library_size: number }> {
    const p = new URLSearchParams();
    if (q) p.set('q', q);
    if (theme) p.set('theme', theme);
    if (size) p.set('size', size);
    return apiService.get(await this.base(), '/api/roblox/kit/maps/library?' + p.toString());
  }

  /** A ready-made map, as a preview (script sources stay on the server; export rebuilds them). */
  async mapLibraryItem(id: string): Promise<{ design: KitDesign; report: KitReport; map: MapCatalogueEntry }> {
    return apiService.get(await this.base(), '/api/roblox/kit/maps/library/' + encodeURIComponent(id));
  }

  async mapLibraryExport(id: string, format: 'rbxmx' | 'zip' | 'json' = 'rbxmx'): Promise<KitExport> {
    return apiService.get<KitExport>(await this.base(), `/api/roblox/kit/maps/library/${encodeURIComponent(id)}/export?format=${format}`);
  }

  async composeMap(req: ComposeRequest): Promise<ComposeResult> {
    return apiService.post<ComposeResult>(await this.base(), '/api/roblox/kit/maps/compose', req, aiLanguageHeaders());
  }

  /** The composed map is rebuilt on the server from its plan and seed, so nothing large is uploaded. */
  async composeExport(plan: MapPlan, seed: number, format: 'rbxmx' | 'zip' | 'json' = 'rbxmx', name?: string, effects: MapEffect[] = []): Promise<KitExport> {
    return apiService.post<KitExport>(await this.base(), '/api/roblox/kit/maps/compose/export', { plan, seed, format, name, effects });
  }

  /** A full map made of several sub-maps (island + farm + city ... in one game). */
  async composeWorld(req: WorldRequest): Promise<WorldResult> {
    return apiService.post<WorldResult>(await this.base(), '/api/roblox/kit/maps/world', req, aiLanguageHeaders());
  }

  /** The world is rebuilt on the server from its resolved sections and seed. */
  async worldExport(sections: WorldSection[], seed: number, layout: 'grid' | 'row', format: 'rbxmx' | 'zip' | 'json' = 'rbxmx', name?: string, links: WorldLink = 'random',
    loadout: WorldLoadoutItem[] = [], clouds = false, effects: MapEffect[] = [], nukes = false, nukeThemes: string[] = []): Promise<KitExport> {
    return apiService.post<KitExport>(await this.base(), '/api/roblox/kit/maps/world/export', { sections, seed, layout, format, name, links, loadout, clouds, effects, nukes, nuke_sites: nukeThemes });
  }

  /** The Games tab: ten ready-made multiplayer games, and a builder from a description. */
  async games(): Promise<GamesList> {
    return apiService.get<GamesList>(await this.base(), '/api/roblox/kit/games');
  }

  async game(id: string): Promise<{ game: GameEntry; design: KitDesign; report: KitReport }> {
    return apiService.get(await this.base(), '/api/roblox/kit/games/' + encodeURIComponent(id));
  }

  async gameExport(id: string, format: 'rbxmx' | 'zip' | 'json' = 'rbxmx'): Promise<KitExport> {
    return apiService.get<KitExport>(await this.base(), `/api/roblox/kit/games/${encodeURIComponent(id)}/export?format=${format}`);
  }

  async buildGame(prompt: string, useAi = true): Promise<GameBuildResult> {
    return apiService.post<GameBuildResult>(await this.base(), '/api/roblox/kit/games/build', { prompt, use_ai: useAi }, aiLanguageHeaders());
  }

  /** A built game is rebuilt on the server from its spec (deterministic): nothing large is uploaded. */
  async buildGameExport(spec: GameSpec, format: 'rbxmx' | 'zip' | 'json' = 'rbxmx'): Promise<KitExport> {
    return apiService.post<KitExport>(await this.base(), '/api/roblox/kit/games/build/export', { spec, format });
  }

  /** THE CONFLICT (admins only): catalogue, and the core package or one world pack as .rbxmx. */
  async conflict(): Promise<ConflictInfo> {
    return apiService.get<ConflictInfo>(await this.base(), '/api/roblox/kit/conflict', conflictHeaders());
  }

  /** The whole game (all worlds). 202 { building } while the server builds it once, then the file. */
  async conflictExport(): Promise<KitExport & { building?: boolean; build?: ConflictBuild }> {
    return apiService.get(await this.base(), '/api/roblox/kit/conflict/export', conflictHeaders());
  }

  /** Create ONE developer product on Roblox through Open Cloud (the key is used for this call only, never stored). */
  async conflictCreateProduct(body: { universe_id: string; api_key: string; item_id: string; image?: string }): Promise<{ item_id: string; product_id: number }> {
    return apiService.post(await this.base(), '/api/roblox/kit/conflict/products/create', body, conflictHeaders());
  }

  /** CELEBRATION SOUNDS (any signed-in account): an MP3 is uploaded to Roblox as audio for The Conflict. */
  async conflictSoundConfig(): Promise<{ configured: boolean; max_bytes: number; per_day: number }> {
    return apiService.get(await this.base(), '/api/roblox/kit/conflict/sounds', conflictHeaders());
  }

  async conflictSoundUpload(file: File, name: string): Promise<{ state: string; asset_id?: string; operation?: string; error?: string }> {
    const form = new FormData();
    form.append('file', file);
    form.append('name', name);
    return apiService.post(await this.base(), '/api/roblox/kit/conflict/sounds/upload', form, conflictHeaders());
  }

  async conflictSoundStatus(operation: string): Promise<{ state: string; asset_id?: string; operation?: string; error?: string }> {
    return apiService.get(await this.base(), '/api/roblox/kit/conflict/sounds/status?operation=' + encodeURIComponent(operation), conflictHeaders());
  }

  /** Download an export result as a file. */
  save(ex: KitExport): void {
    let blob: Blob;
    if (ex.base64) {
      const bin = atob(ex.base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      blob = new Blob([bytes], { type: ex.mime });
    } else {
      blob = new Blob([ex.content || ''], { type: ex.mime });
    }
    saveBlob(blob, ex.filename);
  }
}

function conflictHeaders(): Record<string, string> {
  const id = useAuthStore().user?.id;
  return id ? { 'X-User-ID': String(id) } : {};
}

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const robloxKit = new RobloxKitService();
