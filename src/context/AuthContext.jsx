import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const AuthContext = createContext(null)

export const DEMO_ACCOUNTS = {
  demo1: {
    label: 'Demo User 1',
    email: 'demoo1@fintrack.app',
  },
  demo2: {
    label: 'Demo User 2',
    email: 'demo2@fintrack.app',
  },
}

export function formatAuthError(error, fallbackMessage = 'Authentication failed.') {
  if (!error) return fallbackMessage

  const code = String(error.code || '').toLowerCase()
  const message = String(error.message || '')
  const status = error.status

  if (
    status === 429 ||
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    /rate limit/i.test(message)
  ) {
    return 'Email rate limit reached on Supabase Auth. Wait a few minutes before requesting another email, or disable "Confirm email" / configure Custom SMTP in your Supabase Dashboard.'
  }

  if (code === 'user_already_exists' || /already registered/i.test(message)) {
    return 'An account with this email already exists. Try signing in instead.'
  }

  if (code === 'email_not_confirmed' || /email not confirmed/i.test(message)) {
    return 'Check your inbox and confirm your email address before signing in.'
  }

  if (code === 'invalid_credentials' || /invalid login credentials/i.test(message)) {
    return 'Incorrect email or password.'
  }

  return message || fallbackMessage
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let mounted = true

    async function loadSession() {
      const { data, error } = await supabase.auth.getSession()
      if (!mounted) return
      if (!error) {
        setSession(data.session ?? null)
        setUser(data.session?.user ?? null)
      }
      setLoading(false)
    }

    loadSession()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return
      setSession(nextSession ?? null)
      setUser(nextSession?.user ?? null)
      setLoading(false)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  const signIn = async ({ email, password }) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })

    if (error) {
      return {
        data: null,
        error: new Error(formatAuthError(error, 'Unable to sign in. Check your credentials.')),
      }
    }

    return { data, error: null }
  }

  const signUp = async ({ email, password, fullName }) => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth`,
        data: {
          full_name: fullName.trim(),
        },
      },
    })

    if (error) {
      const isRateLimit =
        error.status === 429 ||
        error.code === 'over_email_send_rate_limit' ||
        /rate limit/i.test(error.message || '')

      return {
        data: null,
        error: new Error(formatAuthError(error, 'Unable to create your account.')),
        needsEmailConfirmation: false,
        isRateLimit,
      }
    }

    const needsEmailConfirmation = !data.session && Boolean(data.user)
    return { data, error: null, needsEmailConfirmation, isRateLimit: false }
  }

  const resetPassword = async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth`,
    })
    return {
      error: error
        ? new Error(formatAuthError(error, 'Unable to send password reset email.'))
        : null,
    }
  }

  const signInDemo = async (accountKey) => {
    const demoAccount = DEMO_ACCOUNTS[accountKey]
    if (!demoAccount) {
      return { error: new Error('Unknown demo account selected.'), fallbackEmail: null }
    }

    const { data, error } = await supabase.functions.invoke('demo-login', {
      body: { account: accountKey },
    })

    if (error || !data?.access_token || !data?.refresh_token) {
      return {
        error: new Error(
          data?.error ||
            error?.message ||
            'One-click demo login is not deployed yet.',
        ),
        fallbackEmail: demoAccount.email,
      }
    }

    const { error: sessionError } = await supabase.auth.setSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
    })

    if (sessionError) {
      return { error: sessionError, fallbackEmail: demoAccount.email }
    }

    return { error: null, fallbackEmail: null }
  }

  const signOut = async () => {
    const { error } = await supabase.auth.signOut()
    return { error }
  }

  const value = {
    session,
    user,
    loading,
    signIn,
    signUp,
    resetPassword,
    signInDemo,
    signOut,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.')
  }
  return context
}
