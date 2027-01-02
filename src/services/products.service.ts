/**
 * SelfStudy Products: the desktop apps' latest installers, served by app 27.
 *
 * The installers are GitHub Release assets of PRIVATE repositories, so a plain
 * link would be a 404 for every student. App 27 lists them and, per click, asks
 * GitHub for a short-lived signed URL; the browser then downloads straight from
 * GitHub's storage and no installer bytes pass through a PythonAnywhere replica.
 * Both calls check ai_feature on the SERVER - the router's gate is a
 * convenience, not the control.
 *
 * The replica is the pinned one (`getRandomAiReplica`, working rule 31).
 */
import { apiService } from './api';
import { serviceRegistry } from './config';
import type { ProductInfo } from '@/utils/products';

class ProductsService {
    private async base(): Promise<string> {
        const url = await serviceRegistry.getRandomAiReplica();
        if (!url) throw new Error('The AI service is unavailable');
        return url;
    }

    async list(userId: string): Promise<ProductInfo[]> {
        const base = await this.base();
        const r = await apiService.get<{ products?: ProductInfo[] }>(base, '/api/products/', { 'X-User-ID': userId });
        return (r?.products || []).map((p) => ({ ...p, assets: p.assets || [] }));
    }

    /** Every public product, with no account: what the App Store and selfstudyjo.com/app read. */
    async publicList(): Promise<ProductInfo[]> {
        const r = await apiService.get<{ products?: ProductInfo[] }>(await this.base(), '/api/products/public/');
        return (r?.products || []).map((p) => ({ ...p, assets: p.assets || [] }));
    }

    /** `mobile` = the product's Android app instead of a computer file. */
    async publicDownloadUrl(productId: string, assetId: number, mobile = false): Promise<string> {
        const r = await apiService.post<{ url: string }>(await this.base(), `/api/products/${encodeURIComponent(productId)}/public-download`, { asset: assetId, ...(mobile ? { mobile: true } : {}) });
        if (!r?.url || !/^https:\/\//.test(r.url)) throw new Error('No download link was returned');
        return r.url;
    }

    /** Admin Applications: app 27 answers 404 unless the user is a platform administrator. */
    async adminList(userId: string): Promise<ProductInfo[]> {
        const base = await this.base();
        try {
            const r = await apiService.get<{ products?: ProductInfo[] }>(base, '/api/products/admin/', { 'X-User-ID': userId });
            return (r?.products || []).map((p) => ({ ...p, assets: p.assets || [] }));
        } catch { return []; }
    }

    async adminDownloadUrl(userId: string, productId: string, assetId: number): Promise<string> {
        const base = await this.base();
        const r = await apiService.post<{ url: string }>(
            base, `/api/products/${encodeURIComponent(productId)}/admin-download`, { asset: assetId },
            { 'X-User-ID': userId });
        if (!r?.url || !/^https:\/\//.test(r.url)) throw new Error('No download link was returned');
        return r.url;
    }

    /** A signed URL valid for a few minutes. Ask again on every click. */
    async downloadUrl(userId: string, productId: string, assetId: number): Promise<string> {
        const base = await this.base();
        const r = await apiService.post<{ url: string }>(
            base, `/api/products/${encodeURIComponent(productId)}/download`, { asset: assetId },
            { 'X-User-ID': userId });
        if (!r?.url || !/^https:\/\//.test(r.url)) throw new Error('No download link was returned');
        return r.url;
    }
}

export const productsService = new ProductsService();
