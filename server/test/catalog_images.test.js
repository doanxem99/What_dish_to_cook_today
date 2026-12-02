const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { slugify, isAllowedLicence, normaliseLicence, creditRow } = require('../config/catalog/images')
const { loadCatalog, imageCredit } = require('../config/catalog')

test('slugify folds Vietnamese diacritics', () => {
    assert.strictEqual(slugify('Bún bò Huế'), 'bun-bo-hue')
    assert.strictEqual(slugify('Đậu hũ sốt cà'), 'dau-hu-sot-ca')
    assert.strictEqual(slugify('Gỏi ngó sen'), 'goi-ngo-sen')
})

test('licence allowlist rejects non-commercial and no-derivative', () => {
    assert.strictEqual(isAllowedLicence('CC BY-SA 4.0'), true)
    assert.strictEqual(isAllowedLicence('CC BY-SA 4.0 de'), true)
    assert.strictEqual(isAllowedLicence('CC BY 2.0 kr'), true)
    assert.strictEqual(isAllowedLicence('CC0 1.0'), true)
    assert.strictEqual(isAllowedLicence('Public domain'), true)
    assert.strictEqual(isAllowedLicence('by 2.0'), true)
    assert.strictEqual(isAllowedLicence('by-sa 2.0'), true)
    assert.strictEqual(isAllowedLicence('by-nc 2.0'), false)
    assert.strictEqual(isAllowedLicence('by-nc-nd 2.0'), false)
    assert.strictEqual(isAllowedLicence('by-nc-sa 2.0'), false)
    assert.strictEqual(isAllowedLicence('CC BY 2.0 NoDerivs'), false)
    assert.strictEqual(isAllowedLicence('CC BY 2.0 no derivatives'), false)
    assert.strictEqual(isAllowedLicence('Fair use'), false)
    assert.strictEqual(isAllowedLicence('GFDL'), false)
    assert.strictEqual(isAllowedLicence('unknown'), false)
    assert.strictEqual(isAllowedLicence(''), false)
})

test('normaliseLicence produces one readable form', () => {
    assert.strictEqual(normaliseLicence('by-sa 2.0'), 'CC BY-SA 2.0')
    assert.strictEqual(normaliseLicence('by 2.0'), 'CC BY 2.0')
    assert.strictEqual(normaliseLicence('cc0 1.0'), 'CC0')
    assert.strictEqual(normaliseLicence('CC BY-SA 4.0'), 'CC BY-SA 4.0')
    assert.strictEqual(normaliseLicence('Public domain'), 'Public domain')
})

test('creditRow refuses a missing source or artist', () => {
    const input = {
        slug: 'bun-bo-hue',
        term: 'bún bò huế',
        file: 'public/pictures/dishes/bun-bo-hue.jpg',
        source: 'https://commons.wikimedia.org/wiki/File:Bun_bo_hue.jpg',
        licence: 'CC BY-SA 4.0',
        artist: 'A Cook',
        article: 'https://vi.wikipedia.org/wiki/Bún_bò_Huế'
    }
    const row = creditRow(input)
    assert.strictEqual(row.license, 'CC BY-SA 4.0')
    assert.strictEqual(row.slug, 'bun-bo-hue')
    assert.strictEqual(row.article, input.article)
    assert.throws(() => creditRow({ ...input, source: '' }), /source/)
    assert.throws(() => creditRow({ ...input, artist: '  ' }), /artist/)
    assert.throws(() => creditRow({ ...input, file: '' }), /file/)
    assert.throws(() => creditRow({ ...input, article: '' }), /article/)
})

test('imageCredit returns the credit for a known photo and null otherwise', () => {
    const credit = imageCredit('dish', 'Hue beef noodle soup', 'public/pictures/dishes/bun-bo-hue.jpg')
    assert.strictEqual(credit.license, 'CC BY 3.0')
    assert.strictEqual(credit.artist, 'Kham Tran - www.khamtran.com')
    assert.match(credit.source, /^https:\/\/commons\.wikimedia\.org\//)
    assert.strictEqual(imageCredit('dish', 'Hue beef noodle soup', 'public/gallery/dishes/1/1/0.png'), null)
    assert.strictEqual(imageCredit('dish', 'A user dish with no photo', 'public/gallery/dishes/1/1/0.png'), null)
    assert.strictEqual(imageCredit('ingredient', 'Dashi stock', 'public/gallery/ingredients/1/1/0.png'), null)
})

test('a leading slash on the stored path still matches the catalog photo', () => {
    const credit = imageCredit('dish', 'Hue beef noodle soup', '/public/pictures/dishes/bun-bo-hue.jpg')
    assert.strictEqual(credit.license, 'CC BY 3.0')
    assert.strictEqual(credit.artist, 'Kham Tran - www.khamtran.com')
    assert.strictEqual(imageCredit('dish', 'Hue beef noodle soup', '/public/gallery/dishes/1/1/0.png'), null)
})

test('every script-written credit is hosted on Commons', () => {
    // Credits written before the script stored `article` are legacy and exempt:
    // their `source` may point at the wiki that supplied the lead image.
    const catalog = loadCatalog()
    for (const [kind, credits] of [
        ['dish', catalog.images.dishes],
        ['ingredient', catalog.images.ingredients]
    ]) {
        for (const [name, credit] of Object.entries(credits)) {
            if (!credit.article) {
                continue
            }
            assert.strictEqual(
                new URL(credit.source).hostname,
                'commons.wikimedia.org',
                `${kind} credit "${name}" source ${credit.source} is not on Commons`
            )
        }
    }
})

test('an unknown --kind exits before fetching anything', () => {
    const result = spawnSync(process.execPath, ['scripts/fetch-catalog-images.mjs', '--kind=dish'], {
        cwd: path.join(__dirname, '..'),
        encoding: 'utf8'
    })
    assert.strictEqual(result.status, 1)
    assert.match(result.stderr, /Unknown --kind "dish"; use dishes or ingredients/)
})

test('every stored image has an allowed licence and a matching credit row', () => {
    const serverRoot = path.join(__dirname, '..', '..', 'server')
    const catalog = loadCatalog()
    for (const [kind, rows, credits] of [
        ['dish', catalog.dishes, catalog.images.dishes],
        ['ingredient', catalog.ingredients, catalog.images.ingredients]
    ]) {
        const names = new Set(rows.map(row => row.name))
        for (const [name, credit] of Object.entries(credits)) {
            assert.ok(names.has(name), `${kind} credit "${name}" has no catalog row`)
            assert.ok(fs.existsSync(path.join(serverRoot, credit.file)), `${kind} credit "${name}" file is missing`)
            assert.strictEqual(isAllowedLicence(credit.license), true, `${kind} credit "${name}" uses ${credit.license}`)
            assert.match(credit.source, /^https:\/\//)
            assert.ok(credit.artist && credit.artist !== 'unknown', `${kind} credit "${name}" has no author`)
        }
        for (const row of rows.filter(item => item.image)) {
            const credit = credits[row.name]
            assert.ok(credit, `${kind} "${row.name}" has a photo but no credit row`)
            assert.strictEqual(credit.file, row.image, `${kind} "${row.name}" credit points at another file`)
            assert.ok(fs.existsSync(path.join(serverRoot, credit.file)), `${kind} "${row.name}" file is missing`)
        }
    }
})
