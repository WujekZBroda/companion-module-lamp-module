import { beforeEach, describe, expect, it } from 'vitest'
import type ModuleInstance from '../../main.js'
import { GetLampFeedbackDefinitions } from '../feedbacks.js'
import { LampUnitState } from '../units.js'

const config = {
	lamp_number: 1,
	lamp_0_name: 'Key',
	lamp_0_channel_count: 2,
	lamp_0_channel_0_dmx: 211,
	lamp_0_channel_0_unit: 'cct_2700_6500',
	lamp_0_channel_1_dmx: 212,
}

function makeSelf() {
	return { config, data: new Array<number>(512).fill(0), lampUnits: new LampUnitState() }
}

type FakeSelf = ReturnType<typeof makeSelf>

function runFeedback(self: FakeSelf, feedbackId: string, options: Record<string, unknown>): unknown {
	const feedbacks = GetLampFeedbackDefinitions(self as unknown as ModuleInstance) as unknown as Record<
		string,
		{ callback: (feedback: { options: Record<string, unknown> }, context: unknown) => unknown }
	>
	return feedbacks[feedbackId].callback({ options }, {})
}

const cct = { lamp: 'lamp_0', lamp_0_channel: 'lamp_0_channel_0' }

describe('lamp feedbacks', () => {
	let self: FakeSelf

	beforeEach(() => {
		self = makeSelf()
	})

	it('channel_state compares the value as sent', () => {
		self.data[4] = 99.6
		expect(runFeedback(self, 'channel_state', { channel: 5, value: 100 })).toBe(true)
		expect(runFeedback(self, 'channel_state', { channel: 5, value: 99 })).toBe(false)
		expect(runFeedback(self, 'channel_state', { channel: 600, value: 0 })).toBe(false)
	})

	it('lamp_channel_state works in DMX (default) and in the channel unit', () => {
		self.data[210] = 255
		expect(runFeedback(self, 'lamp_channel_state', { ...cct, value: 255 })).toBe(true)
		expect(runFeedback(self, 'lamp_channel_state', { ...cct, unit: 'channel', value: 6500 })).toBe(true)
		expect(runFeedback(self, 'lamp_channel_state', { ...cct, unit: 'channel', value: 4000 })).toBe(false)
		expect(runFeedback(self, 'lamp_channel_state', { lamp: 'lamp_0', value: 0 })).toBe(false)
	})

	it('lamp_channel_value returns DMX or the value in the channel unit', () => {
		self.data[210] = 127.5
		expect(runFeedback(self, 'lamp_channel_value', { ...cct, unit: 'dmx' })).toBe(128)
		expect(runFeedback(self, 'lamp_channel_value', { ...cct, unit: 'channel' })).toBe(4600)
		expect(runFeedback(self, 'lamp_channel_value', { lamp: 'lamp_9' })).toBeNull()
	})
})
