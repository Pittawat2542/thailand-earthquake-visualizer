/**
 * MapView manages the Leaflet interactive map using the Canvas renderer
 * for smooth 60fps marker performance, concentric seismic ripple highlights,
 * theme switching, and bidirectional selection sync.
 */

import { MAP_TILES, DEFAULT_CONFIG } from './constants.js';
import { t } from './i18n.js';
import {
    getSeverityByMagnitude,
    calculatePointRadius,
    formatBangkokDateTime,
    formatCoordinates,
    escapeHtml,
    prefersReducedMotion
} from './utils.js';

export class MapView {
    constructor(containerId, options = {}) {
        this.containerId = containerId;
        this.options = options;
        this.map = null;
        this.tileLayer = null;
        this.markerLayer = null;
        this.highlightLayer = null;
        this.markersMap = new Map();
        this.currentData = [];
        this.selectedId = null;
        this.currentTheme = options.theme || 'dark';
        this.currentLang = options.lang || 'en';
        this.onSelect = options.onSelect || (() => {});
        this.onHover = options.onHover || (() => {});
        this.onResetFilters = options.onResetFilters || (() => {});
        this.canvasRenderer = null;
    }

    init() {
        const container = document.getElementById(this.containerId);
        if (!container || typeof L === 'undefined') return this;

        this.canvasRenderer = L.canvas({ padding: 0.5 });

        this.map = L.map(this.containerId, {
            center: DEFAULT_CONFIG.mapCenter,
            zoom: DEFAULT_CONFIG.mapZoom,
            zoomControl: false,
            renderer: this.canvasRenderer,
            preferCanvas: true
        });

        L.control.zoom({ position: 'topright' }).addTo(this.map);

        const tileConfig = MAP_TILES.osm;
        this.tileLayer = L.tileLayer(tileConfig.url, {
            attribution: tileConfig.attribution,
            maxZoom: tileConfig.maxZoom || 19
        }).addTo(this.map);

        this.markerLayer = L.layerGroup().addTo(this.map);
        this.highlightLayer = L.layerGroup().addTo(this.map);

        const fitBtn = document.getElementById('btnFitMap');
        if (fitBtn) {
            fitBtn.addEventListener('click', () => this.fitAllMarkers());
        }

        const mapEmptyReset = document.getElementById('btnMapEmptyReset');
        if (mapEmptyReset) {
            mapEmptyReset.addEventListener('click', () => this.onResetFilters());
        }

        return this;
    }

    getDefaultStrokeColor() {
        return this.currentTheme === 'dark' ? '#0f172a' : '#ffffff';
    }

    getSelectedStrokeColor() {
        return this.currentTheme === 'dark' ? '#ffffff' : '#0f172a';
    }

    setTheme(theme) {
        this.currentTheme = theme;
        const defaultStroke = this.getDefaultStrokeColor();
        const selectedStroke = this.getSelectedStrokeColor();

        this.markersMap.forEach(({ marker }, id) => {
            marker.setStyle({
                color: id === this.selectedId ? selectedStroke : defaultStroke
            });
        });
    }

    setLanguage(lang) {
        this.currentLang = lang;
        this.updateEventBadge(this.currentData.length);
        this.markersMap.forEach(({ marker, eq }) => {
            marker.setPopupContent(this.buildPopupHtml(eq));
        });
    }

    updateEventBadge(count) {
        const badge = document.getElementById('mapEventCount');
        if (badge) {
            badge.textContent = t(this.currentLang, 'eventsPlotted', { count });
        }
    }

    buildPopupHtml(eq) {
        const severity = getSeverityByMagnitude(eq.magnitude);
        const depthLabel = escapeHtml(t(this.currentLang, 'tooltipDepth'));
        const coordsLabel = escapeHtml(t(this.currentLang, 'tooltipCoords'));
        const kmLabel = escapeHtml(t(this.currentLang, 'labelKm'));

        return `
            <div class="map-popup-card">
                <div class="popup-header">
                    <span class="popup-badge" style="background-color: ${severity.color}">
                        M ${eq.magnitude.toFixed(1)}
                    </span>
                    <span class="popup-time">${escapeHtml(formatBangkokDateTime(eq.time, 'dd/MM/yy HH:mm'))}</span>
                </div>
                <div class="popup-title">${escapeHtml(eq.title)}</div>
                <div class="popup-meta">
                    <span>${depthLabel}: <strong>${escapeHtml(eq.depth)} ${kmLabel}</strong></span> &bull;
                    <span>${coordsLabel}: <strong>${escapeHtml(formatCoordinates(eq.latitude, eq.longitude, 2))}</strong></span>
                </div>
            </div>
        `;
    }

    renderMarkers(earthquakes, selectedId = null) {
        this.currentData = earthquakes || [];
        this.selectedId = selectedId;
        this.updateEventBadge(this.currentData.length);

        const emptyEl = document.getElementById('mapEmptyState');
        if (emptyEl) {
            emptyEl.classList.toggle('is-hidden', this.currentData.length > 0);
        }

        if (!this.map) return;

        this.markerLayer.clearLayers();
        this.highlightLayer.clearLayers();
        this.markersMap.clear();

        if (this.currentData.length === 0) return;

        const isMobile = window.innerWidth < 768;
        const defaultStroke = this.getDefaultStrokeColor();

        this.currentData.forEach((eq) => {
            const severity = getSeverityByMagnitude(eq.magnitude);
            const baseRadius = calculatePointRadius(eq.magnitude, isMobile);
            const isSelected = selectedId === eq.id;

            const marker = L.circleMarker([eq.latitude, eq.longitude], {
                renderer: this.canvasRenderer,
                radius: isSelected ? baseRadius + 3 : baseRadius,
                fillColor: severity.color,
                color: isSelected ? this.getSelectedStrokeColor() : defaultStroke,
                weight: isSelected ? 3 : 1.5,
                opacity: 1,
                fillOpacity: isSelected ? 0.96 : 0.82
            });

            marker.bindPopup(this.buildPopupHtml(eq), {
                className: 'custom-leaflet-popup',
                offset: [0, -4]
            });

            marker.on('click', () => {
                this.selectMarker(eq.id, { pan: false, openPopup: true });
                this.onSelect(eq);
            });

            marker.on('mouseover', () => {
                this.onHover(eq);
            });

            marker.addTo(this.markerLayer);
            this.markersMap.set(eq.id, { marker, eq, baseRadius });

            if (isSelected) {
                marker.bringToFront();
                this.drawHighlightRing(eq);
            }
        });

        this.fitAllMarkers();
    }

    fitAllMarkers() {
        if (!this.map || this.currentData.length === 0) return;
        const latLngs = this.currentData.map((eq) => [eq.latitude, eq.longitude]);
        const bounds = L.latLngBounds(latLngs);
        this.map.fitBounds(bounds, {
            padding: [40, 40],
            maxZoom: 8,
            animate: !prefersReducedMotion()
        });
    }

    /**
     * Highlights the active epicenter with a concentric CSS ripple overlay.
     */
    drawHighlightRing(eq) {
        if (!this.map || !eq) return;
        this.highlightLayer.clearLayers();

        const severity = getSeverityByMagnitude(eq.magnitude);
        const rippleIcon = L.divIcon({
            className: 'epicenter-ripple-icon',
            html: `<div class="epicenter-ripple" style="--ripple-color: ${severity.color}"><span></span><span></span></div>`,
            iconSize: [48, 48],
            iconAnchor: [24, 24]
        });

        L.marker([eq.latitude, eq.longitude], {
            icon: rippleIcon,
            interactive: false,
            keyboard: false
        }).addTo(this.highlightLayer);
    }

    /**
     * Selects a marker, updates its ring/style, and optionally pans & opens popup.
     */
    selectMarker(id, { pan = true, openPopup = true } = {}) {
        const defaultStroke = this.getDefaultStrokeColor();

        // Reset previously selected marker
        if (this.selectedId && this.markersMap.has(this.selectedId)) {
            const prev = this.markersMap.get(this.selectedId);
            prev.marker.setStyle({
                radius: prev.baseRadius,
                color: defaultStroke,
                weight: 1.5,
                fillOpacity: 0.82
            });
        }

        this.selectedId = id;

        if (!id || !this.markersMap.has(id)) {
            this.highlightLayer?.clearLayers();
            this.map?.closePopup();
            return;
        }

        const entry = this.markersMap.get(id);
        entry.marker.setStyle({
            radius: entry.baseRadius + 3,
            color: this.getSelectedStrokeColor(),
            weight: 3,
            fillOpacity: 0.96
        });
        entry.marker.bringToFront();
        this.drawHighlightRing(entry.eq);

        if (this.map) {
            if (pan) {
                this.map.panTo(entry.marker.getLatLng(), {
                    animate: !prefersReducedMotion(),
                    duration: 0.45
                });
            }
            if (openPopup) {
                entry.marker.openPopup();
            }
        }
    }

    invalidateSize() {
        if (this.map) {
            this.map.invalidateSize();
        }
    }

    destroy() {
        if (this.map) {
            this.map.remove();
            this.map = null;
        }
        this.markersMap.clear();
    }
}
