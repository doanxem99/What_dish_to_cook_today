//Fetch a correctly licensed photo for each catalog dish and ingredient.
//A Wikipedia lead image is the first choice; the file must exist on Wikimedia
//Commons, so fair-use uploads on a local wiki are rejected. Writes the photo,
//catalog/images.json, the row's image field, and docs/IMAGE_CREDITS.md.
//
//Usage:
//  node scripts/fetch-catalog-images.mjs [--kind=dishes|ingredients] [--only="Name"]
//                                       [--force] [--dry-run]
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { slugify, isAllowedLicence, creditRow } = require('../config/catalog/images.js')

const here = path.dirname(fileURLToPath(import.meta.url))
const serverRoot = path.join(here, '..')
const repoRoot = path.join(here, '../..')
const catalogDir = path.join(repoRoot, 'catalog')
const creditsPath = path.join(catalogDir, 'images.json')
const creditsDocPath = path.join(repoRoot, 'docs/IMAGE_CREDITS.md')
const HEADERS = { 'User-Agent': 'WhatDishToCookToday/1.0 (catalog images)' }
const DELAY_MS = 1200
const MIME_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

//Dishes whose catalog name is not the name their photo is filed under. Each
//term is searched in order on Vietnamese Wikipedia, English Wikipedia, then
//Commons. Keep this list short: it exists for the entries the automatic name
//search cannot resolve, and each line was checked by looking at the result.
const QUERY_OVERRIDES = {
    'Mung bean sticky rice': ['Xôi xéo'],
    'Hoi An chicken rice': ['Cơm gà Hội An'],
    'Ginger braised chicken': ['Gà kho gừng'],
    'Bottle gourd shrimp soup': ['Canh bầu nấu tôm', 'canh bầu'],
    'Pumpkin and pork soup': ['Canh bí đỏ'],
    'Cabbage and pork soup': ['Canh cải'],
    'Steamed fish with ginger': ['Cá hấp gừng', 'steamed fish with ginger'],
    'Caramelised shrimp': ['Tôm ram', 'tôm rim'],
    'Squid with lemongrass chilli': ['Mực xào sa tế', 'mực xào'],
    'Chicken glass noodle soup': ['Miến gà'],
    'Tomato egg stir-fry': ['Cà chua xào trứng', 'tomato and egg stir-fry'],
    'Pork and ginger congee': ['Cháo thịt heo', 'cháo thịt bằm'],
    'Eggplant in garlic sauce': ['Cà tím sốt tỏi', 'eggplant in garlic sauce'],
    'Gyudon': ['Gyudon'],
    'Soba salad': ['Soba salad'],
    'Tamagoyaki': ['Tamagoyaki'],
    'Sour shrimp soup': ['Canh chua tôm'],
    'Sweet and sour pork ribs': ['Sườn xào chua ngọt', 'sườn chua ngọt'],
    'Beef with garlic and onion': ['Bò xào cần tỏi', 'bò xào'],
    'Grilled eggplant with scallion oil': ['Cà tím nướng mỡ hành', 'cà tím nướng'],
    'Banana blossom salad': ['Nộm hoa chuối'],
    'Lotus root salad': ['Gỏi ngó sen'],
    'Scallion pancakes': ['Cong you bing', 'scallion pancake'],
    'Hot and sour soup': ['Hot and sour soup', 'Suan la tang'],
    'Udon noodle soup': ['Udon noodle soup', 'udon'],
    'Fish cake noodle soup': ['Bún chả cá'],
    'Beef': ['raw beef steak', 'beef meat'],
    'Pork': ['raw pork meat', 'pork meat'],
    'Chicken': ['raw chicken meat', 'chicken meat'],
    'Fish': ['fresh whole fish market', 'fish market'],
    'Duck': ['raw duck meat', 'duck meat'],
    'Egg': ['chicken eggs'],
    'Rice': ['white rice grains'],
    'Sugar': ['white sugar'],
    'Salt': ['sea salt'],
    'Cooking oil': ['cooking oil bottle'],
    'Thai eggplant': ['Thai eggplant'],
    'Green papaya': ['green papaya'],
    'Wheat noodles': ['dried noodles', 'wheat noodles'],
    'Dashi stock': ['dashi stock', 'dashi'],
    'Japanese short-grain rice': ['Japanese rice grains', 'white rice grains'],
    'Potato': ['potato tubers', 'potatoes']
}

const args = process.argv.slice(2)
const flag = name => args.find(arg => arg === `--${name}`)
const option = name => {
    const hit = args.find(arg => arg.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : null
}
const kindOption = option('kind')
if (kindOption !== null && kindOption !== 'dishes' && kindOption !== 'ingredients') {
    console.error(`Unknown --kind "${kindOption}"; use dishes or ingredients`)
    process.exit(1)
}
const kinds = kindOption ? [kindOption] : ['dishes', 'ingredients']
const only = option('only')
const fileTitle = option('file')
const docOnly = Boolean(flag('doc-only'))
const force = Boolean(flag('force'))
const dryRun = Boolean(flag('dry-run'))

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

//Wikimedia throttles bursts with 429. Wait, then retry; the Retry-After
//header wins over the backoff when the server sends one.
const getJson = async (url, attempt = 1) => {
    const response = await fetch(url, { headers: HEADERS })
    if (response.status === 429 || response.status >= 500) {
        if (attempt >= 5) {
            throw new Error(`${response.status} ${url}`)
        }
        const retryAfter = Number(response.headers.get('retry-after'))
        const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2500 * attempt
        console.log(`  throttled (${response.status}), waiting ${Math.round(wait / 1000)}s`)
        await sleep(wait)
        return getJson(url, attempt + 1)
    }
    if (!response.ok) {
        throw new Error(`${response.status} ${url}`)
    }
    return response.json()
}

const fold = text => slugify(text).replace(/-/g, ' ')

//The article or file must be about the requested term: the title contains it,
//or contains every significant word of it. A single shared word is not enough
//("Ginger braised chicken" against "Red braised pork belly").
const matchesTerm = (term, title) => {
    const foldedTerm = fold(term)
    const foldedTitle = fold(title)
    if (!foldedTerm || !foldedTitle) {
        return false
    }
    if (foldedTitle.includes(foldedTerm) || foldedTerm.includes(foldedTitle)) {
        return foldedTitle.split(' ').length > 1
    }
    const words = foldedTerm.split(' ').filter(word => word.length >= 3)
    const titleWords = new Set(foldedTitle.split(' '))
    return words.length > 0 && words.every(word => titleWords.has(word))
}

const metadata = meta => {
    const value = key => {
        const entry = meta && meta[key] && meta[key].value
        return typeof entry === 'string' ? entry : ''
    }
    return {
        licence: value('LicenseShortName'),
        artist: value('Artist').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
    }
}

const wikiLanguage = lang => lang === 'vi' ? 'vi.wikipedia.org' : 'en.wikipedia.org'

const wikiPageImage = async (lang, term) => {
    const params = new URLSearchParams({
        action: 'query', format: 'json', generator: 'search', gsrsearch: term,
        gsrnamespace: '0', gsrlimit: '1', prop: 'pageimages', piprop: 'name|thumbnail', pithumbsize: '900'
    })
    const data = await getJson(`https://${wikiLanguage(lang)}/w/api.php?${params}`)
    const pages = data.query && data.query.pages ? Object.values(data.query.pages) : []
    const page = pages[0]
    if (!page || !page.pageimage) {
        return null
    }
    if (!matchesTerm(term, page.title)) {
        return { rejected: `article "${page.title}" is not about ${term}` }
    }
    const article = `https://${wikiLanguage(lang)}/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`
    return { fileTitle: page.pageimage, article, thumbnail: page.thumbnail && page.thumbnail.source }
}

const commonsInfo = async fileTitle => {
    const params = new URLSearchParams({
        action: 'query', format: 'json', titles: `File:${fileTitle}`,
        prop: 'imageinfo', iiprop: 'url|extmetadata|mime', iiurlwidth: '900'
    })
    const data = await getJson(`https://commons.wikimedia.org/w/api.php?${params}`)
    const pages = data.query && data.query.pages ? Object.values(data.query.pages) : []
    const page = pages[0]
    if (!page || page.missing !== undefined || !page.imageinfo || !page.imageinfo[0]) {
        return null
    }
    return page.imageinfo[0]
}

const commonsSearch = async term => {
    const params = new URLSearchParams({
        action: 'query', format: 'json', generator: 'search', gsrsearch: `filetype:bitmap ${term}`,
        gsrnamespace: '6', gsrlimit: '1', prop: 'imageinfo', iiprop: 'url|extmetadata|mime', iiurlwidth: '900'
    })
    const data = await getJson(`https://commons.wikimedia.org/w/api.php?${params}`)
    const pages = data.query && data.query.pages ? Object.values(data.query.pages) : []
    const page = pages[0]
    if (!page || !page.imageinfo || !page.imageinfo[0]) {
        return null
    }
    if (!matchesTerm(term, page.title.replace(/^File:/, ''))) {
        return { rejected: `commons file "${page.title}" is not about ${term}` }
    }
    return { info: page.imageinfo[0] }
}

//Try the Vietnamese article, then the English one, then a Commons file search.
//An override list replaces the automatic terms for the hard entries.
const resolve = async (entry, kind) => {
    const terms = QUERY_OVERRIDES[entry.name] || (kind === 'dishes'
        ? [entry.name_vi, entry.name]
        : [entry.name, entry.name_vi])
    const attempts = []
    for (const term of terms) {
        if (kind === 'dishes') {
            attempts.push(['vi', term])
            attempts.push(['en', term])
        } else {
            attempts.push(['en', term])
            attempts.push(['vi', term])
        }
        attempts.push(['commons', term])
    }
    let lastRejected = 'no article'
    for (const [source, term] of attempts) {
        await sleep(DELAY_MS)
        if (source === 'commons') {
            const found = await commonsSearch(term)
            if (!found) continue
            if (found.rejected) {
                lastRejected = found.rejected
                continue
            }
            const info = found.info
            return { info, article: info.descriptionurl, term }
        }
        const found = await wikiPageImage(source, term)
        if (!found) continue
        if (found.rejected) {
            lastRejected = found.rejected
            continue
        }
        await sleep(DELAY_MS)
        const info = await commonsInfo(found.fileTitle)
        if (!info) {
            lastRejected = 'file is not on Commons'
            continue
        }
        return { info, article: found.article, term }
    }
    return { rejected: lastRejected }
}

const download = async (info, filePath, previousPath) => {
    const url = info.thumburl || info.url
    const response = await fetch(url, { headers: HEADERS })
    if (!response.ok) {
        throw new Error(`download ${response.status}`)
    }
    const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
    const extension = MIME_EXT[type]
    if (!extension) {
        throw new Error(`unsupported content type ${type}`)
    }
    const buffer = Buffer.from(await response.arrayBuffer())
    if (buffer.length < 10 * 1024) {
        throw new Error(`file too small (${buffer.length} bytes)`)
    }
    const target = filePath.replace(/\.(jpg|png|webp)$/, `.${extension}`)
    const temporary = `${target}.tmp`
    //Write beside the target, then rename: a failed download never truncates
    //the photo that is already in place.
    await fs.writeFile(temporary, buffer)
    await fs.rename(temporary, target)
    const stale = previousPath && previousPath !== target ? previousPath : null
    return { target, extension, bytes: buffer.length, stale }
}

const readJson = async name => JSON.parse(await fs.readFile(path.join(catalogDir, name), 'utf8'))
const writeJson = async (name, value) => {
    const target = path.join(catalogDir, name)
    const temporary = `${target}.tmp`
    await fs.writeFile(temporary, JSON.stringify(value, null, 2) + '\n')
    await fs.rename(temporary, target)
}

const writeCreditsDoc = async images => {
    const table = (title, rows) => {
        const lines = [`## ${title}`, '', '| Entry | File | Licence | Author | Source | Article |', '|---|---|---|---|---|---|']
        for (const name of Object.keys(rows).sort((a, b) => a.localeCompare(b))) {
            const row = rows[name]
            lines.push(`| ${name} | ${row.file} | ${row.license} | ${row.artist} | ${row.source} | ${row.article || ''} |`)
        }
        return lines.join('\n')
    }
    const text = [
        '# Image credits',
        '',
        'Generated by `server/scripts/fetch-catalog-images.mjs` from `catalog/images.json`. Do not edit by hand.',
        'Every photo is published under the licence shown; the source column links to its file page.',
        'Licences that forbid commercial reuse or modification (NC, ND) are not accepted.',
        '',
        table('Dish photos', images.dishes),
        '',
        table('Ingredient photos', images.ingredients),
        ''
    ].join('\n')
    await fs.writeFile(creditsDocPath, text)
}

const usedSlugs = images => {
    const taken = new Set()
    for (const rows of [images.dishes, images.ingredients]) {
        for (const row of Object.values(rows)) {
            if (row.slug) taken.add(row.slug)
        }
    }
    return taken
}

const catalog = {
    dishes: await readJson('dishes.json'),
    ingredients: await readJson('ingredients.json')
}
const images = await readJson('images.json')
if (docOnly) {
    await writeCreditsDoc(images)
    console.log('Rewrote docs/IMAGE_CREDITS.md')
    process.exit(0)
}
const taken = usedSlugs(images)
const stalePaths = []
let worked = 0
let missed = 0

for (const kind of kinds) {
    const rows = catalog[kind]
    const plural = kind
    const outDir = path.join(serverRoot, 'public', 'pictures', kind)
    await fs.mkdir(outDir, { recursive: true })
    for (const entry of rows) {
        if (only && entry.name !== only && entry.name_vi !== only) {
            continue
        }
        const existing = images[plural][entry.name]
        if (existing && existing.file && !force) {
            console.log(`SKIP ${entry.name} already credited`)
            continue
        }
        const slug = (existing && existing.slug) || slugify(kind === 'dishes' ? entry.name_vi : entry.name)
        if (!existing && taken.has(slug)) {
            console.log(`REJECT ${entry.name} slug ${slug} already used`)
            missed += 1
            continue
        }
        let found
        try {
            if (fileTitle) {
                const info = await commonsInfo(fileTitle.replace(/^File:/, ''))
                found = info
                    ? { info, article: `https://commons.wikimedia.org/wiki/${encodeURIComponent(fileTitle.replace(/ /g, '_'))}`, term: fileTitle }
                    : { rejected: `file "${fileTitle}" is not on Commons` }
            } else {
                found = await resolve(entry, kind)
            }
        } catch (error) {
            console.log(`REJECT ${entry.name} request failed: ${error.message}`)
            missed += 1
            continue
        }
        if (found.rejected) {
            console.log(`MISS ${entry.name} ${found.rejected}`)
            missed += 1
            continue
        }
        const info = found.info
        const { licence, artist } = metadata(info.extmetadata)
        if (!isAllowedLicence(licence)) {
            console.log(`REJECT ${entry.name} licence ${licence || 'unknown'}`)
            missed += 1
            continue
        }
        if (!artist || artist === 'unknown') {
            console.log(`REJECT ${entry.name} no author on the file page`)
            missed += 1
            continue
        }
        if (!MIME_EXT[(info.mime || '').toLowerCase()]) {
            console.log(`REJECT ${entry.name} mime ${info.mime || 'unknown'}`)
            missed += 1
            continue
        }
        if (dryRun) {
            console.log(`OK ${entry.name} ${licence} ${found.article} (dry run)`)
            worked += 1
            continue
        }
        const filePath = path.join(outDir, `${slug}.jpg`)
        const previousPath = existing && existing.file ? path.join(serverRoot, existing.file) : null
        let saved
        try {
            await sleep(DELAY_MS)
            saved = await download(info, filePath, previousPath)
        } catch (error) {
            console.log(`REJECT ${entry.name} ${error.message}`)
            missed += 1
            continue
        }
        const relative = path.relative(serverRoot, saved.target).split(path.sep).join('/')
        entry.image = relative
        images[plural][entry.name] = creditRow({
            slug, term: found.term, file: relative,
            source: info.descriptionurl, licence, artist, article: found.article
        })
        taken.add(slug)
        if (saved.stale) {
            stalePaths.push(saved.stale)
        }
        worked += 1
        console.log(`OK ${entry.name} ${licence} ${found.article} ${Math.round(saved.bytes / 1024)} KB`)
        await sleep(DELAY_MS)
    }
}

if (!dryRun) {
    await writeJson('dishes.json', catalog.dishes)
    await writeJson('ingredients.json', catalog.ingredients)
    await writeJson('images.json', images)
    //Delete replaced photos only after the JSON that stops pointing at them is
    //on disk: an interrupt leaves an orphan file, never a broken credit.
    for (const stale of stalePaths) {
        await fs.rm(stale, { force: true })
    }
    await writeCreditsDoc(images)
}
console.log(`Done: ${worked} fetched, ${missed} left on the placeholder`)
