/**
 * Centralized reactive application state store with URL deep-link
 * serialization and safe localStorage persistence.
 */

import { DEFAULT_CONFIG, DEFAULT_FILTERS } from './constants.js';

const VALID_PRESETS = new Set(['24h', '7d', '30d', 'all', 'custom']);
const VALID_SORTS = new Set(['newest', 'strongest']);

function readStorage(key) {
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            return window.localStorage.getItem(key);
        }
    } catch {
        // Ignore storage errors (private mode / SSR / test env)
    }
    return null;
}

function writeStorage(key, value) {
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            window.localStorage.setItem(key, value);
        }
    } catch {
        // Ignore storage quota / security errors
    }
}

export class AppStore {
    constructor(initialState = {}) {
        const savedLang = readStorage(DEFAULT_CONFIG.localStorageKeys.lang);
        const savedTheme = readStorage(DEFAULT_CONFIG.localStorageKeys.theme);
        const prefersDark = typeof window !== 'undefined' &&
            window.matchMedia &&
            window.matchMedia('(prefers-color-scheme: dark)').matches;

        this.state = {
            lang: savedLang === 'en' ? 'en' : 'th',
            theme: savedTheme || (prefersDark ? 'dark' : 'light'),
            rawData: [],
            filteredData: [],
            severityCounts: {},
            selectedEvent: null,
            filters: { ...DEFAULT_FILTERS, ...(initialState.filters || {}) },
            isOfflineCache: false,
            isLoading: false,
            ...initialState
        };

        if (initialState.filters) {
            this.state.filters = { ...DEFAULT_FILTERS, ...initialState.filters };
        }

        this.listeners = new Set();
    }

    getState() {
        return this.state;
    }

    subscribe(listener) {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    notify(changedKeys = []) {
        for (const listener of this.listeners) {
            listener(this.state, changedKeys);
        }
    }

    setState(partial) {
        this.state = { ...this.state, ...partial };
        if ('lang' in partial) {
            writeStorage(DEFAULT_CONFIG.localStorageKeys.lang, partial.lang);
        }
        if ('theme' in partial) {
            writeStorage(DEFAULT_CONFIG.localStorageKeys.theme, partial.theme);
        }
        this.notify(Object.keys(partial));
    }

    setFilters(partialFilters) {
        this.state = {
            ...this.state,
            filters: { ...this.state.filters, ...partialFilters }
        };
        this.notify(['filters']);
    }

    resetFilters() {
        this.state = {
            ...this.state,
            filters: { ...DEFAULT_FILTERS }
        };
        this.notify(['filters']);
    }

    /**
     * Returns the count of filters currently differing from defaults.
     */
    getActiveFilterCount() {
        const { filters } = this.state;
        let count = 0;
        if (filters.preset !== DEFAULT_FILTERS.preset) count++;
        if (filters.location !== DEFAULT_FILTERS.location) count++;
        if (Number(filters.minMagnitude) > 0) count++;
        if (filters.searchQuery && filters.searchQuery.trim() !== '') count++;
        return count;
    }

    /**
     * Parses URL search parameters into filter state (including PWA manifest shortcuts).
     */
    parseUrlParams(searchStr = (typeof window !== 'undefined' ? window.location.search : '')) {
        const params = new URLSearchParams(searchStr);
        const nextFilters = { ...this.state.filters };

        // Support legacy PWA manifest shortcut parameters
        const legacyFilter = params.get('filter');
        if (legacyFilter === 'latest') {
            nextFilters.preset = '24h';
        } else if (legacyFilter === 'high') {
            nextFilters.minMagnitude = 4;
            nextFilters.preset = 'all';
        }

        if (params.has('minMag')) {
            const mag = parseFloat(params.get('minMag'));
            if (!isNaN(mag) && mag >= 0) nextFilters.minMagnitude = mag;
        }
        if (params.has('loc')) {
            const loc = params.get('loc');
            if (loc) nextFilters.location = loc;
        }
        if (params.has('preset')) {
            const preset = params.get('preset');
            if (VALID_PRESETS.has(preset)) nextFilters.preset = preset;
        }
        if (params.has('start')) {
            nextFilters.startDate = params.get('start') || null;
        }
        if (params.has('end')) {
            nextFilters.endDate = params.get('end') || null;
        }
        if (params.has('q')) {
            nextFilters.searchQuery = params.get('q') || '';
        }
        if (params.has('sort')) {
            const sort = params.get('sort');
            if (VALID_SORTS.has(sort)) nextFilters.sortBy = sort;
        }

        this.setFilters(nextFilters);
        return this.state.filters;
    }

    /**
     * Serializes non-default filters into URLSearchParams for deep-linking.
     */
    toUrlSearchParams() {
        const params = new URLSearchParams();
        const { filters } = this.state;

        if (Number(filters.minMagnitude) > 0) {
            params.set('minMag', String(filters.minMagnitude));
        }
        if (filters.location !== DEFAULT_FILTERS.location) {
            params.set('loc', filters.location);
        }
        if (filters.preset !== DEFAULT_FILTERS.preset) {
            params.set('preset', filters.preset);
        }
        if (filters.preset === 'custom') {
            if (filters.startDate) params.set('start', filters.startDate);
            if (filters.endDate) params.set('end', filters.endDate);
        }
        if (filters.searchQuery && filters.searchQuery.trim()) {
            params.set('q', filters.searchQuery.trim());
        }
        if (filters.sortBy && filters.sortBy !== DEFAULT_FILTERS.sortBy) {
            params.set('sort', filters.sortBy);
        }

        return params;
    }
}
