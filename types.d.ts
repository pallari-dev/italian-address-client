/**
 * @pallari/italian-address-client (v1.3.2)
 * TypeScript definitions for the isomorphic Italian Address Client.
 */

export interface Region {
  code: string;
  name: string;
}

export interface Province {
  code: string;
  name: string;
  initials: string;
  region_code: string;
}

export interface StreetType {
  id: number;
  nome: string;
}

export type GeoCoverageStatus = 'full' | 'partial' | 'none';

export interface Municipality {
  istat_code: string;
  name: string;
  name_other_language: string | null;
  region_code: string;
  region: string;
  province_code: string;
  province: string;
  province_initials?: string;
  cadastral_code: string;
  streets_count?: number;
  addresses_count?: number;
  geolocated_addresses_count?: number;
  geo_coverage_pct?: number;
  geo_status?: GeoCoverageStatus;
}

export interface Street {
  id: number;
  istat_code: string;
  national_id: number;
  street_type: string | null;
  display_street_type: string | null;
  name: string;
  display_name: string;
  full_street_name: string;
  locality: string | null;
  municipality?: string;
  display_municipality?: string;
  province?: string;
  region?: string;
}

export interface Address {
  id: number;
  street_id: number;
  istat_code: string;
  number: number | null;
  extension: string | null;
  full_number: string;
  specificity: string | null;
  other_entries_count: number;
  metric: string | null;
  zip_code: string | null;
  longitude: number | null;
  latitude: number | null;
  geom: unknown | null;
}

export interface AccessPoint {
  id: number;
  street_id: number;
  national_id: string;
  label: string;
  number: number | null;
  extension: string | null;
}

export interface NearestAddress {
  id: number;
  street_id: number;
  street_name: string;
  full_number: string;
  municipality: string;
  istat_code: string;
  province_initials: string;
  province_code: string;
  distance_meters: number;
  latitude: number;
  longitude: number;
}

export type DatasetSyncStatus = 'ok' | 'partial' | 'error' | 'pending';

export interface DatasetStatus {
  region_code: string;
  dataset_code: string;
  region: string;
  streets_file_date: string | null;
  addresses_file_date: string | null;
  last_imported_at: string | null;
  last_checked_at: string | null;
  status: DatasetSyncStatus;
  streets_count: number;
  addresses_count: number;
  geolocated_addresses_count: number;
  geo_coverage_pct: number;
}

export interface ApiError extends Error {
  status?: number;
  endpoint?: string;
  code?: string | null;
  details?: string | null;
  hint?: string | null;
}

export interface RequestOptions {
  signal?: AbortSignal;
  headers?: Record<string, string>;
  method?: 'GET' | 'POST';
}

export interface ClientOptions {
  /** Base API URL (absolute or relative proxy path, e.g. '/api/_anncsu') */
  baseUrl?: string;
  /** Default debounce delay in ms (default: 300) */
  debounceMs?: number;
  /** Optional API key (sent as X-API-Key, e.g. 'pk_...') or JWT / 'Bearer ...' (sent as Authorization) */
  apiKey?: string | null;
  /** Optional default HTTP headers */
  headers?: Record<string, string>;
  /** Optional error callback (e.g. to handle HTTP 429 rate limits or 403 key errors) */
  onError?: ((error: ApiError) => void) | null;
  /** Custom fetch implementation (useful for SSR or unit tests) */
  fetch?: typeof fetch;
}

export interface MunicipalitySearchOptions extends RequestOptions {
  limit?: number;
  province?: string;
  province_code?: string;
  region?: string;
  region_code?: string;
}

export interface StreetSearchOptions extends RequestOptions {
  /** Municipality ISTAT code ('015146'), cadastral code ('F205') or name ('Milano') */
  municipality?: string;
  /** Alias for municipality (backwards compatible) */
  istat_code?: string;
  /** Province initials ('MI'), code ('015') or name ('Milano') */
  province?: string;
  /** Alias for province (backwards compatible) */
  province_code?: string;
  /** Region code ('03') or name ('Lombardia') */
  region?: string;
  /** Alias for region (backwards compatible) */
  region_code?: string;
  /** Filter by DUG ID (from getDugs) */
  dug_id?: number | null;
  /** Use smart RPC search (default: true) */
  smart?: boolean;
  /** Only return matches matching the detected/provided DUG (default: false) */
  strict_mode?: boolean;
  /** Alias for strict_mode */
  strict?: boolean;
  /** Match words in any order (e.g. "garibaldi giuseppe" -> "Giuseppe Garibaldi") */
  any_word_order?: boolean;
  /** Max results (default: 50, clamped 1..200 by API) */
  max_results?: number;
  /** Alias for max_results */
  limit?: number;
}

export interface AddressSearchOptions extends RequestOptions {
  unified?: boolean;
  max_results?: number;
  limit?: number;
}

export interface NearestSearchOptions extends RequestOptions {
  max_distance_meters?: number;
  max_results?: number;
}

export interface ClientState {
  region: Region | null;
  province: Province | null;
  municipality: Municipality | null;
  street: Street | null;
  dug_id: number | null;
  address: Address | null;
  variant: AccessPoint | null;
}

export interface AutocompleteConfig {
  fields: {
    region?: HTMLElement | HTMLSelectElement;
    province?: HTMLElement | HTMLSelectElement;
    street_type?: HTMLSelectElement;
    municipality?: HTMLElement | HTMLSelectElement;
    street?: HTMLElement | HTMLSelectElement;
    address?: HTMLElement | HTMLSelectElement;
    variant?: HTMLSelectElement;
  };
  outputs?: {
    region_code?: HTMLInputElement;
    province_code?: HTMLInputElement;
    istat_code?: HTMLInputElement;
    street_id?: HTMLInputElement;
    address_id?: HTMLInputElement;
    variant_id?: HTMLInputElement;
  };
  clearButtons?: Record<string, HTMLElement>;
  options?: {
    smart?: boolean;
    strict?: boolean;
    strict_mode?: boolean;
    any_word_order?: boolean;
    max_results?: number;
    limit?: number;
    unified?: boolean;
    compactSuggestions?: boolean;
    moreResultsText?: string | ((limit: number) => string);
  };
  onRegionChange?: (region: Region | null) => void;
  onProvinceChange?: (province: Province | null) => void;
  onMunicipalityChange?: (municipality: Municipality | null) => void;
  onStreetChange?: (street: Street | null) => void;
  onDugChange?: (dug_id: number | null) => void;
  onAddressChange?: (address: Address | null) => void;
  onVariantChange?: (variant: AccessPoint | null) => void;
  onStateChange?: (state: ClientState) => void;
}

export class ItalianAddressClient {
  constructor(options?: ClientOptions);
  baseUrl: string;
  debounceMs: number;
  apiKey: string | null;
  headers: Record<string, string>;
  onError: ((error: ApiError) => void) | null;
  state: ClientState;

  debounce<T extends (...args: any[]) => any>(func: T, wait?: number): (...args: Parameters<T>) => void;
  _fetch<T = any>(endpoint: string, params?: Record<string, any>, fetchOptions?: RequestOptions): Promise<T[]>;
  _rpc<T = any>(functionName: string, params?: Record<string, any>, fetchOptions?: RequestOptions): Promise<T[]>;

  // Data Methods (Browser & Node.js / SSR)
  getRegions(options?: RequestOptions): Promise<Region[]>;
  getProvinces(regionCode?: string | null, options?: RequestOptions): Promise<Province[]>;
  getDugs(options?: RequestOptions): Promise<StreetType[]>;
  searchMunicipalities(query: string, options?: MunicipalitySearchOptions): Promise<Municipality[]>;
  searchStreets(query: string, options?: StreetSearchOptions): Promise<Street[]>;
  searchAddresses(streetId: number | string, query?: string, options?: AddressSearchOptions): Promise<(Address | AccessPoint)[]>;
  getAddressDetails(id: number | string, options?: RequestOptions): Promise<any>;
  getAccessPoints(streetId: number | string, number: number | string, extension?: string | null, options?: RequestOptions): Promise<AccessPoint[]>;
  findNearestAddresses(lat: number, lon: number, options?: NearestSearchOptions): Promise<NearestAddress[]>;
  findMunicipalityByCoords(lat: number, lon: number, options?: RequestOptions): Promise<Municipality | null>;
  getDatasetStatus(options?: RequestOptions): Promise<DatasetStatus[]>;

  // UI Methods (Browser Only)
  attachAutocomplete(config: AutocompleteConfig): void;
}

export default ItalianAddressClient;
