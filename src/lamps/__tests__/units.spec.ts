import { describe, expect, it } from 'vitest'
import {
	DMX_UNIT,
	LampUnitState,
	dmxToUnit,
	parseChannelUnit,
	parseRange,
	unitToDmx,
	validateLampRanges,
} from '../units.js'

describe('parseRange', () => {
	it('treats an empty range as DMX', () => {
		expect(parseRange('')).toEqual({ min: 0, max: 255, suffix: '' })
		expect(parseRange(undefined)).toEqual(DMX_UNIT)
		expect(parseChannelUnit({}, 'lamp_0_channel_0')).toEqual(DMX_UNIT)
	})

	it('reads min, max and unit', () => {
		expect(parseRange('2700-6500 K')).toEqual({ min: 2700, max: 6500, suffix: ' K' })
		expect(parseRange(' 0 - 100% ')).toEqual({ min: 0, max: 100, suffix: '%' })
		expect(parseRange('15-60°')).toEqual({ min: 15, max: 60, suffix: '°' })
		expect(parseRange('6500-2700 K')).toEqual({ min: 6500, max: 2700, suffix: ' K' })
		expect(parseRange('-10..10 m')).toEqual({ min: -10, max: 10, suffix: ' m' })
		expect(parseRange('0,5-2,5')).toEqual({ min: 0.5, max: 2.5, suffix: '' })
	})

	it('rejects text that is not a range', () => {
		expect(parseRange('K')).toBeNull()
		expect(parseRange('2700')).toBeNull()
		expect(parseRange('5-5 K')).toBeNull()
		expect(parseChannelUnit({ x_range: 'nonsense' }, 'x')).toEqual(DMX_UNIT)
	})

	it('warns about invalid ranges of configured channels', () => {
		const lamps = [{ name: 'Key', channels: [{ id: 'x', name: 'CCT' }] }]
		expect(validateLampRanges({ x_range: '2700 K' }, lamps)).toEqual([
			'Key / CCT: range "2700 K" is not valid (eg 2700-6500 K), using DMX 0-255',
		])
		expect(validateLampRanges({ x_range: '2700-6500 K' }, lamps)).toEqual([])
	})
})

describe('conversions', () => {
	const cct = parseChannelUnit({ x_range: '2700-6500 K' }, 'x')
	const reversed = parseChannelUnit({ x_range: '60-15°' }, 'x')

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
	const percent = parseChannelUnit({ x_range: '0-100%' }, 'x')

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

	it('drops the value when anything else is sent to the channel', () => {
		const state = new LampUnitState()
		const data = new Array<number>(512).fill(0)
		const target = state.set(percent, 0, 50, data)
		state.onRun(0, target)
		data[0] = target
		expect(state.get(percent, 0, data)).toBe(50)

		// Back to the value before (eg all off): no longer counts as "fade not started yet"
		state.onRun(0, 0)
		data[0] = 0
		expect(state.get(percent, 0, data)).toBe(0)
	})
})
