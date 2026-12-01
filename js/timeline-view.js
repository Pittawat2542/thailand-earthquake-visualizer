/**
 * TimelineView manages the D3.js interactive seismic timeline visualization
 * using DOM element recycling, severity threshold guides, selection crosshair,
 * zoom controls, and singleton tooltips.
 */

import { t } from './i18n.js';
import {
    getSeverityByMagnitude,
    calculatePointRadius,
    formatBangkokDateTime,
    formatCoordinates,
    escapeHtml,
    debounce,
    prefersReducedMotion
} from './utils.js';

export class TimelineView {
    constructor(containerId, options = {}) {
        this.containerId = containerId;
        this.options = options;
        this.onSelect = options.onSelect || (() => {});
        this.onHover = options.onHover || (() => {});
        this.onResetFilters = options.onResetFilters || (() => {});
        this.currentLang = options.lang || 'en';
        this.currentTheme = options.theme || 'dark';

        this.container = null;
        this.svg = null;
        this.mainGroup = null;
        this.zoomGroup = null;
        this.crosshairLine = null;
        this.xAxisGroup = null;
        this.yAxisGroup = null;
        this.gridGroup = null;
        this.tooltip = null;
        this.resetButton = null;
        this.zoomBehavior = null;

        this.xScale = null;
        this.yScale = null;
        this.currentXScale = null;
        this.data = [];
        this.selectedId = null;
        this.margin = { top: 25, right: 36, bottom: 45, left: 50 };
        this.width = 0;
        this.height = 0;
        this.resizeObserver = null;
    }

    init() {
        this.container = document.getElementById(this.containerId);
        if (!this.container || typeof d3 === 'undefined') return this;

        this.container.innerHTML = '';
        this.container.style.position = 'relative';

        // Singleton tooltip
        const existingTooltip = document.getElementById('timelineSingletonTooltip');
        if (!existingTooltip) {
            this.tooltip = document.createElement('div');
            this.tooltip.id = 'timelineSingletonTooltip';
            this.tooltip.className = 'timeline-tooltip';
            this.tooltip.style.opacity = '0';
            document.body.appendChild(this.tooltip);
        } else {
            this.tooltip = existingTooltip;
        }

        // Reset zoom button
        this.resetButton = document.createElement('button');
        this.resetButton.type = 'button';
        this.resetButton.className = 'timeline-reset-zoom-btn';
        this.resetButton.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
            <span>${escapeHtml(t(this.currentLang, 'resetZoom'))}</span>
        `;
        this.resetButton.style.display = 'none';
        this.resetButton.addEventListener('click', () => this.resetZoom());
        this.container.appendChild(this.resetButton);

        // SVG canvas
        this.svg = d3.select(this.container)
            .append('svg')
            .attr('class', 'timeline-svg')
            .style('display', 'block')
            .style('overflow', 'hidden')
            .style('touch-action', 'none');

        this.svg.append('defs')
            .append('clipPath')
            .attr('id', 'timeline-clip')
            .append('rect')
            .attr('x', 0)
            .attr('y', 0);

        this.mainGroup = this.svg.append('g').attr('class', 'main-group');
        this.gridGroup = this.mainGroup.append('g').attr('class', 'grid-group');
        this.zoomGroup = this.mainGroup.append('g')
            .attr('class', 'zoom-group')
            .attr('clip-path', 'url(#timeline-clip)');

        this.crosshairLine = this.zoomGroup.append('line')
            .attr('class', 'selection-crosshair')
            .style('display', 'none');

        this.xAxisGroup = this.mainGroup.append('g').attr('class', 'timeline-axis x-axis');
        this.yAxisGroup = this.mainGroup.append('g').attr('class', 'timeline-axis y-axis');

        this.yLabel = this.mainGroup.append('text')
            .attr('class', 'axis-label y-axis-label')
            .attr('transform', 'rotate(-90)')
            .attr('text-anchor', 'middle')
            .attr('fill', 'currentColor');

        this.xLabel = this.mainGroup.append('text')
            .attr('class', 'axis-label x-axis-label')
            .attr('text-anchor', 'middle')
            .attr('fill', 'currentColor');

        this.zoomBehavior = d3.zoom()
            .scaleExtent([1, 25])
            .on('zoom', (event) => this.onZoom(event))
            .on('end', (event) => {
                if (event.transform.k <= 1.01 && Math.abs(event.transform.x) < 1) {
                    this.resetButton.style.display = 'none';
                }
            });

        this.svg.call(this.zoomBehavior).on('dblclick.zoom', null);

        const emptyResetBtn = document.getElementById('btnTimelineEmptyReset');
        if (emptyResetBtn) {
            emptyResetBtn.addEventListener('click', () => this.onResetFilters());
        }

        this.updateDimensions();
        const debouncedResize = debounce(() => this.handleResize(), 100);
        this.resizeObserver = new ResizeObserver(debouncedResize);
        this.resizeObserver.observe(this.container);

        return this;
    }

    setLanguage(lang) {
        this.currentLang = lang;
        if (this.resetButton) {
            const span = this.resetButton.querySelector('span');
            if (span) span.textContent = t(lang, 'resetZoom');
        }
        this.updateDimensions();
    }

    updateDimensions() {
        if (!this.container || !this.svg) return;
        const rect = this.container.getBoundingClientRect();
        const isMobile = window.innerWidth < 768;

        this.margin = isMobile
            ? { top: 20, right: 24, bottom: 40, left: 40 }
            : { top: 25, right: 36, bottom: 45, left: 50 };

        const totalWidth = rect.width || 800;
        const totalHeight = isMobile ? 260 : 320;

        this.width = Math.max(100, totalWidth - this.margin.left - this.margin.right);
        this.height = Math.max(100, totalHeight - this.margin.top - this.margin.bottom);

        this.svg
            .attr('width', totalWidth)
            .attr('height', totalHeight);

        this.svg.select('#timeline-clip rect')
            .attr('width', this.width)
            .attr('height', this.height);

        this.mainGroup.attr('transform', `translate(${this.margin.left},${this.margin.top})`);
        this.xAxisGroup.attr('transform', `translate(0,${this.height})`);

        this.yLabel
            .attr('x', -this.height / 2)
            .attr('y', -this.margin.left + 14)
            .text(t(this.currentLang, 'timelineYAxis'));

        this.xLabel
            .attr('x', this.width / 2)
            .attr('y', this.height + this.margin.bottom - 5)
            .text(t(this.currentLang, 'timelineXAxis'));
    }

    handleResize() {
        if (!this.data || this.data.length === 0) return;
        this.updateDimensions();
        this.render(this.data, this.selectedId, false, false);
    }

    formatAxisTick(d, isMobile) {
        if (typeof window !== 'undefined' && window.luxon?.DateTime) {
            return window.luxon.DateTime.fromJSDate(d)
                .setZone('Asia/Bangkok')
                .toFormat(isMobile ? 'dd/MM' : 'dd/MM HH:mm');
        }
        return d.toLocaleDateString();
    }

    render(earthquakes, selectedId = null, animate = true, resetZoomTransform = true) {
        this.data = earthquakes || [];
        this.selectedId = selectedId;

        if (!this.svg) this.init();

        const emptyEl = document.getElementById('timelineEmptyState');
        if (emptyEl) {
            emptyEl.classList.toggle('is-hidden', this.data.length > 0);
        }

        if (!this.data || this.data.length === 0) {
            this.zoomGroup.selectAll('.timeline-point').remove();
            this.gridGroup.selectAll('.grid-line, .threshold-label').remove();
            this.crosshairLine.style('display', 'none');
            if (this.resetButton) this.resetButton.style.display = 'none';
            return;
        }

        if (resetZoomTransform && this.zoomBehavior) {
            this.svg.call(this.zoomBehavior.transform, d3.zoomIdentity);
            if (this.resetButton) this.resetButton.style.display = 'none';
        }

        const isMobile = window.innerWidth < 768;
        const duration = (animate && !prefersReducedMotion()) ? 320 : 0;

        // Calculate scales
        const timeExtent = d3.extent(this.data, (d) => d.time);
        const timeRange = (timeExtent[1] ? timeExtent[1].getTime() : Date.now()) -
            (timeExtent[0] ? timeExtent[0].getTime() : Date.now());
        const timeBuffer = Math.max(1000 * 60 * 60, timeRange * 0.04);

        const startDomain = new Date(timeExtent[0].getTime() - timeBuffer);
        const endDomain = new Date(timeExtent[1].getTime() + timeBuffer);

        this.xScale = d3.scaleTime()
            .domain([startDomain, endDomain])
            .range([0, this.width]);

        const maxMag = d3.max(this.data, (d) => d.magnitude) || 6.0;
        this.yScale = d3.scaleLinear()
            .domain([0, Math.ceil(maxMag + 0.8)])
            .range([this.height, 0]);

        this.currentXScale = this.xScale;

        // Render reference grid lines + severity threshold labels
        const gridValues = [2.0, 3.0, 4.0, 5.0, 6.0, 7.0].filter((v) => v <= this.yScale.domain()[1]);
        this.gridGroup.selectAll('.grid-line')
            .data(gridValues, (d) => d)
            .join('line')
            .attr('class', 'grid-line')
            .attr('x1', 0)
            .attr('x2', this.width)
            .attr('y1', (d) => this.yScale(d))
            .attr('y2', (d) => this.yScale(d))
            .attr('stroke', (d) => (d >= 3 ? getSeverityByMagnitude(d).color : 'currentColor'))
            .attr('stroke-dasharray', '3,4')
            .attr('stroke-opacity', (d) => (d >= 3 ? 0.25 : 0.12));

        const thresholdValues = gridValues.filter((v) => v >= 3.0);
        this.gridGroup.selectAll('.threshold-label')
            .data(thresholdValues, (d) => d)
            .join('text')
            .attr('class', 'threshold-label')
            .attr('x', this.width + 6)
            .attr('y', (d) => this.yScale(d) + 3)
            .attr('fill', (d) => getSeverityByMagnitude(d).color)
            .text((d) => `M${d.toFixed(0)}`);

        // Render Axes
        const xAxis = d3.axisBottom(this.xScale)
            .ticks(isMobile ? 4 : 7)
            .tickFormat((d) => this.formatAxisTick(d, isMobile));

        const yAxis = d3.axisLeft(this.yScale)
            .ticks(isMobile ? 5 : 7)
            .tickFormat((d) => `${d.toFixed(1)}`);

        this.xAxisGroup.call(xAxis);
        this.yAxisGroup.call(yAxis);

        // Recycle circle elements via D3 join
        const points = this.zoomGroup.selectAll('.timeline-point')
            .data(this.data, (d) => d.id);

        const enterPoints = points.enter()
            .append('circle')
            .attr('class', 'timeline-point')
            .attr('tabindex', 0)
            .attr('role', 'button')
            .attr('aria-label', (d) => `M ${d.magnitude.toFixed(1)} ${d.title}`)
            .attr('cx', (d) => this.xScale(d.time))
            .attr('cy', (d) => this.yScale(d.magnitude))
            .attr('r', 0)
            .on('mouseenter', (event, d) => this.showTooltip(event, d))
            .on('mousemove', (event) => this.positionTooltip(event))
            .on('mouseleave', () => this.hideTooltip())
            .on('click', (event, d) => {
                this.selectedId = d.id;
                this.updateSelectedState();
                this.onSelect(d);
            })
            .on('keydown', (event, d) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    this.selectedId = d.id;
                    this.updateSelectedState();
                    this.onSelect(d);
                }
            });

        points.merge(enterPoints)
            .attr('data-id', (d) => d.id)
            .attr('fill', (d) => getSeverityByMagnitude(d.magnitude).color)
            .attr('stroke', (d) => (d.id === this.selectedId ? 'var(--point-select-stroke)' : 'var(--point-default-stroke)'))
            .attr('stroke-width', (d) => (d.id === this.selectedId ? 3 : 1.2))
            .classed('is-selected', (d) => d.id === this.selectedId)
            .transition()
            .duration(duration)
            .attr('cx', (d) => (this.currentXScale ? this.currentXScale(d.time) : this.xScale(d.time)))
            .attr('cy', (d) => this.yScale(d.magnitude))
            .attr('r', (d) => calculatePointRadius(d.magnitude, isMobile));

        points.exit()
            .transition()
            .duration(prefersReducedMotion() ? 0 : 180)
            .attr('r', 0)
            .remove();

        this.updateCrosshair();
    }

    updateCrosshair() {
        if (!this.crosshairLine || !this.yScale || !this.currentXScale) return;
        const selected = this.data.find((d) => d.id === this.selectedId);
        if (!selected) {
            this.crosshairLine.style('display', 'none');
            return;
        }

        const cx = this.currentXScale(selected.time);
        const cy = this.yScale(selected.magnitude);
        const severity = getSeverityByMagnitude(selected.magnitude);

        this.crosshairLine
            .style('display', null)
            .attr('x1', cx)
            .attr('x2', cx)
            .attr('y1', cy)
            .attr('y2', this.height)
            .attr('stroke', severity.color);
    }

    updateSelectedState() {
        this.zoomGroup.selectAll('.timeline-point')
            .attr('stroke', (d) => (d.id === this.selectedId ? 'var(--point-select-stroke)' : 'var(--point-default-stroke)'))
            .attr('stroke-width', (d) => (d.id === this.selectedId ? 3 : 1.2))
            .classed('is-selected', (d) => d.id === this.selectedId);
        this.updateCrosshair();
    }

    highlightPoint(id) {
        this.selectedId = id;
        this.updateSelectedState();
    }

    onZoom(event) {
        if (!this.xScale) return;
        const transform = event.transform;
        this.currentXScale = transform.rescaleX(this.xScale);

        const isMobile = window.innerWidth < 768;
        const xAxis = d3.axisBottom(this.currentXScale)
            .ticks(isMobile ? 4 : 7)
            .tickFormat((d) => this.formatAxisTick(d, isMobile));

        this.xAxisGroup.call(xAxis);

        this.zoomGroup.selectAll('.timeline-point')
            .attr('cx', (d) => this.currentXScale(d.time));

        this.updateCrosshair();

        if (transform.k > 1.05 || Math.abs(transform.x) > 1) {
            this.resetButton.style.display = 'inline-flex';
        } else {
            this.resetButton.style.display = 'none';
        }
    }

    resetZoom() {
        if (!this.svg || !this.zoomBehavior) return;

        this.svg.transition()
            .duration(prefersReducedMotion() ? 0 : 400)
            .call(this.zoomBehavior.transform, d3.zoomIdentity);

        this.resetButton.style.display = 'none';
    }

    showTooltip(event, eq) {
        const severity = getSeverityByMagnitude(eq.magnitude);
        const timeBangkok = formatBangkokDateTime(eq.time, 'dd MMM yyyy, HH:mm:ss');
        const depthLabel = escapeHtml(t(this.currentLang, 'tooltipDepth'));
        const coordsLabel = escapeHtml(t(this.currentLang, 'tooltipCoords'));
        const kmLabel = escapeHtml(t(this.currentLang, 'labelKm'));

        this.tooltip.innerHTML = `
            <div class="tt-header">
                <span class="tt-badge" style="background-color: ${severity.color}">M ${eq.magnitude.toFixed(1)}</span>
                <span class="tt-time">${escapeHtml(timeBangkok)}</span>
            </div>
            <div class="tt-title">${escapeHtml(eq.title)}</div>
            <div class="tt-meta">
                <span>${depthLabel}: <strong>${escapeHtml(eq.depth)} ${kmLabel}</strong></span>
                <span>${coordsLabel}: <strong>${escapeHtml(formatCoordinates(eq.latitude, eq.longitude, 2))}</strong></span>
            </div>
        `;
        this.tooltip.style.opacity = '1';
        this.positionTooltip(event);
        this.onHover(eq);
    }

    positionTooltip(event) {
        if (!this.tooltip) return;

        const x = event.clientX;
        const y = event.clientY;
        const ttRect = this.tooltip.getBoundingClientRect();

        let posX = x + 15;
        let posY = y - ttRect.height - 12;

        if (posX + ttRect.width > window.innerWidth - 10) {
            posX = x - ttRect.width - 15;
        }
        if (posY < 10) {
            posY = y + 20;
        }

        this.tooltip.style.left = `${posX}px`;
        this.tooltip.style.top = `${posY}px`;
    }

    hideTooltip() {
        if (this.tooltip) {
            this.tooltip.style.opacity = '0';
        }
    }

    destroy() {
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
            this.resizeObserver = null;
        }
        if (this.tooltip && this.tooltip.parentNode) {
            this.tooltip.parentNode.removeChild(this.tooltip);
            this.tooltip = null;
        }
    }
}
