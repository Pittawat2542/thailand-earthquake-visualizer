import test from 'node:test';
import assert from 'node:assert/strict';
import {
    parseTimeString,
    generateEnhancedDescription,
    parseHtmlTableData,
    convertToCSV
} from '../scripts/fetch-earthquake-data.js';

test('parseTimeString parses TMD paired Bangkok+UTC timestamps as GMT+7', () => {
    const dt = parseTimeString('2026-11-22 10:32:112026-11-22 03:32:11');
    assert.equal(dt.toISOString(), '2026-11-22T03:32:11.000Z');
});

test('generateEnhancedDescription generates bilingual EN/TH guidance', () => {
    const desc = generateEnhancedDescription({ magnitude: 5.4 });
    assert.ok(desc.includes('[EN] Moderate Earthquake (5.4 ML)'));
    assert.ok(desc.includes('[TH] แผ่นดินไหวระดับModerate (5.4 ML)'));
});

test('parseHtmlTableData parses TMD HTML table rows using jsdom', () => {
    const html = `
        <html><body>
            <table>
                <tr>
                    <th>Origin Time</th>
                    <th>Magnitude</th>
                    <th>Latitude</th>
                    <th>Longitude</th>
                    <th>Depth</th>
                    <th>Phases</th>
                    <th>Region</th>
                </tr>
                <tr onclick="window.open('inside-info.html?earthquake=17482')">
                    <td>2026-11-22 10:32:11 2026-11-22 03:32:11 UTC</td>
                    <td><strong>3.7</strong></td>
                    <td>14.88°N</td>
                    <td>107.74°E</td>
                    <td>10 km</td>
                    <td>12</td>
                    <td>ประเทศเวียดนามVietnam</td>
                </tr>
            </table>
        </body></html>
    `;

    const records = parseHtmlTableData(html);
    assert.equal(records.length, 1);
    assert.equal(records[0].title, 'ประเทศเวียดนาม Vietnam');
    assert.equal(records[0].magnitude, 3.7);
    assert.equal(records[0].latitude, 14.88);
    assert.equal(records[0].longitude, 107.74);
    assert.equal(records[0].depth, 10);
    assert.equal(records[0].link, 'https://earthquake.tmd.go.th/inside-info.html?earthquake=17482');
    assert.equal(records[0].time.toISOString(), '2026-11-22T03:32:11.000Z');
});

test('convertToCSV outputs valid RFC-4180 escaped CSV rows', () => {
    const csv = convertToCSV([
        {
            title: 'อ.เมือง, จ.เชียงราย',
            link: 'https://earthquake.tmd.go.th/EQ1',
            latitude: 19.9,
            longitude: 99.8,
            depth: 5,
            magnitude: 3.2,
            time: new Date('2026-11-22T03:32:11.000Z'),
            description: 'Test "quote"'
        }
    ]);

    const lines = csv.trim().split('\n');
    assert.equal(lines.length, 2);
    assert.ok(lines[0].startsWith('title,link,latitude'));
    assert.ok(lines[1].includes('"อ.เมือง, จ.เชียงราย"'));
    assert.ok(lines[1].includes('"Test ""quote"""'));
});
