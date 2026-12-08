import AppHeader from './AppHeader'

function PlaceholderShell({ title, description, activePath }) {
  return (
    <div className="min-h-screen bg-background">
      <AppHeader activePath={activePath} />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <section className="mx-auto max-w-3xl rounded-2xl border border-line bg-surface p-8 shadow-sm">
          <h1 className="text-2xl font-semibold text-ink">{title}</h1>
          <p className="mt-2 text-muted">{description}</p>
        </section>
      </main>
    </div>
  )
}

export default PlaceholderShell
