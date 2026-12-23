import { beforeEach, describe, expect, it, vi } from 'vitest'
import type ModuleInstance from '../../main.js'
import { GetLampActionDefinitions } from '../actions.js'
import { LampUnitState } from '../units.js'

const config = {
	host: '127.0.0.1',
	universe: 0,
	timer_slow: 1000,
	timer_fast: 40,
	lamp_number: 2,
	preset_slots: 5,
	lamp_0_name: 'Key',
	lamp_0_channel_count: 2,
	lamp_0_channel_0_dmx: 211,
	lamp_0_channel_0_default: 100,
	lamp_0_channel_1_dmx: 212,
	lamp_0_channel_1_range: '0-100%',
	lamp_0_channel_0_range: '2700-6500 K',
	lamp_1_name: 'Fill',
	lamp_1_channel_count: 1,
	lamp_1_channel_0_dmx: 0, // invalid
}

function makeSelf() {
	return {
		config: { ...config } as Record<string, unknown>,
		saveConfig: vi.fn(),
		data: new Array<number>(512).fill(0),
		transitions: { run: vi.fn(), stopAll: vi.fn() },
		log: vi.fn(),
		doSend: vi.fn(),
		updateLampVariables: vi.fn(),
		checkAllFeedbacks: vi.fn(),
		lampUnits: new LampUnitState(),
	}
}

type FakeSelf = ReturnType<typeof makeSelf>

async function runAction(self: FakeSelf, actionId: string, options: Record<string, unknown>): Promise<void> {
	const actions = GetLampActionDefinitions(self as unknown as ModuleInstance) as unknown as Record<
		string,
		{ callback: (action: { options: Record<string, unknown> }, context: unknown) => unknown }
	>
	await actions[actionId].callback({ options }, {})
}

describe('lamp actions', () => {
	let self: FakeSelf

	beforeEach(() => {
		self = makeSelf()
	})

	it('builds lamp and per-lamp channel choices from the config', () => {
		const actions = GetLampActionDefinitions(self as unknown as ModuleInstance)
		const options = actions.lamp_set.options
		expect(options[0]).toMatchObject({
			id: 'lamp',
			choices: [
				{ id: 'lamp_0', label: 'Key' },
				{ id: 'lamp_1', label: 'Fill' },
			],
		})
		expect(options[1]).toMatchObject({ id: 'lamp_0_channel', isVisibleExpression: "$(options:lamp) == 'lamp_0'" })
	})

	it('lamp_set fades the selected channel to the value', async () => {
		await runAction(self, 'lamp_set', {
			lamp: 'lamp_0',
			lamp_0_channel: 'lamp_0_channel_1',
			value: 127.5,
			duration: 500,
		})
		expect(self.transitions.run).toHaveBeenCalledWith(211, 127.5, 500)
	})

	it('lamp_offset adds signed and fractional changes and clamps the result', async () => {
		self.data[210] = 100
		await runAction(self, 'lamp_offset', {
			lamp: 'lamp_0',
			lamp_0_channel: 'lamp_0_channel_0',
			value: -2.55,
			duration: 0,
		})
		expect(self.transitions.run).toHaveBeenLastCalledWith(210, 97, 0)

		await runAction(self, 'lamp_offset', {
			lamp: 'lamp_0',
			lamp_0_channel: 'lamp_0_channel_0',
			value: 300,
			duration: 0,
		})
		expect(self.transitions.run).toHaveBeenLastCalledWith(210, 255, 0)
	})

	it('lamp_set in the channel unit converts to DMX', async () => {
		await runAction(self, 'lamp_set', {
			lamp: 'lamp_0',
			lamp_0_channel: 'lamp_0_channel_0',
			unit: 'channel',
			value: 4600,
			duration: 0,
		})
		expect(self.transitions.run).toHaveBeenLastCalledWith(210, 127.5, 0)

		await runAction(self, 'lamp_set', {
			lamp: 'lamp_0',
			lamp_0_channel: 'lamp_0_channel_0',
			unit: 'channel',
			value: 9000,
			duration: 0,
		})
		expect(self.transitions.run).toHaveBeenLastCalledWith(210, 255, 0)
	})

	it('lamp_offset in percent does not drift over repeated steps', async () => {
		// Apply each fade at once, as the transition tick would
		self.transitions.run.mockImplementation((index: number, to: number) => {
			self.data[index] = to
		})
		for (let i = 0; i < 10; i++) {
			await runAction(self, 'lamp_offset', {
				lamp: 'lamp_0',
				lamp_0_channel: 'lamp_0_channel_1',
				unit: 'channel',
				value: 1,
				duration: 0,
			})
		}
		expect(self.data[211]).toBeCloseTo(25.5, 6) // exactly 10%, not 10 x round(2.55) = 30
	})

	it('lamp_offset in the channel unit follows changes made by other actions', async () => {
		self.data[211] = 255 // eg set by Set Value: 100%
		await runAction(self, 'lamp_offset', {
			lamp: 'lamp_0',
			lamp_0_channel: 'lamp_0_channel_1',
			unit: 'channel',
			value: -50,
			duration: 0,
		})
		expect(self.transitions.run).toHaveBeenLastCalledWith(211, 127.5, 0)
	})

	it('logs an error for missing or invalid channels', async () => {
		await runAction(self, 'lamp_set', { lamp: '', value: 1, duration: 0 })
		await runAction(self, 'lamp_set', { lamp: 'lamp_1', lamp_1_channel: 'lamp_1_channel_0', value: 1, duration: 0 })
		expect(self.transitions.run).not.toHaveBeenCalled()
		expect(self.log).toHaveBeenCalledTimes(2)
	})

	it('lamp_off and lamp_all_off fade valid channels to 0', async () => {
		await runAction(self, 'lamp_off', { lamp: 'lamp_0', duration: 1000 })
		expect(self.transitions.run.mock.calls).toEqual([
			[210, 0, 1000],
			[211, 0, 1000],
		])

		self.transitions.run.mockClear()
		await runAction(self, 'lamp_all_off', { duration: 0 })
		expect(self.transitions.run).toHaveBeenCalledTimes(2)
	})

	it('lamp_defaults_apply writes the defaults and sends', async () => {
		self.data[210] = 5
		await runAction(self, 'lamp_defaults_apply', {})
		expect(self.transitions.stopAll).toHaveBeenCalled()
		expect(self.data[210]).toBe(100)
		expect(self.doSend).toHaveBeenCalled()
		expect(self.updateLampVariables).toHaveBeenCalled()
	})

	it('lamp_preset_save stores the lamp values in the 0.0.x format', async () => {
		self.data[210] = 128
		self.data[211] = 64
		await runAction(self, 'lamp_preset_save', { lamp: 'lamp_0', preset: 2 })
		expect(self.saveConfig).toHaveBeenCalledTimes(1)
		expect(JSON.parse(self.config.lamp_0_presets as string)).toEqual({ 2: { 0: 128, 1: 64 } })
	})

	it('lamp_preset_save_all saves every lamp with one config save and keeps other slots', async () => {
		self.config.lamp_0_presets = '{"1":{"0":1,"1":2}}'
		self.data[210] = 200
		await runAction(self, 'lamp_preset_save_all', { preset: 3 })
		expect(self.saveConfig).toHaveBeenCalledTimes(1)
		expect(JSON.parse(self.config.lamp_0_presets as string)).toEqual({ 1: { 0: 1, 1: 2 }, 3: { 0: 200, 1: 0 } })
		expect(JSON.parse(self.config.lamp_1_presets as string)).toEqual({ 3: { 0: 0 } })
	})

	it('lamp_preset_recall fades to the saved values', async () => {
		self.config.lamp_0_presets = '{"4":{"0":10,"1":20}}'
		await runAction(self, 'lamp_preset_recall', { lamp: 'lamp_0', preset: 4, duration: 300 })
		expect(self.transitions.run.mock.calls).toEqual([
			[210, 10, 300],
			[211, 20, 300],
		])
	})

	it('lamp_preset_recall_all recalls lamps that have the slot and warns when none has', async () => {
		self.config.lamp_0_presets = '{"1":{"0":10}}'
		await runAction(self, 'lamp_preset_recall_all', { preset: 1, duration: 0 })
		expect(self.transitions.run.mock.calls).toEqual([[210, 10, 0]])

		await runAction(self, 'lamp_preset_recall_all', { preset: 5, duration: 0 })
		expect(self.log).toHaveBeenLastCalledWith('warn', expect.stringContaining('empty'))
	})
})
