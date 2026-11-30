// Milestone 1 placeholder: proves the app builds, deploys and uses the design tokens.
// The real home screen (dashboard) is built in milestone 6.

function App() {
  return (
    <main className="mx-auto flex min-h-svh max-w-md flex-col gap-6 px-4 py-8">
      <h1 className="text-2xl font-semibold">EdoBu</h1>

      <section className="squared rounded-lg border border-grid px-5 py-8">
        <p className="money text-[56px] leading-none font-semibold text-ink">€ 0,00</p>
        <p className="mt-2 text-pencil">left this month</p>
      </section>

      <p>
        Setup works. Next: login and saving your transactions.
      </p>
    </main>
  )
}

export default App
