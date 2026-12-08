import { createClient } from '@supabase/supabase-js'

function getSupabaseConfig() {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
  const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

  const missing = []
  if (!supabaseUrl) missing.push('VITE_SUPABASE_URL')
  if (!supabaseKey) missing.push('VITE_SUPABASE_PUBLISHABLE_KEY')

  if (missing.length > 0) {
    throw new Error(
      `Missing required Supabase environment variable(s): ${missing.join(', ')}. ` +
        'Ensure they are configured in your .env file before starting FinTrack.',
    )
  }

  let parsedUrl
  try {
    parsedUrl = new URL(supabaseUrl)
  } catch {
    throw new Error(
      'Invalid VITE_SUPABASE_URL environment variable. Expected a valid http:// or https:// URL.',
    )
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error(
      'Invalid VITE_SUPABASE_URL protocol. Expected an http:// or https:// URL.',
    )
  }

  return { supabaseUrl, supabaseKey }
}

const { supabaseUrl, supabaseKey } = getSupabaseConfig()

export const supabase = createClient(supabaseUrl, supabaseKey)

