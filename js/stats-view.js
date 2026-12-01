/**
 * StatsView manages the 4 summary KPI cards and interactive quick-select
 * shortcuts for the strongest and most recent earthquakes.
 */

import { t } from './i18n.js';
import { getSeverityByMagnitude, formatRelativeTime } from './utils.js';

export class StatsView {
    constructor(options = {}) {
        this.onSelectEvent = options.onSelectEvent || (() => {});
        this.lastStats = null;
    }

    init() {
        const maxCard = document.getElementById('kpiMaxMagCard');
        const recentCard = document.getElementById('kpiRecentCard');

        if (maxCard) {
            maxCard.addEventListener('click', () => {
                if (this.lastStats?.maxEvent) {
                    this.onSelectEvent(this.lastStats.maxEvent, 'stats');
                }
            });
        }

        if (recentCard) {
            recentCard.addEventListener('click', () => {
                if (this.lastStats?.mostRecent) {
                    this.onSelectEvent(this.lastStats.mostRecent, 'stats');
                }
            });
        }

        return this;
    }

    render(stats, totalRawCount, lang = 'en') {
        this.lastStats = stats;

        const totalEl = document.getElementById('statTotal');
        const subCountEl = document.getElementById('statShowingCount');
        if (totalEl) totalEl.textContent = String(stats.total);
        if (subCountEl) {
            subCountEl.textContent = t(lang, 'statShowingCount', {
                count: stats.total,
                total: totalRawCount
            });
        }

        // Max magnitude KPI
        const maxCard = document.getElementById('kpiMaxMagCard');
        const maxMagEl = document.getElementById('statMaxMag');
        const maxBadgeEl = document.getElementById('statMaxMagBadge');
        if (maxMagEl) {
            maxMagEl.textContent = stats.maxEvent ? `M ${stats.maxMagnitude.toFixed(1)}` : '-';
        }
        if (maxBadgeEl) {
            if (stats.maxEvent) {
                const sev = getSeverityByMagnitude(stats.maxMagnitude);
                maxBadgeEl.textContent = lang === 'th' ? sev.nameTh : sev.nameEn;
                maxBadgeEl.style.backgroundColor = sev.color;
                maxBadgeEl.style.display = 'inline-block';
            } else {
                maxBadgeEl.textContent = '';
                maxBadgeEl.style.display = 'none';
            }
        }
        if (maxCard) {
            maxCard.disabled = !stats.maxEvent;
        }

        // Most recent KPI
        const recentCard = document.getElementById('kpiRecentCard');
        const recentEl = document.getElementById('statRecent');
        const recentSubEl = document.getElementById('statRecentSub');
        if (recentEl) {
            recentEl.textContent = stats.mostRecent
                ? formatRelativeTime(stats.mostRecent.time, lang)
                : '-';
        }
        if (recentSubEl) {
            const recentTitle = stats.mostRecent ? stats.mostRecent.title : '-';
            recentSubEl.textContent = recentTitle;
            recentSubEl.title = stats.mostRecent ? recentTitle : '';
        }
        if (recentCard) {
            recentCard.disabled = !stats.mostRecent;
        }

        // Focal depth range KPI
        const depthEl = document.getElementById('statDepthRange');
        if (depthEl) {
            depthEl.textContent = stats.total > 0
                ? `${stats.minDepth} - ${stats.maxDepth} ${t(lang, 'labelKm')}`
                : '-';
        }
    }
}
