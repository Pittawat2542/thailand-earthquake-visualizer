/**
 * Application controller for Thailand Earthquake Visualizer.
 * Coordinates AppStore, DataService, and view components with
 * keyboard navigation, URL deep-linking, localization, and theme support.
 */

import { DEFAULT_CONFIG } from './constants.js';
import { AppStore } from './store.js';
import { t, applyTranslationsToDom } from './i18n.js';
import { DataService } from './data-service.js';
import { StatsView } from './stats-view.js';
import { FilterBar } from './filter-bar.js';
import { MapView } from './map-view.js';
import { TimelineView } from './timeline-view.js';
import { DetailsView } from './details-view.js';
import { EventListView } from './event-list-view.js';
import { formatBangkokDateTime } from './utils.js';

export class App {
    constructor() {
        this.store = new AppStore();
        this.dataService = new DataService();
        this.statsView = null;
        this.filterBar = null;
        this.mapView = null;
        this.timelineView = null;
        this.detailsView = null;
        this.eventListView = null;
        this.refreshTimer = null;
        this.toastTimer = null;
    }

    async init() {
        const { theme, lang } = this.store.getState();

        // Apply theme immediately to prevent flashing
        this.applyTheme(theme);

        // Parse deep-linked URL query parameters
        this.store.parseUrlParams();

        // Initialize modular views
        this.statsView = new StatsView({
            onSelectEvent: (eq, src) => this.selectEvent(eq, src)
        }).init();

        this.filterBar = new FilterBar({
            onFilterChange: (partial) => {
                this.store.setFilters(partial);
                this.applyFilters(true);
            },
            onReset: () => this.resetFilters()
        }).init();

        this.mapView = new MapView('map', {
            theme,
            lang,
            onSelect: (eq) => this.selectEvent(eq, 'map'),
            onResetFilters: () => this.resetFilters()
        }).init();

        this.timelineView = new TimelineView('timeline', {
            lang,
            theme,
            onSelect: (eq) => this.selectEvent(eq, 'timeline'),
            onResetFilters: () => this.resetFilters()
        }).init();

        this.detailsView = new DetailsView('detailsContent', {
            lang,
            onCopyCoordinates: () => {
                this.showToast(t(this.store.getState().lang, 'copied'), 'success');
            }
        });

        this.eventListView = new EventListView('eventListContent', {
            lang,
            onSelect: (eq) => this.selectEvent(eq, 'feed'),
            onSortChange: (sortBy) => {
                this.store.setFilters({ sortBy });
                this.applyFilters(true);
            }
        }).init();

        this.bindGlobalEvents();
        this.applyLanguage(lang);

        await this.refreshData(false);

        this.refreshTimer = setInterval(() => {
            this.refreshData(false);
        }, DEFAULT_CONFIG.autoRefreshIntervalMs);
    }

    async refreshData(showFeedback = true) {
        const refreshBtn = document.getElementById('btnRefresh');
        if (refreshBtn) refreshBtn.classList.add('is-spinning');

        try {
            const rawData = await this.dataService.loadData();
            this.store.setState({
                rawData,
                isOfflineCache: this.dataService.loadedFromCache
            });

            this.updateOfflineBadge();
            this.applyFilters(false);
            this.updateHeaderTime();

            const { selectedEvent, filteredData, lang } = this.store.getState();
            if (!selectedEvent && filteredData.length > 0) {
                this.selectEvent(filteredData[0], 'init');
            }

            if (showFeedback) {
                const msgKey = this.dataService.loadedFromCache ? 'refreshError' : 'refreshSuccess';
                this.showToast(t(lang, msgKey), this.dataService.loadedFromCache ? 'warn' : 'success');
            }
        } catch (err) {
            console.error('[App] Error refreshing data:', err);
            if (showFeedback) {
                this.showToast(t(this.store.getState().lang, 'loadingError'), 'warn');
            }
        } finally {
            if (refreshBtn) {
                setTimeout(() => refreshBtn.classList.remove('is-spinning'), 500);
            }
        }
    }

    updateOfflineBadge() {
        const badge = document.getElementById('offlineCacheBadge');
        if (badge) {
            badge.classList.toggle('is-hidden', !this.store.getState().isOfflineCache);
        }
    }

    applyFilters(updateUrl = true) {
        const { rawData, filters, lang, selectedEvent } = this.store.getState();
        const filteredData = this.dataService.filterData(rawData, filters);
        const severityCounts = this.dataService.calculateSeverityCounts(rawData, filters);
        const stats = this.dataService.calculateStats(filteredData);

        this.store.setState({ filteredData, severityCounts });

        // Resolve active selection inside the filtered set
        let nextSelected = selectedEvent;
        if (nextSelected) {
            const stillVisible = filteredData.some((eq) => eq.id === nextSelected.id);
            if (!stillVisible) {
                nextSelected = filteredData[0] || null;
            }
        } else if (filteredData.length > 0) {
            nextSelected = filteredData[0];
        }

        const selectedId = nextSelected ? nextSelected.id : null;

        this.filterBar?.syncFromState({
            filters,
            uniqueLocations: this.dataService.uniqueLocations,
            severityCounts,
            activeFilterCount: this.store.getActiveFilterCount(),
            lang
        });

        this.statsView?.render(stats, rawData.length, lang);
        this.mapView?.renderMarkers(filteredData, selectedId);
        this.timelineView?.render(filteredData, selectedId, true, true);
        this.eventListView?.render(filteredData, selectedId, lang, filters.sortBy);

        if (nextSelected !== selectedEvent) {
            this.selectEvent(nextSelected, 'filter');
        } else {
            this.detailsView?.render(nextSelected, lang);
        }

        if (updateUrl) {
            this.syncUrlParams();
        }
    }

    selectEvent(event, source = 'user') {
        this.store.setState({ selectedEvent: event });
        const { lang } = this.store.getState();
        const id = event ? event.id : null;

        this.detailsView?.render(event, lang);

        if (this.mapView && source !== 'map') {
            this.mapView.selectMarker(id, {
                pan: source !== 'init' && source !== 'filter',
                openPopup: source !== 'init' && source !== 'filter'
            });
        }

        if (this.timelineView && source !== 'timeline') {
            this.timelineView.highlightPoint(id);
        }

        if (this.eventListView) {
            this.eventListView.highlightEvent(id, {
                scrollIntoView: source !== 'feed' && source !== 'init' && source !== 'filter'
            });
        }

        if (window.innerWidth < 768 && source !== 'init' && source !== 'filter' && event) {
            const inspector = document.getElementById('detailsSection');
            if (inspector) {
                inspector.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        }
    }

    updateHeaderTime() {
        const lastUpdateEl = document.getElementById('lastUpdate');
        const { lang } = this.store.getState();
        const time = this.dataService.lastUpdated || new Date();
        const formatted = formatBangkokDateTime(time, 'dd MMM yyyy, HH:mm:ss');
        if (lastUpdateEl) {
            lastUpdateEl.textContent = `${t(lang, 'lastUpdate')} ${formatted} (GMT+7)`;
        }
    }

    applyLanguage(lang) {
        this.store.setState({ lang });
        document.documentElement.lang = lang;

        const btnTh = document.getElementById('langTh');
        const btnEn = document.getElementById('langEn');
        if (btnTh && btnEn) {
            btnTh.classList.toggle('active', lang === 'th');
            btnTh.setAttribute('aria-pressed', String(lang === 'th'));
            btnEn.classList.toggle('active', lang === 'en');
            btnEn.setAttribute('aria-pressed', String(lang === 'en'));
        }

        applyTranslationsToDom(lang);

        const { rawData, filteredData, selectedEvent, severityCounts, filters, theme } = this.store.getState();
        const stats = this.dataService.calculateStats(filteredData);

        this.updateThemeToggleButton(theme, lang);
        this.detailsView?.render(selectedEvent, lang);
        this.timelineView?.setLanguage(lang);
        this.mapView?.setLanguage(lang);
        this.statsView?.render(stats, rawData.length, lang);
        this.eventListView?.render(filteredData, selectedEvent?.id || null, lang, filters.sortBy);
        this.filterBar?.syncFromState({
            filters,
            uniqueLocations: this.dataService.uniqueLocations,
            severityCounts,
            activeFilterCount: this.store.getActiveFilterCount(),
            lang
        });
        this.updateHeaderTime();
    }

    updateThemeToggleButton(theme, lang) {
        const themeBtn = document.getElementById('btnThemeToggle');
        if (!themeBtn) return;

        const isDark = theme === 'dark';
        const label = t(lang, isDark ? 'switchToLight' : 'switchToDark');
        themeBtn.setAttribute('aria-label', label);
        themeBtn.setAttribute('title', label);
        themeBtn.innerHTML = isDark
            ? `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`
            : `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
    }

    applyTheme(theme) {
        this.store.setState({ theme });
        const { lang } = this.store.getState();
        document.documentElement.setAttribute('data-theme', theme);

        const metaTheme = document.querySelector('meta[name="theme-color"]');
        if (metaTheme) {
            metaTheme.setAttribute('content', theme === 'dark' ? '#0b0f19' : '#f8fafc');
        }

        this.updateThemeToggleButton(theme, lang);

        this.mapView?.setTheme(theme);
        if (this.timelineView) {
            this.timelineView.currentTheme = theme;
        }
    }

    resetFilters() {
        this.store.resetFilters();
        this.applyFilters(true);
    }

    syncUrlParams() {
        const params = this.store.toUrlSearchParams();
        const query = params.toString();
        const newUrl = window.location.pathname + (query ? `?${query}` : '');
        window.history.replaceState({}, '', newUrl);
    }

    showToast(message, type = 'info') {
        const region = document.getElementById('toastRegion');
        if (!region) return;

        region.innerHTML = '';
        const pill = document.createElement('div');
        pill.className = `toast-pill toast-pill--${type}`;
        pill.textContent = message;
        region.appendChild(pill);
        region.classList.add('is-visible');

        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => {
            region.classList.remove('is-visible');
        }, 2600);
    }

    bindGlobalEvents() {
        document.getElementById('langTh')?.addEventListener('click', () => this.applyLanguage('th'));
        document.getElementById('langEn')?.addEventListener('click', () => this.applyLanguage('en'));

        document.getElementById('btnThemeToggle')?.addEventListener('click', () => {
            const nextTheme = this.store.getState().theme === 'dark' ? 'light' : 'dark';
            this.applyTheme(nextTheme);
        });

        document.getElementById('btnRefresh')?.addEventListener('click', () => this.refreshData(true));

        // Keyboard shortcuts
        window.addEventListener('keydown', (e) => {
            const tag = e.target?.tagName;
            const isEditable = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable;

            if (e.key === '/' && !isEditable) {
                e.preventDefault();
                document.getElementById('searchInput')?.focus();
                return;
            }

            if (e.key === 'Escape') {
                if (tag === 'INPUT' && e.target.id === 'searchInput') {
                    e.target.blur();
                } else {
                    this.selectEvent(null, 'keyboard');
                }
                return;
            }

            if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !isEditable) {
                const { filteredData, selectedEvent } = this.store.getState();
                if (!filteredData || filteredData.length === 0) return;

                e.preventDefault();
                const currentIndex = selectedEvent
                    ? filteredData.findIndex((eq) => eq.id === selectedEvent.id)
                    : -1;
                const delta = e.key === 'ArrowDown' ? 1 : -1;
                const nextIndex = currentIndex === -1
                    ? 0
                    : Math.max(0, Math.min(filteredData.length - 1, currentIndex + delta));
                this.selectEvent(filteredData[nextIndex], 'keyboard');
            }
        });
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const app = new App();
    app.init();
    window.__EARTHQUAKE_APP__ = app;
});
