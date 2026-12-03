const fs = require('fs')
const path = require('path')
const { validateCatalog } = require('./validate')

//Catalog lives at the repo root; resolve from this file so the cwd never matters.
const catalogDir = path.join(__dirname, '..', '..', '..', 'catalog')

const readJson = function(name)
{
    return JSON.parse(fs.readFileSync(path.join(catalogDir, name), 'utf8'))
}

//Load the canonical catalog. Dishes get their servings and grams merged in from dish-amounts.json.
const loadCatalog = function()
{
    const ingredients = readJson('ingredients.json')
    const dishes = readJson('dishes.json')
    const dishAmounts = readJson('dish-amounts.json')
    const images = readJson('images.json')
    const nutrition = readJson('nutrition.json')

    const amounts = {}
    for (const [dishName, entry] of Object.entries(dishAmounts)) {
        amounts[dishName] = entry.amounts
    }

    const dishDocs = dishes.map(function(dish)
    {
        const entry = dishAmounts[dish.name] || {}
        return Object.assign({}, dish, {
            servings: entry.servings || null,
            amounts: entry.amounts || {}
        })
    })

    return {
        ingredients,
        dishes: dishDocs,
        amounts,
        images,
        nutrition: nutrition.ingredients
    }
}

//Images are read once per process: credit lookups run on every detail request.
let imagesCache = null
const loadImages = function()
{
    if (!imagesCache) {
        imagesCache = readJson('images.json')
    }
    return imagesCache
}

//Seed paths and stored uploads differ only by a leading slash or ./; anything else is a
//different file (a gallery copy is not the catalog photo) and gets no credit.
const normaliseImagePath = function(value)
{
    return String(value == null ? '' : value).trim().replace(/^(\.\/|\/)+/, '')
}

//Credit for one catalog photo. Keyed by name alone would credit a user's upload that reuses
//a catalog name, so the stored path must match the catalog file too.
const imageCredit = function(kind, name, imagePath)
{
    const group = kind === 'ingredient' ? 'ingredients' : 'dishes'
    const entry = loadImages()[group][name]
    if (!entry || normaliseImagePath(entry.file) !== normaliseImagePath(imagePath)) {
        return null
    }
    return {
        artist: entry.artist,
        license: entry.license,
        source: entry.source
    }
}

//Cuisine and cook time are read once per process: every board row asks for them.
let dishMetaCache = null
const loadDishMeta = function()
{
    if (!dishMetaCache) {
        dishMetaCache = new Map(readJson('dishes.json').map(dish => [dish.name, {
            cuisine: dish.cuisine,
            cook_time_minutes: dish.cook_time_minutes
        }]))
    }
    return dishMetaCache
}

//Metadata for one catalog dish; null when the name is not in the catalog.
const dishMeta = function(name)
{
    return loadDishMeta().get(name) || null
}

//Catalog names matching the board filters; null when neither filter narrows the set.
const dishNamesMatching = function(cuisine, maxTime, minTime = null)
{
    if (!cuisine && maxTime === null && minTime === null) {
        return null
    }
    const names = []
    for (const [name, meta] of loadDishMeta()) {
        if (cuisine && meta.cuisine !== cuisine) {
            continue
        }
        if (maxTime !== null && !(meta.cook_time_minutes <= maxTime)) {
            continue
        }
        if (minTime !== null && !(meta.cook_time_minutes >= minTime)) {
            continue
        }
        names.push(name)
    }
    return names
}

module.exports = { loadCatalog, validateCatalog, imageCredit, dishMeta, dishNamesMatching }
