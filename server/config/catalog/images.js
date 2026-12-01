//Helpers for catalog photo credits. No network and no file writes, so the
//licence rules can be tested without Wikimedia.

const VIETNAMESE_LETTERS = { 'đ': 'd', 'Đ': 'D' }

const slugify = function(text)
{
    return String(text || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, letter => VIETNAMESE_LETTERS[letter])
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
}

//A licence is usable when a commercial project may redistribute the photo:
//CC0, public domain, CC BY and CC BY-SA. NC and ND fail that test.
const isAllowedLicence = function(licence)
{
    const text = String(licence || '').trim().toLowerCase()
    if (!text) {
        return false
    }
    if (/nc|nd|deriv|fair use|non-free|all rights|unknown/.test(text)) {
        return false
    }
    return /^(cc0|public domain|pd|by(-sa)?( \d+(\.\d+)?)?( [a-z]{2})?|cc by(-sa)?( \d+(\.\d+)?)?( [a-z]{2})?|cc0 \d+(\.\d+)?)$/.test(text)
}

//Commons reports "by-sa 2.0", Openverse "by-sa 2.0"; one form in the catalog.
const normaliseLicence = function(value)
{
    const text = String(value || '').trim()
    if (/^cc0( \d+(\.\d+)?)?$/i.test(text)) {
        return 'CC0'
    }
    if (/^(by|by-sa|by-nc|by-nc-sa|by-nc-nd)( \d+(\.\d+)?)$/i.test(text)) {
        return `CC ${text.toUpperCase()}`
    }
    return text
}

const REQUIRED_CREDIT_FIELDS = ['file', 'source', 'artist', 'article']

const creditRow = function({ slug, term, file, source, licence, artist, article } = {})
{
    const row = { slug, term, file, source, license: normaliseLicence(licence), artist, article }
    for (const field of REQUIRED_CREDIT_FIELDS) {
        if (!String(row[field] || '').trim()) {
            throw new Error(`image credit needs ${field}`)
        }
    }
    return row
}

module.exports = { slugify, isAllowedLicence, normaliseLicence, creditRow }
