import { expect, test } from 'vitest'
import { creditLine } from './photo_credit'
const t = (key, params) => key === 'dish.photoCredit' ? `Photo: ${params.author} · ${params.license}` : key
test('creditLine joins author and licence, and stays empty without a credit', () => {
    expect(creditLine(t, { artist: 'Khanh', license: 'CC BY 4.0', source: 'https://x' })).toBe('Photo: Khanh · CC BY 4.0')
    expect(creditLine(t, null)).toBe('')
})
