/* ====== Code Summary ======
 * A made-up house manifest for the tests of the 3D house card: the raw JSON
 * of a `manifest.json` (one light, one plug, one door), and nothing of a
 * real home.
 */

/** A fresh raw manifest, as `JSON.parse` gives it; a test may change its copy. */
export function rawHouseManifest(): Record<string, unknown> {
  return {
    format: 'house-package',
    version: 1,
    name: 'Test studio',
    model: 'model.glb',
    view: { polarDegrees: 50, azimuthDegrees: 20 },
    sun: { azimuthDegrees: -60, elevationDegrees: 30 },
    cutaway: [{ node: 'wall-front', point: [0, 1, 2], outward: [0, 0, 1] }],
    rooms: [
      { id: 'studio', name: 'Test studio', bounds: { min: [-2, 0, -2], max: [2, 2.4, 2] } },
      { id: 'hall', name: 'Test hall', bounds: { min: [2, 0, -1], max: [3.5, 2.6, 1] } },
    ],
    lights: [
      {
        id: 'strip',
        name: 'Strip',
        room: 'studio',
        kind: 'strip',
        entity: 'light.test_strip',
        colour: '#ffb060',
        glowNodes: ['strip'],
        clickNodes: ['strip'],
        sources: [[0, 1, 0]],
      },
      {
        id: 'plug',
        name: 'Plug lamp',
        entity: 'switch.test_plug',
        colour: '#ffffff',
        glowNodes: [],
        clickNodes: ['lamp'],
        sources: [],
      },
    ],
    openings: [
      {
        id: 'door',
        name: 'Door',
        entity: 'binary_sensor.test_door',
        parts: [{ node: 'door-hinge', axis: 'y', openDegrees: -75 }],
      },
    ],
  };
}
