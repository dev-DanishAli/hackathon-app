import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LogOut, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../context/AuthContext'

function AppHeader({ activePath }) {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)

  const handleSignOut = async () => {
    setSigningOut(true)
    try {
      const { error } = await signOut()
      if (error) {
        toast.error(error.message || 'Unable to sign out.')
        return
      }
      toast.success('Signed out.')
      navigate('/auth', { replace: true })
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-white">
            <Wallet size={18} />
          </div>
          <div>
            <p className="text-base font-semibold tracking-tight text-ink">FinTrack</p>
            <p className="text-xs text-muted">{user?.email}</p>
          </div>
        </div>

        <nav className="flex items-center gap-2" aria-label="Primary navigation">
          <Link
            to="/dashboard"
            className={`rounded-xl px-3.5 py-2 text-sm font-medium transition ${
              activePath === '/dashboard'
                ? 'bg-primary text-white'
                : 'text-muted hover:bg-background hover:text-ink'
            }`}
          >
            Dashboard
          </Link>
          <Link
            to="/transactions"
            className={`rounded-xl px-3.5 py-2 text-sm font-medium transition ${
              activePath === '/transactions'
                ? 'bg-primary text-white'
                : 'text-muted hover:bg-background hover:text-ink'
            }`}
          >
            Transactions
          </Link>
          <button
            type="button"
            disabled={signingOut}
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-sm font-medium text-ink transition hover:border-primary hover:text-primary disabled:opacity-60"
          >
            <LogOut size={15} />
            <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
          </button>
        </nav>
      </div>
    </header>
  )
}

export default AppHeader
