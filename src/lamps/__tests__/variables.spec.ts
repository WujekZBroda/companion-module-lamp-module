import { describe, expect, it } from 'vitest'
import { parseLamps } from '../model.js'
import { LampUnitState, parseChannelUnit } from '../units.js'
import { getLampVariableDefinitions, getLampVariableValues, roundUnitValue, VariableCache } from '../variables.js'

const config = {
	lamp_number: 1,
	lamp_0_name: 'Key',
	lamp_0_channel_count: 3,
	lamp_0_channel_0_name: 'CCT',
	lamp_0_channel_0_dmx: 10,
	lamp_0_channel_0_unit: 'cct_2700_6500',
	lamp_0_channel_1_name: 'Dimmer',
	lamp_0_channel_1_dmx: 11,
	lamp_0_channel_1_unit: 'percent',
	lamp_0_channel_2_dmx: 0, // invalid
}
const lamps = parseLamps(config)

describe('lamp variables', () => {
	it('defines DMX, unit and display variables per channel, and dmx_A per address', () => {
		const definitions = getLampVariableDefinitions(lamps)
		expect(definitions.lamp_0_channel_0).toEqual({ name: 'DMX value: Key / CCT' })
		expect(Object.keys(definitions)).toEqual([
			'lamp_0_channel_0',
			'lamp_0_channel_0_value',
			'lamp_0_channel_0_display',
			'dmx_10',
			'lamp_0_channel_1',
			'lamp_0_channel_1_value',
			'lamp_0_channel_1_display',
			'dmx_11',
			'lamp_0_channel_2',
			'lamp_0_channel_2_value',
			'lamp_0_channel_2_display',
		])
	})

	it('reports values in DMX and in the channel unit', () => {
		const data = new Array<number>(512).fill(0)
		data[9] = 255
		data[10] = 127.4
		const values = getLampVariableValues(lamps, data, new LampUnitState())
		expect(values).toMatchObject({
			lamp_0_channel_0: 255,
			lamp_0_channel_0_value: 6500,
			lamp_0_channel_0_display: '6500 K',
			dmx_10: 255,
			lamp_0_channel_1: 127,
			lamp_0_channel_1_value: 50,
			lamp_0_channel_1_display: '50%',
			lamp_0_channel_2: 0,
		})
		expect(values.lamp_0_channel_2_value).toBeUndefined()
	})

	it('uses the exact value set in the unit', () => {
		const data = new Array<number>(512).fill(0)
		const units = new LampUnitState()
		const dimmer = lamps[0].channels[1]
		data[10] = units.set(dimmer.unit, 10, 33, data)
		expect(getLampVariableValues(lamps, data, units).lamp_0_channel_1_display).toBe('33%')
	})

	it('rounds narrow ranges to one decimal', () => {
		const angle = parseChannelUnit({ x_unit: 'angle_15_60' }, 'x')
		expect(roundUnitValue(angle, 37.4567)).toBe(37.5)
	})
})

describe('VariableCache', () => {
	it('returns only changed values', () => {
		const cache = new VariableCache()
		expect(cache.changed({ a: 1, b: 'x' })).toEqual({ a: 1, b: 'x' })
		expect(cache.changed({ a: 1, b: 'x' })).toBeNull()
		expect(cache.changed({ a: 2, b: 'x' })).toEqual({ a: 2 })
		cache.clear()
		expect(cache.changed({ a: 2 })).toEqual({ a: 2 })
	})
})
