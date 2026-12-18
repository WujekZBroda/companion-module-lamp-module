import { describe, expect, it } from 'vitest'
import { applyLampDefaults } from '../defaults.js'
import { parseLamps } from '../model.js'

describe('applyLampDefaults', () => {
	it('writes channel defaults to their DMX addresses and leaves other channels alone', () => {
		const data = new Array<number>(512).fill(7)
		const lamps = parseLamps({
			lamp_number: 1,
			lamp_0_channel_count: 3,
			lamp_0_channel_0_dmx: 1,
			lamp_0_channel_0_default: 100,
			lamp_0_channel_1_dmx: 512,
			lamp_0_channel_1_default: 200,
			lamp_0_channel_2_dmx: 0, // invalid, skipped
			lamp_0_channel_2_default: 50,
		})

		applyLampDefaults(data, lamps)

		expect(data[0]).toBe(100)
		expect(data[511]).toBe(200)
		expect(data[1]).toBe(7)
		expect(data.filter((v) => v === 50)).toHaveLength(0)
	})
})
