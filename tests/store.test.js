import test from 'node:test';
import assert from 'node:assert/strict';
import { AppStore } from '../js/store.js';

test('AppStore initializes with default filters and tracks active filter count', () => {
    const store = new AppStore();
    assert.equal(store.getActiveFilterCount(), 0);

    store.setFilters({ minMagnitude: 4, location: 'myanmar', searchQuery: 'Shan' });
    assert.equal(store.getActiveFilterCount(), 3);

    store.resetFilters();
    assert.equal(store.getActiveFilterCount(), 0);
    assert.equal(store.getState().filters.preset, '30d');
});

test('AppStore.parseUrlParams parses standard and legacy shortcut parameters', () => {
    const store = new AppStore();
    store.parseUrlParams('?minMag=4.5&loc=thailand&preset=7d&q=Chiang&sort=strongest');

    const { filters } = store.getState();
    assert.equal(filters.minMagnitude, 4.5);
    assert.equal(filters.location, 'thailand');
    assert.equal(filters.preset, '7d');
    assert.equal(filters.searchQuery, 'Chiang');
    assert.equal(filters.sortBy, 'strongest');

    const shortcutStore = new AppStore();
    shortcutStore.parseUrlParams('?filter=high');
    assert.equal(shortcutStore.getState().filters.minMagnitude, 4);
    assert.equal(shortcutStore.getState().filters.preset, 'all');
});

test('AppStore.toUrlSearchParams serializes only non-default filters', () => {
    const store = new AppStore();
    assert.equal(store.toUrlSearchParams().toString(), '');

    store.setFilters({
        minMagnitude: 3,
        preset: 'custom',
        startDate: '2026-11-01',
        endDate: '2026-11-15',
        sortBy: 'strongest'
    });

    const params = store.toUrlSearchParams();
    assert.equal(params.get('minMag'), '3');
    assert.equal(params.get('preset'), 'custom');
    assert.equal(params.get('start'), '2026-11-01');
    assert.equal(params.get('end'), '2026-11-15');
    assert.equal(params.get('sort'), 'strongest');
});
