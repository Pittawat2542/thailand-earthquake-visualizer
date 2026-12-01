/**
 * FilterBar manages date presets, custom date pickers, region/location dropdown,
 * magnitude filter, debounced text search, interactive Richter legend pills,
 * and active filter status synchronization.
 */

import { t } from './i18n.js';
import { debounce } from './utils.js';

export class FilterBar {
    constructor(options = {}) {
        this.onFilterChange = options.onFilterChange || (() => {});
        this.onReset = options.onReset || (() => {});
        this.currentFilters = {};
        this.currentLang = 'en';
        this.populatedLocationSignature = '';
    }

    init() {
        // Date presets
        document.querySelectorAll('.preset-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                const preset = btn.getAttribute('data-preset');
                this.onFilterChange({ preset });
            });
        });

        // Custom date inputs
        const startDateInput = document.getElementById('startDate');
        const endDateInput = document.getElementById('endDate');
        if (startDateInput) {
            startDateInput.addEventListener('change', (e) => {
                this.onFilterChange({ preset: 'custom', startDate: e.target.value || null });
            });
        }
        if (endDateInput) {
            endDateInput.addEventListener('change', (e) => {
                this.onFilterChange({ preset: 'custom', endDate: e.target.value || null });
            });
        }

        // Location select
        const locationSelect = document.getElementById('locationFilter');
        if (locationSelect) {
            locationSelect.addEventListener('change', (e) => {
                this.onFilterChange({ location: e.target.value });
            });
        }

        // Magnitude select
        const magnitudeSelect = document.getElementById('magnitudeFilter');
        if (magnitudeSelect) {
            magnitudeSelect.addEventListener('change', (e) => {
                this.onFilterChange({ minMagnitude: parseFloat(e.target.value) || 0 });
            });
        }

        // Search input + clear button
        const searchInput = document.getElementById('searchInput');
        const clearBtn = document.getElementById('btnClearSearch');
        if (searchInput) {
            const debouncedSearch = debounce((val) => {
                this.onFilterChange({ searchQuery: val });
            }, 220);

            searchInput.addEventListener('input', (e) => {
                this.toggleClearButton(e.target.value);
                debouncedSearch(e.target.value);
            });
        }
        if (clearBtn && searchInput) {
            clearBtn.addEventListener('click', () => {
                searchInput.value = '';
                this.toggleClearButton('');
                this.onFilterChange({ searchQuery: '' });
                searchInput.focus();
            });
        }

        // Reset filters button
        const resetBtn = document.getElementById('btnResetFilters');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => this.onReset());
        }

        // Interactive Richter legend pills
        document.querySelectorAll('.legend-item').forEach((item) => {
            item.addEventListener('click', () => {
                const clickedMin = parseFloat(item.getAttribute('data-min-mag')) || 0;
                const currentMin = Number(this.currentFilters.minMagnitude) || 0;
                const nextMin = (clickedMin > 0 && currentMin === clickedMin) ? 0 : clickedMin;
                this.onFilterChange({ minMagnitude: nextMin });
            });
        });

        return this;
    }

    toggleClearButton(val) {
        const clearBtn = document.getElementById('btnClearSearch');
        const kbdHint = document.getElementById('searchKbdHint');
        const hasVal = Boolean(val && val.trim().length > 0);
        if (clearBtn) {
            clearBtn.classList.toggle('is-hidden', !hasVal);
        }
        if (kbdHint) {
            kbdHint.classList.toggle('is-hidden', hasVal);
        }
    }

    populateLocations(uniqueLocations, selectedLocation) {
        const select = document.getElementById('locationFilter');
        if (!select || !Array.isArray(uniqueLocations)) return;

        const topLocations = uniqueLocations.slice(0, 12);
        const signature = topLocations.map((l) => `${l.name}:${l.count}`).join('|');

        if (signature !== this.populatedLocationSignature) {
            // Preserve the 3 static regional options (all, myanmar, thailand)
            while (select.options.length > 3) {
                select.remove(3);
            }

            topLocations.forEach((loc) => {
                const opt = document.createElement('option');
                opt.value = loc.name;
                opt.textContent = `${loc.name} (${loc.count})`;
                select.appendChild(opt);
            });
            this.populatedLocationSignature = signature;
        }

        if (selectedLocation) {
            select.value = selectedLocation;
        }
    }

    syncFromState({ filters, uniqueLocations, severityCounts, activeFilterCount, lang }) {
        this.currentFilters = filters;
        this.currentLang = lang;

        // Date presets & custom inputs
        document.querySelectorAll('.preset-btn').forEach((btn) => {
            const isActive = btn.getAttribute('data-preset') === filters.preset;
            btn.classList.toggle('active', isActive);
            btn.setAttribute('aria-pressed', String(isActive));
        });

        const customInputs = document.getElementById('customDateInputs');
        if (customInputs) {
            customInputs.classList.toggle('is-hidden', filters.preset !== 'custom');
        }

        const startInput = document.getElementById('startDate');
        const endInput = document.getElementById('endDate');
        if (startInput && filters.startDate !== undefined) {
            startInput.value = filters.startDate || '';
        }
        if (endInput && filters.endDate !== undefined) {
            endInput.value = filters.endDate || '';
        }

        // Location dropdown
        this.populateLocations(uniqueLocations, filters.location);
        const locSelect = document.getElementById('locationFilter');
        if (locSelect && locSelect.value !== filters.location) {
            locSelect.value = filters.location;
        }

        // Magnitude dropdown
        const magSelect = document.getElementById('magnitudeFilter');
        if (magSelect) {
            magSelect.value = String(filters.minMagnitude || 0);
        }

        // Search input
        const searchInput = document.getElementById('searchInput');
        if (searchInput && searchInput !== document.activeElement) {
            searchInput.value = filters.searchQuery || '';
        }
        this.toggleClearButton(filters.searchQuery || '');

        // Legend pills (counts + active state)
        const currentMin = Number(filters.minMagnitude) || 0;
        document.querySelectorAll('.legend-item').forEach((item) => {
            const sevKey = item.getAttribute('data-severity');
            const minMag = parseFloat(item.getAttribute('data-min-mag')) || 0;
            const isActive = minMag > 0 && currentMin === minMag;

            item.classList.toggle('active', isActive);
            item.setAttribute('aria-pressed', String(isActive));

            const countEl = item.querySelector('.legend-count');
            if (countEl && severityCounts) {
                countEl.textContent = String(severityCounts[sevKey] ?? 0);
            }
        });

        // Reset button & active filter badge
        const badge = document.getElementById('activeFilterBadge');
        if (badge) {
            if (activeFilterCount > 0) {
                badge.textContent = t(lang, 'activeFiltersCount', { count: activeFilterCount });
                badge.classList.remove('is-hidden');
            } else {
                badge.classList.add('is-hidden');
            }
        }
    }
}
