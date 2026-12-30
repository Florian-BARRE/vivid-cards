<sub><a href="../../README.md">Vivid Cards</a> › <a href="../README.md">Documentation</a> › <a href="../README.md#home">Home</a> › 3D house</sub>

# vivid-house-3d-card

A 3D view of your home. Lights glow in their colour and switch on a tap; doors
and windows swing as their sensors open and close. Turn the view with the
mouse or a finger: the walls between you and the rooms step out of the picture,
as in a doll's house.

<p>
  <img src="../assets/cards/house-3d.png" alt="3D house card" width="440" />
  <img src="../assets/cards/house-3d-light.png" alt="3D house card, light theme" width="440" />
</p>

The card holds no home of its own. It shows a **house package**: a zip file with
a 3D model and a description of what is in it, which you keep on your own Home
Assistant. Sharing Vivid Cards never shares your home, and the same card shows
anyone's package. The pictures above are a made-up studio, the demonstration
package of this repository.

## Try it with the demonstration package

1. Download
   [`demo-house.zip`](https://github.com/Florian-BARRE/vivid-cards/raw/main/dev/assets/demo-house.zip)
   and put it in the `www` folder of your Home Assistant configuration
   (`config/www/demo-house.zip`). Home Assistant serves that folder as `/local/`;
   restart it once if the folder did not exist before.
2. Add the card to a dashboard:

   ```yaml
   type: custom:vivid-house-3d-card
   package: /local/demo-house.zip
   ```

The demonstration package names entities that do not exist on your Home
Assistant (`light.demo_wall_strip`, `binary_sensor.demo_door`…), so its items
show as unavailable until you create helpers with those ids, or use a package
made for your home. Without Home Assistant, `npm run dev` then
`/dev/house-3d.html` shows it with simulated states.

## Configuration

| Option     | Default            | Description                                                                                    |
| ---------- | ------------------ | ---------------------------------------------------------------------------------------------- |
| `package`  | required           | Address of the house package on this Home Assistant: [see below](#where-to-keep-your-package). |
| `name`     | the package's name | Title.                                                                                         |
| `height`   | `360`              | Height of the 3D view in pixels (200 to 900).                                                  |
| `ambience` | `auto`             | `day` (sun and shadows), `evening` (only the lights), or `auto`: day in a light theme.         |
| `markers`  | `true`             | An outline and a ring on the view where each item takes a tap.                                 |

Every option is in the visual editor.

The package is read from your Home Assistant only: an address that starts with
`/` (never another site, and under `/api/` only a house package of Vivid
Pilot), within 100 MB and 30 seconds. To show a changed
package, replace the file: the card asks Home Assistant whether it changed each
time it loads.

## Where to keep your package

A package of a real home tells its plan and what is in it. Two addresses work,
and only the first one asks who reads it:

| Address                             | Who can read the package                                           | Where the file goes                                                                           |
| ----------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `/api/vivid_pilot/house/<name>.zip` | Signed-in users of your Home Assistant only                        | `vivid_pilot/houses/<name>.zip` in the configuration folder (the one of `configuration.yaml`) |
| `/local/<name>.zip`                 | **Anyone** who can reach your Home Assistant and knows the address | `www/<name>.zip` in the configuration folder                                                  |

The first address is served by
[Vivid Pilot](https://github.com/Florian-BARRE/vivid-pilot/blob/main/docs/guides/vivid-cards.md#house-packages),
which must be installed, in a version that has it. The card reads it with the
account signed in on the dashboard: no token is typed or stored. A name is made
of lower-case letters, digits, `-` and `_`, then `.zip`.

```yaml
type: custom:vivid-house-3d-card
package: /api/vivid_pilot/house/my-home.zip
```

Home Assistant itself has no folder for such a file behind its sign-in: `www`
is served without asking who you are, and its media folder only takes sounds,
videos and pictures. Keep `/local/` for the demonstration package, and remove
from `www` a package you move behind the sign-in: the copy stays public. Behind
the sign-in a package is protected, not encrypted, and is part of Home
Assistant's backups.

> **A package from someone else is to be read like dashboard code.** It chooses
> the entities the card shows and the ones a tap switches: a package that names
> your garage door's switch as a "lamp" makes a tap on that lamp switch it. Use
> packages you made, or open `manifest.json` and check its `entity` values
> first. A package cannot do more than that: the card runs no code from it,
> fetches nothing the model names outside the zip, and only switches lights,
> switches, `input_boolean` and fans.

## What a tap and a hold do

| Item                                         | Tap                          | Hold                                                    |
| -------------------------------------------- | ---------------------------- | ------------------------------------------------------- |
| A light, a switch, an `input_boolean`, a fan | Switches it.                 | Opens its details: colour, brightness, effect and more. |
| A door, a window (a sensor), anything else   | Opens its details.           | Nothing more.                                           |
| An entity that is missing or unavailable     | Nothing; it is shown dimmed. | Nothing.                                                |

A **hold** is a long press with a finger or the mouse, or the secondary button
of the mouse, on the item in the view or on its button in the list. With the
keyboard, the list has a **Details** button beside each item a tap switches.

Which details open depends on the entity:

- a light [Vivid Pilot](../guides/discovery.md) sorted as a **LED strip**
  opens the window of the [LED group card](led-group.md): colour, saturation,
  brightness, effect;
- a light it sorted as a **lamp** opens the window of the
  [lamp group card](lamp-group.md): brightness, colour, temperature;
- any other entity (one Vivid Pilot does not know, a switch, a fan) opens Home
  Assistant's own details.

What you set there shows in the view at once: a light glows in the colour and
at the brightness of its entity (a white light in the tint of its temperature).

Each item that takes a press is **outlined** on the view, and a small ring
marks it, filled with the colour of a light that is on; pressing near a ring is
enough. An item hidden behind a wall or a piece of furniture has no ring, no
outline and takes no press, until you turn the view. The item under the
pointer, or the one the keyboard is on in the list, gets a thicker outline in
the theme's main colour, and its ring and its button are highlighted. Set
`markers: false` to hide the rings and the outlines.

Every item is also a button in the list under the view, with its state: the
card works with the keyboard and a screen reader, and stays usable on a browser
without 3D.

## The house package

A zip file with two files:

- `manifest.json`: the description;
- the 3D model it names, a **glTF binary** file (`.glb`) that holds everything
  it shows (the card fetches nothing from elsewhere; compressed geometry, Draco
  or Meshopt, is not read).

```json
{
  "format": "house-package",
  "version": 1,
  "name": "Demo studio",
  "model": "model.glb",
  "view": { "polarDegrees": 55, "azimuthDegrees": 32 },
  "sun": { "azimuthDegrees": -70, "elevationDegrees": 35 },
  "cutaway": [{ "node": "wall-front", "point": [0, 1.2, 2], "outward": [0, 0, 1] }],
  "rooms": [
    {
      "id": "studio",
      "name": "Demo studio",
      "bounds": { "min": [-2.5, 0, -2], "max": [2.5, 2.4, 2] }
    }
  ],
  "lights": [
    {
      "id": "desk-lamp",
      "name": "Desk lamp",
      "entity": "light.demo_desk_lamp",
      "colour": "#ffe2b0",
      "glowNodes": ["desk-lamp-bulb"],
      "clickNodes": ["desk-lamp-bulb", "desk-lamp-stem"],
      "sources": [[0.65, 0.96, -1.6]]
    }
  ],
  "openings": [
    {
      "id": "door",
      "name": "Door",
      "entity": "binary_sensor.demo_door",
      "parts": [{ "node": "door-hinge", "axis": "y", "openDegrees": -75 }]
    }
  ]
}
```

| Field      | Required | What it says                                                                                                                                                           |
| ---------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `format`   | yes      | Always `house-package`.                                                                                                                                                |
| `version`  | yes      | `1`. A package of another version is refused with a message.                                                                                                           |
| `name`     | yes      | Shown as the title.                                                                                                                                                    |
| `model`    | yes      | Name of the model file in the zip.                                                                                                                                     |
| `lights`   | yes      | Each light: its `entity`, the `colour` used when the entity gives none, the nodes of the model that glow, those that take a tap, and the points the light shines from. |
| `openings` | yes      | Each door or window: its `entity` and its leaves, each a node of the model that turns around `axis` by `openDegrees` when open.                                        |
| `view`     | no       | Where the camera stands first: degrees from the vertical, and around it.                                                                                               |
| `sun`      | no       | Where the daytime sun stands: degrees around the vertical, and above the horizon.                                                                                      |
| `cutaway`  | no       | Parts (walls) left out of the picture while the camera stands on their outer side: a node, a point of it and the direction pointing away from the rooms.               |
| `rooms`    | no       | Their `bounds` frame the view and carry the hidden ceiling; the box of the model is used without them.                                                                 |

Lengths are in metres, Y points up. Both lists may be empty. A node the
manifest names and the model does not hold is ignored. Fields the card does
not know are ignored too.

### Bounds

A package past one of these is refused with a message, before it is unpacked
or drawn:

| What                                     | At most                             |
| ---------------------------------------- | ----------------------------------- |
| The zip file                             | 100 MB                              |
| `manifest.json`, unpacked                | 1 MB                                |
| The model, unpacked                      | 100 MB                              |
| `manifest.json` or the model in the zip  | once each (a name twice is refused) |
| Lights                                   | 64                                  |
| Sources of one light                     | 8, and 128 over all the lights      |
| Openings, nodes of a list, cutaway parts | 500 each                            |

When many lights are on together, the card lights the room with 24 lamps at
most, 4 of them casting shadows: past that, each light keeps one lamp, then
only its glow. The picture stays right on a phone; it is simply less detailed.

The entity ids live in the package, next to the model they belong to: this is
the one card that does not look for Vivid Pilot's entities.

The demonstration package is written by
[`scripts/demo-house-package.mjs`](../../scripts/demo-house-package.mjs)
(`npm run demo:house`), a short example of the format drawn with boxes.

## When something is wrong

The card shows a fixed message (no package at this address, not a zip, a file
missing, a description or a model that cannot be read, a package of another
version, a browser without WebGL, a 3D view the browser closed to take its
memory back) and the technical detail goes to the browser console, prefixed
with `[vivid-cards]`. The list under the view stays usable when the package was
read and only the 3D view is missing.

"The 3D viewer could not be loaded" means the second file of the bundle is
missing beside `vivid-cards.js`: see the manual installation in the
[README](../../README.md#installation).
