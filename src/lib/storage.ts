import type { ZodType } from 'zod'
import browser from 'webextension-polyfill'

/**
 * Adapter penyimpanan untuk Supabase Auth.
 * Session disimpan di chrome.storage.local (persisten per profil browser),
 * bukan localStorage bawaan SDK.
 */
export const chromeStorageAdapter = {
  async getItem(key: string): Promise<string | null> {
    const result = await browser.storage.local.get(key)
    const value = result[key]
    return typeof value === 'string' ? value : null
  },

  async setItem(key: string, value: string): Promise<void> {
    await browser.storage.local.set({ [key]: value })
  },

  async removeItem(key: string): Promise<void> {
    await browser.storage.local.remove(key)
  },
}

/**
 * Baca satu dokumen dari chrome.storage.local dan validasi dengan schema zod.
 * Mengembalikan null bila tidak ada / tidak valid / storage gagal.
 */
export async function getLocalValue<T>(
  key: string,
  schema: ZodType<T>,
): Promise<T | null> {
  const result = await browser.storage.local.get(key)
  const parsed = schema.safeParse(result[key])
  return parsed.success ? parsed.data : null
}

export async function setLocalValue(key: string, value: unknown): Promise<void> {
  await browser.storage.local.set({ [key]: value })
}
