/* ====== Code Summary ======
 * The pure part of the 3D house card editor: the fields of its form, what
 * the form shows for a config (defaults filled in) and the config a changed
 * form gives (options left at their default, or emptied, are removed so the
 * YAML stays short).
 */

import type { HouseStringKey } from '../../i18n/house';
import { AMBIENCES, DEFAULT_HEIGHT, MAX_HEIGHT, MIN_HEIGHT } from './config';

/** One option of the card, as an `ha-form` schema entry with its label. */
export interface EditorField {
  name: string;
  label: HouseStringKey;
  helper?: HouseStringKey;
  /** An `ha-form` selector; `options` makes a dropdown instead. */
  selector: Record<string, unknown>;
  options?: { value: string; label: HouseStringKey }[];
  /** Value shown when the option is not set; writing it back removes the option. */
  default?: unknown;
  /** A required option is never removed, even empty. */
  required?: boolean;
}

export const EDITOR_FIELDS: readonly EditorField[] = [
  {
    name: 'package',
    label: 'option_package',
    helper: 'option_package_helper',
    selector: { text: {} },
    required: true,
  },
  { name: 'name', label: 'option_name', selector: { text: {} } },
  {
    name: 'height',
    label: 'option_height',
    selector: {
      number: {
        min: MIN_HEIGHT,
        max: MAX_HEIGHT,
        step: 10,
        mode: 'box',
        unit_of_measurement: 'px',
      },
    },
    default: DEFAULT_HEIGHT,
  },
  {
    name: 'ambience',
    label: 'option_ambience',
    selector: {},
    options: AMBIENCES.map((value) => ({ value, label: `ambience_${value}` as const })),
    default: 'auto',
  },
  { name: 'markers', label: 'option_markers', selector: { boolean: {} }, default: true },
];

/** What the form shows: the config, with the default of each option left out. */
export function formData(config: Record<string, unknown>): Record<string, unknown> {
  const data = { ...config };
  for (const field of EDITOR_FIELDS) {
    if (data[field.name] === undefined && field.default !== undefined) {
      data[field.name] = field.default;
    }
  }
  return data;
}

/** The config after the form changed, without the options at their default. */
export function applyForm(
  config: Record<string, unknown>,
  value: Record<string, unknown>,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...config, ...value };
  for (const field of EDITOR_FIELDS) {
    const current = next[field.name];
    const empty = current === undefined || current === null || current === '';
    if (field.required) {
      if (empty) next[field.name] = '';
      continue;
    }
    if (empty || current === field.default) delete next[field.name];
  }
  return next;
}
