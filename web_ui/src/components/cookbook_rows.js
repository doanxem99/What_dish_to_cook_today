//One line per dish: the newest event wins, so a dish cooked five times appears once.
export function normaliseCookbook(rows = []) {
    const newest = new Map()
    for (const row of rows) {
        const key = String((row && row.target_id) || '')
        if (!key) continue
        const current = newest.get(key)
        if (!current || new Date(row.created_at || 0) > new Date(current.created_at || 0)) {
            newest.set(key, row)
        }
    }
    return [...newest.values()].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
}
