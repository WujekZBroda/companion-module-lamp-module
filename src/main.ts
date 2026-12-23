import {
	InstanceBase,
	InstanceStatus,
	type CompanionVariableValues,
	type SomeCompanionConfigField,
} from '@companion-module/base'
import { ArtNetClient } from './artnet.js'
import { UpgradeScripts } from './upgrades.js'
import { Transitions } from './transitions.js'
import { MAX_CHANNEL, TIMER_SLOW_DEFAULT, TIMER_FAST_DEFAULT } from './constants.js'
import { GetActionDefinitions, type ActionsSchema } from './actions.js'
import { GetConfigFields, type ModuleConfig } from './config.js'
import { GetFeedbackDefinitions, type FeedbacksSchema } from './feedbacks.js'
import { getFrameLength } from './lamps/frame.js'
import { parseLamps, validateLampAddresses } from './lamps/model.js'
import { applyLampDefaults } from './lamps/defaults.js'
import { LampUnitState, validateLampRanges } from './lamps/units.js'
import { LAMP_VALUE_FEEDBACKS } from './lamps/feedbacks.js'
import { getLampVariableDefinitions, getLampVariableValues, VariableCache } from './lamps/variables.js'

export type ModuleSchema = {
	config: ModuleConfig
	secrets: undefined
	actions: ActionsSchema
	feedbacks: FeedbacksSchema
	variables: CompanionVariableValues
}

export { UpgradeScripts }

export default class ModuleInstance extends InstanceBase<ModuleSchema> {
	config!: ModuleConfig // Setup in init()

	readonly data: number[] = new Array<number>(MAX_CHANNEL).fill(0)
	transitions!: Transitions // Setup in init()
	readonly lampUnits = new LampUnitState()
	readonly #variableCache = new VariableCache()

	#client: ArtNetClient | undefined
	#frameLength = MAX_CHANNEL
	#slowSendTimer: NodeJS.Timeout | undefined

	constructor(internal: unknown) {
		super(internal)
	}

	async init(config: ModuleConfig): Promise<void> {
		this.config = config

		this.setActionDefinitions(GetActionDefinitions(this))
		this.setFeedbackDefinitions(GetFeedbackDefinitions(this))

		// Start from the lamp defaults, so that the first frame does not switch the lamps off
		applyLampDefaults(this.data, parseLamps(config))

		await this.configUpdated(config)
		this.doSend()
	}

	async configUpdated(config: ModuleConfig): Promise<void> {
		this.config = config

		if (this.transitions) this.transitions.stopAll()
		this.transitions = new Transitions(this.data, this.config.timer_fast || TIMER_FAST_DEFAULT, () => {
			// Values only change during a transition tick
			this.doSend()
			this.checkFeedbacks('channel_value', ...LAMP_VALUE_FEEDBACKS)
			this.updateLampVariables()
		})
		// Values set in a channel unit are only valid until something else is sent to that channel
		this.lampUnits.clear()
		const run = this.transitions.run.bind(this.transitions)
		this.transitions.run = (channel, to, duration) => {
			this.lampUnits.onRun(channel, to)
			run(channel, to, duration)
		}

		// Close current client
		if (this.#client !== undefined) {
			this.#client.close()
			this.#client = undefined
		}

		// Lamp and channel choices of the actions depend on the config
		this.setActionDefinitions(GetActionDefinitions(this))
		this.setFeedbackDefinitions(GetFeedbackDefinitions(this))

		const lamps = parseLamps(this.config)
		this.setVariableDefinitions(getLampVariableDefinitions(lamps))
		this.#variableCache.clear()
		this.updateLampVariables()
		this.checkAllFeedbacks()
		for (const problem of validateLampAddresses(lamps)) this.log('warn', problem)
		for (const problem of validateLampRanges(this.config, lamps)) this.log('warn', problem)

		this.#frameLength = getFrameLength(this.config.send_channels, lamps)
		if (this.config.send_channels === 'lamps') {
			if (this.#frameLength < MAX_CHANNEL) {
				this.log('info', `Sending channels 1-${this.#frameLength} (up to highest lamp channel)`)
			} else {
				this.log('warn', 'No lamp channels configured, sending the full universe')
			}
		}

		if (this.config.host) {
			let lastError: string | null = null
			this.#client = new ArtNetClient(this.config.host, this.config.universe || 0, (err) => {
				if (err) {
					// Avoid flooding the log with the same error on every send
					if (lastError !== err.message) {
						lastError = err.message
						this.log('error', `Network error: ${err.message}`)
						this.updateStatus(InstanceStatus.ConnectionFailure, err.message)
					}
				} else if (lastError !== null) {
					// Sending has recovered
					lastError = null
					this.log('info', 'Network error cleared')
					this.updateStatus(InstanceStatus.Ok)
				}
			})

			this.updateStatus(InstanceStatus.Ok)
		} else {
			this.updateStatus(InstanceStatus.BadConfig, 'Missing host')
		}

		if (this.#slowSendTimer) {
			clearInterval(this.#slowSendTimer)
			this.#slowSendTimer = undefined
		}

		this.#slowSendTimer = setInterval(() => {
			// Skip the slow poll if a transition is running
			if (!this.transitions.isRunning()) {
				this.doSend()
			}
		}, this.config.timer_slow || TIMER_SLOW_DEFAULT)
	}

	// When module gets deleted
	async destroy(): Promise<void> {
		this.transitions.stopAll()

		if (this.#client) {
			this.#client.close()
			this.#client = undefined
		}

		if (this.#slowSendTimer) {
			clearInterval(this.#slowSendTimer)
			this.#slowSendTimer = undefined
		}
	}

	/** Send the lamp variables that changed */
	updateLampVariables(): void {
		const changed = this.#variableCache.changed(
			getLampVariableValues(parseLamps(this.config), this.data, this.lampUnits),
		)
		if (changed) this.setVariableValues(changed)
	}

	doSend(): void {
		if (this.#client) {
			this.#client.send(this.#frameLength < MAX_CHANNEL ? this.data.slice(0, this.#frameLength) : this.data)
		}
	}

	// Return config fields for web config
	getConfigFields(): SomeCompanionConfigField[] {
		return GetConfigFields(this.config)
	}
}
