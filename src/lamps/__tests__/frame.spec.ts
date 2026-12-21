import { describe, expect, it } from 'vitest'
import { getFrameLength, getHighestLampChannel } from '../frame.js'
import { parseLamps } from '../model.js'

const lamps = parseLamps({
	lamp_number: 2,
	lamp_0_channel_count: 2,
	lamp_0_channel_0_dmx: 211,
	lamp_0_channel_1_dmx: 212,
	lamp_1_channel_count: 3,
	lamp_1_channel_0_dmx: 221,
	lamp_1_channel_1_dmx: 222,
	lamp_1_channel_2_dmx: 9999, // invalid, ignored
	lamp_2_channel_count: 1, // beyond lamp_number, ignored
	lamp_2_channel_0_dmx: 400,
})

describe('getHighestLampChannel', () => {
	it('finds the highest valid channel of the configured lamps', () => {
		expect(getHighestLampChannel(lamps)).toBe(222)
	})

	it('returns 0 without lamps', () => {
		expect(getHighestLampChannel([])).toBe(0)
	})
})

describe('getFrameLength', () => {
	it('sends the full universe by default', () => {
		expect(getFrameLength(undefined, lamps)).toBe(512)
		expect(getFrameLength('full', lamps)).toBe(512)
	})

	it('stops after the highest lamp channel', () => {
		expect(getFrameLength('lamps', lamps)).toBe(222)
	})

	it('falls back to the full universe without lamp channels', () => {
		expect(getFrameLength('lamps', [])).toBe(512)
	})
})
