## Lamp module (Art-Net)

Controls lamps over Art-Net. Based on the Generic Art-Net module.

This module will transmit ArtNet packets to the ip and universe you specify below. If you need multiple universes, use multiple artnet instances.

The Receiver IP can be either:

- The IP address of a single node (unicast). This is the recommended mode.
- A broadcast address, such as `2.255.255.255`, `10.255.255.255`, your subnet broadcast address (eg `192.168.1.255`) or `255.255.255.255`. Every node on the network then receives the data. Use this only on small or dedicated lighting networks.

### Lamps

A lamp is a fixture made of several DMX channels, for example dimmer and colour temperature. Lamps are set up in the connection settings:

- **Number of lamps**: up to 32. After changing the number of lamps or channels, click **Save**: the fields of new lamps and channels appear then. When you lower a number, the settings of the removed lamps and channels are kept, and come back if you raise it again.
- **Preset slots per lamp**: how many presets each lamp can store (1-8).
- For each lamp: **Name** and **Number of channels** (up to 8).
- For each channel: **Name**, **DMX address** (1-512), **Default value** (0-255) and **Range**.

The range lets buttons work in the units of the fixture instead of DMX values. Enter the value at DMX 0, the value at DMX 255 and the unit, for example `2700-6500 K` for colour temperature, `0-100%` for a dimmer or `15-60°` for a zoom. Values in between are spread evenly over 0-255. A range can run backwards (`6500-2700 K`); for negative values use `..` (`-10..10 °`). Leave it empty for plain DMX 0-255, which is the default. A range that cannot be read is reported as a warning in the connection log, and that channel uses DMX.

When the connection starts, every lamp channel is set to its default value straight away, so the lamps do not blink off at start-up. Saving the settings later keeps the current values; new defaults are used at the next start.

New channels get their own block of 8 addresses per lamp (lamp 1: 1-8, lamp 2: 9-16 and so on); change them to match your fixtures. Two channels on the same address, or an address outside 1-512, are reported as warnings in the connection log every time the settings are saved. A channel with an invalid address is ignored.

### Lamp actions

- **Lamp: Set channel value**: pick a lamp and one of its channels, and set it to a value.
- **Lamp: Offset channel value**: change a lamp channel by an amount. Negative values decrease it.

For both, **Value in** chooses _DMX (0-255)_ or _Channel unit_. In channel unit, "set 4000" on a 2700-6500 K channel sets 4000 K, and "offset -1" on a percent channel lowers it by exactly 1%; repeated steps do not drift from rounding. Values outside the range of the unit are limited to it.

- **Lamp: Off**: set all channels of a lamp to 0.
- **Lamp: All off**: set all channels of all lamps to 0.
- **Lamp: Apply defaults**: set all lamp channels to their default values.

All lamp actions except Apply defaults can fade, by setting a fade time. The channel list shows the channels of the selected lamp, by name. Value, value change and fade time can use variables and expressions; fractional results (for example from a percentage calculation) are rounded when sent.

### Lamp presets

A preset stores the current values of all channels of a lamp in a numbered slot. The number of slots is set by **Preset slots per lamp** in the connection settings.

- **Lamp: Save preset**: store the current values of a lamp in a slot. An existing preset in that slot is replaced.
- **Lamp: Recall preset**: set the lamp to the values stored in a slot, optionally with a fade.
- **Lamp: Save preset for all lamps**: store the current values of every lamp in the same slot.
- **Lamp: Recall preset for all lamps**: recall that slot on every lamp that has it.

Recalling an empty slot changes nothing and logs a warning. Presets are stored per channel in the connection settings, so they are kept when the module restarts, are part of a configuration export, and stay valid when you change a channel's DMX address. Presets saved with 0.0.x keep working.

### Feedbacks

- Channel Value: The value currently being sent for a channel. This can be stored into a local variable, to show the value on a button
- **Channel state**: active while a channel is sent with the given DMX value.
- **Lamp: Channel state**: active while a lamp channel is at the given value, in DMX or in the channel unit. In channel unit the value is compared as sent, so "4000 K" matches every value that gives the same DMX value.
- **Lamp: Channel value**: the current value of a lamp channel, in DMX or in the channel unit. Store it in a local variable to show it on a button.

### Variables

For each lamp channel (lamp and channel numbers start at 0, so `lamp_0_channel_1` is the second channel of the first lamp):

- `lamp_N_channel_C`: DMX value (0-255).
- `lamp_N_channel_C_value`: value in the channel unit, eg `4000` or `50`.
- `lamp_N_channel_C_display`: value with the unit, eg `4000 K` or `50%`, ready for button text.
- `dmx_A`: DMX value of address A, for every address used by a lamp.

Use them on buttons as `$(connection:lamp_0_channel_1_display)`, with the label of your connection. Values follow fades as they run. A channel with an invalid address shows `0` in DMX and no value in its unit.

### Channel actions

- Set Value: Set a channel in the universe to the specified value
- Set Complex Value: Set multiple channels in the universe to their specified values, written as `channel,value;channel,value;`. A range of channels can be set to the same value, eg `1-20,127;`
- Set Consecutive Values: Set a run of channels starting from a start channel, written as `value,value,value`. Useful for fixtures which use multiple channels, as only the start channel needs changing
- Offset Value: Offset a value by a set amount

Each action can fade to the new value, by setting a fade time.

Any of the numeric fields can use variables and expressions, by switching the field to expression mode. Existing 'by Custom Variable' actions have been converted to the equivalent action using expressions.

### Channels to send

Art-Net always sends channels from 1 upwards. _Full universe (512)_ (default) sends every channel. _Up to highest lamp channel_ stops after the last channel used by a lamp, which helps when another source controls the upper channels of the same universe. Two sources on one universe only work with a node that merges them (HTP or LTP); otherwise the lamps flicker.

### Upgrading from lamp-module 0.0.x

Buttons and settings made with 0.0.x are converted automatically when the connection starts with this version: action names are updated and values written as text, including variables such as `-$(local:dmx_value)`, keep working. Export your configuration before upgrading, as a backup.
