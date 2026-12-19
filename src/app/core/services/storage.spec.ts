import { readStored, store } from './storage';

describe('storage helpers', () => {
  beforeEach(() => localStorage.clear());

  it('keep values and survive a blocked storage', () => {
    store('k', 'v');
    expect(readStored('k')).toBe('v');
    expect(readStored('missing')).toBeNull();
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readStored('k')).toBeNull();
    spy.mockRestore();
  });
});
