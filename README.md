# Italian Address Lookup & Normalization (JS Client)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![API Status](https://img.shields.io/badge/API-Live-brightgreen)](https://anncsu.dataws.it)

The most efficient way to integrate **certified Italian address lookup** into your web applications. This library provides a seamless interface for the **DataWS Italian Address API**, an independent gateway serving official national data from the [ANNCSU database](https://anncsu.dataws.it).

> **Important Disclosure:** This is an **independent third-party service** provided by DataWS. While the data is sourced from official Italian institutional archives (ISTAT & Revenue Agency), the API service and this client are not affiliated with, authorized by, or in any way connected to any government body.

## 🚀 Why use this?
Inaccurate address data costs money. Whether it's for e-commerce checkouts, shipping forms, or user registration, this client ensures your data is:
- **Verified:** Based on official data from **ISTAT** and **Italian Revenue Agency**.
- **Formatted:** Consistent Title Case formatting (e.g., *Via D'Azeglio* instead of *VIA D'AZEGLIO*).
- **Enriched:** Includes ISTAT codes, province initials, and region data.

## ✨ Key Features
- **Zero Dependencies:** Pure Vanilla JS (less than 10KB).
- **Geographic Cascading:** Automatic filtering from Region > Province > Municipality > Street.
- **Auto-Mapping:** Save technical IDs (ISTAT, Street ID) directly to your hidden fields.
- **National Search:** Users can type a street name, and the client will automatically identify the correct city.

---

## 📦 Installation

### Browser (CDN)
Simply include the library in your project via jsDelivr:
```html
<script src="https://cdn.jsdelivr.net/gh/pallari-dev/italian-address-client@v1.3.2/italian-address-client.js"></script>
```

### Node.js (NPM)
```bash
npm install @pallari/italian-address-client
```

## 🛠 Usage

### Browser (Professional UI Integration)
The library includes a powerful `attachAutocomplete` method that handles the entire UI logic for you.

```javascript
const client = new ItalianAddressClient();
client.attachAutocomplete({
    fields: {
        municipality: document.getElementById('city-input'),
        street: document.getElementById('street-input')
    },
    // NEW: React to user selections with callbacks
    onMunicipalityChange: (municipality) => console.log('City selected:', municipality),
    onStreetChange: (street) => {
        console.log('Street selected:', street);
        // Example: load house numbers for this street
    }
});
```

### Node.js / ESM (Nuxt, Vue, React, Next.js)
```javascript
import { ItalianAddressClient } from '@pallari/italian-address-client';

const client = new ItalianAddressClient({
    // Optional: point to a local server proxy (e.g. '/api/_anncsu')
    baseUrl: 'https://anncsu-api.dataws.it/v1',
    // Optional: publishable/server API key (automatically sent via X-API-Key header)
    apiKey: 'pk_your_api_key',
    // Optional: handle HTTP 429 (rate limit) / 403 (key/domain) errors
    onError: (err) => console.warn(err.status, err.hint || err.message)
});

async function validateAddress() {
    // Smart Search: accent-insensitive, automatic DUG splitting, geo filters
    const streets = await client.searchStreets('garibaldi giuseppe', {
        province: 'MI',        // accepts initials ('MI'), code ('015') or name ('Milano')
        any_word_order: true,  // matches "Corso Giuseppe Garibaldi"
        max_results: 50        // 1..200 (default: 50)
    });
    console.log(streets[0]); // Certified data from ANNCSU

    // Optional: check regional dataset sync dates and GPS coverage
    const status = await client.getDatasetStatus();
    console.log(status[0]);
}
```

CommonJS (`require('@pallari/italian-address-client')`) is also supported out of the box.

---

## 🛠 Advanced Configuration

### `attachAutocomplete` Options
| Option | Type | Description |
| --- | --- | --- |
| `fields` | `Object` | Map of DOM elements (`municipality`, `street`, `region`, `province`, `street_type`, `address`, `variant`). |
| `outputs` | `Object` | Map of DOM elements to automatically fill with IDs (`region_code`, `province_code`, `istat_code`, `street_id`, `address_id`, `variant_id`). |
| `onMunicipalityChange` | `Function` | Callback fired when a municipality is selected. |
| `onStreetChange` | `Function` | Callback fired when a street is selected. |
| `onDugChange` | `Function` | Callback fired when a street type (DUG) is selected via `<select>`. |
| `onStateChange` | `Function` | Callback fired on any state update. |

### `searchStreets` Options
| Option | Type | Description |
| --- | --- | --- |
| `municipality` | `string` | Municipality ISTAT code (`'015146'`), cadastral code (`'F205'`) or name (`'Milano'`). Alias: `istat_code`. |
| `province` | `string` | Province initials (`'MI'`), code (`'015'`) or name (`'Milano'`). Alias: `province_code`. |
| `region` | `string` | Region code (`'03'`) or name (`'Lombardia'`). Alias: `region_code`. |
| `smart` | `boolean` | (Default: `true`) Enables automatic DUG/Name splitting and accent-insensitive search. |
| `dug_id` | `number` | Filter by a specific DUG ID (from `getDugs()`). |
| `strict_mode` | `boolean` | (Default: `false`) Only returns matches with the detected/provided DUG. Alias: `strict`. |
| `any_word_order` | `boolean` | (Default: `false`) Matches words in any order (`"garibaldi giuseppe"` → `"Giuseppe Garibaldi"`). |
| `max_results` | `number` | (Default: `50`, max `200`) Maximum number of results. Alias: `limit`. |
| `signal` | `AbortSignal` | Optional `AbortController.signal` to cancel in-flight requests. |

### Advanced: Geographical Filters (Region & Province)
You can use standard `<select>` menus for higher-level filters. The client handles the cascading logic:

```javascript
client.attachAutocomplete({
    fields: {
        region: document.getElementById('region-select'), // <select>
        province: document.getElementById('province-select'), // <select>
        municipality: document.getElementById('city-input') // <input>
    }
});
```

---

## 🇮🇹 Supporto Italiano
Cerchi una soluzione per la **normalizzazione degli indirizzi** in Italia? Questo client ti permette di accedere al database ufficiale nazionale (ANNCSU) per garantire che ogni indirizzo inserito dai tuoi utenti sia certificato e geograficamente corretto.

## 📄 License
Distributed under the MIT License. See `LICENSE` for more information.

## 📧 Enterprise Support
Need a dedicated API key with higher rate limits or custom features? 
Visit [anncsu.dataws.it](https://anncsu.dataws.it) or contact us at [info@dataws.it](mailto:info@dataws.it).
