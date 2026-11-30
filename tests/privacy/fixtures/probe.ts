/**
 * Rows for the probe check (design 4.2, "probe, as a measurement only"). Each plants `data-probe` keys on the
 * nodes a check must reach, and states, from the fixture source alone, which keys the probe must see and with
 * which verdict. A key is `qxNNN-` plus letters, so it is also a marker: on a protected row it must appear
 * nowhere in the output. The oracle never reads these expectations from the engine.
 *
 * The probe entry carries the piece kind, verdict, count and key (no check id), so a row runs only the provider
 * that owns its check; the axe provider owns all axe checks, so for axe rows the key is the discriminator.
 */
export interface ProbeExpect {
  /** The `data-probe` key of the node the guard must resolve. */
  key: string;
  verdict: "plain" | "withheld";
  /** Piece kinds that must be seen for this key with this verdict (`snippet` matches every `snippet:*` shape). */
  kinds: readonly ("snippet" | "locator" | "id" | "attr")[];
  /** Every entry of those kinds for this key has this count (a withheld piece counts 1). Omit for plain. */
  count?: number;
}

export interface ProbeRow {
  id: string;
  title: string;
  /** The check the row targets; its provider is the only one run. */
  check: string;
  html: string;
  expect: readonly ProbeExpect[];
  /** Strings that must be absent from the output (`qxNNN-` markers and keys). Controls leave it empty: a plain element's attribute may be saved. */
  absent: readonly string[];
}

const doc = (body: string): string => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>qx page</title></head><body>${body}</body></html>`;

export const PROBE_ROWS: readonly ProbeRow[] = [
  {
    id: "qx090",
    title: "axe/link-name, 6.2.1: a protected link is reached; snippet and locator withheld",
    check: "axe/link-name",
    html: doc(`<div contenteditable="true"><a data-probe="qx090-link" href="/x.html" id="qx090-linkid"><span aria-hidden="true">qx090-hidden</span></a></div>`),
    expect: [{ key: "qx090-link", verdict: "withheld", kinds: ["snippet", "locator"], count: 1 }],
    absent: ["qx090-link", "qx090-linkid", "qx090-hidden"],
  },
  {
    id: "qx091",
    title: "custom/8-2-id-duplicate, 8.2.1: both protected duplicates reached; snippet and locator withheld",
    check: "custom/8-2-id-duplicate",
    html: doc(`<div contenteditable="true"><p id="qx091-dupid" data-probe="qx091-one">a</p><p id="qx091-dupid" data-probe="qx091-two">b</p></div>`),
    expect: [
      { key: "qx091-one", verdict: "withheld", kinds: ["snippet", "locator"], count: 1 },
      { key: "qx091-two", verdict: "withheld", kinds: ["snippet", "locator"], count: 1 },
    ],
    absent: ["qx091-dupid", "qx091-one", "qx091-two"],
  },
  {
    id: "qx092",
    title: "custom/10-1-presentation-elements, 10.1.1: a protected font element is reached",
    check: "custom/10-1-presentation-elements",
    html: doc(`<div contenteditable="true"><font title="qx092-fonttitle" id="qx092-fontid" data-probe="qx092-font">x</font></div>`),
    expect: [{ key: "qx092-font", verdict: "withheld", kinds: ["snippet", "locator"], count: 1 }],
    absent: ["qx092-font", "qx092-fonttitle", "qx092-fontid"],
  },
  {
    id: "qx093",
    title: "custom/11-1-field-label-mechanism, 11.1.1: a protected field is reached",
    check: "custom/11-1-field-label-mechanism",
    html: doc(`<div contenteditable="true"><input type="text" class="qx093-cls" id="qx093-fieldid" data-probe="qx093-field"></div>`),
    expect: [{ key: "qx093-field", verdict: "withheld", kinds: ["snippet", "locator"], count: 1 }],
    absent: ["qx093-field", "qx093-cls", "qx093-fieldid"],
  },
  {
    id: "qx094",
    title: "control, axe/link-name: the same fault outside a box is reached and read as plain (the check can pass)",
    check: "axe/link-name",
    html: doc(`<div><a data-probe="qx094-plain" href="/x.html" id="qx094-linkid"><span aria-hidden="true">qx094-text</span></a></div>`),
    expect: [{ key: "qx094-plain", verdict: "plain", kinds: ["snippet", "locator"] }],
    absent: [],
  },
];
