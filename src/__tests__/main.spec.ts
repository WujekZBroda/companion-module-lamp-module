import { afterEach, describe, expect, it, vi } from 'vitest'

const sent: number[][] = []

vi.mock('../artnet.js', async (importOriginal) => {
	const original = await importOriginal<typeof import('../artnet.js')>()
	return {
		...original,
		ArtNetClient: class {
			send(data: ArrayLike<number>): void {
				sent.push(Array.from(data))
			}
			close(): void {}
		},
	}
})

vi.mock('@companion-module/base', async (importOriginal) => {
	const original = await importOriginal<typeof import('@companion-module/base')>()
	return {
		...original,
		InstanceBase: class {
			setActionDefinitions(): void {}
			setFeedbackDefinitions(): void {}
			setVariableDefinitions(): void {}
			setVariableValues(): void {}
			checkFeedbacks(): void {}
			checkAllFeedbacks(): void {}
			updateStatus(): void {}
			log(): void {}
		},
	}
})

const { default: ModuleInstance } = await import('../main.js')
const { GetLampActionDefinitions } = await import('../lamps/actions.js')
const { parseLamps } = await import('../lamps/model.js')

describe('ModuleInstance start-up', () => {
	let instance: InstanceType<typeof ModuleInstance> | undefined

	afterEach(async () => {
		await instance?.destroy()
		instance = undefined
		sent.length = 0
	})

	const config = {
		host: '127.0.0.1',
		universe: 0,
		timer_slow: 1000,
		timer_fast: 40,
		lamp_number: 1,
		preset_slots: 5,
		lamp_0_channel_count: 2,
		lamp_0_channel_0_dmx: 211,
		lamp_0_channel_0_default: 128,
		lamp_0_channel_1_dmx: 212,
		lamp_0_channel_1_default: 64,
	}

	it('sends the lamp defaults in the first frame', async () => {
		instance = new ModuleInstance({})
		await instance.init(config)

		expect(sent).toHaveLength(1)
		expect(sent[0][210]).toBe(128)
		expect(sent[0][211]).toBe(64)
	})

	it('keeps the current values when the config is saved again', async () => {
		instance = new ModuleInstance({})
		await instance.init(config)
		instance.data[210] = 10

		await instance.configUpdated({ ...config, lamp_0_channel_0_default: 255 })
		instance.doSend()

		expect(sent.at(-1)?.[210]).toBe(10)
	})

	async function runLampAction(actionId: string, options: Record<string, unknown>): Promise<void> {
		const actions = GetLampActionDefinitions(instance!) as unknown as Record<
			string,
			{ callback: (action: { options: Record<string, unknown> }, context: unknown) => unknown }
		>
		await actions[actionId].callback({ options }, {})
	}

	const dimmer = { lamp: 'lamp_0', lamp_0_channel: 'lamp_0_channel_0' }
	const tick = async (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 100))

	it('forgets a unit value when another action changes the channel', async () => {
		instance = new ModuleInstance({})
		await instance.init({ ...config, lamp_0_channel_0_default: 0, lamp_0_channel_0_range: '0-100%' })
		const unit = parseLamps(instance.config)[0].channels[0].unit

		await runLampAction('lamp_set', { ...dimmer, unit: 'channel', value: 50, duration: 0 })
		await tick()
		expect(instance.lampUnits.get(unit, 210, instance.data)).toBe(50)

		// All off brings the channel back to the value it had before 50% was set
		await runLampAction('lamp_all_off', { duration: 0 })
		await tick()
		expect(instance.data[210]).toBe(0)
		expect(instance.lampUnits.get(unit, 210, instance.data)).toBe(0)

		await runLampAction('lamp_offset', { ...dimmer, unit: 'channel', value: 5, duration: 0 })
		await tick()
		expect(instance.lampUnits.get(unit, 210, instance.data)).toBe(5)
	})

	it('keeps repeated unit offsets exact before the first tick', async () => {
		instance = new ModuleInstance({})
		await instance.init({ ...config, lamp_0_channel_0_default: 0, lamp_0_channel_0_range: '0-100%' })
		const unit = parseLamps(instance.config)[0].channels[0].unit

		await runLampAction('lamp_offset', { ...dimmer, unit: 'channel', value: 1, duration: 0 })
		await runLampAction('lamp_offset', { ...dimmer, unit: 'channel', value: 1, duration: 0 })
		await tick()
		expect(instance.lampUnits.get(unit, 210, instance.data)).toBe(2)
	})
})
