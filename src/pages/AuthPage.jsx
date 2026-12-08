import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Eye,
  EyeOff,
  Loader2,
  PieChart,
  Receipt,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'
import { DEMO_ACCOUNTS, useAuth } from '../context/AuthContext'

const features = [
  {
    icon: Receipt,
    title: 'Track Every Transaction.',
    text: 'Record income and expenses as they happen.',
  },
  {
    icon: PieChart,
    title: 'Manage Monthly Budgets.',
    text: 'Set a limit and see what is left to spend.',
  },
  {
    icon: BarChart3,
    title: 'Understand Your Spending.',
    text: 'See where your money goes each month.',
  },
]

const inputClass =
  'w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:opacity-60'

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  visible,
  onToggle,
  autoComplete,
  disabled,
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          disabled={disabled}
          className={`${inputClass} pr-11`}
        />
        <button
          type="button"
          onClick={onToggle}
          disabled={disabled}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          className="absolute top-1/2 right-3 -translate-y-1/2 text-muted hover:text-ink disabled:opacity-60"
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  )
}

function AuthPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { signIn, signUp, resetPassword, signInDemo } = useAuth()

  const [mode, setMode] = useState('login')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(true)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [rateLimitNotice, setRateLimitNotice] = useState('')

  const isLogin = mode === 'login'
  const redirectTarget = location.state?.from?.pathname || '/dashboard'

  const switchMode = () => {
    setMode(isLogin ? 'register' : 'login')
    setShowPassword(false)
    setShowConfirmPassword(false)
    setRateLimitNotice('')
  }

  const validate = () => {
    if (!isLogin && !fullName.trim()) {
      toast.error('Enter your full name.')
      return false
    }

    if (!email.trim()) {
      toast.error('Enter your email address.')
      return false
    }

    if (!isValidEmail(email.trim())) {
      toast.error('Enter a valid email address.')
      return false
    }

    if (!password) {
      toast.error('Enter your password.')
      return false
    }

    if (!isLogin && password.length < 6) {
      toast.error('Password must be at least 6 characters.')
      return false
    }

    if (!isLogin && !confirmPassword) {
      toast.error('Confirm your password.')
      return false
    }

    if (!isLogin && password !== confirmPassword) {
      toast.error('Passwords do not match.')
      return false
    }

    return true
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (loading || !validate()) return

    setLoading(true)
    setRateLimitNotice('')
    try {
      if (isLogin) {
        const { error } = await signIn({ email, password })
        if (error) {
          toast.error(error.message || 'Unable to sign in. Check your credentials.')
          return
        }

        toast.success('Signed in to FinTrack.')
        navigate(redirectTarget, { replace: true })
        return
      }

      const { error, needsEmailConfirmation, isRateLimit } = await signUp({
        email,
        password,
        fullName,
      })

      if (error) {
        if (isRateLimit) {
          setRateLimitNotice(error.message)
        }
        toast.error(error.message || 'Unable to create your account.')
        return
      }

      if (needsEmailConfirmation) {
        toast.success(
          'Account created. Check your email to confirm your address before signing in.',
        )
        setMode('login')
        setPassword('')
        setConfirmPassword('')
        return
      }

      toast.success('Account created. Welcome to FinTrack!')
      navigate('/dashboard', { replace: true })
    } finally {
      setLoading(false)
    }
  }

  const handleForgotPassword = async () => {
    if (loading) return
    if (!email.trim() || !isValidEmail(email.trim())) {
      toast.error('Enter your account email address first to reset your password.')
      return
    }

    setLoading(true)
    try {
      const { error } = await resetPassword(email)
      if (error) {
        toast.error(error.message || 'Unable to send password reset email.')
        return
      }

      toast.success('Password reset instructions sent to your email.')
    } finally {
      setLoading(false)
    }
  }

  const handleDemo = async (accountKey) => {
    if (loading) return
    const account = DEMO_ACCOUNTS[accountKey]
    setLoading(true)
    try {
      const { error, fallbackEmail } = await signInDemo(accountKey)
      if (!error) {
        toast.success(`Signed in as ${account.label}.`)
        navigate(redirectTarget, { replace: true })
        return
      }

      if (fallbackEmail) {
        setMode('login')
        setEmail(fallbackEmail)
        setPassword('')
        toast.info(
          `Pre-filled ${fallbackEmail}. Enter your Supabase demo password or deploy the demo-login Edge Function for 1-click sign-in.`,
        )
        return
      }

      toast.error(error.message || `Unable to sign in as ${account.label}.`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-2">
      <aside className="bg-primary px-6 py-8 text-white lg:flex lg:min-h-screen lg:flex-col lg:justify-between lg:px-12 lg:py-14">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-xl bg-white/15">
              <Wallet size={22} />
            </div>
            <span className="text-xl font-semibold tracking-tight">FinTrack</span>
          </div>

          <div className="mt-10 hidden max-w-md lg:block">
            <h1 className="text-4xl leading-tight font-semibold tracking-tight">
              Take Control of Your Money.
            </h1>
            <p className="mt-4 text-base leading-7 text-white/80">
              FinTrack helps you record spending, stay inside a monthly budget,
              and see a clear picture of your personal finances.
            </p>

            <ul className="mt-8 space-y-4">
              {features.map((feature) => {
                const Icon = feature.icon
                return (
                  <li key={feature.title} className="flex gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                      <Icon size={18} />
                    </div>
                    <div>
                      <p className="font-medium">{feature.title}</p>
                      <p className="mt-0.5 text-sm text-white/75">{feature.text}</p>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>

          <p className="mt-4 max-w-sm text-sm leading-6 text-white/80 lg:hidden">
            Take control of your money. Track spending, budgets, and where each
            dollar goes.
          </p>
        </div>

        <div className="mt-8 hidden rounded-2xl border border-white/15 bg-white/10 p-5 lg:block">
          <p className="text-xs font-medium tracking-wide text-white/70 uppercase">
            Sample overview
          </p>
          <p className="mt-3 text-3xl font-semibold tracking-tight">$4,280</p>
          <p className="mt-1 text-sm text-white/75">Available this month</p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-black/10 px-3 py-3">
              <p className="text-xs text-white/70">Income</p>
              <p className="mt-1 font-semibold">$6,400</p>
            </div>
            <div className="rounded-xl bg-black/10 px-3 py-3">
              <p className="text-xs text-white/70">Expenses</p>
              <p className="mt-1 font-semibold">$2,120</p>
            </div>
          </div>
        </div>
      </aside>

      <main className="flex items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
        <div className="w-full max-w-md">
          <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
            <h2 className="text-2xl font-semibold text-ink">
              {isLogin ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              {isLogin
                ? 'Sign in to continue managing your finances.'
                : 'Start tracking your money in one place.'}
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              {rateLimitNotice && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-5 text-amber-900"
                >
                  <p className="font-semibold">Supabase Email Rate Limit Reached</p>
                  <p className="mt-0.5">
                    Supabase&apos;s built-in email service limits confirmation emails (2/hour).
                    Disable <strong>Confirm email</strong> in Supabase Dashboard →{' '}
                    <strong>Authentication → Sign In / Providers → Email</strong> (or configure
                    Custom SMTP), or use the demo accounts below.
                  </p>
                </div>
              )}
              {!isLogin && (
                <div>
                  <label htmlFor="fullName" className="mb-1.5 block text-sm font-medium text-ink">
                    Full name
                  </label>
                  <input
                    id="fullName"
                    type="text"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    autoComplete="name"
                    disabled={loading}
                    className={inputClass}
                  />
                </div>
              )}

              <div>
                <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-ink">
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  disabled={loading}
                  className={inputClass}
                />
              </div>

              <PasswordField
                id="password"
                label="Password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                visible={showPassword}
                onToggle={() => setShowPassword((current) => !current)}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                disabled={loading}
              />

              {!isLogin && (
                <PasswordField
                  id="confirmPassword"
                  label="Confirm password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  visible={showConfirmPassword}
                  onToggle={() => setShowConfirmPassword((current) => !current)}
                  autoComplete="new-password"
                  disabled={loading}
                />
              )}

              {isLogin && (
                <div className="flex items-center justify-between gap-3 text-sm">
                  <label className="flex items-center gap-2 text-ink">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(event) => setRememberMe(event.target.checked)}
                      disabled={loading}
                      className="size-4 accent-primary"
                    />
                    Remember me
                  </label>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleForgotPassword}
                    className="font-medium text-primary hover:text-primary-dark disabled:opacity-60"
                  >
                    Forgot password
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-dark disabled:opacity-60"
              >
                {loading && <Loader2 size={16} className="animate-spin" />}
                {loading
                  ? isLogin
                    ? 'Signing in...'
                    : 'Creating account...'
                  : isLogin
                    ? 'Sign In'
                    : 'Create Account'}
              </button>
            </form>

            <p className="mt-5 text-center text-sm text-muted">
              {isLogin ? 'New to FinTrack?' : 'Already have an account?'}{' '}
              <button
                type="button"
                onClick={switchMode}
                className="font-semibold text-primary hover:text-primary-dark"
              >
                {isLogin ? 'Create an account' : 'Sign in'}
              </button>
            </p>

            <div className="mt-6 border-t border-line pt-6">
              <p className="text-center text-xs text-muted">
                Explore FinTrack using fictional demo accounts.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemo('demo1')}
                  className="rounded-xl border border-line bg-surface px-3 py-2.5 text-sm font-semibold text-ink transition hover:border-primary hover:text-primary disabled:opacity-60"
                >
                  Demo User 1
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemo('demo2')}
                  className="rounded-xl border border-line bg-surface px-3 py-2.5 text-sm font-semibold text-ink transition hover:border-primary hover:text-primary disabled:opacity-60"
                >
                  Demo User 2
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

export default AuthPage
