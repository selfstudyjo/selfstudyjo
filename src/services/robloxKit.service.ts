// src/services/robloxKit.service.ts
//
// The Roblox Creator Kit on app 31: fixed blueprints (items + maps), the
// deterministic builders, the validator and .rbxmx import/export. The AI on the
// server only CHOOSES VALUES inside a blueprint - see selfstudy_roblox/robloxkit.py.
import { apiService } from './api';
import { serviceRegistry } from './config';
import { aiLanguageHeaders } from '@/i18n/runtime';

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
  requires: string[]; sell: string[]; max_parts: number;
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
}
export interface KitIssue { level: 'error' | 'warning' | 'info'; code: string; message: string }
export interface KitReport { score: number; passed: boolean; issues: KitIssue[]; parts: number; budget?: number }
export interface KitResult { design: KitDesign; report: KitReport; source: string; blueprint: string }
export interface KitExport { filename: string; mime: string; content?: string; base64?: string }
export interface KitAdvice {
  title: string; description: string; tags: string[]; selling_points: string[];
  thumbnail: string[]; launch: string[]; price: { currency: string; low: number; high: number }; notes: string;
}
export type SellChannel = 'game_pass' | 'developer_product' | 'creator_store' | 'ugc' | 'experience';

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

  async advise(design: KitDesign, channel: SellChannel): Promise<{ advice: KitAdvice; source: string }> {
    return apiService.post(await this.base(), '/api/roblox/kit/advise', { design, channel }, aiLanguageHeaders());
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
