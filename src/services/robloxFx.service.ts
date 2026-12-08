// src/services/robloxFx.service.ts
//
// The Parts & Animations library and the Studio plugins on app 31 (selfstudy_roblox
// robloxfx.py / robloxplugins.py). Every effect is a finished model with a LOCKED runtime;
// the browser and the AI only change Configuration values, clamped on the server.
import { apiService } from './api';
import { serviceRegistry } from './config';
import { aiLanguageHeaders } from '@/i18n/runtime';
import { useAuthStore } from '@/store/auth';
import type { Vec3 } from './robloxKit.service';

export interface FxEntry {
  id: string; archetype: string; name: string; category: string; icon: string; behaviour: string;
  size: string; palette: string; colors: [string, string]; description: string; source: 'library' | 'mine';
  values?: Record<string, number | string>; scale?: number;
}
export interface FxArchetype {
  id: string; name: string; category: string; icon: string; behaviour: string; description: string;
  paths: string[]; ranges: Record<string, [number, number]>; variants: number;
}
export interface FxPreviewPart {
  name: string; size: Vec3; position: Vec3; rotation: Vec3; color: string; material: string; shape: string;
  transparency: number; role: string; tint?: string; partType?: string;
  /** the SpecialMesh Studio draws it with (Sphere = the ellipsoid filling the box) */
  mesh?: { type: string; scale?: number[] } | null;
}
export interface FxEmitter {
  part: string; name?: string; texture: string; color: string; color2?: string; size: [number, number]; life: [number, number];
  rate: number; speed: [number, number]; spread?: [number, number]; accel?: [number, number, number]; trans?: [number, number];
  orient?: string; face?: string; shape?: string; off?: boolean; light?: number;
  /** particles move with their part (a drifting cloud) */
  locked?: boolean;
  /** fade in as well as out (soft volume) */
  fade?: boolean;
}
export interface FxSpec { behaviour: string; emitters?: FxEmitter[]; lights?: Array<{ part: string; color: string }>; [k: string]: any }
export interface FxPreview { parts: FxPreviewPart[]; spec: FxSpec; config: Record<string, any>; behaviour: string }
export interface FxItem { entry: FxEntry; preview: FxPreview; source?: string }
export interface FxPage { total: number; offset: number; items: FxEntry[]; categories: Array<{ id: string; count: number }> }

export interface PluginControl { type: string; id?: string; label?: string; text?: string; options?: string[]; default?: any; min?: number; max?: number; primary?: boolean; height?: number }
export interface StudioPlugin {
  id: string; name: string; icon: string; category: string; description: string; features: string[];
  controls: PluginControl[]; bundle: string | null; version: string; self_contained: boolean;
  stats?: { assets: number; scripts_stored_once: number; bytes: number };
}

let catalogueCache: Promise<{ version: string; total: number; categories: string[]; archetypes: FxArchetype[] }> | null = null;

function userHeaders(): Record<string, string> {
  const id = useAuthStore().user?.id;
  return id ? { 'X-User-ID': String(id) } : {};
}

async function base(): Promise<string> {
  const url = await serviceRegistry.getRandomRobloxReplica();
  if (!url) throw new Error('No Roblox service replicas available');
  return url;
}

async function download(url: string, init: RequestInit, fallback: string): Promise<void> {
  const token = import.meta.env.VITE_AUTH_TOKEN;
  const res = await fetch(url, { ...init, headers: { Authorization: `Token ${token}`, ...userHeaders(), ...(init.headers as Record<string, string> || {}) } });
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const blob = await res.blob();
  const name = res.headers.get('content-disposition')?.match(/filename="?([^";]+)"?/)?.[1] || fallback;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export const robloxFxService = {
  catalogue() {
    if (!catalogueCache) {
      catalogueCache = base().then((b) => apiService.get(b, '/api/roblox/fx/catalogue'));
      catalogueCache.catch(() => { catalogueCache = null; });
    }
    return catalogueCache;
  },
  async library(q: { q?: string; category?: string; archetype?: string; size?: string; offset?: number; limit?: number } = {}): Promise<FxPage> {
    const p = new URLSearchParams();
    Object.entries(q).forEach(([k, v]) => { if (v !== undefined && v !== '') p.set(k, String(v)); });
    return apiService.get<FxPage>(await base(), '/api/roblox/fx/library?' + p.toString(), userHeaders());
  },
  async item(id: string): Promise<FxItem> {
    return apiService.get<FxItem>(await base(), '/api/roblox/fx/library/' + encodeURIComponent(id), userHeaders());
  },
  async enhance(req: { library_id?: string; entry?: FxEntry; request?: string; values?: Record<string, unknown>; use_ai?: boolean; save?: boolean }): Promise<FxItem> {
    return apiService.post<FxItem>(await base(), '/api/roblox/fx/enhance', req, { ...userHeaders(), ...aiLanguageHeaders() });
  },
  async create(prompt: string, save = false): Promise<FxItem> {
    return apiService.post<FxItem>(await base(), '/api/roblox/fx/create', { prompt, save }, { ...userHeaders(), ...aiLanguageHeaders() });
  },
  async remove(id: string): Promise<void> {
    await apiService.delete(await base(), '/api/roblox/fx/mine/' + encodeURIComponent(id), undefined, userHeaders());
  },
  async exportEntry(entry: FxEntry, format: 'rbxmx' | 'lua' = 'rbxmx'): Promise<void> {
    const b = await base();
    await download(b + '/api/roblox/fx/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ entry, format }) },
      (entry.name || 'Effect').replace(/[^A-Za-z0-9]+/g, '_') + '.' + format);
  },
  async plugins(): Promise<{ version: string; plugins: StudioPlugin[] }> {
    return apiService.get(await base(), '/api/roblox/plugins');
  },
  async plugin(id: string): Promise<{ plugin: StudioPlugin }> {
    return apiService.get(await base(), '/api/roblox/plugins/' + encodeURIComponent(id));
  },
  async downloadPlugin(p: StudioPlugin): Promise<void> {
    await download((await base()) + '/api/roblox/plugins/' + encodeURIComponent(p.id) + '/download', { method: 'GET' },
      'SelfStudy_' + p.name.replace(/[^A-Za-z0-9]/g, '') + '.rbxmx');
  },
};
