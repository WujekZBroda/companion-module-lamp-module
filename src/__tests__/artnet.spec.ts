import { describe, expect, it } from 'vitest'
import { toDmxValue } from '../artnet.js'

describe('toDmxValue', () => {
	it('rounds and clamps to 0-255', () => {
		expect(toDmxValue(127.6)).toBe(128)
		expect(toDmxValue(300)).toBe(255)
		expect(toDmxValue(-5)).toBe(0)
	})

	it('treats invalid input as 0', () => {
		expect(toDmxValue('abc')).toBe(0)
		expect(toDmxValue(undefined)).toBe(0)
	})
})
