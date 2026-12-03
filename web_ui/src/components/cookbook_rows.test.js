import { describe, expect, test } from 'vitest'
import { normaliseCookbook } from './cookbook_rows.js'

describe('cookbook rows', () => {
    test('keeps the newest row per dish and sorts newest first', () => {
        const rows = normaliseCookbook([
            { id: '1', target_id: 'd1', created_at: '2026-11-01T08:00:00Z' },
            { id: '2', target_id: 'd2', created_at: '2026-11-20T08:00:00Z' },
            { id: '3', target_id: 'd1', created_at: '2026-11-25T08:00:00Z' }
        ])

        expect(rows.map(row => row.id)).toEqual(['3', '2'])
    })

    test('drops rows with no dish id', () => {
        const rows = normaliseCookbook([
            { id: '1', target_id: '', created_at: '2026-11-01T08:00:00Z' },
            { id: '2', target_id: 'd1', created_at: '2026-11-01T08:00:00Z' }
        ])

        expect(rows.map(row => row.id)).toEqual(['2'])
    })

    test('tolerates an empty page', () => {
        expect(normaliseCookbook()).toEqual([])
        expect(normaliseCookbook([])).toEqual([])
    })
})
