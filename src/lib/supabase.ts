// One shared connection to Supabase, used by the whole app.
// The URL and key come from the .env file (locally) or Vercel's settings (live).
// The publishable key is designed to be public: Row Level Security protects the data.
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  throw new Error(
    'Supabase keys are missing. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to .env (see .env.example).',
  )
}

export const supabase = createClient(url, key)
