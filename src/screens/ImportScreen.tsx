// Placeholder until milestone 5 (N26 CSV import).
function ImportScreen() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold">Import from N26</h1>
      <p className="squared rounded-lg border border-grid px-5 py-8 text-pencil">
        Importing your N26 export isn't ready yet. For now, add transactions with{' '}
        <span className="font-semibold text-ink">+ Add</span>.
      </p>
    </div>
  )
}

export default ImportScreen
