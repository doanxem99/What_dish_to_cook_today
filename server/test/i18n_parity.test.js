const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')

const readCatalogue = function(locale)
{
    const file = path.join(__dirname, '..', 'public', 'i18n', `${locale}.json`)
    return JSON.parse(fs.readFileSync(file, 'utf8'))
}

const placeholders = function(value)
{
    return [...value.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort()
}

const en = readCatalogue('en')
const vi = readCatalogue('vi')

test('every English key exists in Vietnamese and neither is empty', () => {
    for (const [key, value] of Object.entries(en)) {
        assert.ok(Object.prototype.hasOwnProperty.call(vi, key), `vi.json is missing "${key}"`)
        assert.ok(String(value).trim().length > 0, `en.json "${key}" is empty`)
        assert.ok(String(vi[key]).trim().length > 0, `vi.json "${key}" is empty`)
    }
    for (const key of Object.keys(vi)) {
        assert.ok(Object.prototype.hasOwnProperty.call(en, key), `en.json is missing "${key}"`)
    }
})

test('both catalogues use the same placeholders for every key', () => {
    for (const [key, value] of Object.entries(en)) {
        assert.deepStrictEqual(placeholders(String(vi[key])), placeholders(String(value)), `"${key}" placeholders differ`)
    }
})
