// Fetch earthquake data from Thai Meteorological Department and save as CSV & JSON
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { DateTime } from 'luxon';
import { addSpaceBetweenLanguages, getSeverityByMagnitude } from '../js/utils.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TARGET_URL = 'https://earthquake.tmd.go.th/inside.html?ps=200';

/**
 * Parses TMD date/time cell strings into JS Date objects (GMT+7 Bangkok).
 */
export function parseTimeString(timeStr) {
    if (!timeStr) return null;

    try {
        // Handle concatenated Thai + UTC timestamps: "2025-03-05 18:33:062025-03-05 11:33:06"
        const pairedMatch = timeStr.match(/(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})/);
        if (pairedMatch) {
            const dt = DateTime.fromISO(pairedMatch[1].replace(' ', 'T'), { zone: 'Asia/Bangkok' });
            if (dt.isValid) return dt.toJSDate();
        }

        // Try explicit Bangkok timestamp formats before generic Date fallback
        const singleMatch = timeStr.match(/(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})/);
        if (singleMatch) {
            const dt = DateTime.fromISO(`${singleMatch[1]}T${singleMatch[2]}`, { zone: 'Asia/Bangkok' });
            if (dt.isValid) return dt.toJSDate();
        }

        const date = new Date(timeStr);
        if (!isNaN(date.getTime())) {
            return date;
        }

        console.warn('Could not parse time string:', timeStr);
        return new Date();
    } catch (e) {
        console.warn('Error parsing time string:', e);
        return new Date();
    }
}

/**
 * Generates bilingual safety guidance description using shared severity metadata.
 */
export function generateEnhancedDescription(earthquake) {
    const severity = getSeverityByMagnitude(earthquake.magnitude);
    const magText = earthquake.magnitude.toFixed(1);

    return (
        `[EN] ${severity.nameEn} Earthquake (${magText} ML) - SAFETY ADVICE: ${severity.adviceEn}\n\n` +
        `[TH] แผ่นดินไหวระดับ${severity.nameEn} (${magText} ML) - คำแนะนำความปลอดภัย: ${severity.adviceTh}`
    );
}

/**
 * Parses TMD HTML table markup into normalized earthquake objects.
 */
export function parseHtmlTableData(htmlText) {
    const dom = new JSDOM(htmlText);
    const htmlDoc = dom.window.document;

    let tables = htmlDoc.querySelectorAll('table');
    if (!tables || tables.length === 0) {
        const bodyContent = htmlDoc.querySelector('body');
        if (bodyContent) {
            const tempDiv = htmlDoc.createElement('div');
            tempDiv.innerHTML = bodyContent.innerHTML;
            tables = tempDiv.querySelectorAll('table');
        }
        if (!tables || tables.length === 0) {
            throw new Error('No tables found in the HTML response');
        }
    }

    let dataTable = null;
    let mostRows = 0;

    for (const table of tables) {
        const rows = table.querySelectorAll('tr');
        if (rows.length > mostRows) {
            const sampleCells = rows.length > 1 ? rows[1].querySelectorAll('td') : [];
            if (sampleCells.length >= 5) {
                const cellTexts = Array.from(sampleCells).map((cell) => cell.textContent);
                const hasCoordinates = cellTexts.some((text) =>
                    text.includes('°N') || text.includes('°E') ||
                    text.includes('N') || text.includes('E') ||
                    /\d+\.\d+/.test(text)
                );
                const hasMagnitude = cellTexts.some((text) => /^\s*\d+\.\d+\s*$/.test(text));
                if (hasCoordinates || hasMagnitude) {
                    dataTable = table;
                    mostRows = rows.length;
                }
            }
        }
    }

    if (!dataTable) {
        for (const table of tables) {
            const rows = table.querySelectorAll('tr');
            if (rows.length > mostRows) {
                dataTable = table;
                mostRows = rows.length;
            }
        }
        if (!dataTable) {
            throw new Error('No suitable table found for earthquake data');
        }
    }

    const rows = dataTable.querySelectorAll('tr');
    const headerCells = rows[0].querySelectorAll('th');

    const columnMap = {
        dateTime: -1,
        magnitude: -1,
        latitude: -1,
        longitude: -1,
        depth: -1,
        phases: -1,
        region: -1
    };

    for (let i = 0; i < headerCells.length; i++) {
        const headerText = headerCells[i].textContent.toLowerCase();
        if (headerText.includes('วัน') || headerText.includes('origin time') || headerText.includes('date')) {
            columnMap.dateTime = i;
        } else if (headerText.includes('magnitude') || headerText.includes('ขนาด')) {
            columnMap.magnitude = i;
        } else if (headerText.includes('latitude')) {
            columnMap.latitude = i;
        } else if (headerText.includes('longitude')) {
            columnMap.longitude = i;
        } else if (headerText.includes('depth') || headerText.includes('ลึก')) {
            columnMap.depth = i;
        } else if (headerText.includes('phases')) {
            columnMap.phases = i;
        } else if (headerText.includes('region') || headerText.includes('บริเวณ') || headerText.includes('ศูนย์กลาง')) {
            columnMap.region = i;
        }
    }

    if (columnMap.dateTime === -1) columnMap.dateTime = 0;
    if (columnMap.magnitude === -1) columnMap.magnitude = 1;
    if (columnMap.latitude === -1) columnMap.latitude = 2;
    if (columnMap.longitude === -1) columnMap.longitude = 3;
    if (columnMap.depth === -1) columnMap.depth = 4;
    if (columnMap.phases === -1) columnMap.phases = 5;
    if (columnMap.region === -1) columnMap.region = 6;

    const earthquakes = [];

    for (let i = 1; i < rows.length; i++) {
        try {
            const row = rows[i];
            const cells = row.querySelectorAll('td');
            if (cells.length < 5) continue;

            const readCell = (idx) => (idx >= 0 && cells[idx] ? cells[idx].textContent.trim() : '');
            const dateTimeCell = readCell(columnMap.dateTime);
            const magnitudeCell = readCell(columnMap.magnitude);
            const latitudeCell = readCell(columnMap.latitude);
            const longitudeCell = readCell(columnMap.longitude);
            const depthCell = readCell(columnMap.depth);
            const locationCell = readCell(columnMap.region);

            const dateTimeParts = dateTimeCell.split(/UTC|GMT|\+0700/);
            let thaiDateTime = dateTimeParts.length >= 2 ? dateTimeParts[0].trim() : dateTimeCell;
            if (/\d{4}-\d{2}-\d{2}.*\d{4}-\d{2}-\d{2}/.test(thaiDateTime)) {
                thaiDateTime = thaiDateTime.split(/\s+\d{4}-\d{2}-\d{2}/)[0].trim();
            }

            let magnitude = NaN;
            const boldMagnitude = magnitudeCell.match(/<strong>([\d.]+)<\/strong>/);
            if (boldMagnitude) {
                magnitude = parseFloat(boldMagnitude[1]);
            } else {
                const magMatch = magnitudeCell.match(/(\d+\.\d+)/);
                magnitude = magMatch ? parseFloat(magMatch[1]) : parseFloat(magnitudeCell.replace(/[^\d.]/g, ''));
            }

            const latitudeMatch = latitudeCell.match(/([\d.]+)°?N?/);
            const latitude = latitudeMatch ? parseFloat(latitudeMatch[1]) : NaN;

            const longitudeMatch = longitudeCell.match(/([\d.]+)°?E?/);
            const longitude = longitudeMatch ? parseFloat(longitudeMatch[1]) : NaN;

            const depthMatch = depthCell.match(/(\d+(?:\.\d+)?)/);
            const depth = depthMatch ? parseFloat(depthMatch[1]) : NaN;

            let link = '';
            const onclickAttr = row.getAttribute('onclick');
            if (onclickAttr) {
                const match = onclickAttr.match(/window\.open\('([^']+)'\)/);
                if (match) {
                    const pathPart = match[1].startsWith('/') ? match[1] : `/${match[1]}`;
                    link = `https://earthquake.tmd.go.th${pathPart}`;
                }
            }

            const timeObj = parseTimeString(thaiDateTime);

            if (!isNaN(latitude) && !isNaN(longitude) && !isNaN(magnitude) && timeObj) {
                const title = addSpaceBetweenLanguages(locationCell);
                const earthquake = {
                    title,
                    link,
                    latitude,
                    longitude,
                    depth: isNaN(depth) ? 0 : depth,
                    magnitude,
                    time: timeObj,
                    description: title
                };
                earthquake.description = generateEnhancedDescription(earthquake);
                earthquakes.push(earthquake);
            }
        } catch (rowError) {
            console.error('Error parsing table row:', rowError);
        }
    }

    if (earthquakes.length === 0) {
        throw new Error('No valid earthquake data was extracted from the table');
    }

    return earthquakes.sort((a, b) => b.time - a.time);
}

/**
 * Converts earthquake records to CSV format.
 */
export function convertToCSV(earthquakes) {
    if (!earthquakes || earthquakes.length === 0) {
        throw new Error('No earthquake data to convert to CSV');
    }

    const headers = [
        'title',
        'link',
        'latitude',
        'longitude',
        'depth',
        'magnitude',
        'time',
        'timezone',
        'description'
    ];

    let csvContent = headers.join(',') + '\n';

    earthquakes.forEach((quake) => {
        const formattedTime = quake.time.toISOString();
        const escapedTitle = `"${quake.title.replace(/"/g, '""')}"`;
        const escapedDescription = `"${quake.description.replace(/"/g, '""')}"`;

        const row = [
            escapedTitle,
            quake.link,
            quake.latitude,
            quake.longitude,
            quake.depth,
            quake.magnitude,
            formattedTime,
            'Asia/Bangkok',
            escapedDescription
        ];

        csvContent += row.join(',') + '\n';
    });

    return csvContent;
}

/**
 * Fetches earthquake data from TMD and persists JSON, CSV, and metadata files.
 */
export async function fetchAndSaveEarthquakeData() {
    console.log('Fetching earthquake data from TMD...');
    console.log(`Current time: ${new Date().toISOString()}`);
    console.log(`Target URL: ${TARGET_URL}`);

    try {
        const response = await fetch(TARGET_URL, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; EarthquakeDataFetcher/1.0; +https://github.com/pittawat)'
            },
            signal: AbortSignal.timeout(60000)
        });

        if (!response.ok) {
            throw new Error(`Failed to fetch earthquake data: ${response.status} ${response.statusText}`);
        }

        const htmlText = await response.text();
        console.log(`Received HTML response of length: ${htmlText.length} characters`);

        const earthquakes = parseHtmlTableData(htmlText);
        console.log(`Successfully extracted ${earthquakes.length} earthquakes`);

        const csvContent = convertToCSV(earthquakes);

        const dataDir = path.join(__dirname, '..', 'data');
        if (!fs.existsSync(dataDir)) {
            fs.mkdirSync(dataDir, { recursive: true });
        }

        const csvFilePath = path.join(dataDir, 'earthquakes.csv');
        fs.writeFileSync(csvFilePath, csvContent);

        const jsonFilePath = path.join(dataDir, 'earthquakes.json');
        const earthquakesWithTimezone = earthquakes.map((quake) => ({
            ...quake,
            timezone: 'Asia/Bangkok',
            time: quake.time.toISOString()
        }));
        fs.writeFileSync(jsonFilePath, JSON.stringify(earthquakesWithTimezone, null, 2));

        const statusFilePath = path.join(dataDir, 'last-update.json');
        const updateInfo = {
            lastUpdated: new Date().toISOString(),
            totalEarthquakes: earthquakes.length,
            source: TARGET_URL
        };
        fs.writeFileSync(statusFilePath, JSON.stringify(updateInfo, null, 2));

        console.log(`Earthquake data saved to ${csvFilePath} and ${jsonFilePath}`);
        console.log('Data update completed successfully');
    } catch (error) {
        console.error('Error fetching and saving earthquake data:', error);
        process.exit(1);
    }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    fetchAndSaveEarthquakeData();
}
