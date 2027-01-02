import { expect, it } from 'vitest'
import { nextTime } from '../../src/clock'

it('sets the alarm for today or for tomorrow', () => {
  const now = new Date(2027, 0, 2, 8, 0).getTime()
  expect(new Date(nextTime('09:30', now)).getDate()).toBe(2)
  expect(new Date(nextTime('07:30', now)).getDate()).toBe(3)
})
