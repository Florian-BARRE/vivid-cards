/* ====== Code Summary ======
 * How many lamps the scene lights at once. Every lamp that is on is paid by
 * every pixel, and every lamp that casts shadows takes one of the few
 * textures a phone's graphics card gives a material (16 on many of them):
 * past a bound, the picture would turn black instead of merely slower. So
 * the lights that are on share a fixed number of lamps and of shadows; a
 * light past the budget still glows, it only stops lighting the room. Pure,
 * no 3D here.
 */

/** Lamps lit at once, over the whole scene. */
export const MAX_LIT_LAMPS = 24;
/** Of these, the lamps that cast shadows (one texture each). */
export const MAX_SHADOW_LAMPS = 4;

/**
 * What a light gets: every lamp of it (`full`), one lamp in its middle
 * (`single`), or none (`glow`: its parts still shine, the room is not lit).
 */
export type LampMode = 'full' | 'single' | 'glow';

export interface LampShare {
  mode: LampMode;
  /** Its middle lamp casts the shadows. */
  shadow: boolean;
}

/** A light that is on: its id and the lamps it would light in full. */
export interface LitLight {
  id: string;
  lamps: number;
}

/**
 * Shares the budget between the lights that are on, in the order given.
 * When all their lamps fit, each is lit in full; otherwise each gets one
 * lamp while there are some left. The first lights that light the room
 * cast the shadows.
 */
export function shareLamps(lit: readonly LitLight[]): Map<string, LampShare> {
  const shining = lit.filter((light) => light.lamps > 0);
  const fits = shining.reduce((sum, light) => sum + light.lamps, 0) <= MAX_LIT_LAMPS;
  const shares = new Map<string, LampShare>();
  for (const light of lit) shares.set(light.id, { mode: 'glow', shadow: false });
  shining.slice(0, fits ? shining.length : MAX_LIT_LAMPS).forEach((light, index) => {
    shares.set(light.id, { mode: fits ? 'full' : 'single', shadow: index < MAX_SHADOW_LAMPS });
  });
  return shares;
}
