import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { coordinates, locate, nearestCountry, vector, type Point, type World } from '../../src/globe'

const file = JSON.parse(readFileSync('public/data/globe.json', 'utf8')) as { lights: number[]; countries: Record<string, Point>; cities: Record<string, Point> }
const world: World = { lights: new Float32Array(), levels: new Uint8Array(), countries: file.countries, cities: file.cities }

describe('globe', () => {
  it('has only real places', () => {
    expect(file.lights.length % 3).toBe(0)
    for (const [latitude, longitude] of [...Object.values(file.countries), ...Object.values(file.cities)]) {
      expect(Math.abs(latitude)).toBeLessThanOrEqual(90)
      expect(Math.abs(longitude)).toBeLessThanOrEqual(180)
    }
  })
  it('finds the city of a station, then its country', () => {
    expect(locate({ country: 'ES', city: 'Marbella' }, world)![0]).toBeCloseTo(36.5, 0)
    expect(locate({ country: 'RO', city: 'unknown' }, world)).toEqual(file.countries.RO)
    expect(locate({ country: 'UN', city: '' }, world)).toBeUndefined()
  })
  it('finds the country that was touched, also after several turns', () => {
    expect(nearestCountry([40, -4], world)).toBe('ES')
    expect(nearestCountry([40, 356 + 360], world)).toBe('ES')
  })
  it('puts the north at the top and Greenwich in front', () => {
    expect(vector([90, 0])[1]).toBeCloseTo(1)
    expect(vector([0, 0])[2]).toBeCloseTo(1)
  })
  it('writes the coordinates in each language', () => {
    expect(coordinates([36.515, -4.886], 'es', 'NSEO')).toMatch(/36,5\d° N\s+4,89° O/)
    expect(coordinates([36.515, -4.886], 'en', 'NSEW')).toMatch(/4.89° W/)
  })
})
