import assert from 'node:assert'
import { test } from 'vitest'
import {
    DEFAULT_FILTERS,
    activeFilterCount,
    applyTimeBucket,
    parseFilters,
    refineRows,
    timeBucketOf,
    toQuery
} from './dish_filter_state'

test('filters round-trip through the URL query', () => {
    const filters = parseFilters({ cuisine: 'thai', max_time: '30', cookable: '1', missing: '1', photo: '1', sort: 'quickest' })
    assert.deepStrictEqual(filters, { cuisine: 'thai', maxTime: 30, cookable: true, missing: 1, photo: true, sort: 'quickest' })
    assert.deepStrictEqual(toQuery(filters), { cuisine: 'thai', max_time: '30', cookable: '1', missing: '1', photo: '1', sort: 'quickest' })
})

test('empty filters produce an empty query', () => {
    assert.deepStrictEqual(parseFilters({}), DEFAULT_FILTERS)
    assert.deepStrictEqual(toQuery(DEFAULT_FILTERS), {})
})

test('unknown values fall back to the default instead of reaching the API', () => {
    const filters = parseFilters({ cuisine: 'martian', max_time: 'soon', missing: '-1', sort: 'sideways', cookable: 'yes' })
    assert.deepStrictEqual(filters, DEFAULT_FILTERS)
})

test('the active count treats a time bucket as one filter and counts a non-default sort', () => {
    assert.strictEqual(activeFilterCount(DEFAULT_FILTERS), 0)
    assert.strictEqual(activeFilterCount(parseFilters({ cuisine: 'thai', max_time: '30', missing: '0', sort: 'match' })), 3)
    assert.strictEqual(activeFilterCount(parseFilters({ cuisine: 'thai', max_time: '30', missing: '0', sort: 'name' })), 4)
})

test('time buckets map to raw minutes and survive the URL', () => {
    const under = applyTimeBucket(DEFAULT_FILTERS, 'under30')
    assert.strictEqual(under.maxTime, 30)
    assert.strictEqual(under.minTime, undefined)
    assert.strictEqual(timeBucketOf(under), 'under30')

    const middle = applyTimeBucket(DEFAULT_FILTERS, '30to60')
    assert.deepStrictEqual(toQuery(middle), { max_time: '60', min_time: '31' })
    assert.strictEqual(timeBucketOf(parseFilters(toQuery(middle))), '30to60')

    const over = applyTimeBucket(DEFAULT_FILTERS, 'over60')
    assert.deepStrictEqual(toQuery(over), { min_time: '61' })
    assert.strictEqual(timeBucketOf(parseFilters(toQuery(over))), 'over60')
})

test('the client keeps only rows inside the lower edge the API cannot express', () => {
    const rows = [
        { name: 'quick', cook_time_minutes: 20 },
        { name: 'middle', cook_time_minutes: 45 },
        { name: 'long', cook_time_minutes: 120 },
        { name: 'unknown', cook_time_minutes: null }
    ]
    assert.deepStrictEqual(refineRows(rows, DEFAULT_FILTERS).map(row => row.name), ['quick', 'middle', 'long', 'unknown'])
    assert.deepStrictEqual(refineRows(rows, parseFilters({ min_time: '31' })).map(row => row.name), ['middle', 'long'])
    assert.deepStrictEqual(refineRows(rows, parseFilters({ min_time: '61' })).map(row => row.name), ['long'])
})
