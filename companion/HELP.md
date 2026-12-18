## Lamp module (Art-Net)

Controls lamps over Art-Net. Based on the Generic Art-Net module.

This module will transmit ArtNet packets to the ip and universe you specify below. If you need multiple universes, use multiple artnet instances.

The Receiver IP can be either:

- The IP address of a single node (unicast). This is the recommended mode.
- A broadcast address, such as `2.255.255.255`, `10.255.255.255`, your subnet broadcast address (eg `192.168.1.255`) or `255.255.255.255`. Every node on the network then receives the data. Use this only on small or dedicated lighting networks.

### Actions

- Set Value: Set a channel in the universe to the specified value
- Set Complex Value: Set multiple channels in the universe to their specified values, written as `channel,value;channel,value;`. A range of channels can be set to the same value, eg `1-20,127;`
- Set Consecutive Values: Set a run of channels starting from a start channel, written as `value,value,value`. Useful for fixtures which use multiple channels, as only the start channel needs changing
- Offset Value: Offset a value by a set amount

Each action can fade to the new value, by setting a fade time.

Any of the numeric fields can use variables and expressions, by switching the field to expression mode. Existing 'by Custom Variable' actions have been converted to the equivalent action using expressions.

### Lamp actions

- **Lamp: Set channel value**: pick a lamp and one of its channels, and set it to a value (0-255).
- **Lamp: Offset channel value**: change a lamp channel by an amount. Negative values decrease it; the result stays within 0-255.
- **Lamp: Off**: set all channels of a lamp to 0.
- **Lamp: All off**: set all channels of all lamps to 0.
- **Lamp: Apply defaults**: set all lamp channels to their default values.

All lamp actions except Apply defaults can fade, by setting a fade time. The channel list shows the channels of the selected lamp, by name. Value, value change and fade time can use variables and expressions; fractional results (for example from a percentage calculation) are rounded when sent.

### Upgrading from lamp-module 0.0.x

Buttons and settings made with 0.0.x are converted automatically when the connection starts with this version: action names are updated and values written as text, including variables such as `-$(local:dmx_value)`, keep working. Export your configuration before upgrading, as a backup.

### Feedbacks

- Channel Value: The value currently being sent for a channel. This can be stored into a local variable, to show the value on a button

### Lamps

A lamp is a fixture made of several DMX channels, for example dimmer and colour temperature. Lamps are set up in the connection settings:

- **Number of lamps**: up to 32. Fields of lamps above this number are hidden, their settings are kept.
- **Preset slots per lamp**: how many presets each lamp can store (1-8).
- For each lamp: **Name** and **Number of channels** (up to 8).
- For each channel: **Name**, **DMX address** (1-512) and **Default value** (0-255).

When the connection starts, every lamp channel is set to its default value straight away, so the lamps do not blink off at start-up. Saving the settings later keeps the current values; new defaults are used at the next start.

New channels get their own block of 8 addresses per lamp (lamp 1: 1-8, lamp 2: 9-16 and so on); change them to match your fixtures. Two channels on the same address, or an address outside 1-512, are reported as warnings in the connection log every time the settings are saved. A channel with an invalid address is ignored.

### Channels to send

Art-Net always sends channels from 1 upwards. _Full universe (512)_ (default) sends every channel. _Up to highest lamp channel_ stops after the last channel used by a lamp, which helps when another source controls the upper channels of the same universe. Two sources on one universe only work with a node that merges them (HTP or LTP); otherwise the lamps flicker.
