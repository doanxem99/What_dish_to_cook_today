//One dim caption under a catalog photo; user uploads pass null and render nothing.
export function creditLine(t, credit) {
    if (!credit) {
        return ''
    }
    return t('dish.photoCredit', { author: credit.artist, license: credit.license })
}
