import { describe, expect, it } from 'vitest'
import { LampUnitState, dmxToUnit, parseChannelUnit, unitToDmx } from '../units.js'

describe('parseChannelUnit', () => {
	it('defaults to DMX', () => {
		expect(parseChannelUnit({}, 'lamp_0_channel_0')).toEqual({ id: 'dmx', min: 0, max: 255, suffix: '' })
		expect(parseChannelUnit({ lamp_0_channel_0_unit: 'nonsense' }, 'lamp_0_channel_0').id).toBe('dmx')
	})

	it('reads preset ranges and custom ranges', () => {
		expect(parseChannelUnit({ x_unit: 'cct_2800_10000' }, 'x')).toEqual({
			id: 'cct_2800_10000',
			min: 2800,
			max: 10000,
			suffix: ' K',
		})
		expect(parseChannelUnit({ x_unit: 'custom', x_min: 10, x_max: 2, x_suffix: 'm' }, 'x')).toEqual({
			id: 'custom',
			min: 10,
			max: 2,
			suffix: ' m',
		})
		expect(parseChannelUnit({ x_unit: 'custom', x_min: 5, x_max: 5 }, 'x').id).toBe('dmx')
	})
})

describe('conversions', () => {
	const cct = parseChannelUnit({ x_unit: 'cct_2700_6500' }, 'x')
	const reversed = parseChannelUnit({ x_unit: 'custom', x_min: 60, x_max: 15 }, 'x')

	it('maps the range linearly onto 0-255 and back', () => {
		expect(unitToDmx(cct, 2700)).toBe(0)
		expect(unitToDmx(cct, 6500)).toBe(255)
		expect(unitToDmx(cct, 4600)).toBe(127.5)
		expect(dmxToUnit(cct, 127.5)).toBe(4600)
	})

	it('clamps to the range, also for reversed ranges', () => {
		expect(unitToDmx(cct, 10000)).toBe(255)
		expect(unitToDmx(reversed, 60) + 0).toBe(0)
		expect(unitToDmx(reversed, 0)).toBe(255)
	})
})

describe('LampUnitState', () => {
	const percent = parseChannelUnit({ x_unit: 'percent' }, 'x')

	it('keeps the exact value until the channel is changed elsewhere', () => {
		const state = new LampUnitState()
		const data = new Array<number>(512).fill(0)

		data[0] = state.set(percent, 0, 33, data)
		expect(state.get(percent, 0, data)).toBe(33)

		data[0] = 255
		expect(state.get(percent, 0, data)).toBe(100)
	})

	it('keeps the value while the fade has not started yet', () => {
		const state = new LampUnitState()
		const data = new Array<number>(512).fill(0)
		state.set(percent, 0, 1, data)
		expect(state.get(percent, 0, data)).toBe(1)
	})
})
