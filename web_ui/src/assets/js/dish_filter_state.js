//The URL query is the only filter store: the page and both clients share these names.
export const CUISINES = ['vietnamese', 'chinese', 'thai', 'korean', 'japanese']

export const DEFAULT_FILTERS = Object.freeze({
    cuisine: null,
    maxTime: null,
    cookable: false,
    missing: null,
    photo: false,
    sort: 'match'
})

const numberOrNull = value => {
    if (value === undefined || value === null || value === '') return null
    const number = Number(value)
    return Number.isFinite(number) && number >= 0 ? number : null
}

export function parseFilters(query = {}) {
    const filters = { ...DEFAULT_FILTERS }
    if (CUISINES.includes(query.cuisine)) filters.cuisine = query.cuisine
    filters.maxTime = numberOrNull(query.max_time)
    filters.cookable = query.cookable === '1' || query.cookable === 'true'
    filters.missing = numberOrNull(query.missing)
    filters.photo = query.photo === '1' || query.photo === 'true'
    if (['name', 'quickest', 'match'].includes(query.sort)) filters.sort = query.sort
    //min_time only exists because the API caps time with max_time; the client trims the lower edge
    const minTime = numberOrNull(query.min_time)
    if (minTime !== null) filters.minTime = minTime
    return filters
}

export function toQuery(filters) {
    const query = {}
    if (filters.cuisine) query.cuisine = filters.cuisine
    if (filters.maxTime !== null && filters.maxTime !== undefined) query.max_time = String(filters.maxTime)
    if (filters.minTime !== null && filters.minTime !== undefined) query.min_time = String(filters.minTime)
    if (filters.cookable) query.cookable = '1'
    if (filters.missing !== null && filters.missing !== undefined) query.missing = String(filters.missing)
    if (filters.photo) query.photo = '1'
    if (filters.sort && filters.sort !== 'match') query.sort = filters.sort
    return query
}

export function activeFilterCount(filters) {
    let count = 0
    if (filters.cuisine) count += 1
    if (filters.maxTime !== null && filters.maxTime !== undefined) count += 1
    else if (filters.minTime !== null && filters.minTime !== undefined) count += 1
    if (filters.cookable) count += 1
    if (filters.missing !== null && filters.missing !== undefined) count += 1
    if (filters.photo) count += 1
    if (filters.sort && filters.sort !== 'match') count += 1
    return count
}

export function timeBucketOf(filters) {
    if (filters.minTime === 61) return 'over60'
    if (filters.minTime === 31) return '30to60'
    if (filters.maxTime === 30) return 'under30'
    return ''
}

export function applyTimeBucket(filters, bucket) {
    const next = { ...filters }
    delete next.minTime
    next.maxTime = null
    if (bucket === 'under30') next.maxTime = 30
    if (bucket === '30to60') {
        next.maxTime = 60
        next.minTime = 31
    }
    if (bucket === 'over60') next.minTime = 61
    return next
}

export function refineRows(rows, filters) {
    if (filters.minTime === null || filters.minTime === undefined) return rows
    return rows.filter(row => Number.isFinite(row.cook_time_minutes) && row.cook_time_minutes >= filters.minTime)
}
