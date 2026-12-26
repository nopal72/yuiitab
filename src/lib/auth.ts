import browser from 'webextension-polyfill'
import { supabase, isSupabaseConfigured } from './supabaseClient'

/**
 * Login Google lewat Supabase Auth (OAuth PKCE):
 * 1. supabase.auth.signInWithOAuth({ skipBrowserRedirect: true }) membuat URL
 *    authorize + code_challenge, verifier disimpan via storage adapter.
 * 2. URL dibuka dengan chrome.identity.launchWebAuthFlow.
 * 3. Google -> Supabase callback -> redirect ke
 *    https://<extension-id>.chromiumapp.org/auth-callback?code=…
 *    yang dicegat launchWebAuthFlow dan dikembalikan ke sini.
 * 4. exchangeCodeForSession menukar code tersebut dengan session Supabase.
 *
 * Konfigurasi dashboard yang dibutuhkan (sekali, manual):
 * - Supabase Google provider: Client ID + Secret dari OAuth client bertipe
 *   Web application (redirect URI Google: https://<ref>.supabase.co/auth/v1/callback)
 * - Supabase Auth URL Configuration, Additional Redirect URLs:
 *   https://<extension-id>.chromiumapp.org/**
 */
export async function signInWithGoogle(extraScopes?: string): Promise<void> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase belum dikonfigurasi (VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY kosong di .env).')
  }

  const redirectTo = browser.identity.getRedirectURL('/auth-callback')

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      ...(extraScopes
        ? { scopes: extraScopes, queryParams: { access_type: 'offline', prompt: 'consent' } }
        : {}),
    },
  })
  if (error) {
    console.error('[YuiiTab auth] signInWithOAuth gagal:', error)
    throw new Error(`Gagal memulai login Google: ${error.message}`)
  }
  if (!data.url) {
    throw new Error('URL login Google tidak dihasilkan Supabase.')
  }

  const redirectedTo = await browser.identity.launchWebAuthFlow({
    url: data.url,
    interactive: true,
  })

  if (!redirectedTo) {
    throw new Error('Login dibatalkan (popup ditutup sebelum selesai).')
  }

  const code = new URL(redirectedTo).searchParams.get('code')
  if (!code) {
    const errDesc = new URL(redirectedTo).searchParams.get('error_description')
    throw new Error(errDesc ?? 'Code dari redirect Google/Supabase tidak ditemukan.')
  }

  const { data: exchangeData, error: exchangeError } = data.flowId
    ? await supabase.auth.exchangeCodeForSession(code, { flowId: data.flowId })
    : await supabase.auth.exchangeCodeForSession(code)
  if (exchangeError) {
    console.error('[YuiiTab auth] exchange gagal:', exchangeError)
    throw new Error(`Gagal menukar code login: ${exchangeError.message}`)
  }
  if (!exchangeData.session) {
    console.error('[YuiiTab auth] exchange selesai tanpa session:', exchangeData)
    throw new Error(
      'Login selesai di Google, tetapi sesi Supabase tidak terbentuk. Detailnya ada di Console (F12) dengan prefix [YuiiTab auth].',
    )
  }
}

/** Minta ulang login Google DENGAN scope baca YouTube (untuk "Playlist Saya"). */
export async function connectYouTube(): Promise<void> {
  await signInWithGoogle('https://www.googleapis.com/auth/youtube.readonly')
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut()
}
