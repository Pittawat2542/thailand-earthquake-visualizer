/**
 * DetailsView renders the Earthquake Inspector card with a visual Focal Depth Gauge,
 * severity dial, copyable coordinates, external links, and bilingual safety guidance.
 */

import { t } from './i18n.js';
import {
    getSeverityByMagnitude,
    getDepthClassification,
    formatBangkokDateTime,
    formatUtcDateTime,
    formatCoordinates,
    escapeHtml,
    safeExternalUrl
} from './utils.js';

export class DetailsView {
    constructor(containerId, options = {}) {
        this.containerId = containerId;
        this.options = options;
        this.currentLang = options.lang || 'en';
        this.onCopyCoordinates = options.onCopyCoordinates || (() => {});
        this.currentEarthquake = null;
    }

    render(earthquake = null, lang = this.currentLang) {
        this.currentLang = lang;
        this.currentEarthquake = earthquake;
        const container = document.getElementById(this.containerId);
        if (!container) return;

        if (!earthquake) {
            container.innerHTML = `
                <div class="inspector-empty-state">
                    <div class="empty-icon-pulse" aria-hidden="true">
                        <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                            <circle cx="12" cy="12" r="10"/>
                            <polyline points="12 6 12 12 16 14"/>
                        </svg>
                    </div>
                    <div class="empty-title">${escapeHtml(t(lang, 'detailsTitle'))}</div>
                    <p class="empty-desc">${escapeHtml(t(lang, 'noSelectionPrompt'))}</p>
                </div>
            `;
            return;
        }

        const severity = getSeverityByMagnitude(earthquake.magnitude);
        const depthInfo = getDepthClassification(earthquake.depth, lang);
        const bangkokTime = formatBangkokDateTime(earthquake.time, 'dd MMM yyyy, HH:mm:ss');
        const utcTime = formatUtcDateTime(earthquake.time);
        const coordString = formatCoordinates(earthquake.latitude, earthquake.longitude, 4);
        const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${earthquake.latitude},${earthquake.longitude}`)}`;
        const tmdUrl = safeExternalUrl(earthquake.link);

        // Depth gauge position on a 0 - 350 km scale
        const depthKm = Math.max(0, Number(earthquake.depth) || 0);
        const depthPercent = Math.min(98, Math.max(2, (depthKm / 350) * 100));

        // Extract safety guidance
        let safetyText = lang === 'th' ? severity.adviceTh : severity.adviceEn;
        if (earthquake.description) {
            if (lang === 'th' && earthquake.description.includes('[TH]')) {
                const match = earthquake.description.match(/\[TH\](.*?)(?=\[EN\]|$)/s);
                if (match) safetyText = match[1].replace(/^.*?คำแนะนำความปลอดภัย:\s*/, '').trim();
            } else if (lang === 'en' && earthquake.description.includes('[EN]')) {
                const match = earthquake.description.match(/\[EN\](.*?)(?=\[TH\]|$)/s);
                if (match) safetyText = match[1].replace(/^.*?SAFETY ADVICE:\s*/i, '').trim();
            }
        }

        const severityLabel = lang === 'th' ? severity.nameTh : severity.nameEn;

        container.innerHTML = `
            <div class="inspector-card">
                <div class="inspector-header">
                    <div class="magnitude-gauge" style="border-color: ${severity.borderColor}; background: ${severity.bgColor}">
                        <div class="mag-val" style="color: ${severity.color}">M ${earthquake.magnitude.toFixed(1)}</div>
                        <div class="mag-class" style="background-color: ${severity.color}">
                            ${escapeHtml(severityLabel)}
                        </div>
                    </div>
                    <div class="inspector-headline">
                        <div class="inspector-badge">${escapeHtml(t(lang, 'detailsTitle'))}</div>
                        <h3 class="inspector-location">${escapeHtml(earthquake.title)}</h3>
                        <div class="inspector-time-primary">${escapeHtml(bangkokTime)} (GMT+7)</div>
                    </div>
                </div>

                <div class="inspector-grid">
                    <div class="grid-cell">
                        <span class="cell-label">${escapeHtml(t(lang, 'labelDepth'))}</span>
                        <div class="cell-value-group">
                            <span class="cell-val tabular-val">${escapeHtml(earthquake.depth)} ${escapeHtml(t(lang, 'labelKm'))}</span>
                            <span class="depth-badge" style="color: ${depthInfo.color}">${escapeHtml(depthInfo.label)}</span>
                        </div>
                        <div class="depth-gauge-wrap" aria-hidden="true">
                            <div class="depth-gauge-track">
                                <span class="depth-seg depth-seg--shallow" style="width: 20%"></span>
                                <span class="depth-seg depth-seg--mid" style="width: 65.7%"></span>
                                <span class="depth-seg depth-seg--deep" style="width: 14.3%"></span>
                                <span class="depth-gauge-marker" style="left: ${depthPercent.toFixed(1)}%; background-color: ${depthInfo.color}"></span>
                            </div>
                            <div class="depth-scale-labels">
                                <span>0 (${escapeHtml(t(lang, 'depthScaleShallow'))})</span>
                                <span>70</span>
                                <span>300+ km (${escapeHtml(t(lang, 'depthScaleDeep'))})</span>
                            </div>
                        </div>
                    </div>

                    <div class="grid-cell">
                        <span class="cell-label">${escapeHtml(t(lang, 'labelCoordinates'))}</span>
                        <div class="cell-value-group">
                            <span class="cell-val coords-val">${escapeHtml(coordString)}</span>
                            <button type="button" class="btn-copy-coords" id="btnCopyCoords" title="${escapeHtml(t(lang, 'copyCoordinates'))}">
                                <svg class="copy-icon" xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                                <span>${escapeHtml(t(lang, 'copyCoordinates'))}</span>
                            </button>
                        </div>
                    </div>

                    <div class="grid-cell">
                        <span class="cell-label">${escapeHtml(t(lang, 'labelDateTimeUtc'))}</span>
                        <span class="cell-val utc-val">${escapeHtml(utcTime)}</span>
                    </div>

                    <div class="grid-cell external-links-cell">
                        <span class="cell-label">${escapeHtml(t(lang, 'quickLinksLabel'))}</span>
                        <div class="external-links">
                            <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" class="ext-btn gmaps-btn">
                                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                                ${escapeHtml(t(lang, 'viewOnGoogleMaps'))}
                            </a>
                            ${tmdUrl ? `
                                <a href="${escapeHtml(tmdUrl)}" target="_blank" rel="noopener noreferrer" class="ext-btn tmd-btn">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                                    ${escapeHtml(t(lang, 'viewTmdReport'))}
                                </a>
                            ` : ''}
                        </div>
                    </div>
                </div>

                <div class="safety-advisory-box" style="border-left: 4px solid ${severity.color}; background: ${severity.bgColor}">
                    <div class="advisory-title" style="color: ${severity.color}">
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                        <span>${escapeHtml(t(lang, 'labelSafetyAdvice'))} &bull; ${escapeHtml(severityLabel)}</span>
                    </div>
                    <p class="advisory-content">${escapeHtml(safetyText)}</p>
                </div>
            </div>
        `;

        const copyBtn = document.getElementById('btnCopyCoords');
        if (copyBtn) {
            copyBtn.addEventListener('click', () => {
                navigator.clipboard?.writeText(coordString).then(() => {
                    const span = copyBtn.querySelector('span');
                    if (span) {
                        const orig = span.textContent;
                        span.textContent = t(lang, 'copied');
                        copyBtn.classList.add('is-copied');
                        setTimeout(() => {
                            span.textContent = orig;
                            copyBtn.classList.remove('is-copied');
                        }, 1800);
                    }
                    this.onCopyCoordinates(coordString);
                }).catch(() => {});
            });
        }
    }
}
