
import { useState } from 'react'
import { supabase } from './lib/supabase'
import { Database, CheckCircle2, XCircle, Loader2 } from 'lucide-react'
import { Toaster, toast } from 'sonner'

function App() {
  const [status, setStatus] = useState('Not tested')
  const [loading, setLoading] = useState(false)

  const testConnection = async () => {
    setLoading(true)
    setStatus('Connecting...')

    const { data, error } = await supabase
      .from('connection_test')
      .select('*')
      .limit(1)

    if (error) {
      setStatus('Connection failed')
      toast.error(error.message)
      console.error(error)
    } else {
      setStatus('Connected successfully')
      toast.success('Supabase database connected!')
      console.log('Database response:', data)
    }

    setLoading(false)
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <Toaster position="top-right" richColors />

      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl p-8">
        <div className="w-14 h-14 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center mb-5">
          <Database size={28} />
        </div>

        <h1 className="text-2xl font-bold text-slate-900">
          Supabase Connection Test
        </h1>

        <p className="text-slate-500 mt-2 mb-6">
          Test your React application's database connection.
        </p>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 mb-6">
          <p className="text-sm text-slate-500 mb-2">Connection status</p>
          <div className="flex items-center gap-2 font-semibold text-slate-800">
            {status === 'Connected successfully' ? (
              <CheckCircle2 className="text-emerald-600" />
            ) : status === 'Connection failed' ? (
              <XCircle className="text-red-600" />
            ) : loading ? (
              <Loader2 className="animate-spin text-blue-600" />
            ) : (
              <Database className="text-slate-400" />
            )}
            {status}
          </div>
        </div>

        <button
          onClick={testConnection}
          disabled={loading}
          className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold rounded-xl py-3 transition"
        >
          {loading ? 'Testing...' : 'Test Database Connection'}
        </button>
      </div>
    </div>
  )
}

export default App
