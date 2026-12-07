(function (root, factory) {
    if (typeof define === 'function' && define.amd) {
        define([], factory);
    } else if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ItalianAddressClient = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {

    /**
     * @pallari/italian-address-client
     * Professional isomorphic library for certified Italian address lookup via
     * the independent DataWS API (based on official ANNCSU data).
     */
    class ItalianAddressClient {
        constructor(options = {}) {
            this.baseUrl = (options.baseUrl || 'https://anncsu-api.dataws.it/v1').replace(/\/+$/, '');
            this.debounceMs = options.debounceMs ?? 300;
            this.apiKey = options.apiKey || null;
            this.headers = options.headers || {};
            this.onError = typeof options.onError === 'function' ? options.onError : null;
            this._fetchImpl = options.fetch || null;
            this.state = {
                region: null,
                province: null,
                municipality: null,
                street: null,
                dug_id: null,
                address: null,
                variant: null
            };
            this._callbacks = {};
        }

        /**
         * Resolve fetch implementation (custom or global fetch)
         */
        _getFetch() {
            if (this._fetchImpl) return this._fetchImpl;
            if (typeof fetch !== 'undefined') return fetch.bind(globalThis);
            throw new Error('ItalianAddressClient requires fetch (Browser or Node.js 18+).');
        }

        /**
         * Build request headers including optional API Key (X-API-Key) or JWT (Authorization: Bearer).
         * - Standard ANNCSU API keys (e.g. 'pk_...') use X-API-Key so PostgREST pre-request validates
         *   them and Cloudflare edge caching remains active.
         * - Values starting with 'Bearer ' or 3-part JWTs (header.payload.signature) use Authorization.
         */
        _buildHeaders(extra = {}) {
            const headers = { ...this.headers, ...extra };
            if (this.apiKey) {
                const key = String(this.apiKey).trim();
                const isJwtOrBearer = key.startsWith('Bearer ') || /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key);
                if (isJwtOrBearer) {
                    if (!headers.Authorization && !headers.authorization) {
                        headers.Authorization = key.startsWith('Bearer ') ? key : `Bearer ${key}`;
                    }
                } else if (!headers['X-API-Key'] && !headers['x-api-key']) {
                    headers['X-API-Key'] = key;
                }
            }
            return headers;
        }

        /**
         * Build a structured Error object from a non-2xx PostgREST response
         */
        async _createHttpError(res, endpoint) {
            let payload = null;
            try {
                if (typeof res.json === 'function') payload = await res.json();
            } catch (_) {
                // Ignore non-JSON error bodies
            }
            const msg = payload?.message ? `API Error ${res.status}: ${payload.message}` : `API Error: ${res.status}`;
            const err = new Error(msg);
            err.status = res.status;
            err.endpoint = endpoint;
            if (payload && typeof payload === 'object') {
                err.code = payload.code ?? null;
                err.details = payload.details ?? null;
                err.hint = payload.hint ?? null;
            }
            return err;
        }

        /**
         * Safe HTML escaping for vanilla DOM autocomplete labels
         */
        _escapeHtml(str) {
            return String(str ?? '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }

        /**
         * Update internal state and trigger callbacks
         */
        _setState(key, value) {
            this.state[key] = value;
            const callbackKey = 'on' + key.charAt(0).toUpperCase() + key.slice(1) + 'Change';
            if (this._callbacks[callbackKey]) this._callbacks[callbackKey](value);
            if (this._callbacks.onStateChange) this._callbacks.onStateChange(this.state);
        }

        /**
         * Generic debounce helper - works in Browser and Node.js
         */
        debounce(func, wait = this.debounceMs) {
            let timeout;
            return (...args) => {
                const later = () => {
                    clearTimeout(timeout);
                    func.apply(this, args);
                };
                clearTimeout(timeout);
                timeout = setTimeout(later, wait);
            };
        }

        /**
         * Generic API fetch helper - supports absolute URLs and relative proxy paths (e.g. /api/_anncsu).
         * Query parameters are sorted alphabetically to maximize CDN / Cloudflare cache hit ratio.
         */
        async _fetch(endpoint, params = {}, fetchOptions = {}) {
            const searchParams = new URLSearchParams();
            Object.keys(params).sort().forEach((k) => {
                const v = params[k];
                if (v !== undefined && v !== null) searchParams.append(k, String(v));
            });
            const qs = searchParams.toString();
            const url = qs ? `${this.baseUrl}/${endpoint}?${qs}` : `${this.baseUrl}/${endpoint}`;

            try {
                const fetchFn = this._getFetch();
                const reqInit = { headers: this._buildHeaders(fetchOptions.headers) };
                if (fetchOptions.signal) reqInit.signal = fetchOptions.signal;

                const res = await fetchFn(url, reqInit);
                if (!res.ok) throw await this._createHttpError(res, endpoint);
                return await res.json();
            } catch (e) {
                if (e && e.name === 'AbortError') return [];
                if (this.onError) this.onError(e);
                console.error(`ItalianAddressClient Error (${endpoint}):`, e);
                return [];
            }
        }

        /**
         * Generic RPC helper for PostgREST function calls.
         * Uses GET by default for read-only STABLE functions so Cloudflare / CDN edge caches responses.
         * Pass `{ method: 'POST' }` explicitly for non-idempotent / large-payload RPC calls.
         */
        async _rpc(functionName, params = {}, fetchOptions = {}) {
            const method = (fetchOptions.method || 'GET').toUpperCase();
            if (method === 'GET') {
                return this._fetch(`rpc/${functionName}`, params, fetchOptions);
            }

            try {
                const fetchFn = this._getFetch();
                const reqInit = {
                    method,
                    headers: this._buildHeaders({ 'Content-Type': 'application/json', ...fetchOptions.headers }),
                    body: JSON.stringify(params)
                };
                if (fetchOptions.signal) reqInit.signal = fetchOptions.signal;

                const res = await fetchFn(`${this.baseUrl}/rpc/${functionName}`, reqInit);
                if (!res.ok) throw await this._createHttpError(res, `rpc/${functionName}`);
                return await res.json();
            } catch (e) {
                if (e && e.name === 'AbortError') return [];
                if (this.onError) this.onError(e);
                console.error(`ItalianAddressClient RPC Error (${functionName}):`, e);
                return [];
            }
        }

        // --- Data Methods (Server & Browser) ---

        async getRegions(options = {}) {
            return this._fetch('regions', { order: 'name.asc' }, { signal: options.signal });
        }

        async getProvinces(regionCode = null, options = {}) {
            const params = { order: 'name.asc' };
            if (regionCode) params.region_code = `eq.${regionCode}`;
            return this._fetch('provinces', params, { signal: options.signal });
        }

        async getDugs(options = {}) {
            return this._fetch('dugs', { order: 'nome.asc' }, { signal: options.signal });
        }

        async searchMunicipalities(query, options = {}) {
            const params = { name: `ilike.*${query}*`, limit: options.limit || 50, order: 'name.asc' };
            const provinceCode = options.province_code || options.province;
            const regionCode = options.region_code || options.region;
            if (provinceCode) params.province_code = `eq.${provinceCode}`;
            if (regionCode) params.region_code = `eq.${regionCode}`;
            return this._fetch('municipalities', params, { signal: options.signal });
        }

        async searchStreets(query, options = {}) {
            const strictMode = options.strict_mode ?? options.strict;
            const normalizedQuery = String(query ?? '').trim().toLowerCase();
            // Use Smart Search if requested (default) or if smart-only options are present
            if (options.smart !== false || options.dug_id || strictMode || options.any_word_order) {
                const rpcParams = { search_text: normalizedQuery };
                const municipality = options.municipality || options.istat_code;
                const province = options.province || options.province_code;
                const region = options.region || options.region_code;
                const maxResults = options.max_results ?? options.limit;

                if (municipality) rpcParams.municipality = String(municipality).trim();
                if (province) rpcParams.province = String(province).trim();
                if (region) rpcParams.region = String(region).trim();
                if (options.dug_id != null) rpcParams.dug_id = options.dug_id;
                if (strictMode) rpcParams.strict_mode = true;
                if (options.any_word_order) rpcParams.any_word_order = true;
                if (maxResults != null) rpcParams.max_results = maxResults;

                return this._rpc('search_streets_smart', rpcParams, { signal: options.signal });
            }

            // Legacy/Standard search
            const istatCode = options.municipality || options.istat_code;
            const params = { name: `ilike.*${query}*`, limit: options.max_results ?? options.limit ?? 100 };
            const endpoint = istatCode ? 'streets' : 'streets_full';
            if (istatCode) {
                params.istat_code = `eq.${istatCode}`;
                params.order = 'name.asc';
            } else {
                params.order = 'municipality.asc,name.asc';
            }
            return this._fetch(endpoint, params, { signal: options.signal });
        }

        async searchAddresses(streetId, query = '', options = {}) {
            if (!streetId) return [];
            const endpoint = options.unified ? 'access_points' : 'addresses';
            const params = {
                street_id: `eq.${streetId}`,
                limit: options.max_results ?? options.limit ?? 50,
                order: 'number.asc'
            };
            if (query) {
                const queryKey = options.unified ? 'label' : 'full_number';
                params[queryKey] = `ilike.*${query}*`;
            }
            return this._fetch(endpoint, params, { signal: options.signal });
        }

        async getAddressDetails(id, options = {}) {
            const data = await this._fetch('address_details', { id: `eq.${id}` }, { signal: options.signal });
            return data.length > 0 ? data[0] : null;
        }

        async getAccessPoints(streetId, number, extension = null, options = {}) {
            const params = {
                street_id: `eq.${streetId}`,
                number: `eq.${number}`,
                order: 'label.asc'
            };
            if (extension) params.extension = `eq.${extension}`;
            return this._fetch('access_points', params, { signal: options.signal });
        }

        async findNearestAddresses(lat, lon, options = {}) {
            const rpcParams = { lat, lon };
            if (options.max_distance_meters != null) rpcParams.max_distance_meters = options.max_distance_meters;
            if (options.max_results != null) rpcParams.max_results = options.max_results;
            return this._rpc('search_nearby_addresses', rpcParams, { signal: options.signal });
        }

        async findMunicipalityByCoords(lat, lon, options = {}) {
            const data = await this._rpc('find_municipality_by_coords', { lat, lon }, { signal: options.signal });
            return data.length > 0 ? data[0] : null;
        }

        async getDatasetStatus(options = {}) {
            return this._fetch('dataset_status', { order: 'region.asc' }, { signal: options.signal });
        }

        // --- UI Methods (Browser Only) ---

        attachAutocomplete(config) {
            if (typeof window === 'undefined') {
                throw new Error('attachAutocomplete() requires a browser environment with DOM access.');
            }
            const { fields, outputs, options = {} } = config;

            // Register callbacks
            this._callbacks = {
                onRegionChange: config.onRegionChange,
                onProvinceChange: config.onProvinceChange,
                onMunicipalityChange: config.onMunicipalityChange,
                onStreetChange: config.onStreetChange,
                onDugChange: config.onDugChange,
                onAddressChange: config.onAddressChange,
                onVariantChange: config.onVariantChange,
                onStateChange: config.onStateChange
            };

            // Handle Clear Buttons (Optional UI helper)
            if (config.clearButtons) {
                Object.entries(config.clearButtons).forEach(([key, btn]) => {
                    const input = fields[key];
                    if (!input || !btn) return;
                    const displayStyle = btn.getAttribute('data-display') || 'block';
                    const toggle = () => { btn.style.display = input.value ? displayStyle : 'none'; };
                    input.addEventListener('input', toggle);
                    btn.addEventListener('click', () => {
                        input.value = '';
                        input.dispatchEvent(new Event('input')); // Triggers internal reset
                        input.focus();
                        toggle();
                    });
                    toggle(); // Initial state
                });
            }

            if (fields.region) this._bindElement(fields.region, () => this.getRegions(), (item) => {
                this._setState('region', item);
                if (outputs?.region_code) outputs.region_code.value = item ? (item.id || item.code) : '';
                this._resetDownstream('region', config);
            }, options);

            if (fields.province) this._bindElement(fields.province, () => this.getProvinces(this.state.region?.code), (item) => {
                this._setState('province', item);
                if (outputs?.province_code) outputs.province_code.value = item ? (item.id || item.code) : '';
                this._resetDownstream('province', config);
            }, options);

            if (fields.street_type && fields.street_type.tagName === 'SELECT') {
                this._refreshSelect(fields.street_type, () => this.getDugs());
                fields.street_type.addEventListener('change', (e) => {
                    const val = e.target.value ? parseInt(e.target.value, 10) : null;
                    this._setState('dug_id', val);
                });
            }

            if (fields.municipality) this._bindElement(fields.municipality, (v) => this.searchMunicipalities(v, {
                province_code: this.state.province?.code,
                region_code: this.state.region?.code
            }), (item) => {
                this._setState('municipality', item);
                if (outputs?.istat_code) outputs.istat_code.value = item ? item.istat_code : '';
                this._resetDownstream('municipality', config);
            }, options);

            if (fields.street) {
                const streetDisplayLimit = Math.min(Math.max(Number(options.max_results ?? options.limit ?? 50), 1), 200);
                const streetRequestLimit = streetDisplayLimit < 200 ? streetDisplayLimit + 1 : 200;
                this._bindElement(fields.street, (v) => this.searchStreets(v, {
                    municipality: this.state.municipality?.istat_code,
                    province: this.state.province?.code,
                    region: this.state.region?.code,
                    dug_id: this.state.dug_id,
                    smart: options.smart !== false,
                    strict_mode: options.strict_mode ?? options.strict ?? false,
                    any_word_order: options.any_word_order || false,
                    max_results: streetRequestLimit
                }), (item) => {
                    this._setState('street', item);
                    if (outputs?.street_id) outputs.street_id.value = item ? item.id : '';
                    this._resetDownstream('street', config);

                    if (item && !this.state.municipality && fields.municipality) {
                        this._setState('municipality', { istat_code: item.istat_code, name: item.display_municipality });
                        this._setElementValue(fields.municipality, item.display_municipality);
                    }
                    if (item && !this.state.dug_id && fields.street_type && fields.street_type.tagName === 'SELECT') {
                        this._setElementValue(fields.street_type, item.street_type);
                        const selectedDug = Array.from(fields.street_type.options).find(o => o.textContent === item.street_type);
                        if (selectedDug) this._setState('dug_id', parseInt(selectedDug.value, 10));
                    }
                }, { ...options, _displayLimit: streetDisplayLimit });
            }

            if (fields.address) {
                if (fields.address.tagName === 'SELECT') {
                    fields.address.addEventListener('change', (e) => {
                        const selected = e.target.selectedOptions[0];
                        if (!selected || !selected.dataset.raw) {
                            this._setState('address', null);
                            if (outputs?.address_id) outputs.address_id.value = '';
                            this._resetDownstream('address', config);
                            return;
                        }
                        const item = JSON.parse(selected.dataset.raw);
                        this._setState('address', item);
                        if (outputs?.address_id) outputs.address_id.value = item.id;
                        this._resetDownstream('address', config);
                    });
                } else {
                    this._setupAutocomplete(fields.address, (v) => this._searchAddresses(v, options), (item) => {
                        this._setState('address', item);
                        if (outputs?.address_id) outputs.address_id.value = item ? item.id : '';
                        this._resetDownstream('address', config);
                    }, options);
                }
            }

            if (fields.variant && fields.variant.tagName === 'SELECT') {
                fields.variant.addEventListener('change', (e) => {
                    const selected = e.target.selectedOptions[0];
                    if (!selected || !selected.dataset.raw) return;
                    const item = JSON.parse(selected.dataset.raw);
                    this._setState('variant', item);
                    if (outputs?.variant_id) outputs.variant_id.value = item.id;
                });
            }
        }

        async _searchAddresses(query, options) {
            if (!this.state.street) return [];
            return this.searchAddresses(this.state.street.id, query, options);
        }

        _bindElement(el, sourceFn, onSelect, options = {}) {
            if (el.tagName === 'SELECT') {
                this._refreshSelect(el, sourceFn);
                el.addEventListener('change', (e) => {
                    const selected = e.target.selectedOptions[0];
                    if (!selected || !selected.dataset.raw) return;
                    onSelect(JSON.parse(selected.dataset.raw));
                });
            } else {
                this._setupAutocomplete(el, sourceFn, onSelect, options);
            }
        }

        async _refreshSelect(el, sourceFn) {
            el.innerHTML = '<option value="">...</option>';
            const data = await sourceFn('');
            el.innerHTML = '<option value="">-- Seleziona --</option>';
            data.forEach(item => {
                const opt = document.createElement('option');
                opt.value = item.id || item.code || item.istat_code;
                opt.textContent = item.nome || item.name || item.display_name || item.full_number || item.label;
                opt.dataset.raw = JSON.stringify(item);
                el.appendChild(opt);
            });
        }

        _setupAutocomplete(el, sourceFn, onSelect, options = {}) {
            const suggEl = document.createElement('div');
            suggEl.className = 'anncsu-suggestions-list';
            document.body.appendChild(suggEl);

            let currentRequestId = 0;
            let lastDisplayedRequestId = 0;

            const position = () => {
                const r = el.getBoundingClientRect();
                suggEl.style.cssText = `display:none; position:absolute; z-index:9999; background:white; border:1px solid #ccc; width:${r.width}px; left:${r.left + window.scrollX}px; top:${r.bottom + window.scrollY}px; max-height:280px; overflow-y:auto; box-shadow:0 4px 6px rgba(0,0,0,0.1);`;
            };

            el.addEventListener('input', this.debounce(async (e) => {
                const val = e.target.value;
                const requestId = ++currentRequestId;

                if (val.length < 1) {
                    lastDisplayedRequestId = requestId;
                    suggEl.style.display = 'none';
                    onSelect(null);
                    return;
                }
                const data = await sourceFn(val);

                // Only display if this result is newer than what's currently shown
                if (requestId <= lastDisplayedRequestId) return;
                lastDisplayedRequestId = requestId;

                suggEl.innerHTML = '';
                if (data.length > 0) {
                    const displayLimit = options._displayLimit;
                    const hasMore = Boolean(displayLimit && (
                        data.length > displayLimit || (displayLimit >= 200 && data.length >= 200)
                    ));
                    const visibleData = (displayLimit && data.length > displayLimit)
                        ? data.slice(0, displayLimit)
                        : data;

                    position();
                    suggEl.style.display = 'block';
                    visibleData.forEach(item => {
                        const div = document.createElement('div');
                        div.style.padding = '8px';
                        div.style.cursor = 'pointer';
                        div.style.borderBottom = '1px solid #eee';
                        const rawLabel = item.full_number || item.label || item.display_name || item.name || '';
                        const label = this._escapeHtml(rawLabel);
                        const streetType = this._escapeHtml(item.display_street_type || '');
                        const province = this._escapeHtml(item.province || '');
                        const municipality = this._escapeHtml(item.display_municipality || '');
                        const region = this._escapeHtml(item.region || '');

                        let html = `<div><strong>${label}</strong></div>`;

                        if (options.compactSuggestions) {
                            if (streetType) {
                                html = `<div>${streetType} <strong>${label}</strong>${province ? ` <small style="color:#64748b">(${province})</small>` : ''}</div>`;
                            } else if (province) {
                                html = `<div><strong>${label}</strong> <small style="color:#64748b">(${province})</small></div>`;
                            }
                        } else {
                            if (streetType) {
                                html = `<div>${streetType} <strong>${label}</strong></div>`;
                                const sub = [municipality, province ? `(${province})` : ''].filter(Boolean).join(' ');
                                if (sub) html += `<small style="color:#64748b">${sub}</small>`;
                            } else if (province || region) {
                                const sub = [province, region ? `(${region})` : ''].filter(Boolean).join(' ');
                                html = `<div><strong>${label}</strong></div><small style="color:#64748b">${sub}</small>`;
                            }
                        }

                        div.innerHTML = html;
                        div.onclick = () => {
                            el.value = rawLabel;
                            suggEl.style.display = 'none';
                            onSelect(item);
                        };
                        suggEl.appendChild(div);
                    });

                    if (hasMore) {
                        const hint = document.createElement('div');
                        hint.className = 'anncsu-more-hint';
                        hint.style.cssText = 'padding:8px 10px; font-size:0.78rem; color:#475569; background:#f8fafc; border-top:1px solid #e2e8f0; text-align:center; cursor:default;';
                        const customText = typeof options.moreResultsText === 'function'
                            ? options.moreResultsText(displayLimit)
                            : options.moreResultsText;
                        hint.textContent = customText || `Mostrati i primi ${displayLimit} risultati — ci sono altre corrispondenze, affina per Regione, Provincia o Comune.`;
                        hint.addEventListener('click', (ev) => ev.stopPropagation());
                        suggEl.appendChild(hint);
                    }
                }
            }));
            document.addEventListener('click', (e) => { if (e.target !== el) suggEl.style.display = 'none'; });
        }

        _resetDownstream(level, config) {
            const levels = ['region', 'province', 'municipality', 'street', 'address', 'variant'];
            const idx = levels.indexOf(level);

            for (let i = idx + 1; i < levels.length; i++) {
                const l = levels[i];
                this._setState(l, null);

                const field = config.fields[l];
                if (field) {
                    if (field.tagName === 'SELECT') {
                        if (i === idx + 1) {
                            field.disabled = false;
                            this._refreshSelect(field, () => this._getDownstreamSource(l));
                        } else {
                            field.innerHTML = `<option value="">-- Seleziona ${l} --</option>`;
                            field.disabled = true;
                        }
                    } else {
                        field.value = '';
                    }
                }
                const outKey = l === 'street' || l === 'address' || l === 'variant' ? l + '_id' : l + '_code';
                if (config.outputs && config.outputs[outKey]) config.outputs[outKey].value = '';
            }
        }

        _getDownstreamSource(level) {
            if (level === 'province') return this.getProvinces(this.state.region?.code);
            if (level === 'municipality') return this.searchMunicipalities('', { province_code: this.state.province?.code });
            return [];
        }

        _setElementValue(el, val) {
            if (el.tagName === 'SELECT') {
                for (const opt of el.options) if (opt.textContent === val || opt.value == val) { el.value = opt.value; break; }
            } else el.value = val;
        }
    }

    return ItalianAddressClient;
}));
