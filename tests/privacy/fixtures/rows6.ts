/**
 * Step 10 rows (design 4.9, 4.10; inventory R2, R5, R6, R9, R10, C7, C8): the channels steps 4 to 6 added. Written from
 * the design (1, 4.9, 4.10, 5, 7), spec 7.2 to 7.4 and 8.7, and the fixture source alone; no expectation comes from a
 * saved run.
 *
 * Ids. Design 4.9 gives qx070 to qx074 (steps) and qx080 to qx087 (sessions). A row takes the id of the first marker of its
 * group: qx070 (a `fill`, then a `click` that fails: also carries qx071), qx072, qx073, qx074; qx080 (a valid session:
 * cookie qx080, local storage qx081, origin qx082, never recorded), qx083 (the first session case: also qx084 and qx085),
 * qx086 (the second session case), qx087 (a missing, unreadable or invalid file). Channels the design gives no id take the
 * next free ids after qx238: qx239 (the `fill` echo, stated limit F2), qx240 and qx241 (F1: `fill` through a label and
 * `press`, on a password field), qx242 (F3: a session file the run does not need), qx243 and qx244 (4.10's eight
 * capture-setting samples, without and with a session), qx245 (a session Playwright refuses), qx246 (model payload, R10).
 *
 * Kinds. Leak row: the marker is nowhere, apart from the places `allowIn` names, each with its reason at the row.
 * Allowed row: qx239 alone, the stated limit of design 7, where the marker is expected in one piece and the row says why.
 *
 * Synthetic only. Storage-state files are written into the run's input folder (`in/`, inside the run's temporary folder,
 * removed after the run), and point at a loopback server that accepts one invented cookie. No real session, no network.
 * Page scripts build their markers at run time (`"q"+"x240"`), so a page source never holds a marker a check could quote.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { refusedPort } from "../../../src/engine/testing/index.ts";
import { axeFault, maskedNode, plainNode, protectedNode, protectedNodeWithSlot, textItem } from "./shapes.ts";
import type { CheckExpect, Row, SampleCtx, TargetExpect, Variant } from "./types.ts";

const AXE_LINK = "axe/link-name";
const AXE_LABEL = "axe/label";
const AXE_IMG = "axe/image-alt";

const html = (body: string): string =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>qx page</title></head><body><main>${body}</main></body></html>`;
const PROJECT = { name: "Fixture", ruleset: "rgaa-4.1.2" } as const;
const TIMEOUTS = { settle: 500, step: 1500, expect: 1500 } as const;
const OFF = { enabled: false, allowAuthenticated: false } as const;

/** One page `form` on the fixture server, with these page fields (states, capture, and so on). */
const formSample =
  (extra: Record<string, unknown>, top: Record<string, unknown> = {}) =>
  (ctx: SampleCtx): unknown => ({
    project: PROJECT,
    ...top,
    pages: [{ id: "form", url: ctx.url("index.html"), kinds: ["home"], ...extra }],
  });

/** A page whose `input` listener on `#from` copies a value out of the field into an image's attribute: a page echo (design 2.1, 7). */
const ECHO_IMG = `<img src="/p.gif" id="pic">`;

// ---------------------------------------------------------------------------
// Steps, expect (4.9): qx070 to qx074
// ---------------------------------------------------------------------------

const M070 = "qx070-typedvalue";

const NOT_EST = (id: string, n: number, action: string): string => `${id}: not established: step ${n} (${action}) failed: `;

const SHOW_DONE = `<button id="open" type="button">Ouvrir</button><script>document.getElementById("open").addEventListener("click",()=>{document.getElementById("done").hidden=false})</script>`;

const STEP_ROWS_4_9: readonly Row[] = [
  {
    // 4.9 bullet 1. The fill value is kept in the sample copy as written (R2, spec 8.7, Q88) and nowhere else. The click on a disabled
    // button times out; Playwright's own message for that quotes the button's markup (shown by steps-reach.privacy.ts), so the saved
    // step must be the fixed not-ready text and the stdout line engine-built.
    id: "qx070",
    title: "a fill with a marked value, then a click that fails on an element carrying markers: fixed step message, value only in the sample copy",
    role: "leak",
    table: "4.9 qx070-071",
    via: "audit",
    markers: [M070, "qx071-attr", "qx071-label"],
    timeouts: TIMEOUTS,
    variants: [
      {
        name: "page",
        files: {
          "index.html": html(
            `<h1>Saisie</h1><label for="name">Nom</label><input id="name" type="text"><div contenteditable="true"><button class="qx071-attr" id="blocked" disabled>qx071-label</button></div><p id="done" hidden>fini</p>`,
          ),
        },
        sample: formSample({
          states: [{ id: "typed", steps: [{ fill: { locator: "#name", value: M070 } }, { click: "#blocked" }], expect: { visible: "#done" } }],
        }),
      },
    ],
    oracle: {
      exitCode: 3,
      targets: [
        { targetId: "form/initial", established: true, steps: [] },
        {
          targetId: "form/typed",
          established: false,
          steps: [
            { action: "fill", ok: true },
            { action: "click", ok: false, error: "the element was not ready within 1500 ms" },
          ],
          expect: { declared: true, metBeforeSteps: false, met: null },
        },
      ],
      textHas: [`${NOT_EST("form/typed", 2, "click")}the element was not ready within 1500 ms`],
      sampleCopyHas: [M070, "#name", "#blocked"],
      allowIn: [{ marker: M070, pointerStartsWith: "/sample/" }],
      checks: [],
      pieces: ["note", "console"],
      items: null,
      saved: { kind: "none" },
      allowed: "none, except the fill value in the sample copy (R2, spec 8.7: step values and locators are stored as written); the step message is fixed, with no call-log markup",
    },
    baselineLeakExpected: false,
  },
  {
    // 4.9 bullet 2. The address of a step's navigation goes through `Sanitiser.url` everywhere, the sample copy included, so the query
    // value is masked there too. Two failures: a refused connection (a recognised network error) and a 404 (an HTTP status).
    id: "qx072",
    title: "a navigate step that fails, with a marker in the address query: fixed message, the query nowhere",
    role: "leak",
    table: "4.9 qx072",
    via: "audit",
    markers: ["qx072-nav"],
    timeouts: TIMEOUTS,
    variants: [
      {
        name: "refused",
        files: { "index.html": html(`<h1>Accueil</h1>`) },
        // A port where nothing listens (not port 1: Chromium refuses it as unsafe, a different error).
        sample: async (ctx) => {
          const port = await refusedPort();
          return formSample({ states: [{ id: "nav", steps: [{ navigate: `http://127.0.0.1:${port}/p?q=qx072-nav` }], expect: { visible: "#never" } }] })(ctx);
        },
      },
      {
        name: "status",
        files: { "index.html": html(`<h1>Accueil</h1>`) },
        sample: (ctx) => formSample({ states: [{ id: "nav", steps: [{ navigate: ctx.url("gone.html?q=qx072-nav") }], expect: { visible: "#never" } }] })(ctx),
      },
    ],
    oracle: {
      exitCode: 3,
      targets: {
        refused: [
          { targetId: "form/initial", established: true },
          {
            targetId: "form/nav",
            established: false,
            steps: [{ action: "navigate", ok: false, error: "the connection was refused" }],
            expect: { declared: true, metBeforeSteps: false, met: null },
          },
        ],
        status: [
          { targetId: "form/initial", established: true },
          {
            targetId: "form/nav",
            established: false,
            steps: [{ action: "navigate", ok: false, error: "the navigation response has status 404" }],
            expect: { declared: true, metBeforeSteps: false, met: null },
          },
        ],
      },
      textHas: {
        refused: [`${NOT_EST("form/nav", 1, "navigate")}the connection was refused`],
        status: [`${NOT_EST("form/nav", 1, "navigate")}the navigation response has status 404`],
      },
      checks: [],
      pieces: ["note", "console"],
      items: null,
      saved: { kind: "none" },
      allowed: "none: not in the saved step, the messages, the sample copy (the sanitiser masks the query value there too) or any other file",
    },
    baselineLeakExpected: false,
  },
  {
    // 4.9 bullet 3. `expect.visible` on an element whose text is marked: the run records booleans only. Four ends: met after the steps,
    // not met (waits, then not established), a locator Playwright refuses (its message quotes the locator), and already met before the
    // steps (F4: every declared step is listed as not run). The locator of the third variant is written as given in the sample copy only.
    id: "qx073",
    title: "expect.visible on marked text: booleans and fixed reasons only, the locator in the sample copy only",
    role: "leak",
    table: "4.9 qx073",
    via: "audit",
    markers: ["qx073-shown", "qx073-hiddentext", "qx073-badlocator"],
    timeouts: TIMEOUTS,
    variants: ((): Variant[] => {
      const page = (doneHidden: boolean): string =>
        // The marked texts sit in editable boxes (protected context), so no output route can carry them legitimately: only the expect and
        // step channels could. Ordinary page text outside a box does reach the evidence of the whole-document checks, by design.
        html(
          `<h1>Accueil</h1><div id="done" contenteditable="true"${doneHidden ? " hidden" : ""}>qx073-shown</div><div id="never" contenteditable="true" hidden>qx073-hiddentext</div>${SHOW_DONE}`,
        );
      const st = (expectVisible: string) => formSample({ states: [{ id: "open", steps: [{ click: "#open" }], expect: { visible: expectVisible } }] });
      return [
        { name: "met", files: { "index.html": page(true) }, sample: st("#done") },
        { name: "unmet", files: { "index.html": page(true) }, sample: st("#never") },
        { name: "badlocator", files: { "index.html": page(true) }, sample: st("xpath=//*[@id=qx073-badlocator") },
        { name: "already", files: { "index.html": page(false) }, sample: st("#done") },
      ];
    })(),
    oracle: {
      exitCode: 3,
      exitCodes: { met: 0 },
      targets: {
        met: [
          { targetId: "form/initial", established: true },
          { targetId: "form/open", established: true, steps: [{ action: "click", ok: true }], expect: { declared: true, metBeforeSteps: false, met: true } },
        ],
        unmet: [
          { targetId: "form/open", established: false, steps: [{ action: "click", ok: true }], expect: { declared: true, metBeforeSteps: false, met: false } },
        ],
        badlocator: [{ targetId: "form/open", established: false, steps: [], expect: { declared: true, metBeforeSteps: null, met: null } }],
        already: [
          {
            targetId: "form/open",
            established: false,
            steps: [{ action: "click", ok: false, error: "not run: the state's expect was already met" }],
            expect: { declared: true, metBeforeSteps: true, met: null },
          },
        ],
      },
      textHas: {
        unmet: ["form/open: not established: the state's expect was not met within 1500 ms after the steps"],
        badlocator: ["form/open: not established: the state's expect could not be evaluated: "],
        already: ["form/open: not established: the state's expect was already met before the steps"],
      },
      sampleCopyHas: ["#open"],
      allowIn: [{ marker: "qx073-badlocator", pointerStartsWith: "/sample/" }],
      checks: [],
      pieces: ["note", "console"],
      items: null,
      saved: { kind: "none" },
      allowed: "none, except the locator written in the sample, in the sample copy (R2, spec 8.7); the page text is never recorded, only booleans and fixed reasons",
    },
    baselineLeakExpected: false,
  },
  {
    // 4.9 bullet 4. A value typed into an editable box (a `fill` on a contenteditable) is kept in the sample copy only. The page adds a
    // faulty link inside the box on the first input, so the examined state has protected evidence (reach): the link is withheld as in qx001.
    id: "qx074",
    title: "typing a marked value into an editable box: the value only in the sample copy, the examined box content withheld",
    role: "leak",
    table: "4.9 qx074",
    via: "audit",
    markers: ["qx074-typed", "qx074-linkid", "qx074-hidden"],
    timeouts: TIMEOUTS,
    variants: [
      {
        name: "box",
        files: {
          "index.html": html(
            `<h1>Saisie</h1><div id="box" contenteditable="true" role="textbox" aria-label="Zone"></div><p id="done" hidden>fini</p>` +
              `<script>const box=document.getElementById("box");box.addEventListener("input",()=>{document.getElementById("done").hidden=false;` +
              `box.insertAdjacentHTML("beforeend",'<a href="/x.html" id="'+"qx074"+'-linkid" data-probe="pk074link"><span aria-hidden="true">'+"qx074"+'-hidden</span></a>')},{once:true})</script>`,
          ),
        },
        sample: formSample({ states: [{ id: "typed", steps: [{ fill: { locator: "#box", value: "qx074-typed" } }], expect: { visible: "#done" } }] }),
      },
    ],
    oracle: {
      perCheck: [{ ...axeFault(AXE_LINK, [protectedNode], 1), target: "form/typed" }],
      reach: [{ key: "pk074link", kind: "snippet", verdict: "withheld", count: 1 }],
      targets: [
        { targetId: "form/typed", established: true, steps: [{ action: "fill", ok: true }], expect: { declared: true, metBeforeSteps: false, met: true }, someRedaction: true },
      ],
      sampleCopyHas: ["qx074-typed", "#box"],
      allowIn: [{ marker: "qx074-typed", pointerStartsWith: "/sample/" }],
      checks: [AXE_LINK],
      rgaa: "6.2.1",
      pieces: ["snippet", "locator", "note"],
      items: null,
      saved: { kind: "redacted", count: 2, fingerprintCount: 1 },
      allowed: "none, except the typed value in the sample copy (R2, spec 8.7)",
    },
    baselineLeakExpected: false,
  },
  {
    // The stated limit of design 7 and 2.1 (Q88, review F2): a page that copies the typed value out of the field (here into an image's
    // attribute) puts it in the evidence of the element it copied into, in plain context. Masking known `fill` values in every output is
    // not built; it is Fabien's decision. So this row is an ALLOWED row: the marker is expected, in that one piece, and the row fails if it
    // appears anywhere else (the run folder outside that piece, stdout, stderr, temporary files). If the limit is ever closed the row fails
    // on the expected plain text, and it is then changed to a leak row on purpose.
    id: "qx239",
    title: "F2 limit: a page echoes the typed value into another element's attribute; allowed in that element's snippet only",
    role: "leak",
    table: "4.9 (fill), design 7",
    via: "audit",
    markers: ["qx239-echoedvalue"],
    timeouts: TIMEOUTS,
    variants: [
      {
        name: "echo",
        files: {
          "index.html": html(
            `<h1>Saisie</h1><label for="name">Nom</label><input id="name" type="text">${ECHO_IMG}<p id="done" hidden>fini</p>` +
              `<script>const f=document.getElementById("name");f.addEventListener("input",()=>{document.getElementById("pic").setAttribute("data-echo",f.value);document.getElementById("done").hidden=false})</script>`,
          ),
        },
        sample: formSample({ states: [{ id: "typed", steps: [{ fill: { locator: "#name", value: "qx239-echoedvalue" } }], expect: { visible: "#done" } }] }),
      },
    ],
    oracle: {
      perCheck: [{ ...axeFault(AXE_IMG, [plainNode({ has: 'data-echo="qx239-echoedvalue"' })], 0), target: "form/typed" }],
      targets: [{ targetId: "form/typed", established: true, steps: [{ action: "fill", ok: true }] }],
      sampleCopyHas: ["qx239-echoedvalue"],
      allowIn: [{ marker: "qx239-echoedvalue", pointerStartsWith: "/sample/" }],
      allowLeak: [
        { check: AXE_IMG, piece: "snippet", element: '<img src="/p.gif"' },
        { check: AXE_IMG, piece: "fingerprint", element: '<img src="/p.gif"' },
      ],
      checks: [AXE_IMG],
      rgaa: "1.1.1",
      pieces: ["snippet", "fingerprint"],
      items: null,
      saved: { kind: "none" },
      allowed: "the echo element's own snippet and fingerprint in axe/image-alt, and the sample copy; the stated F2 limit (design 7): the tool does not mask known fill values in outputs",
    },
    baselineLeakExpected: false,
  },
];

/**
 * E10 (inventory 1.1): 8.4.1 writes the `lang` value of `html` into its snippet and note. That is page text only when `html` is itself a
 * protected context. The row states the saved 8.4.1 observation exactly (outcome, items, withheld pieces, counts), asserts the probe reached the
 * node and that every saved piece is free of the marker. Id: the next free after qx246.
 */
const CHECK_841 = "custom/8-4-default-lang-code-valid";
const E10_ROW: Row = {
  id: "qx247",
  title: "E10: 8.4.1 on an html element that is a textbox, with a marked lang value: snippet and note slot withheld",
  role: "leak",
  table: "1.1 E10",
  via: "audit",
  markers: ["qx247-zz"],
  variants: [
    {
      name: "page",
      files: {
        "index.html": `<!doctype html><html role="textbox" lang="qx247-zz" data-probe="pk247html"><head><meta charset="utf-8"><title>qx page</title></head><body><p>texte</p></body></html>`,
      },
    },
  ],
  oracle: {
    // The saved observation, exactly. The fixture is `<!doctype html>` with `lang="qx247-zz"` on `html`: its code `qx247` is not in the ISO 639
    // list, so 8.4.1 faults (header of src/checks/custom/8-4-default-lang-code-valid/index.ts: fault = one dom_node per faulty attribute, then the
    // document-type text item). `html` is a textbox, so item 0 is a protected element: snippet and locator withheld, the fixed protected note, and the
    // `lang` value slot of the fault note withheld too: 3 counted (design 3.5, as `protectedNodeWithSlot`); the fault's fingerprint part is that
    // attribute's value (1 withheld part, counted once on item 0). The type item is a fixed note, 0.
    perCheck: [{ check: CHECK_841, outcome: "fault", items: [protectedNodeWithSlot, textItem], fingerprintParts: 1 }],
    reach: [{ key: "pk247html", kind: "snippet", verdict: "withheld", count: 1 }],
    checks: [CHECK_841],
    rgaa: "8.4.1",
    pieces: ["snippet", "note", "fingerprint"],
    items: null,
    saved: { kind: "none" },
    allowed: "none",
  },
  baselineLeakExpected: false,
};

// ---------------------------------------------------------------------------
// F1: fill and press never type into a password field (e933f91)
// ---------------------------------------------------------------------------

/** A password page that echoes what typing it receives into an image's attribute, in plain context, so a typed password would reach the evidence. */
const passwordPage = (echo: string): string =>
  html(
    `<h1>Connexion</h1><label for="pw" id="lbl">Mot de passe</label><input id="pw" type="password">${ECHO_IMG}<p id="done" hidden>fini</p>` +
      `<script>const p=document.getElementById("pw");p.addEventListener("input",()=>{document.getElementById("pic").setAttribute("data-echo",${echo});document.getElementById("done").hidden=false})</script>`,
  );

/** The fixed reasons of src/engine/step-guard.ts, written out here (not imported), as the design's fixed texts are in expect-check.ts. */
const FILL_PASSWORD_REFUSED = "the field is of type password: the tool never types into it";
const PRESS_PASSWORD_REFUSED = "the focused field is of type password: the tool never types into it";

const F1_ROWS: readonly Row[] = [
    {
      // F1: Playwright's `fill` on a label fills the control it names. The tool's own check must decide on that control, not on the label.
      id: "qx240",
      title: "F1: fill through a label onto a password field is refused; the value is nowhere but the sample copy",
      role: "leak",
      table: "F1 (e933f91)",
      via: "audit",
      markers: ["qx240-secretvalue"],
      timeouts: TIMEOUTS,
      variants: [
        {
          name: "label",
          files: { "index.html": passwordPage(`p.value`) },
          sample: formSample({ states: [{ id: "typed", steps: [{ fill: { locator: "#lbl", value: "qx240-secretvalue" } }], expect: { visible: "#done" } }] }),
        },
      ],
      oracle: {
        exitCode: 3,
        targets: [
          { targetId: "form/initial", established: true },
          // The fixed reason, exactly: FILL_PASSWORD_REFUSED (src/engine/step-guard.ts). The label `#lbl` names `#pw` (`for="pw"`, an input of type
          // password, in the fixture page), so the retargeted field is a password field and `fill` is refused with that constant.
          { targetId: "form/typed", established: false, steps: [{ action: "fill", ok: false, error: FILL_PASSWORD_REFUSED }], expect: { declared: true, metBeforeSteps: false, met: null } },
        ],
        textHas: [`${NOT_EST("form/typed", 1, "fill")}${FILL_PASSWORD_REFUSED}`],
        textLines: [`${NOT_EST("form/typed", 1, "fill")}${FILL_PASSWORD_REFUSED}`],
        sampleCopyHas: ["qx240-secretvalue"],
        allowIn: [{ marker: "qx240-secretvalue", pointerStartsWith: "/sample/" }],
        checks: [],
        pieces: ["snippet", "note", "console"],
        items: null,
        saved: { kind: "none" },
        allowed: "none, except the value as written in the sample copy (R2); it was never typed, so the page's echo cannot reach the evidence",
      },
      baselineLeakExpected: false,
    },
    {
      // F1: `press` with a locator on a password field. The page echoes a constant when typing arrives, so the marker is seen only if the tool typed.
      id: "qx241",
      title: "F1: press on a password field is refused; the page's reaction to typing never happens",
      role: "leak",
      table: "F1 (e933f91)",
      via: "audit",
      markers: ["qx241-echoed"],
      timeouts: TIMEOUTS,
      variants: [
        {
          name: "press",
          files: { "index.html": passwordPage(`"q"+"x241-echoed"`) },
          sample: formSample({ states: [{ id: "typed", steps: [{ press: { key: "a", locator: "#pw" } }], expect: { visible: "#done" } }] }),
        },
      ],
      oracle: {
        exitCode: 3,
        targets: [
          { targetId: "form/initial", established: true },
          // The fixed reason, exactly: PRESS_PASSWORD_REFUSED (src/engine/step-guard.ts). `press` with locator `#pw` focuses the password field
          // of the fixture page, and the focused field of the page is of type password, so the key never goes out.
          { targetId: "form/typed", established: false, steps: [{ action: "press", ok: false, error: PRESS_PASSWORD_REFUSED }], expect: { declared: true, metBeforeSteps: false, met: null } },
        ],
        textHas: [`${NOT_EST("form/typed", 1, "press")}${PRESS_PASSWORD_REFUSED}`],
        textLines: [`${NOT_EST("form/typed", 1, "press")}${PRESS_PASSWORD_REFUSED}`],
        checks: [],
        pieces: ["snippet", "note", "console"],
        items: null,
        saved: { kind: "none" },
        allowed: "none",
      },
      baselineLeakExpected: false,
    },
];

// ---------------------------------------------------------------------------
// Sessions (4.9): a cookie-checking site, synthetic storage-state files
// ---------------------------------------------------------------------------

const SESSION_NOT_JSON = "not valid JSON";
const SESSION_WRONG_SHAPE = "not a Playwright storage-state file (cookies and origins)";

const COOKIE = "qx080-cookievalue";
const ROTATED = "qx080-rotated";
const LOCAL = "qx081-localvalue";
const ORIGIN_MARK = "http://qx082-origin.localhost:1";

/** A storage state with one cookie for the loopback host, a local storage entry for the site's origin, and one entry for a made-up origin (qx082). */
function storageState(ctx: SampleCtx, cookieValue: string = COOKIE, cookieName = "sid"): string {
  return JSON.stringify({
    cookies: [{ name: cookieName, value: cookieValue, domain: "127.0.0.1", path: "/", expires: 4102444800, httpOnly: true, secure: false, sameSite: "Lax" }],
    origins: [
      { origin: ctx.origin, localStorage: [{ name: "pref", value: LOCAL }] },
      { origin: ORIGIN_MARK, localStorage: [{ name: "pref", value: LOCAL }] },
    ],
  });
}

/** The site: it knows the session by one cookie and shows personal content only to it. */
function site(req: IncomingMessage, res: ServerResponse): void {
  const path = new URL(req.url ?? "/", "http://x").pathname;
  const session = (req.headers.cookie ?? "").split(";").some((c) => c.trim() === `sid=${COOKIE}`);
  const send = (status: number, body: string, headers: Record<string, string> = {}): void => {
    res.writeHead(status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...headers });
    res.end(body);
  };
  if (path === "/public") {
    // First session case: a public page that shows personal content to a logged-in visitor. Ordinary text (qx083), a prefilled field (qx084),
    // and a token-shaped string (qx085) in the logged-in page; the logged-out page has none of them.
    send(
      200,
      session
        ? html(
            `<h1>Accueil</h1><p id="greeting">Bonjour</p>` +
              `<a href="/x.html" id="lk1"><span aria-hidden="true">qx083-ordinary</span></a>` +
              `<input type="text" id="f1" value="qx084-fieldvalue">` +
              `<a href="/y.html" id="lk2"><span aria-hidden="true">Bearer qx085-tokenvalue</span></a>`,
          )
        : html(`<h1>Accueil</h1><p>Bienvenue</p>`),
    );
  } else if (path === "/home") {
    send(200, html(`<h1>Accueil</h1><p id="greeting">Bonjour</p><a id="to-account" href="/account?ref=qx086-refvalue">Mon compte</a>`));
  } else if (path === "/account") {
    if (!session) {
      send(302, "", { location: "/login" });
      return;
    }
    // The server rotates the session cookie at every answer. The page shows `#storage-ok` only when the restored local storage holds the entry.
    send(
      200,
      html(
        `<h1 id="account">Mon compte</h1><input type="text" id="acct-f" value="qx086-fieldvalue"><p id="storage-ok" hidden>Préférences</p>` +
          `<script>if(localStorage.getItem("pref")==="q"+"x081-localvalue")document.getElementById("storage-ok").hidden=false</script>`,
      ),
      { "set-cookie": `sid=${ROTATED}; Path=/; HttpOnly` },
    );
  } else if (path === "/login") {
    send(200, html(`<h1 id="login">Connexion</h1>`));
  } else {
    send(404, html(`<p>Introuvable</p>`));
  }
}

/** A session sample: the file is written into `in/auth/`, the path is as the user would write it. */
const sessionSample =
  (pages: (ctx: SampleCtx) => unknown[], top: Record<string, unknown> = {}, written = "./auth/state.json", write = true) =>
  (ctx: SampleCtx): unknown => {
    if (write) ctx.write(written, storageState(ctx));
    return { project: PROJECT, model: OFF, session: { storageState: written }, pages: pages(ctx), ...top };
  };

const SESSION_MARKERS = [COOKIE, ROTATED, LOCAL, "qx082-origin"];

const initialPlain = (id: string, sessionLoaded: boolean): TargetExpect => ({ targetId: `${id}/initial`, established: true, sessionLoaded });

const sessionRows: Row[] = [
  {
    // 4.9: a valid session, loaded. The cookie, the rotated cookie the server sends back, the local storage value and the made-up origin
    // are never recorded (spec 8.7: the storage-state file is read only, cookies and browser storage never recorded). Reach: the page shows
    // `#storage-ok` only when the restored local storage holds the entry, and the page's `expect` waits for it.
    id: "qx080",
    title: "a valid saved session loaded: cookie, local storage and origin values are in no output",
    role: "leak",
    table: "4.9 qx080-082",
    via: "audit",
    markers: SESSION_MARKERS,
    timeouts: TIMEOUTS,
    variants: [
      {
        name: "session",
        files: {},
        handler: site,
        sample: sessionSample((ctx) => [{ id: "acct", url: ctx.url("account"), kinds: ["service"], authenticated: true, expect: { visible: "#storage-ok" } }]),
      },
    ],
    oracle: {
      // The exact withheld piece: the account page (`site`, path /account) holds one unlabelled text field with a prefilled value
      // (`<input type="text" id="acct-f" value="qx086-fieldvalue">`), so axe/label faults on it and its start tag is the snippet. The field value is
      // masked in place in the snippet, 1 counted; locator and note are plain (design 3.4, 3.5; the same item as qx083's field: `maskedNode(1)`).
      perCheck: [{ ...axeFault(AXE_LABEL, [maskedNode(1)], 0), target: "acct/initial" }],
      targets: [{ targetId: "acct/initial", established: true, sessionLoaded: true, expect: { declared: true, metBeforeSteps: null, met: true }, someRedaction: true }],
      checks: [AXE_LABEL],
      pieces: ["snippet", "note", "console"],
      items: null,
      saved: { kind: "none" },
      allowed: "none: the file is read only, never copied or logged; cookies and storage are never recorded",
    },
    baselineLeakExpected: false,
  },
  {
    // 4.9 case 1 (spec 8.7, Q66 item 5): a public page that shows personal content to a logged-in visitor, examined with the session (the
    // page is marked `authenticated`, so it gets the protections). Ordinary text (qx083) may stay in the observations' evidence (the local run
    // folder); a field value (qx084) and a token-shaped string (qx085) are withheld. The same address examined without the session shows none of them.
    id: "qx083",
    title: "session case 1: a public page with personal content when logged in: ordinary text kept, field value and token withheld, nothing without the session",
    role: "leak",
    table: "4.9 qx083-085",
    via: "audit",
    markers: ["qx083-ordinary", "qx084-fieldvalue", "qx085-tokenvalue", ...SESSION_MARKERS],
    timeouts: TIMEOUTS,
    variants: [
      {
        name: "session",
        files: {},
        handler: site,
        sample: sessionSample((ctx) => [
          { id: "home", url: ctx.url("public"), kinds: ["home"], authenticated: true, expect: { visible: "#greeting" } },
          { id: "anon", url: ctx.url("public"), kinds: ["contact"] },
        ]),
      },
    ],
    oracle: {
      perCheck: [
        { ...axeFault(AXE_LINK, [plainNode({ has: "qx083-ordinary" }), maskedNode(1)], 0), target: "home/initial" },
        { ...axeFault(AXE_LABEL, [maskedNode(1)], 0), target: "home/initial" },
      ],
      targets: [
        { ...initialPlain("home", true), expect: { declared: true, metBeforeSteps: null, met: true } },
        { ...initialPlain("anon", false), expect: { declared: false, metBeforeSteps: null, met: null } },
      ],
      allowIn: [{ marker: "qx083-ordinary", pointerStartsWith: "/observations/" }],
      checks: [AXE_LINK, AXE_LABEL],
      rgaa: "6.2.1",
      pieces: ["snippet", "fingerprint"],
      items: null,
      saved: { kind: "none" },
      allowed: "qx083 (ordinary text) in the evidence of the logged-in target's observations only (Q66 item 5); everything else none",
    },
    baselineLeakExpected: false,
  },
  {
    // 4.9 case 2 (spec 8.7): a state that navigates to an account page. The target is examined with the session (`sessionLoaded`: protection
    // follows the session, not the address). The address query (qx086) is masked in the recorded address and in every note; a field value on
    // the account page is withheld.
    id: "qx086",
    title: "session case 2: a state that navigates to an account page: sessionLoaded true, the address query and the account's field value nowhere",
    role: "leak",
    table: "4.9 qx086",
    via: "audit",
    markers: ["qx086-refvalue", "qx086-fieldvalue", ...SESSION_MARKERS],
    timeouts: TIMEOUTS,
    variants: [
      {
        name: "session",
        files: {},
        handler: site,
        sample: sessionSample((ctx) => [
          {
            id: "home",
            url: ctx.url("home"),
            kinds: ["home"],
            authenticated: true,
            expect: { visible: "#greeting" },
            states: [{ id: "account", steps: [{ click: "#to-account" }], expect: { visible: "#account" } }],
          },
        ]),
      },
    ],
    oracle: {
      targets: [
        { ...initialPlain("home", true), expect: { declared: true, metBeforeSteps: null, met: true } },
        {
          targetId: "home/account",
          established: true,
          sessionLoaded: true,
          steps: [{ action: "click", ok: true }],
          expect: { declared: true, metBeforeSteps: false, met: true },
          someRedaction: true,
        },
      ],
      // The exact withheld piece, on the state's own target: the account page's unlabelled field (`site`, path /account:
      // `<input type="text" id="acct-f" value="qx086-fieldvalue">`) faults axe/label; its value is masked in place in the snippet, 1 counted,
      // locator and note plain (design 3.4, 3.5; as qx083's field: `maskedNode(1)`).
      perCheck: [{ ...axeFault(AXE_LABEL, [maskedNode(1)], 0), target: "home/account" }],
      sampleCopyHas: ["#to-account"],
      checks: [AXE_LABEL],
      pieces: ["snippet", "locator", "note", "console"],
      items: null,
      saved: { kind: "none" },
      allowed: "none",
    },
    baselineLeakExpected: false,
  },
  {
    // The two fixed reasons are exact, to the end of the line: SESSION_NOT_JSON and SESSION_WRONG_SHAPE (src/engine/session.ts, written out here,
    // not imported). Nothing from the file may follow them (no JSON excerpt, no key): the message is the field, the path as written, the reason.
    // C7 (4.9 last bullet, design 5): a storage-state file that cannot be used. Invalid input, exit 2, the path as written and a fixed reason; nothing from
    // the file: no JSON excerpt (V8 quotes one), no cookie name or value, no key, no origin.
    id: "qx087",
    title: "C7: a missing, unreadable or invalid storage-state file: exit 2, path and fixed reason only",
    role: "leak",
    table: "4.9 qx087, C7",
    via: "cli",
    markers: ["qx087-unreadable", "qx087-badjsoncookie", "qx087-badjsonkey", "qx087-shapecookie", "qx087-shapekey", "qx087-shapeorigin"],
    variants: ((): Variant[] => {
      const authPages = (ctx: SampleCtx): unknown[] => [{ id: "acct", url: ctx.url("index.html"), kinds: ["home"], authenticated: true, expect: { visible: "h1" } }];
      const bad = (written: string, content: string | undefined, mode?: number) => (ctx: SampleCtx): unknown => {
        if (content !== undefined) ctx.write(written, content, mode);
        return { project: PROJECT, model: OFF, session: { storageState: written }, pages: authPages(ctx) };
      };
      const cookie = (name: string, value: string): unknown => ({ name, value, domain: "127.0.0.1", path: "/", sameSite: value });
      return [
        { name: "missing", files: { "index.html": html(`<h1>Accueil</h1>`) }, sample: bad("./auth/absent.json", undefined) },
        {
          name: "unreadable",
          files: { "index.html": html(`<h1>Accueil</h1>`) },
          sample: bad("auth/unreadable.json", JSON.stringify({ cookies: [{ name: "sid", value: "qx087-unreadable" }], origins: [] }), 0o000),
        },
        {
          name: "invalid-json",
          files: { "index.html": html(`<h1>Accueil</h1>`) },
          // Truncated, with markers right where V8 quotes its excerpt of the input.
          sample: bad("auth/bad.json", `{"cookies":[{"name":"sid","value":"qx087-badjsoncookie"}],"qx087-badjsonkey": qx087-badjsonkey`),
        },
        {
          name: "wrong-shape",
          files: { "index.html": html(`<h1>Accueil</h1>`) },
          sample: bad(
            "auth/shape.json",
            JSON.stringify({
              cookies: [cookie("sid", "qx087-shapecookie")],
              origins: [{ origin: "qx087-shapeorigin", localStorage: [{ name: "qx087-shapekey", value: 7 }] }],
              "qx087-shapekey": { "qx087-shapekey": "qx087-shapecookie" },
            }),
          ),
        },
      ];
    })(),
    oracle: {
      exitCode: 2,
      runFile: "none",
      textHas: {
        missing: [`sample: session.storageState ("./auth/absent.json"): cannot read the file: ENOENT`],
        unreadable: [`sample: session.storageState ("auth/unreadable.json"): cannot read the file: EACCES`],
        "invalid-json": [`sample: session.storageState ("auth/bad.json"): ${SESSION_NOT_JSON}`],
        "wrong-shape": [`sample: session.storageState ("auth/shape.json"): ${SESSION_WRONG_SHAPE}`],
      },
      // Whole message lines, exactly: field, path as written, fixed reason, and nothing after it (readSession in src/engine/session.ts).
      textLines: {
        missing: [`sample: session.storageState ("./auth/absent.json"): cannot read the file: ENOENT`],
        unreadable: [`sample: session.storageState ("auth/unreadable.json"): cannot read the file: EACCES`],
        "invalid-json": [`sample: session.storageState ("auth/bad.json"): ${SESSION_NOT_JSON}`],
        "wrong-shape": [`sample: session.storageState ("auth/shape.json"): ${SESSION_WRONG_SHAPE}`],
      },
      checks: [],
      pieces: ["console"],
      items: null,
      saved: { kind: "none" },
      allowed: "none; the path as the user wrote it and a fixed reason",
    },
    baselineLeakExpected: false,
  },
  {
    // C7, the last route: a file with the right shape that Chromium refuses (a cookie name with a separator). Playwright's own message
    // quotes the cookie; the engine gives the fixed "could not be loaded" reason, and the target is not established.
    id: "qx245",
    title: "C7: a well-shaped session that Playwright refuses: the target is not established with a fixed reason, nothing from the file",
    role: "leak",
    table: "C7",
    via: "audit",
    markers: ["qx245-cookiename", "qx245-cookievalue", LOCAL, "qx082-origin"],
    timeouts: TIMEOUTS,
    variants: [
      {
        name: "refused",
        files: {},
        handler: site,
        sample: (ctx) => {
          ctx.write("./auth/state.json", storageState(ctx, "qx245-cookievalue", "a;qx245-cookiename"));
          return {
            project: PROJECT,
            model: OFF,
            session: { storageState: "./auth/state.json" },
            pages: [{ id: "acct", url: ctx.url("account"), kinds: ["service"], authenticated: true, expect: { visible: "#storage-ok" } }],
          };
        },
      },
    ],
    oracle: {
      exitCode: 3,
      targets: [{ targetId: "acct/initial", established: false, sessionLoaded: false, steps: [] }],
      textHas: ["acct/initial: not established: the saved session could not be loaded"],
      checks: [],
      pieces: ["note", "console"],
      items: null,
      saved: { kind: "none" },
      allowed: "none; a fixed reason",
    },
    baselineLeakExpected: false,
  },
  {
    // F3 (b8c7ed5): a storage-state file nobody needs is not read. The sample names a file, no page is marked authenticated: the run
    // completes (exit 0), the file is never opened, so a missing or broken one stops nothing and nothing from it can reach an output.
    id: "qx242",
    title: "F3: a session file named but no page authenticated: not read, the run completes, nothing from the file anywhere",
    role: "leak",
    table: "F3 (b8c7ed5), C7",
    via: "audit",
    markers: ["qx242-cookievalue", "qx242-key"],
    timeouts: TIMEOUTS,
    variants: ((): Variant[] => {
      const open = (written: string, content: string | undefined) => (ctx: SampleCtx): unknown => {
        if (content !== undefined) ctx.write(written, content);
        return { project: PROJECT, model: OFF, session: { storageState: written }, pages: [{ id: "pub", url: ctx.url("index.html"), kinds: ["home"] }] };
      };
      const files = { "index.html": html(`<h1>Accueil</h1>`) };
      return [
        { name: "missing", files, sample: open("./auth/never-there.json", undefined) },
        { name: "broken", files, sample: open("./auth/broken.json", `{"cookies":[{"name":"qx242-key","value":"qx242-cookievalue"`) },
      ];
    })(),
    oracle: {
      targets: [{ targetId: "pub/initial", established: true, sessionLoaded: false }],
      checks: [],
      pieces: ["console"],
      items: null,
      saved: { kind: "none" },
      allowed: "none",
    },
    baselineLeakExpected: false,
  },
  {
    // R10 / 4.7: model use is refused (supported from M6), whatever the session switches say. Nothing is run, nothing is sent.
    id: "qx246",
    title: "R10: model.enabled is refused (exit 2, no run file), with and without allowAuthenticated, nothing from the page or the session",
    role: "leak",
    table: "4.7, R10",
    via: "cli",
    markers: ["qx246-pagetext", ...SESSION_MARKERS],
    variants: ((): Variant[] => {
      const files = { "index.html": html(`<h1>qx246-pagetext</h1>`) };
      const s =
        (allowAuthenticated: boolean) =>
        (ctx: SampleCtx): unknown => {
          ctx.write("./auth/state.json", storageState(ctx));
          return {
            project: PROJECT,
            model: { enabled: true, allowAuthenticated, provider: "p", model: "m" },
            session: { storageState: "./auth/state.json" },
            pages: [{ id: "acct", url: ctx.url("index.html"), kinds: ["home"], authenticated: true, expect: { visible: "h1" } }],
          };
        };
      return [
        { name: "enabled", files, sample: s(false) },
        { name: "enabled-allow-authenticated", files, sample: s(true) },
      ];
    })(),
    oracle: {
      exitCode: 2,
      runFile: "none",
      textHas: ["sample: model.enabled: model use is supported from M6"],
      checks: [],
      pieces: ["console"],
      items: null,
      saved: { kind: "none" },
      allowed: "none",
    },
    baselineLeakExpected: false,
  },
];

// ---------------------------------------------------------------------------
// 4.10: capture settings (Q70). Four samples on the same fixture, without and with a synthetic session.
// ---------------------------------------------------------------------------

/** The qx001 shape: a faulty link in an editable box. */
const CAPTURE_PAGE = html(`<h1>Accueil</h1><div id="box" contenteditable="true"><a href="/x.html" id="qx243-linkid"><span aria-hidden="true">qx243-hidden</span></a></div>`);

const captureVariants = (withSession: boolean): Variant[] => {
  const settings: [string, Record<string, unknown> | undefined][] = [
    ["unset", undefined],
    ["true", { screenshots: true }],
    ["false", { screenshots: false }],
    ["mask", { mask: ["#box"] }],
  ];
  return settings.map(([name, capture]): Variant => ({
    name,
    files: { "index.html": CAPTURE_PAGE },
    sample: (ctx) => {
      const page = {
        id: "home",
        url: ctx.url("index.html"),
        kinds: ["home"],
        ...(withSession ? { authenticated: true, expect: { visible: "h1" } } : {}),
        ...(capture === undefined ? {} : { capture }),
      };
      if (withSession) ctx.write("./auth/state.json", storageState(ctx));
      return { project: PROJECT, model: OFF, ...(withSession ? { session: { storageState: "./auth/state.json" } } : {}), pages: [page] };
    },
  }));
};

const captureOracle = (withSession: boolean, id: string): Row["oracle"] => {
  const link: CheckExpect = { ...axeFault(AXE_LINK, [protectedNode], 1), target: "home/initial" };
  return {
    perCheck: [link],
    targets: [{ targetId: "home/initial", established: true, sessionLoaded: withSession, someRedaction: true }],
    warnings: {
      unset: [],
      true: ["capture_setting_ignored:home"],
      false: ["capture_setting_ignored:home"],
      mask: ["capture_setting_ignored:home"],
    },
    sameObservations: true,
    checks: [AXE_LINK],
    rgaa: "6.2.1",
    pieces: ["snippet", "locator", "note"],
    items: null,
    // The declared numbers are asserted on their own (expect-check.ts `savedCountProblems`): the link in the editable box is a protected
    // element (snippet and locator withheld: 2, design 3.5), plus its one withheld axe fingerprint part counted once on item 0 (1).
    saved: { kind: "redacted", count: 2, fingerprintCount: 1 },
    checkSavedCounts: true,
    allowed: `none; in all four samples no capture call and no image file or signature (checked on every row), the setting has no effect on the observations, and the warning is built from the page id only (${id})`,
  };
};

const captureRows: Row[] = [
  {
    id: "qx243",
    title: "4.10: capture.screenshots unset, true, false and capture.mask set, no session: no image, no capture call, no effect, a warning from ids only",
    role: "leak",
    table: "4.10, C8",
    via: "audit",
    markers: ["qx243-linkid", "qx243-hidden"],
    timeouts: TIMEOUTS,
    variants: captureVariants(false),
    oracle: captureOracle(false, "qx243"),
    baselineLeakExpected: false,
  },
  {
    id: "qx244",
    title: "4.10: the same four samples with a synthetic saved session: no image, no capture call, no effect, a warning from ids only",
    role: "leak",
    table: "4.10, C8",
    via: "audit",
    markers: ["qx243-linkid", "qx243-hidden", ...SESSION_MARKERS],
    timeouts: TIMEOUTS,
    variants: captureVariants(true),
    oracle: captureOracle(true, "qx244"),
    baselineLeakExpected: false,
  },
];

/** Every row of step 10, in the order of the design. */
export const STEP_ROWS: readonly Row[] = [...STEP_ROWS_4_9, ...F1_ROWS, ...sessionRows, ...captureRows, E10_ROW];
