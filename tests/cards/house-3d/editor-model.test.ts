/* ====== Code Summary ======
 * Behaviour tests of the 3D house card editor helpers: the form shows the
 * defaults, and a changed form gives a short config.
 */

import { describe, expect, it } from 'vitest';
import { DEFAULT_HEIGHT } from '../../../src/cards/house-3d/config';
import { applyForm, formData } from '../../../src/cards/house-3d/editor-model';

const TYPE = 'custom:vivid-house-3d-card';

describe('formData', () => {
  it('fills in the defaults without touching what is set', () => {
    expect(formData({ type: TYPE, package: '/local/a.zip', ambience: 'day' })).toEqual({
      type: TYPE,
      package: '/local/a.zip',
      ambience: 'day',
      height: DEFAULT_HEIGHT,
      markers: true,
    });
  });
});

describe('applyForm', () => {
  it('removes the options left at their default, or emptied', () => {
    const config = { type: TYPE, package: '/local/a.zip', name: 'Home' };
    const value = { package: '/local/b.zip', name: '', height: DEFAULT_HEIGHT, ambience: 'auto' };
    expect(applyForm(config, value)).toEqual({ type: TYPE, package: '/local/b.zip' });
  });

  it('keeps the options that differ from their default', () => {
    const value = { package: '/local/a.zip', name: 'Home', height: 480, ambience: 'evening' };
    expect(applyForm({ type: TYPE }, value)).toEqual({ type: TYPE, ...value });
  });

  it('keeps the package address even when it is emptied', () => {
    expect(applyForm({ type: TYPE, package: '/local/a.zip' }, { package: undefined })).toEqual({
      type: TYPE,
      package: '',
    });
  });
});
