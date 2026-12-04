import { describe, expect, it } from 'vitest'
import serverInfo from './server_info.js'

const thumb = (path, width) => `${serverInfo.serverUrl}api/image/thumb?path=${encodeURIComponent(path)}&w=${width}`

describe('thumbnail helper', () => {
  it('builds a thumbnail URL from the stored path and width', () => {
    expect(serverInfo.getThumb('public/pictures/dishes/pho bo.jpg', 320)).toBe(thumb('public/pictures/dishes/pho bo.jpg', 320))
  })

  it('encodes spaces and Vietnamese characters literally', () => {
    expect(serverInfo.getThumb('public/pictures/dishes/phở bò.jpg', 320))
      .toBe(`${serverInfo.serverUrl}api/image/thumb?path=public%2Fpictures%2Fdishes%2Fph%E1%BB%9F%20b%C3%B2.jpg&w=320`)
  })

  it('normalises backslashes before encoding', () => {
    expect(serverInfo.getThumb('public\\pictures\\dishes\\pho-bo.jpg', 160)).toBe(thumb('public/pictures/dishes/pho-bo.jpg', 160))
  })

  it('falls back to 160 for a width outside the allowlist', () => {
    expect(serverInfo.getThumb('public/pictures/dishes/pho-bo.jpg', 500)).toBe(thumb('public/pictures/dishes/pho-bo.jpg', 160))
    expect(serverInfo.getThumb('public/pictures/dishes/pho-bo.jpg')).toBe(thumb('public/pictures/dishes/pho-bo.jpg', 160))
  })

  it('returns the shipped placeholder when the path is empty', () => {
    expect(serverInfo.getThumb('', 320)).toBe(serverInfo.getImage('', 'dish'))
  })

  it('pairs the base width with the next allowed width for srcset', () => {
    const path = 'public/pictures/dishes/pho-bo.jpg'
    expect(serverInfo.getThumbSrcSet(path, 160)).toBe(`${thumb(path, 160)} 160w, ${thumb(path, 320)} 320w`)
    expect(serverInfo.getThumbSrcSet(path, 320)).toBe(`${thumb(path, 320)} 320w, ${thumb(path, 640)} 640w`)
    expect(serverInfo.getThumbSrcSet(path, 480)).toBe(`${thumb(path, 480)} 480w, ${thumb(path, 960)} 960w`)
    expect(serverInfo.getThumbSrcSet(path, 640)).toBe(`${thumb(path, 640)} 640w, ${thumb(path, 960)} 960w`)
  })

  it('never invents a width above 960', () => {
    const path = 'public/pictures/dishes/pho-bo.jpg'
    expect(serverInfo.getThumbSrcSet(path, 960)).toBe(`${thumb(path, 960)} 960w, ${thumb(path, 960)} 960w`)
  })
})
