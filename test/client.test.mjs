import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import DefaultClient, { ItalianAddressClient } from '../italian-address-client.mjs';

const require = createRequire(import.meta.url);
const CjsClient = require('../italian-address-client.js');

test('ESM default, ESM named and CJS exports reference the same class', () => {
    assert.equal(DefaultClient, ItalianAddressClient);
    assert.equal(CjsClient, ItalianAddressClient);
});

test('supports relative proxy baseUrl and X-API-Key header for publishable keys', async () => {
    const calls = [];
    const mockFetch = async (url, init) => {
        calls.push({ url, init });
        return { ok: true, json: async () => [{ code: '03', name: 'Lombardia' }] };
    };

    const client = new ItalianAddressClient({
        baseUrl: '/api/_anncsu/',
        apiKey: 'pk_0ce50bbaf6814dc43ed9d8d1fe4443c6a32c4f181d506392',
        fetch: mockFetch
    });

    const regions = await client.getRegions();
    assert.equal(regions.length, 1);
    assert.equal(calls[0].url, '/api/_anncsu/regions?order=name.asc');
    assert.equal(calls[0].init.headers['X-API-Key'], 'pk_0ce50bbaf6814dc43ed9d8d1fe4443c6a32c4f181d506392');
    assert.equal(calls[0].init.headers.Authorization, undefined);
});

test('uses Authorization Bearer for JWTs and explicit Bearer strings', async () => {
    const calls = [];
    const mockFetch = async (url, init) => {
        calls.push({ url, init });
        return { ok: true, json: async () => [] };
    };

    const jwtClient = new ItalianAddressClient({
        apiKey: 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoid2ViX2Jhc2ljIn0.signature123',
        fetch: mockFetch
    });
    await jwtClient.getRegions();
    assert.equal(
        calls[0].init.headers.Authorization,
        'Bearer eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoid2ViX2Jhc2ljIn0.signature123'
    );
    assert.equal(calls[0].init.headers['X-API-Key'], undefined);

    const bearerClient = new ItalianAddressClient({
        apiKey: 'Bearer custom-token',
        fetch: mockFetch
    });
    await bearerClient.getRegions();
    assert.equal(calls[1].init.headers.Authorization, 'Bearer custom-token');
});

test('searchStreets uses cacheable GET with sorted params, normalized search_text and legacy aliases', async () => {
    const calls = [];
    const mockFetch = async (url, init) => {
        calls.push({ url, init });
        return { ok: true, json: async () => [] };
    };

    const client = new ItalianAddressClient({ fetch: mockFetch });

    await client.searchStreets('  Garibaldi Giuseppe  ', {
        municipality: 'Milano',
        province: 'MI',
        region: 'Lombardia',
        dug_id: 1,
        strict_mode: true,
        any_word_order: true,
        max_results: 150
    });

    assert.equal(calls[0].init.method, undefined); // fetch default = GET
    assert.equal(
        calls[0].url,
        'https://anncsu-api.dataws.it/v1/rpc/search_streets_smart?any_word_order=true&dug_id=1&max_results=150&municipality=Milano&province=MI&region=Lombardia&search_text=garibaldi+giuseppe&strict_mode=true'
    );

    // Backwards-compatible aliases produce the exact same sorted GET shape
    await client.searchStreets('VIA ROMA', {
        istat_code: '015146',
        province_code: '015',
        region_code: '03',
        strict: true,
        limit: 80
    });

    assert.equal(
        calls[1].url,
        'https://anncsu-api.dataws.it/v1/rpc/search_streets_smart?max_results=80&municipality=015146&province=015&region=03&search_text=via+roma&strict_mode=true'
    );
});

test('_rpc still supports explicit POST when requested', async () => {
    const calls = [];
    const mockFetch = async (url, init) => {
        calls.push({ url, init });
        return { ok: true, json: async () => [] };
    };

    const client = new ItalianAddressClient({ fetch: mockFetch });
    await client._rpc('search_streets_smart', { search_text: 'roma' }, { method: 'POST' });

    assert.equal(calls[0].url, 'https://anncsu-api.dataws.it/v1/rpc/search_streets_smart');
    assert.equal(calls[0].init.method, 'POST');
    assert.deepEqual(JSON.parse(calls[0].init.body), { search_text: 'roma' });
});

test('searchAddresses and findNearestAddresses use GET with sorted params', async () => {
    const calls = [];
    const mockFetch = async (url, init) => {
        calls.push({ url, init });
        return { ok: true, json: async () => [] };
    };

    const client = new ItalianAddressClient({ fetch: mockFetch });

    await client.searchAddresses(89426, '10', { unified: true, max_results: 20 });
    assert.equal(
        calls[0].url,
        'https://anncsu-api.dataws.it/v1/access_points?label=ilike.*10*&limit=20&order=number.asc&street_id=eq.89426'
    );

    await client.findNearestAddresses(45.4642, 9.19, { max_distance_meters: 250, max_results: 5 });
    assert.equal(
        calls[1].url,
        'https://anncsu-api.dataws.it/v1/rpc/search_nearby_addresses?lat=45.4642&lon=9.19&max_distance_meters=250&max_results=5'
    );

    await client.findMunicipalityByCoords(45.4642, 9.19);
    assert.equal(
        calls[2].url,
        'https://anncsu-api.dataws.it/v1/rpc/find_municipality_by_coords?lat=45.4642&lon=9.19'
    );
});

test('AbortError returns empty array silently', async () => {
    const mockFetch = async () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        throw err;
    };

    const client = new ItalianAddressClient({ fetch: mockFetch });
    const res = await client.searchStreets('roma');
    assert.deepEqual(res, []);
});

test('getDatasetStatus fetches regional dataset_status sorted by region', async () => {
    const calls = [];
    const mockFetch = async (url, init) => {
        calls.push({ url, init });
        return {
            ok: true,
            json: async () => [{ region_code: '05', dataset_code: 'VENE', region: 'Veneto', status: 'ok', geo_coverage_pct: 35.2 }]
        };
    };

    const client = new ItalianAddressClient({ fetch: mockFetch });
    const status = await client.getDatasetStatus();
    assert.equal(calls[0].url, 'https://anncsu-api.dataws.it/v1/dataset_status?order=region.asc');
    assert.equal(status[0].region, 'Veneto');
});

test('onError receives structured HTTP 429/403 metadata without throwing', async () => {
    const errors = [];
    const mockFetch = async () => ({
        ok: false,
        status: 429,
        json: async () => ({
            code: 'PT429',
            message: 'Daily quota exceeded',
            details: 'Daily anonymous request quota reached for this domain.',
            hint: 'Contact info@dataws.it'
        })
    });

    const client = new ItalianAddressClient({
        fetch: mockFetch,
        onError: (err) => errors.push(err)
    });

    const res = await client.searchStreets('roma');
    assert.deepEqual(res, []);
    assert.equal(errors.length, 1);
    assert.equal(errors[0].status, 429);
    assert.equal(errors[0].code, 'PT429');
    assert.equal(errors[0].hint, 'Contact info@dataws.it');
});
