import { useState, useCallback } from "react";
import releaseData from "../../constants/releaseData.json";
import artistData from "../../constants/artistData.json";
import setData from "../../constants/setData.json";
import recData from "../../constants/recData.json";
import playlistData from "../../constants/playlistData.json";
import independentReleaseData from "../../constants/independentReleaseData.json";
import productData from "../../constants/productData.json";
import contestData from "../../constants/contestData.json";

// ---- helpers ----

const isEmpty = (value) => {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object")
    return (
      Object.keys(value).length === 0 ||
      Object.values(value).some((v) => isEmpty(v))
    );
  return false;
};

function inferFieldType(data, fieldKey) {
  for (const item of data) {
    const val = item[fieldKey];
    if (val === null || val === undefined) continue;
    if (typeof val === "string" && val.trim() === "") continue;
    if (Array.isArray(val) && val.length === 0) continue;
    if (Array.isArray(val)) {
      if (typeof val[0] === "number") return "number-array";
      if (typeof val[0] === "string") return "string-array";
      return "object-array";
    }
    if (typeof val === "object") return "object";
    return typeof val; // 'string' | 'number' | 'boolean'
  }
  // naming-convention fallbacks
  const MAP = {
    release_bio: "string-array",
    body_paragraphs: "string-array",
    rules: "string-array",
    recommendations: "string-array",
    photos: "string-array",
    product_bio: "string-array",
    links: "object",
    social_platforms: "object",
    music_platforms: "object",
    location: "object",
    tracklist: "object-array",
    resources: "object-array",
  };
  if (MAP[fieldKey]) return MAP[fieldKey];
  if (fieldKey.endsWith("_ids") || fieldKey === "artist_ids")
    return "number-array";
  return "string";
}

// Compute the union of all keys for every object-type field across all items.
// This is the canonical shape for that field within this dataset.
function getCanonicalObjectShapes(data, fields) {
  const shapes = {};
  for (const field of fields) {
    if (inferFieldType(data, field.key) !== "object") continue;
    const allKeys = new Set();
    for (const item of data) {
      const val = item[field.key];
      if (val && typeof val === "object" && !Array.isArray(val)) {
        Object.keys(val).forEach((k) => allKeys.add(k));
      }
    }
    if (allKeys.size > 0) {
      shapes[field.key] = Object.fromEntries([...allKeys].map((k) => [k, ""]));
    }
  }
  return shapes;
}

function parseForJSON(rawValue, type) {
  if (type === "string-array")
    return rawValue.split("\n").filter((s) => s.trim() !== "");
  if (type === "number-array")
    return rawValue
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map(Number)
      .filter((n) => !isNaN(n));
  if (type === "object") return rawValue;
  if (type === "object-array") {
    try {
      return JSON.parse(rawValue);
    } catch {
      return [];
    }
  }
  if (type === "number") return Number(rawValue) || 0;
  return rawValue;
}

function applyEditsToItem(item, itemEdits, fields, data) {
  if (!itemEdits || Object.keys(itemEdits).length === 0) return item;
  const result = { ...item };
  for (const [fieldKey, rawValue] of Object.entries(itemEdits)) {
    const type = inferFieldType(data, fieldKey);
    result[fieldKey] = parseForJSON(rawValue, type);
  }
  return result;
}

// canonicalShapes: { [fieldKey]: { [objKey]: "" } }
// Merges object fields with the canonical shape before isEmpty so that
// keys absent from an item (but present in other items) are caught.
function getItemHealth(item, fields, canonicalShapes = {}) {
  const missing = fields.filter((f) => {
    let val = item[f.key];
    if (canonicalShapes[f.key]) {
      const current =
        val && typeof val === "object" && !Array.isArray(val) ? val : {};
      val = { ...canonicalShapes[f.key], ...current };
    }
    return isEmpty(val);
  });
  const requiredMissing = missing.filter((f) => f.required);
  const score = ((fields.length - missing.length) / fields.length) * 100;
  return { missing, requiredMissing, score };
}

function getDatasetStats(data, fields, allEdits = {}, canonicalShapes = {}) {
  const items = data.map((item, idx) => {
    const editedItem = applyEditsToItem(item, allEdits[idx], fields, data);
    return {
      item,
      editedItem,
      idx,
      ...getItemHealth(editedItem, fields, canonicalShapes),
    };
  });
  const complete = items.filter((i) => i.missing.length === 0).length;
  const avgScore =
    items.length > 0
      ? items.reduce((sum, i) => sum + i.score, 0) / items.length
      : 100;
  return { items, complete, avgScore, total: data.length };
}

function scoreClass(score) {
  if (score === 100) return "perfect";
  if (score >= 80) return "good";
  return "warn";
}

// ---- field schemas ----

const RELEASE_FIELDS = [
  { key: "name", label: "Name", required: true },
  { key: "local_path", label: "Slug", required: true },
  { key: "id", label: "ID", required: true },
  { key: "label_number", label: "Label #", required: false },
  { key: "release_type", label: "Type", required: true },
  { key: "album_art", label: "Art", required: true },
  { key: "release_date", label: "Date", required: true },
  { key: "genre", label: "Genre", required: true },
  { key: "release_bio", label: "Bio", required: true },
  { key: "primary_artist_ids", label: "Artists", required: true },
  { key: "tracklist", label: "Tracklist", required: false },
  { key: "links", label: "Links", required: false },
];

const ARTIST_FIELDS = [
  { key: "id", label: "ID", required: true },
  { key: "name", label: "Name", required: true },
  { key: "local_path", label: "Slug", required: true },
  { key: "photos", label: "Photos", required: true },
  { key: "email", label: "Email", required: false },
  { key: "location", label: "Location", required: false },
  { key: "quote", label: "Quote", required: false },
  { key: "body_paragraphs", label: "Bio", required: false },
  { key: "roles", label: "Roles", required: false },
  { key: "social_platforms", label: "Social", required: false },
  { key: "music_platforms", label: "Music", required: false },
  { key: "epk", label: "EPK", required: false },
];

const PRODUCT_FIELDS = [
  { key: "id", label: "ID", required: true },
  { key: "name", label: "Name", required: true },
  { key: "local_path", label: "Slug", required: true },
  { key: "product_image", label: "Image", required: true },
  { key: "product_bio", label: "Bio", required: true },
  { key: "primary_artist_ids", label: "Artists", required: true },
  { key: "links", label: "Links", required: false },
];

const CONTEST_FIELDS = [
  { key: "local_path", label: "Slug", required: true },
  { key: "name", label: "Name", required: true },
  { key: "label_number", label: "Label #", required: false },
  { key: "deadline", label: "Deadline", required: true },
  { key: "album_art", label: "Art", required: true },
  { key: "description", label: "Description", required: false },
  { key: "rules", label: "Rules", required: true },
  { key: "recommendations", label: "Recs", required: false },
  { key: "resources", label: "Resources", required: false },
];

// Pre-compute canonical shapes once at load time — these never change.
const DATASETS = [
  {
    key: "releases",
    label: "WRC Releases",
    data: releaseData,
    fields: RELEASE_FIELDS,
    file: "releaseData.json",
  },
  {
    key: "artists",
    label: "Artists",
    data: artistData,
    fields: ARTIST_FIELDS,
    file: "artistData.json",
  },
  {
    key: "sets",
    label: "Sets",
    data: setData,
    fields: RELEASE_FIELDS,
    file: "setData.json",
  },
  {
    key: "recordings",
    label: "Recordings",
    data: recData,
    fields: RELEASE_FIELDS,
    file: "recData.json",
  },
  {
    key: "playlists",
    label: "Playlists",
    data: playlistData,
    fields: RELEASE_FIELDS,
    file: "playlistData.json",
  },
  {
    key: "independent",
    label: "Independent",
    data: independentReleaseData,
    fields: RELEASE_FIELDS,
    file: "independentReleaseData.json",
  },
  {
    key: "products",
    label: "Products",
    data: productData,
    fields: PRODUCT_FIELDS,
    file: "productData.json",
  },
  {
    key: "contests",
    label: "Contests",
    data: contestData,
    fields: CONTEST_FIELDS,
    file: "contestData.json",
  },
].map((ds) => ({
  ...ds,
  canonicalShapes: getCanonicalObjectShapes(ds.data, ds.fields),
}));

// ---- field editor components ----

const LONG_TEXT_FIELDS = ["quote", "description", "h4", "disclosure"];

// Human-readable labels for shorthand object keys
const OBJECT_KEY_LABELS = {
  // music / release platforms
  bc: "Bandcamp URL",
  sp: "Spotify URL",
  ap: "Apple Music URL",
  yt: "YouTube URL",
  sc: "SoundCloud URL",
  bp: "Beatport URL",
  az: "Amazon Music URL",
  dz: "Deezer URL",
  pd: "Pandora URL",
  mc: "Mixcloud URL",
  au: "Audius URL",
  ls: "Livesets URL",
  hn: "HearNow URL",
  gr: "Gumroad URL",
  dr: "Google Drive URL",
  gh: "GitHub URL",
  tn: "Tindie URL",
  // social platforms
  ig: "Instagram URL",
  fb: "Facebook URL",
  tw: "Twitter / X URL",
  tt: "TikTok URL",
  wb: "Website URL",
  wk: "Wikipedia URL",
  ra: "Resident Advisor URL",
  // location
  city: "City name",
  country: "Country name",
};

// For unknown keys, scan other items in the dataset to find an example value.
// If it looks like a URL, return the domain as a hint: "https://domain.com/..."
function getObjectKeyPlaceholder(key, data, fieldKey) {
  if (OBJECT_KEY_LABELS[key]) return OBJECT_KEY_LABELS[key];
  for (const item of data) {
    const obj = item[fieldKey];
    if (!obj || typeof obj !== "object") continue;
    const val = obj[key];
    if (!val || typeof val !== "string" || !val.trim()) continue;
    try {
      const { protocol, hostname } = new URL(val);
      return `${protocol}//${hostname}/…`;
    } catch {
      return `e.g. ${val}`;
    }
  }
  return `${key}…`;
}

// Returns the first non-empty string value found for a key across all items.
function getExampleValue(key, data, fieldKey) {
  for (const item of data) {
    const obj = item[fieldKey];
    if (!obj || typeof obj !== "object") continue;
    const val = obj[key];
    if (val && typeof val === "string" && val.trim()) return val.trim();
  }
  return null;
}

function FieldEditor({ field, rawValue, type, data, onChange }) {
  if (type === "string-array") {
    return (
      <textarea
        className="dhd-textarea"
        value={rawValue}
        onChange={(e) => onChange(e.target.value)}
        placeholder="One item per line..."
        rows={3}
      />
    );
  }
  if (type === "number-array") {
    return (
      <input
        className="dhd-input"
        value={rawValue}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Comma-separated IDs, e.g. 1, 2, 3"
      />
    );
  }
  if (type === "object") {
    const obj =
      typeof rawValue === "object" && rawValue !== null ? rawValue : {};
    const keys = Object.keys(obj);
    return (
      <div className="dhd-object-editor">
        {keys.length === 0 ? (
          <span className="dhd-no-template">
            No keys found across any items in this dataset
          </span>
        ) : (
          keys.map((key) => (
            <div key={key} className="dhd-object-row">
              <span
                className={`dhd-object-key ${
                  !obj[key] ? "dhd-object-key-empty" : ""
                }`}
              >
                {key}
              </span>
              <input
                className="dhd-input"
                value={obj[key]}
                onChange={(e) => onChange({ ...obj, [key]: e.target.value })}
                placeholder={getObjectKeyPlaceholder(key, data, field.key)}
              />
            </div>
          ))
        )}
      </div>
    );
  }
  if (type === "object-array") {
    return (
      <textarea
        className="dhd-textarea dhd-textarea-mono"
        value={rawValue}
        onChange={(e) => onChange(e.target.value)}
        placeholder='Enter JSON array, e.g. [{"track_number": 1, ...}]'
        rows={5}
      />
    );
  }
  if (LONG_TEXT_FIELDS.includes(field.key)) {
    return (
      <textarea
        className="dhd-textarea"
        value={rawValue}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Enter text..."
        rows={2}
      />
    );
  }
  return (
    <input
      className="dhd-input"
      value={rawValue}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Enter value..."
    />
  );
}

// ---- schema panel ----

function SchemaPanel({ dataset, removedKeys, onRemoveKey, onRestoreKey }) {
  const objectFields = dataset.fields.filter(
    (f) =>
      dataset.canonicalShapes[f.key] &&
      Object.keys(dataset.canonicalShapes[f.key]).length > 0
  );
  if (objectFields.length === 0) return null;

  return (
    <div className="dhd-schema-panel">
      {objectFields.map((field) => {
        const shape = dataset.canonicalShapes[field.key];
        const removed = removedKeys[field.key] || [];
        return (
          <div key={field.key} className="dhd-schema-field">
            <div className="dhd-schema-field-header">
              <code className="dhd-schema-field-key">{field.key}</code>
              <span className="dhd-schema-field-label">{field.label}</span>
            </div>
            <div className="dhd-schema-keys">
              {Object.keys(shape).map((key) => {
                const fillCount = dataset.data.filter((item) => {
                  const obj = item[field.key];
                  return obj && !isEmpty(obj[key]);
                }).length;
                const isRemoved = removed.includes(key);
                return (
                  <div
                    key={key}
                    className={`dhd-schema-key-row ${isRemoved ? "removed" : ""}`}
                  >
                    <code className="dhd-schema-key-code">{key}</code>
                    {OBJECT_KEY_LABELS[key] ? (
                      <span className="dhd-schema-key-name">
                        {OBJECT_KEY_LABELS[key]}
                      </span>
                    ) : (() => {
                      const example = getExampleValue(key, dataset.data, field.key);
                      return example ? (
                        <span className="dhd-schema-key-example" title={example}>
                          {example.length > 48 ? example.slice(0, 48) + "…" : example}
                        </span>
                      ) : (
                        <span className="dhd-schema-key-unknown">unknown key</span>
                      );
                    })()}
                    <span className="dhd-schema-fill">
                      {fillCount}/{dataset.data.length}
                    </span>
                    {isRemoved ? (
                      <button
                        className="dhd-schema-restore-btn"
                        onClick={() => onRestoreKey(field.key, key)}
                        title="Restore key"
                      >
                        ↩
                      </button>
                    ) : (
                      <button
                        className="dhd-schema-remove-btn"
                        onClick={() => onRemoveKey(field.key, key)}
                        title={`Remove "${key}" from all ${dataset.data.length} records on next copy`}
                      >
                        ×
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---- item row ----

function ItemRow({ item, itemIdx, fields, data, itemEdits, onEdit, canonicalShapes }) {
  const [open, setOpen] = useState(false);

  const editedItem = applyEditsToItem(item, itemEdits, fields, data);
  const { missing, requiredMissing } = getItemHealth(
    editedItem,
    fields,
    canonicalShapes
  );
  const hasEdits = itemEdits && Object.keys(itemEdits).length > 0;
  const allFilled = missing.length === 0;

  return (
    <>
      <div
        className={[
          "dhd-row",
          requiredMissing.length > 0
            ? "has-required"
            : allFilled
            ? "complete"
            : "has-optional",
          !allFilled ? "expandable" : "",
          open ? "open" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        onClick={() => !allFilled && setOpen((p) => !p)}
      >
        <span className="dhd-item-name">
          {item.name || item.local_path || `Item ${itemIdx + 1}`}
          {hasEdits && (
            <span className="dhd-edited-dot" title="Has unsaved edits">
              {" "}
              ●
            </span>
          )}
        </span>
        <div className="dhd-missing-fields">
          {allFilled ? (
            <span className="dhd-complete-badge">complete</span>
          ) : (
            missing.map((f) => (
              <span
                key={f.key}
                className={`dhd-badge ${f.required ? "required" : "optional"}`}
              >
                {f.label}
              </span>
            ))
          )}
        </div>
        {!allFilled && (
          <span className="dhd-chevron" aria-hidden>
            {open ? "▲" : "▼"}
          </span>
        )}
      </div>

      {open && (
        <div className="dhd-edit-form">
          {missing.map((field) => {
            const type = inferFieldType(data, field.key);
            // For object fields: merge canonical shape (all keys, empty) with the
            // item's current values so the editor shows every expected key,
            // pre-filled where data already exists.
            const rawValue =
              itemEdits?.[field.key] ??
              (type === "object"
                ? {
                    ...(canonicalShapes?.[field.key] || {}),
                    ...(item[field.key] &&
                    typeof item[field.key] === "object" &&
                    !Array.isArray(item[field.key])
                      ? item[field.key]
                      : {}),
                  }
                : "");
            return (
              <div key={field.key} className="dhd-field-row">
                <label className="dhd-field-label">
                  <span className="dhd-field-label-text">
                    {field.label}
                    {field.required && (
                      <span className="dhd-required-star"> *</span>
                    )}
                  </span>
                  <code className="dhd-field-key">{field.key}</code>
                </label>
                <FieldEditor
                  field={field}
                  rawValue={rawValue}
                  type={type}
                  data={data}
                  onChange={(val) => onEdit(itemIdx, field.key, val)}

                />
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

// ---- dataset detail ----

function DatasetDetail({ dataset }) {
  const [showAll, setShowAll] = useState(false);
  const [showSchema, setShowSchema] = useState(false);
  const [edits, setEdits] = useState({});
  const [removedKeys, setRemovedKeys] = useState({}); // { [fieldKey]: string[] }
  const [copyMsg, setCopyMsg] = useState("");

  const { canonicalShapes } = dataset;

  // Canonical shapes with removed keys filtered out — used for health checks.
  const effectiveShapes = Object.fromEntries(
    Object.entries(canonicalShapes).map(([fKey, shape]) => [
      fKey,
      Object.fromEntries(
        Object.entries(shape).filter(
          ([k]) => !(removedKeys[fKey] || []).includes(k)
        )
      ),
    ])
  );

  const stats = getDatasetStats(
    dataset.data,
    dataset.fields,
    edits,
    effectiveShapes
  );

  const hasChanges =
    Object.keys(edits).length > 0 ||
    Object.values(removedKeys).some((arr) => arr.length > 0);

  const handleEdit = useCallback((itemIdx, fieldKey, value) => {
    setEdits((prev) => ({
      ...prev,
      [itemIdx]: { ...(prev[itemIdx] || {}), [fieldKey]: value },
    }));
  }, []);

  const handleRemoveKey = useCallback((fieldKey, key) => {
    setRemovedKeys((prev) => ({
      ...prev,
      [fieldKey]: [...(prev[fieldKey] || []), key],
    }));
  }, []);

  const handleRestoreKey = useCallback((fieldKey, key) => {
    setRemovedKeys((prev) => ({
      ...prev,
      [fieldKey]: (prev[fieldKey] || []).filter((k) => k !== key),
    }));
  }, []);

  const handleCopy = () => {
    const merged = dataset.data.map((item, idx) => {
      const edited = applyEditsToItem(item, edits[idx], dataset.fields, dataset.data);
      // Strip removed keys from object fields
      const result = { ...edited };
      for (const [fieldKey, keys] of Object.entries(removedKeys)) {
        if (
          keys.length > 0 &&
          result[fieldKey] &&
          typeof result[fieldKey] === "object" &&
          !Array.isArray(result[fieldKey])
        ) {
          const obj = { ...result[fieldKey] };
          for (const key of keys) delete obj[key];
          result[fieldKey] = obj;
        }
      }
      return result;
    });
    navigator.clipboard
      .writeText(JSON.stringify(merged, null, 2))
      .then(() => {
        setCopyMsg(`Copied! Paste into src/constants/${dataset.file}`);
        setTimeout(() => setCopyMsg(""), 4000);
      })
      .catch(() => {
        setCopyMsg("Clipboard write failed — try from a secure context");
        setTimeout(() => setCopyMsg(""), 3000);
      });
  };

  const displayItems = showAll
    ? stats.items
    : stats.items.filter((i) => i.missing.length > 0);

  const hasObjectFields = dataset.fields.some(
    (f) =>
      effectiveShapes[f.key] && Object.keys(effectiveShapes[f.key]).length > 0
  );

  return (
    <div className="dhd-dataset">
      <div className="dhd-dataset-header">
        <div className="dhd-dataset-title">
          <h3>{dataset.label}</h3>
          <span className="dhd-count">{stats.total} items</span>
        </div>
        <div className="dhd-dataset-meta">
          <span className={`dhd-score-label ${scoreClass(stats.avgScore)}`}>
            {Math.round(stats.avgScore)}% complete
          </span>
          {hasObjectFields && (
            <button
              className={`dhd-filter-btn ${showSchema ? "schema-active" : ""}`}
              onClick={() => setShowSchema((p) => !p)}
            >
              Schema
            </button>
          )}
          <button
            className="dhd-filter-btn"
            onClick={() => setShowAll((p) => !p)}
          >
            {showAll ? "Incomplete only" : "Show all"}
          </button>
          <button
            className={`dhd-copy-btn ${hasChanges ? "has-edits" : ""}`}
            onClick={handleCopy}
            title={`Copy full JSON for src/constants/${dataset.file}`}
          >
            {hasChanges ? "Copy updated JSON" : "Copy JSON"}
          </button>
        </div>
      </div>

      {showSchema && (
        <SchemaPanel
          dataset={dataset}
          removedKeys={removedKeys}
          onRemoveKey={handleRemoveKey}
          onRestoreKey={handleRestoreKey}
        />
      )}

      {copyMsg && <p className="dhd-copy-msg">{copyMsg}</p>}

      {displayItems.length === 0 ? (
        <p className="dhd-all-clear">All {stats.total} items complete</p>
      ) : (
        <div className="dhd-table">
          <div className="dhd-table-header">
            <span>Item</span>
            <span>Missing fields</span>
          </div>
          {displayItems.map(({ item, idx }) => (
            <ItemRow
              key={idx}
              item={item}
              itemIdx={idx}
              fields={dataset.fields}
              data={dataset.data}
              itemEdits={edits[idx]}
              onEdit={handleEdit}
              canonicalShapes={effectiveShapes}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ---- top-level dashboard ----

export function DataHealthDashboard() {
  const [expanded, setExpanded] = useState(null);

  const summaries = DATASETS.map((ds) => ({
    ...ds,
    stats: getDatasetStats(ds.data, ds.fields, {}, ds.canonicalShapes),
  }));

  const totalItems = summaries.reduce((sum, ds) => sum + ds.stats.total, 0);
  const totalIncomplete = summaries.reduce(
    (sum, ds) => sum + (ds.stats.total - ds.stats.complete),
    0
  );

  return (
    <div className="dhd-root">
      <div className="dhd-global-stats">
        <span>
          <strong>{totalItems}</strong> total items
        </span>
        <span className="dhd-dot">·</span>
        <span className={totalIncomplete === 0 ? "dhd-green" : "dhd-amber"}>
          <strong>{totalIncomplete}</strong> incomplete
        </span>
      </div>

      <div className="dhd-summary-grid">
        {summaries.map((ds) => {
          const incomplete = ds.stats.total - ds.stats.complete;
          return (
            <button
              key={ds.key}
              className={`dhd-summary-card ${scoreClass(ds.stats.avgScore)} ${
                expanded === ds.key ? "active" : ""
              }`}
              onClick={() =>
                setExpanded((p) => (p === ds.key ? null : ds.key))
              }
            >
              <span className="dhd-card-label">{ds.label}</span>
              <span className="dhd-card-score">
                {Math.round(ds.stats.avgScore)}%
              </span>
              <span className="dhd-card-sub">
                {incomplete === 0
                  ? `${ds.stats.total} complete`
                  : `${incomplete} / ${ds.stats.total} incomplete`}
              </span>
            </button>
          );
        })}
      </div>

      {expanded && (
        <DatasetDetail dataset={DATASETS.find((d) => d.key === expanded)} />
      )}
    </div>
  );
}
