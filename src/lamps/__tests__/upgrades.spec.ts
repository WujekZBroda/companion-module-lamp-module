import { describe, expect, it } from 'vitest'
import type {
	CompanionMigrationAction,
	CompanionMigrationFeedback,
	CompanionStaticUpgradeProps,
} from '@companion-module/base'
import type { ModuleConfig } from '../../config.js'
import { UpgradeScripts } from '../../upgrades.js'
import { fixupLampNumberValue, upgradeLampModule010, upgradeOffsetByChannelName } from '../upgrades.js'
import legacyActions from './fixtures/lamp-module-0.0.x-actions.json' with { type: 'json' }

function makeAction(actionId: string, options: CompanionMigrationAction['options']): CompanionMigrationAction {
	return { id: 'a1', controlId: 'bank:1-1-1', actionId, options }
}

function makeProps(
	actions: CompanionMigrationAction[],
	feedbacks: CompanionMigrationFeedback[] = [],
): CompanionStaticUpgradeProps<ModuleConfig, undefined> {
	return { config: null, secrets: null, actions, feedbacks }
}

const context = { currentConfig: {} as ModuleConfig }

/** Run the upgrade scripts the way Companion does, starting after lastUpgradeIndex */
function runScripts(
	lastUpgradeIndex: number,
	actions: CompanionMigrationAction[],
	feedbacks: CompanionMigrationFeedback[] = [],
) {
	for (const script of UpgradeScripts.slice(lastUpgradeIndex + 1)) script(context, makeProps(actions, feedbacks))
}

const value = (v: unknown) => ({ isExpression: false, value: v })
const expression = (v: string) => ({ isExpression: true, value: v })

describe('UpgradeScripts order', () => {
	it('keeps the 0.0.x lamp script first and appends new lamp scripts', () => {
		expect(UpgradeScripts[0]).toBe(upgradeOffsetByChannelName)
		expect(UpgradeScripts.at(-1)).toBe(upgradeLampModule010)
	})
})

describe('upgradeOffsetByChannelName', () => {
	it('splits channel_name into lamp and per-lamp channel', () => {
		const action = makeAction('offset_value_by_channel_name', {
			channel_name: value('lamp_2_channel_5'),
			value: value('-$(local:dmx_value)'),
		})

		const res = upgradeOffsetByChannelName(context, makeProps([action]))

		expect(res.updatedActions).toHaveLength(1)
		expect(action.options).toEqual({
			lamp: value('lamp_2'),
			lamp_2_channel: value('lamp_2_channel_5'),
			value: value('-$(local:dmx_value)'),
		})
	})

	it('leaves actions already in the 0.0.x format untouched', () => {
		const options = { lamp: value('lamp_0'), lamp_0_channel: value('lamp_0_channel_1') }
		const action = makeAction('offset_value_by_channel_name', structuredClone(options))

		expect(upgradeOffsetByChannelName(context, makeProps([action])).updatedActions).toHaveLength(0)
		expect(action.options).toEqual(options)
	})

	it('ignores other actions, expressions and unknown values', () => {
		const actions = [
			makeAction('set', { channel_name: value('lamp_0_channel_0') }),
			makeAction('offset_value_by_channel_name', { channel_name: expression('$(x:y)') }),
			makeAction('offset_value_by_channel_name', { channel_name: value('other') }),
		]
		expect(upgradeOffsetByChannelName(context, makeProps(actions)).updatedActions).toHaveLength(0)
	})
})

describe('fixupLampNumberValue', () => {
	it('converts text values to numbers and expressions', () => {
		expect(fixupLampNumberValue(value('500'))).toEqual(value(500))
		expect(fixupLampNumberValue(value(''))).toEqual(value(0))
		expect(fixupLampNumberValue(value('$(local:dmx_value)'))).toEqual(expression('$(local:dmx_value)'))
		expect(fixupLampNumberValue(value('-$(local:dmx_value)'))).toEqual(expression('-$(local:dmx_value)'))
		expect(fixupLampNumberValue(value('+ $(local:dmx_value)'))).toEqual(expression('$(local:dmx_value)'))
	})

	it('keeps empty channels empty and leaves expressions and numbers alone', () => {
		expect(fixupLampNumberValue(value(''), false)).not.toEqual(value(0))
		expect(fixupLampNumberValue(expression('1+1'))).toEqual(expression('1+1'))
		expect(fixupLampNumberValue(value(7))).toEqual(value(7))
	})
})

describe('migration of lamp-module 0.0.x connections (lastUpgradeIndex 0)', () => {
	const actions = legacyActions.map((a, i) => ({
		...makeAction(a.actionId, a.options),
		id: `a${i}`,
	})) as CompanionMigrationAction[]
	runScripts(0, actions)
	const byIndex = (i: number) => ({ actionId: actions[i].actionId, options: actions[i].options })

	it('renames lamp actions and converts their values', () => {
		expect(byIndex(0)).toEqual({
			actionId: 'lamp_set',
			options: {
				lamp: value('lamp_0'),
				lamp_0_channel: value('lamp_0_channel_0'),
				value: expression('$(local:dmx_value)'),
				duration: value(500),
			},
		})
		expect(byIndex(1).actionId).toBe('lamp_offset')
		expect(byIndex(1).options.value).toEqual(expression('-$(local:dmx_value)'))
		expect(byIndex(2).options.value).toEqual(expression('$(local:dmx_value)'))
		expect(byIndex(3)).toEqual({ actionId: 'lamp_preset_save', options: { lamp: value('lamp_2'), preset: value(3) } })
		expect(byIndex(4)).toMatchObject({ actionId: 'lamp_preset_recall', options: { duration: value(1000) } })
		expect(byIndex(5)).toMatchObject({ actionId: 'lamp_off', options: { duration: value(0) } })
		expect(byIndex(6)).toEqual({ actionId: 'lamp_all_off', options: { duration: value(2000) } })
		expect(byIndex(7)).toEqual({ actionId: 'lamp_defaults_apply', options: {} })
	})

	it('converts the generic Art-Net actions', () => {
		expect(byIndex(8)).toEqual({
			actionId: 'set',
			options: { channel: value(211), value: expression('$(internal:time_s)'), duration: value(0) },
		})
		expect(byIndex(9)).toEqual({
			actionId: 'set_complex',
			options: { params: value('1,0;2,255;'), duration: value(100) },
		})
	})

	it('is idempotent', () => {
		const before = structuredClone(actions.map((a) => [a.actionId, a.options]))
		upgradeLampModule010(context, makeProps(actions))
		expect(actions.map((a) => [a.actionId, a.options])).toEqual(before)
	})
})

describe('feedback migration', () => {
	it('renames the 0.0.x feedbacks and their options', () => {
		const feedbacks: CompanionMigrationFeedback[] = [
			{
				id: 'f1',
				controlId: 'c',
				feedbackId: 'ChannelState',
				options: { dmx_channel: value('5'), dmx_value: value('255') },
			},
			{
				id: 'f2',
				controlId: 'c',
				feedbackId: 'ChannelStateByName',
				options: { lamp: value('lamp_0'), lamp_0_channel: value('lamp_0_channel_0'), dmx_value: value('$(local:x)') },
			},
		]

		const res = upgradeLampModule010(context, makeProps([], feedbacks))

		expect(res.updatedFeedbacks).toHaveLength(2)
		expect(feedbacks[0]).toMatchObject({
			feedbackId: 'channel_state',
			options: { channel: value(5), value: value(255) },
		})
		expect(feedbacks[1]).toMatchObject({
			feedbackId: 'lamp_channel_state',
			options: { lamp: value('lamp_0'), lamp_0_channel: value('lamp_0_channel_0'), value: expression('$(local:x)') },
		})
		expect(feedbacks[0].options).not.toHaveProperty('dmx_value')
	})
})
