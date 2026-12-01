/**
 * EventListView renders the scrollable Seismic Event Feed card below the
 * Earthquake Inspector, supporting Newest/Strongest sorting and bidirectional selection.
 */

import { t } from './i18n.js';
import {
    getSeverityByMagnitude,
    formatBangkokDateTime,
    formatRelativeTime,
    escapeHtml,
    prefersReducedMotion
} from './utils.js';

export class EventListView {
    constructor(containerId, options = {}) {
        this.containerId = containerId;
        this.onSelect = options.onSelect || (() => {});
        this.onSortChange = options.onSortChange || (() => {});
        this.currentData = [];
        this.selectedId = null;
        this.currentLang = options.lang || 'en';
        this.currentSort = 'newest';
    }

    init() {
        const sortNewest = document.getElementById('sortNewest');
        const sortStrongest = document.getElementById('sortStrongest');

        if (sortNewest) {
            sortNewest.addEventListener('click', () => this.onSortChange('newest'));
        }
        if (sortStrongest) {
            sortStrongest.addEventListener('click', () => this.onSortChange('strongest'));
        }

        const container = document.getElementById(this.containerId);
        if (container) {
            container.addEventListener('click', (e) => {
                const row = e.target.closest('.feed-item[data-id]');
                if (!row) return;
                const id = row.getAttribute('data-id');
                const eq = this.currentData.find((item) => item.id === id);
                if (eq) {
                    this.onSelect(eq);
                }
            });
        }

        return this;
    }

    syncSortControls(sortBy) {
        this.currentSort = sortBy;
        const sortNewest = document.getElementById('sortNewest');
        const sortStrongest = document.getElementById('sortStrongest');

        if (sortNewest) {
            const active = sortBy === 'newest';
            sortNewest.classList.toggle('active', active);
            sortNewest.setAttribute('aria-pressed', String(active));
        }
        if (sortStrongest) {
            const active = sortBy === 'strongest';
            sortStrongest.classList.toggle('active', active);
            sortStrongest.setAttribute('aria-pressed', String(active));
        }
    }

    render(earthquakes, selectedId = null, lang = this.currentLang, sortBy = this.currentSort) {
        this.currentData = earthquakes || [];
        this.selectedId = selectedId;
        this.currentLang = lang;
        this.syncSortControls(sortBy);

        const countBadge = document.getElementById('feedCountBadge');
        if (countBadge) {
            countBadge.textContent = String(this.currentData.length);
        }

        const container = document.getElementById(this.containerId);
        if (!container) return;

        if (this.currentData.length === 0) {
            container.innerHTML = `
                <div class="feed-empty-state">
                    <p>${escapeHtml(t(lang, 'noEventsFeed'))}</p>
                </div>
            `;
            return;
        }

        const kmLabel = escapeHtml(t(lang, 'labelKm'));
        const rowsHtml = this.currentData.map((eq) => {
            const severity = getSeverityByMagnitude(eq.magnitude);
            const isActive = eq.id === selectedId;
            const relTime = formatRelativeTime(eq.time, lang);
            const absTime = formatBangkokDateTime(eq.time, 'dd MMM, HH:mm');

            return `
                <button
                    type="button"
                    class="feed-item ${isActive ? 'is-active' : ''}"
                    data-id="${escapeHtml(eq.id)}"
                    style="--item-severity-color: ${severity.color}"
                    ${isActive ? 'aria-current="true"' : ''}
                >
                    <span class="feed-mag" style="color: ${severity.color}; background: ${severity.bgColor}; border-color: ${severity.borderColor}">
                        ${eq.magnitude.toFixed(1)}
                    </span>
                    <span class="feed-body">
                        <span class="feed-title">${escapeHtml(eq.title)}</span>
                        <span class="feed-meta">
                            <span>${escapeHtml(relTime)}</span>
                            <span aria-hidden="true">&bull;</span>
                            <span>${escapeHtml(absTime)}</span>
                            <span aria-hidden="true">&bull;</span>
                            <span>${escapeHtml(eq.depth)} ${kmLabel}</span>
                        </span>
                    </span>
                </button>
            `;
        }).join('');

        container.innerHTML = rowsHtml;
    }

    highlightEvent(id, { scrollIntoView = true } = {}) {
        this.selectedId = id;
        const container = document.getElementById(this.containerId);
        if (!container) return;

        let activeRow = null;
        container.querySelectorAll('.feed-item[data-id]').forEach((row) => {
            const isActive = row.getAttribute('data-id') === id;
            row.classList.toggle('is-active', isActive);
            if (isActive) {
                row.setAttribute('aria-current', 'true');
                activeRow = row;
            } else {
                row.removeAttribute('aria-current');
            }
        });

        if (scrollIntoView && activeRow) {
            activeRow.scrollIntoView({
                block: 'nearest',
                behavior: prefersReducedMotion() ? 'auto' : 'smooth'
            });
        }
    }
}
