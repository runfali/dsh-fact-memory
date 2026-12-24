import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { test } from "node:test";

/**
 * The panel is only ever rendered by the host, so a missing helper or a typo in
 * an action name would ship silently: node --check parses it and the controller
 * tests never call it. This lifts the component out of the bundle and calls it
 * with representative states, which is the closest thing to a render without a
 * DOM.
 */
const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, "..", "client.js"), "utf8");

function liftDreamPanel() {
  const start = source.indexOf("function DreamPanel(");
  assert.ok(start > 0, "DreamPanel exists");
  const end = source.indexOf("function MemoryPage(", start);
  assert.ok(end > start, "DreamPanel has an end");
  // The panel closes over one module constant; it has to come along.
  const constAt = source.lastIndexOf("const DREAM_BODY_PREVIEW", start);
  // LoadError/loadErrorText are shared helpers now; lift them with the panel.
  const errStart = source.indexOf("function loadErrorText(");
  const errEnd = source.indexOf("function StatusPill(", errStart);
  const errHelpers = errStart > 0 && errEnd > errStart ? source.slice(errStart, errEnd).trim() + "\n" : "";
  const body = (constAt > 0 ? source.slice(constAt, source.indexOf(";", constAt) + 1) + "\n" : "") + errHelpers + source.slice(start, end).trim();
  const jsx = (type, props) => ({ type, props });
  const jsxs = jsx;
  const factory = new Function("jsx", "jsxs", "Glyph", "shortTime", body + "\nreturn DreamPanel;");
  return factory(jsx, jsxs, () => null, (value) => String(value ?? ""));
}

test("dates follow the live UI translation locale", () => {
  const start = source.indexOf("function shortTime(");
  const end = source.indexOf("function timeAgo(", start);
  assert.ok(start > 0 && end > start);
  let locale = "en-US";
  const shortTime = new Function("dateLocale", source.slice(start, end) + "\nreturn shortTime;")(() => locale);
  const date = "2026-12-07T08:30:00.000Z";
  const options = { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "UTC" };
  assert.equal(shortTime(date, "UTC"), new Intl.DateTimeFormat(locale, options).format(new Date(date)));
  locale = "zh-CN";
  assert.equal(shortTime(date, "UTC"), new Intl.DateTimeFormat(locale, options).format(new Date(date)));
});

const DreamPanel = liftDreamPanel();
const t = (key) => key;
const noop = () => {};

function actions() {
  return {
    acceptDream: noop,
    rejectDream: noop,
    editDream: noop,
    toggleDream: noop,
    toggleDreamNote: noop,
    setDreamDraft: noop,
    setDreamFocus: noop,
    runDream: noop,
    loadDreams: noop,
    backfillDream: noop,
    restoreDream: noop,
    setDreamBackfill: noop,
  };
}

const base = { loading: false, error: null, focus: "", busy: "", open: "", draftTitle: "", draftBody: "", notice: null, confirmBackfill: false };

test("the dream panel renders every state without a missing helper", () => {
  // Loading, disabled, and the full state with all sections present.
  assert.ok(DreamPanel({ dream: { ...base, loading: true }, t, zone: undefined, actions: actions() }));
  assert.ok(DreamPanel({ dream: { ...base, data: { enabled: false } }, t, zone: undefined, actions: actions() }));
  const row = {
    id: "d1",
    topicKey: "k",
    title: "标题",
    body: "正文",
    novelty: "high",
    unverified: true,
    sources: [{ sessionId: "s" }],
    createdAt: "2026-11-10T00:00:00.000Z",
    updatedAt: "2026-11-10T00:00:00.000Z",
    validFrom: "2026-11-01T00:00:00.000Z",
    validTo: "2026-11-09T00:00:00.000Z",
    hitCount: 2,
  };
  const full = {
    enabled: true,
    paused: true,
    line: "状态行",
    index: [{ topicKey: "k", title: "标题", hitCount: 2, validFrom: "2026-11-01T00:00:00.000Z" }],
    pending: [row],
    active: [row],
    archived: [row],
    counts: { pending: 1, active: 3, archived: 1 },
    archiveAfterDays: 90,
    backfillMaxSessions: 50,
    backfillMaxChars: 200000,
  };
  assert.ok(DreamPanel({ dream: { ...base, data: full }, t, zone: "Asia/Shanghai", actions: actions() }));
  assert.ok(DreamPanel({ dream: { ...base, data: full, confirmBackfill: true, notice: { code: "page.dream.ran", params: { accepted: 1, dropped: 0 } } }, t, zone: undefined, actions: actions() }));
  assert.ok(DreamPanel({ dream: { ...base, data: full, busy: "backfill", open: "d1" }, t, zone: undefined, actions: actions() }));
  assert.ok(DreamPanel({ dream: { ...base, data: null, error: "boom" }, t, zone: undefined, actions: actions() }));
});

test("an accepted note shows its title until it is opened", () => {
  const calls = [];
  const act = { ...actions(), toggleDreamNote: (id) => calls.push(id) };
  const note = {
    id: "d1",
    topicKey: "release-process",
    title: "发布改成两步走",
    body: "预发环境跑完整回归。",
    topics: ["发布流程"],
    novelty: "high",
    unverified: false,
    sources: [{ sessionId: "sess-1", label: "S1", fromSeq: 3, toSeq: 9 }],
    createdAt: "2026-11-10T00:00:00.000Z",
    updatedAt: "2026-11-10T00:00:00.000Z",
    validFrom: "2026-11-01T00:00:00.000Z",
    hitCount: 2,
    readCount: 1,
  };
  const data = {
    enabled: true,
    active: [note],
    pending: [],
    index: [{ topicKey: "release-process", title: "发布改成两步走", hitCount: 2, readCount: 1 }],
    archived: [],
    counts: { pending: 0, active: 1, archived: 0 },
    archiveAfterDays: 90,
  };
  const scan = (node, texts, heads) => {
    if (!node || typeof node !== "object") return;
    const props = node.props ?? {};
    if (typeof props.children === "string") texts.push(props.children);
    if (typeof props.className === "string" && props.className.startsWith("FM_pgDreamRow")) heads.push(props);
    const kids = props.children;
    if (Array.isArray(kids)) kids.forEach((kid) => scan(kid, texts, heads));
    else if (kids !== undefined) scan(kids, texts, heads);
  };

  // Closed: the title is enough to decide; sixteen three-hundred-character
  // previews are not a library, they are a wall.
  const texts = [];
  const heads = [];
  scan(DreamPanel({ dream: { ...base, data }, t, zone: "Asia/Shanghai", actions: act }), texts, heads);
  assert.ok(texts.includes("发布改成两步走"), "the title is on the page");
  assert.ok(!texts.includes("预发环境跑完整回归。"), "the prose waits for a click");
  const rows = heads.filter((props) => props.role === "button");
  assert.equal(rows.length, 1, "the accepted note has one clickable row");
  assert.equal(rows[0]["aria-expanded"], false);
  // Accepted notes come before the review queue and before the topic index.
  const order = texts.filter((text) => text === "page.dream.activeTitle" || text === "page.dream.indexTitle" || text === "page.dream.pendingTitle");
  assert.deepEqual(order, ["page.dream.activeTitle", "page.dream.pendingTitle", "page.dream.indexTitle"]);

  rows[0].onClick();
  assert.deepEqual(calls, ["d1"], "clicking the row asks the controller to open this note");

  // Opened: the prose, the key, the date and the source range all arrive.
  const openTexts = [];
  const openHeads = [];
  scan(DreamPanel({ dream: { ...base, data, openNote: "d1" }, t, zone: "Asia/Shanghai", actions: act }), openTexts, openHeads);
  assert.ok(openTexts.includes("预发环境跑完整回归。"), "the prose arrives with the click");
  assert.ok(openTexts.includes("page.dream.detailMeta"));
  assert.ok(openTexts.includes("page.dream.sourceLine"));
  assert.ok(openTexts.includes("page.dream.topics"));
  assert.equal(openHeads.filter((props) => props.role === "button")[0]["aria-expanded"], true);
});

test("fifteen notes and ten index rows per page, with real page numbers", () => {
  const calls = [];
  const act = { ...actions(), setDreamPage: (kind, page) => calls.push(kind + ":" + page) };
  const note = (n) => ({
    id: "d" + n,
    topicKey: "topic-" + n,
    title: "笔记 " + n,
    body: "正文 " + n,
    createdAt: "2026-11-10T00:00:00.000Z",
    updatedAt: "2026-11-10T00:00:00.000Z",
    hitCount: 0,
    readCount: 0,
  });
  const data = {
    enabled: true,
    active: Array.from({ length: 16 }, (_unused, index) => note(index + 1)),
    pending: [],
    index: Array.from({ length: 12 }, (_unused, index) => ({ topicKey: "topic-" + (index + 1), title: "主题 " + (index + 1), hitCount: 0, readCount: 0 })),
    archived: [],
    counts: { pending: 0, active: 16, archived: 0 },
    archiveAfterDays: 90,
  };
  const collect = (node, texts, pagers) => {
    if (!node || typeof node !== "object") return;
    const props = node.props ?? {};
    if (typeof props.children === "string") texts.push(props.children);
    if (props.className === "FM_pgPager") pagers.push(props);
    const kids = props.children;
    if (Array.isArray(kids)) kids.forEach((kid) => collect(kid, texts, pagers));
    else if (kids !== undefined) collect(kids, texts, pagers);
  };

  const texts = [];
  const pagers = [];
  collect(DreamPanel({ dream: { ...base, data }, t, zone: "Asia/Shanghai", actions: act }), texts, pagers);
  assert.ok(texts.includes("笔记 15"), "page one ends on the fifteenth note");
  assert.ok(!texts.includes("笔记 16"), "the sixteenth note waits for page two");
  assert.ok(texts.includes("主题 10"), "the index shows ten rows");
  assert.ok(!texts.includes("主题 11"), "the eleventh topic waits for page two");
  assert.equal(pagers.length, 2, "both lists have a pager");

  // The page-two render is driven by state, so the second page is reachable.
  const pageTwo = [];
  collect(DreamPanel({ dream: { ...base, data, notePage: 2, indexPage: 2 }, t, zone: "Asia/Shanghai", actions: act }), pageTwo, []);
  assert.ok(pageTwo.includes("笔记 16"), "page two carries the last note");
  assert.ok(!pageTwo.includes("笔记 1"), "page two does not repeat page one");
  assert.ok(pageTwo.includes("主题 11"), "page two carries the rest of the index");

  // Numbered buttons, not a "load more": page two is one click away.
  const flat = (kids) => (Array.isArray(kids) ? kids : [kids]);
  const buttons = [];
  const findButtons = (node) => {
    if (!node || typeof node !== "object") return;
    if (node.type === "button" && typeof node.props?.children === "string") buttons.push(node);
    const kids = node.props?.children;
    if (Array.isArray(kids)) kids.forEach(findButtons);
    else if (kids !== undefined) findButtons(kids);
  };
  findButtons(DreamPanel({ dream: { ...base, data }, t, zone: "Asia/Shanghai", actions: act }));
  const second = buttons.find((node) => node.props.children === "2");
  assert.ok(second, "a numbered page button exists");
  assert.equal(flat(second.props.className).join(""), "FM_pgPagerBtn");
  assert.deepEqual(calls, [], "rendering alone turns no page");
  second.props.onClick();
  assert.deepEqual(calls, ["note:2"], "clicking 2 asks the controller for page two");
  const current = buttons.find((node) => node.props.className === "FM_pgPagerBtn FM_pgPagerBtnOn");
  assert.equal(current.props.children, "1", "page one is marked as the current page");

  // The archive is paged the same way, and its rows open nothing: they are
  // history, kept readable but not editable in place.
  const archived = {
    ...data,
    archived: Array.from({ length: 12 }, (_unused, index) => ({ id: "a" + (index + 1), topicKey: "old-" + (index + 1), title: "旧笔记 " + (index + 1), updatedAt: "2026-09-01T00:00:00.000Z" })),
    counts: { pending: 0, active: 16, archived: 12 },
  };
  const archivedTexts = [];
  const archivedPagers = [];
  collect(DreamPanel({ dream: { ...base, data: archived }, t, zone: "Asia/Shanghai", actions: act }), archivedTexts, archivedPagers);
  assert.ok(archivedTexts.includes("旧笔记 10"), "the archive shows ten rows");
  assert.ok(!archivedTexts.includes("旧笔记 11"), "the eleventh archived note waits for page two");
  assert.equal(archivedPagers.length, 3, "all three lists have a pager");
});

/**
 * FieldRow is lifted on its own: the extraction section's model and effort rows
 * are selects, a case neither --check nor the controller tests would catch.
 */
function liftFieldRow() {
  const start = source.indexOf("function FieldRow(");
  assert.ok(start > 0, "FieldRow exists");
  const end = source.indexOf("function AdvancedFields(", start);
  assert.ok(end > start, "FieldRow has an end");
  const jsx = (type, props) => ({ type, props });
  const react = {
    // One render only: the value the caller passed is the value it renders.
    useState: (initial) => [initial, () => {}],
    useEffect: () => {},
  };
  const factory = new Function("jsx", "jsxs", "react", source.slice(start, end).trim() + "\nreturn FieldRow;");
  return factory(jsx, jsx, react);
}

test("a select row renders its options and a locked row stays visible but inert", () => {
  const FieldRow = liftFieldRow();
  const edits = [];
  const props = {
    field: { key: "extractModelRef", type: "select", group: "extraction" },
    value: { value: "", invalid: false, overridden: false },
    t,
    writable: true,
    options: [
      { value: "", label: "follow" },
      { value: "p/m", label: "P · M" },
    ],
    edit: (key, value) => edits.push([key, value]),
    resetField: noop,
  };
  const row = FieldRow(props);
  const control = row.props.children[1];
  assert.equal(control.type, "select");
  assert.equal(control.props.disabled, false);
  assert.deepEqual(control.props.children.map((option) => option.props.value), ["", "p/m"]);
  control.props.onChange({ target: { value: "p/m" } });
  assert.deepEqual(edits, [["extractModelRef", "p/m"]]);

  // The legacy thinking switch is gone: the effort select is the only control.
  assert.equal(source.includes("field.extractThinking"), false, "the thinking switch label is removed from both dictionaries");
  assert.equal(source.includes('key: "extractThinking"'), false, "the thinking switch field is removed");
  assert.equal(source.includes("extractThinking:"), false, "the thinking switch default is removed");

  // The custom-endpoint rows are plain text fields: a lock has to reach the
  // input itself, or the card looks greyed while still accepting keystrokes.
  const lockedText = FieldRow({ ...props, field: { key: "llmBaseUrl", type: "text" }, value: { value: "http://10.0.0.1/v1", overridden: true, invalid: false }, options: undefined, locked: true });
  assert.equal(lockedText.props.children[1].type, "input");
  assert.equal(lockedText.props.children[1].props.disabled, true);
  assert.equal(lockedText.props.children[1].props.value, "http://10.0.0.1/v1", "a locked row still shows the saved value");
});

/**
 * The source-mode lock table is a plain mapping, so it is lifted on its own:
 * a missing key here is invisible in --check and in every controller test.
 */
function liftLockedBySource() {
  const start = source.indexOf("const lockedBySource =");
  assert.ok(start > 0, "the lock table exists");
  const end = source.indexOf("function FactMemoryCard(", start);
  assert.ok(end > start, "the lock table has an end");
  const factory = new Function(source.slice(start, end).trim() + "\nreturn lockedBySource;");
  return factory();
}

function liftKeyRow() {
  const start = source.indexOf("function KeyRow(");
  assert.ok(start > 0, "KeyRow exists");
  const end = source.indexOf("function FieldRow(", start);
  assert.ok(end > start, "KeyRow has an end");
  const jsx = (type, props) => ({ type, props });
  const react = { useState: (initial) => [initial, () => {}], useEffect: () => {} };
  const factory = new Function("jsx", "jsxs", "react", source.slice(start, end).trim() + "\nreturn KeyRow;");
  return factory(jsx, jsx, react);
}

test("each provider half goes inert on its own", () => {
  const locked = liftLockedBySource();
  const host = { hostSource: true, fallbackSource: "host" };
  const custom = { hostSource: false, fallbackSource: "custom" };
  const off = { hostSource: true, fallbackSource: "none" };
  for (const key of ["llmBaseUrl", "llmModel", "llmApiKeyEnv"]) {
    assert.equal(locked(key, host), true, key + " is inert while the host model is used");
    assert.equal(locked(key, custom), false, key + " is live for a custom endpoint");
  }
  assert.equal(locked("extractModelRef", host), false, "host model stays live");
  assert.equal(locked("extractModelRef", custom), true, "host model is inert for a custom endpoint");
  assert.equal(locked("extractReasoningEffort", host), false, "effort is live for a host model");
  assert.equal(locked("extractReasoningEffort", custom), false, "effort is live for a custom endpoint too");
  // The spare's rows follow the spare's own source, not the primary's.
  assert.equal(locked("extractFallbackModelRef", host), false, "live for a host spare");
  assert.equal(locked("extractFallbackModelRef", custom), true, "inert when the spare is a custom endpoint");
  assert.equal(locked("extractFallbackModelRef", off), true, "inert with no spare");
  assert.equal(locked("extractFallbackReasoningEffort", host), false, "fallback effort is live for a host spare");
  assert.equal(locked("extractFallbackReasoningEffort", custom), false, "fallback effort is live for a custom spare");
  assert.equal(locked("extractFallbackReasoningEffort", off), true, "fallback effort is inert with no spare");
  for (const key of ["fallbackBaseUrl", "fallbackModel", "fallbackApiKeyEnv"]) {
    assert.equal(locked(key, custom), false, key + " is live for a custom spare");
    assert.equal(locked(key, host), true, key + " is inert when the spare is a host model");
  }
  assert.equal(locked("extractMaxChars", host), false, "unrelated rows are never locked");
});

function liftModelChoices() {
  const start = source.indexOf("function modelChoices(");
  assert.ok(start > 0, "modelChoices exists");
  const end = source.indexOf("\n    function ", start + 20);
  assert.ok(end > start, "modelChoices has an end");
  const factory = new Function(source.slice(start, end).trim() + "\nreturn modelChoices;");
  return factory();
}

test("the fallback model is a real select with its own empty option", () => {
  const modelChoices = liftModelChoices();
  const catalog = { providers: [{ id: "p", name: "P", models: [{ id: "m", name: "M" }] }] };
  const key = (k) => `t:${k}`;
  assert.equal(modelChoices(catalog, key, "")[0].label, "t:option.extractModelRef.session");
  // The fallback's empty value means "off", not "follow the session".
  assert.equal(modelChoices(catalog, key, "", "none")[0].label, "none");
  assert.deepEqual(modelChoices(catalog, key, "gone/model").map((choice) => choice.value), ["", "p/m", "gone/model"]);

  // Wired end to end: the field exists, the card hands it its own options, and
  // both dictionaries plus the defaults know the key.
  assert.ok(source.includes('{ key: "extractFallbackModelRef", type: "select", group: "extraction" }'));
  assert.ok(source.includes('field.key === "extractFallbackModelRef"'));
  assert.ok(source.includes("fallbackOptions"));
  assert.equal(source.split('"field.extractFallbackModelRef"').length - 1, 2, "both dictionaries carry the label");
  assert.ok(source.includes('extractFallbackModelRef: ""'), "the default is off");
  assert.ok(source.includes('{ key: "extractFallbackReasoningEffort", type: "select", group: "extraction" }'));
  assert.equal(source.split('"field.extractFallbackReasoningEffort"').length - 1, 2, "both dictionaries carry the fallback effort label");
  assert.equal(source.split('"hint.extractFallbackReasoningEffort"').length - 1, 2, "both dictionaries carry the fallback effort hint");
  assert.ok(source.includes('extractFallbackReasoningEffort: ""'), "the fallback effort defaults to auto");
  assert.ok(source.includes('field.key === "extractFallbackReasoningEffort"'), "the card wires the fallback effort options");
  assert.ok(source.includes("const fallbackEffortOptions = effortChoices("), "the fallback effort menu is built");
});

function liftEffortChoices() {
  const start = source.indexOf("function effortChoices(");
  assert.ok(start > 0, "effortChoices exists");
  const end = source.indexOf("\n    function ", start + 20);
  assert.ok(end > start, "effortChoices has an end");
  const factory = new Function(source.slice(start, end).trim() + "\nreturn effortChoices;");
  return factory();
}

test("the effort menu follows the configured source, not a stale model ref", () => {
  const effortChoices = liftEffortChoices();
  const t = (key) => `t:${key}`;
  const catalog = { session: { efforts: [{ id: "low", name: "Catalog Low" }, { id: "high", name: "Catalog High" }] } };
  const customValues = ["", "off", "none", "minimal", "low", "medium", "high", "max"];
  // A leftover host ref and an old host efforts list must not mask a custom endpoint.
  const custom = effortChoices("stale/ref", [{ id: "max", name: "Host Max" }], catalog, t, "", false);
  assert.deepEqual(custom.map((choice) => choice.value), customValues);
  for (const choice of custom.slice(1)) {
    assert.equal(choice.label, `t:option.extractReasoningEffort.${choice.value}`, choice.value + " has a localized label");
  }
  // A saved off is the same menu entry as the fixed off, never a duplicate row.
  const savedOff = effortChoices("stale/ref", null, catalog, t, "off", false);
  assert.deepEqual(savedOff.map((choice) => choice.value), customValues);
  assert.equal(savedOff.filter((choice) => choice.value === "off").length, 1);
  assert.equal(savedOff.find((choice) => choice.value === "off").label, "t:option.extractReasoningEffort.off");
  // An unknown saved pick stays selectable at the end.
  const customSaved = effortChoices("stale/ref", null, catalog, t, "turbo", false);
  assert.deepEqual(customSaved.map((choice) => choice.value), [...customValues, "turbo"]);
  // The host menu still comes from the picked model's efforts or the session catalog.
  const hostCatalog = effortChoices("", null, catalog, t, "", true);
  assert.deepEqual(hostCatalog.map((choice) => [choice.value, choice.label]), [["", "t:option.extractReasoningEffort.auto"], ["low", "Catalog Low"], ["high", "Catalog High"]]);
  const hostPicked = effortChoices("p/m", [{ id: "high", name: "Host High" }], catalog, t, "", true);
  assert.deepEqual(hostPicked.map((choice) => [choice.value, choice.label]), [["", "t:option.extractReasoningEffort.auto"], ["high", "Host High"]]);
  // Every fixed label exists in both dictionaries, and the card passes the live source.
  for (const id of ["auto", "off", "none", "minimal", "low", "medium", "high", "max"]) {
    const entry = new RegExp(`^\\s*"option\\.extractReasoningEffort\\.${id}":`, "gm");
    assert.equal((source.match(entry) || []).length, 2, id + " label in both dictionaries");
  }
  assert.match(source, /const effortOptions = effortChoices\([^\n]*, hostSource\);/);
  assert.ok(source.includes("fallbackSource !== \"custom\""), "the fallback effort menu follows the spare's source");
});

test("the card wires the lock table and the key row to the live source mode", () => {
  // No behavioural harness renders the whole card (it needs the host controller),
  // so the two call sites that decide which rows go inert are pinned directly:
  // swap either back to a constant and the panel silently stops greying.
  assert.ok(source.includes("locked: lockedBySource(field.key, { hostSource, fallbackSource })"), "field rows follow both live source modes");
  assert.ok(source.includes("const fallbackSource = String((state.fields.extractFallbackSource"), "the spare's source is read from the form");
  assert.ok(source.includes('locked: slot === "llm" ? hostSource : slot === "fallback" ? fallbackSource !== "custom" : false'), "the llm and fallback key rows follow their own provider");
  assert.ok(source.includes('field.key === "fallbackApiKeyEnv" ? "fallback"'), "the spare key row maps to the fallback slot");
});

function liftCatalogLoader() {
  const start = source.indexOf("const modelCatalog =");
  assert.ok(start > 0, "the catalog loader exists");
  const end = source.indexOf("function loadModelEfforts(", start);
  assert.ok(end > start, "the catalog loader has an end");
  return new Function("postJson", source.slice(start, end).trim() + "\nreturn loadModelCatalog;");
}

test("reopening the card asks the host again for the model list", async () => {
  const calls = [];
  const loadModelCatalog = liftCatalogLoader()((path, body) => {
    calls.push([path, body]);
    return Promise.resolve({ ok: true, providers: [] });
  });
  await loadModelCatalog();
  await loadModelCatalog();
  // A model added in the host settings has to appear the next time the card is
  // opened; a catalog cached for the life of the page can only ever go stale.
  assert.equal(calls.length, 2, "every mount asks the host again");

  // Mounts that overlap share the one request instead of stacking them.
  const shared = [];
  const loadShared = liftCatalogLoader()((path) => {
    shared.push(path);
    return new Promise((resolve) => setTimeout(() => resolve({ ok: true }), 1));
  });
  await Promise.all([loadShared(), loadShared()]);
  assert.equal(shared.length, 1, "a burst of mounts shares one request");
});

test("the settings card declares one request helper", () => {
  // Two function declarations with the same name in one factory scope are legal
  // and the later one wins, which silently turns the earlier body into dead code.
  assert.equal(source.split("function postJson(").length - 1, 1, "one postJson in the card bundle");
});

test("a disabled field is visually dimmed, not merely inert", () => {
  // The .FM_input rule sets its own colour and background, which overrides the
  // browser's disabled grey; without this rule a locked row looks editable.
  assert.match(source, /\.FM_input:disabled\{[^}]*opacity:/, "the stylesheet dims disabled inputs and selects");
});

test("a locked key row keeps its controls visible but inert", () => {
  const KeyRow = liftKeyRow();
  const props = {
    slot: "llm",
    refName: "FACT_MEMORY_LLM_KEY",
    info: { configured: true, source: "file" },
    t,
    writable: true,
    saveKey: noop,
    clearKey: noop,
  };
  const open = KeyRow(props).props.children[1].props.children;
  assert.deepEqual(open.map((control) => control.props.disabled), [false, true, false], "an open row keeps its controls; save waits for a draft");
  const shut = KeyRow({ ...props, locked: true }).props.children[1].props.children;
  assert.deepEqual(shut.map((control) => control.props.disabled), [true, true, true], "a locked row disables typing, save and clear");
});

/**
 * The proposal filters are pure functions in the page bundle: a wrong bucket
 * silently hides a card from the reviewer, which no controller test would see.
 */
function liftProposalFilters() {
  const start = source.indexOf("function proposalSourceOf(");
  assert.ok(start > 0, "the proposal filter helpers exist");
  const end = source.indexOf("function ProposalFilters(", start);
  assert.ok(end > start, "the helpers have an end");
  const factory = new Function(source.slice(start, end).trim() + "\nreturn { proposalSourceOf, proposalConfidenceBucket, filterProposals, proposalSourceOptions, proposalKindLabel };");
  return factory();
}

test("proposal filters narrow by source and confidence without changing the queue", () => {
  const { proposalConfidenceBucket, filterProposals, proposalSourceOptions, proposalKindLabel } = liftProposalFilters();
  const items = [
    { id: "a", kind: "low_confidence", confidence: 0.5 },
    { id: "b", kind: "low_confidence", confidence: 0.9 },
    { id: "c", kind: "merge", confidence: null },
    { id: "d", kind: "audit" },
  ];
  const ids = (filter) => filterProposals(items, filter).map((item) => item.id);
  assert.deepEqual(ids({ source: "all", confidence: "all" }), ["a", "b", "c", "d"]);
  assert.deepEqual(ids({ source: "low_confidence", confidence: "all" }), ["a", "b"]);
  assert.deepEqual(ids({ source: "all", confidence: "high" }), ["b"]);
  assert.deepEqual(ids({ source: "all", confidence: "mid" }), []);
  assert.deepEqual(ids({ source: "all", confidence: "low" }), ["a"]);
  // A missing confidence is its own bucket, not "low": the card says 无置信度.
  assert.deepEqual(ids({ source: "all", confidence: "none" }), ["c", "d"]);
  assert.deepEqual(proposalSourceOptions(items), [
    { id: "low_confidence", count: 2 },
    { id: "merge", count: 1 },
    { id: "audit", count: 1 },
  ]);
  assert.equal(proposalConfidenceBucket({ confidence: 0.6 }), "mid", "the bucket edges are inclusive");
  // An unknown server-side kind shows its raw id instead of a missing key.
  assert.equal(proposalKindLabel((key) => key, "brand_new"), "brand_new");
  assert.equal(proposalKindLabel(() => undefined, "brand_new"), "brand_new", "a missing translation does not erase the label");
});

test("expired facts expose restore on the row and in the detail pane", () => {
  const rowStart = source.indexOf("function StatusPill(");
  const rowEnd = source.indexOf("function EmptyState(", rowStart);
  const detailStart = source.indexOf("function FactDetail(");
  const detailEnd = source.indexOf("function EntityDetail(", detailStart);
  assert.ok(rowStart > 0 && rowEnd > rowStart, "fact row helpers exist");
  assert.ok(detailStart > 0 && detailEnd > detailStart, "FactDetail has an end");
  const jsx = (type, props) => ({ type, props });
  const jsxs = jsx;
  const Glyph = ({ kind }) => ({ type: "glyph", props: { kind } });
  const enumText = (_t, _key, fallback) => String(fallback ?? "");
  const rowFactory = new Function("jsx", "jsxs", "enumText", "MASKED", source.slice(rowStart, rowEnd) + "\nreturn { StatusPill, TimeAgo, FactRow };");
  const { StatusPill, TimeAgo, FactRow } = rowFactory(jsx, jsxs, enumText, "••••");
  const state = (init) => [init, () => {}];
  const detailFactory = new Function("jsx", "jsxs", "Glyph", "StatusPill", "TimeAgo", "MASKED", "useState", "useEffect", source.slice(detailStart, detailEnd) + "\nreturn FactDetail;");
  const FactDetail = detailFactory(jsx, jsxs, Glyph, StatusPill, TimeAgo, "••••", state, () => {});
  const t = (key) => key;
  const buttons = (node, out = []) => {
    if (!node || typeof node !== "object") return out;
    if (Array.isArray(node)) { node.forEach((child) => buttons(child, out)); return out; }
    if (node.type === "button") out.push(node);
    if (node.props && node.props.children !== undefined) buttons(node.props.children, out);
    return out;
  };
  const baseFact = {
    id: "f-1",
    entity: "代码审计",
    predicate: "事实状态",
    value: "已过期",
    status: "expired",
    observedAt: "2026-12-24T02:26:43.000Z",
    evidenceLevel: "observed",
    evidenceKind: "assistant_asserted",
    approval: "",
    scope: "global",
    recordRevision: 7,
  };
  const restored = [];
  let opened = 0;
  const row = FactRow({
    fact: baseFact,
    t,
    selected: false,
    zone: "Asia/Shanghai",
    onOpen: () => { opened += 1; },
    onEntity: () => {},
    onRestore: (...args) => restored.push(args),
  });
  const rowRestore = buttons(row).find((button) => button.props.children === "page.restore");
  assert.ok(rowRestore, "an expired row carries a restore button");
  let stopped = false;
  rowRestore.props.onClick({ stopPropagation: () => { stopped = true; } });
  assert.equal(stopped, true, "restoring from the row does not also open the detail pane");
  assert.deepEqual(restored, [["f-1", 7]]);
  assert.equal(opened, 0);
  const activeRow = FactRow({
    fact: { ...baseFact, status: "active" },
    t,
    selected: false,
    zone: "Asia/Shanghai",
    onOpen: () => {},
    onEntity: () => {},
    onRestore: () => restored.push(["active"]),
  });
  assert.equal(buttons(activeRow).some((button) => button.props.children === "page.restore"), false, "only expired rows offer restore");
  const calls = [];
  const actions = { restoreFact: (...args) => calls.push(["restore", ...args]), expireFact: (...args) => calls.push(["expire", ...args]), updateValue: () => {}, closeDetail: () => {} };
  const expiredDetail = FactDetail({ detail: { data: { fact: baseFact, history: [], sources: [] } }, t, zone: "Asia/Shanghai", actions });
  const detailRestore = buttons(expiredDetail).find((button) => JSON.stringify(button.props.children).includes("page.restore"));
  assert.ok(detailRestore, "the expired detail pane offers restore");
  detailRestore.props.onClick();
  assert.deepEqual(calls, [["restore", "f-1", 7]]);
  assert.equal(buttons(expiredDetail).some((button) => JSON.stringify(button.props.children).includes("page.expire")), false);
  const activeDetail = FactDetail({ detail: { data: { fact: { ...baseFact, status: "active" }, history: [], sources: [] } }, t, zone: "Asia/Shanghai", actions });
  assert.equal(buttons(activeDetail).some((button) => JSON.stringify(button.props.children).includes("page.restore")), false);
  assert.ok(buttons(activeDetail).some((button) => JSON.stringify(button.props.children).includes("page.expire")), "active facts still offer expire");
  assert.equal(JSON.stringify(activeDetail).includes("page.metaModelConfidence"), false, "no model self-score row when the score was never recorded");
  const scoredDetail = FactDetail({ detail: { data: { fact: { ...baseFact, status: "active", modelConfidence: 0.87 }, history: [], sources: [] } }, t, zone: "Asia/Shanghai", actions });
  const scoredText = JSON.stringify(scoredDetail);
  assert.ok(scoredText.includes("page.metaModelConfidence"), "model self-score is labelled in metadata");
  assert.ok(scoredText.includes("0.87"), "model self-score is shown alongside provenance, not as evidence level");
});

test("QualityPanel shows the verdict, cards, advice and its states", () => {
  const start = source.indexOf("const QUALITY_PERCENT");
  const end = source.indexOf("function MemoryPage(", start);
  assert.ok(start > 0 && end > start, "QualityPanel block exists");
  const errStart = source.indexOf("function loadErrorText(");
  const errEnd = source.indexOf("function StatusPill(", errStart);
  const errHelpers = source.slice(errStart, errEnd);
  const jsx = (type, props) => ({ type, props });
  const jsxs = jsx;
  const factory = new Function("jsx", "jsxs", "LoadError", "shortTime", errHelpers + source.slice(start, end) + "\nreturn QualityPanel;");
  const QualityPanel = factory(jsx, jsxs, ({ error }) => ({ type: "error", props: { children: String(error) } }), (value) => String(value ?? ""));
  const texts = (node, out = []) => {
    if (node === null || node === undefined || typeof node === "boolean") return out;
    if (typeof node === "string" || typeof node === "number") { out.push(String(node)); return out; }
    if (Array.isArray(node)) { node.forEach((child) => texts(child, out)); return out; }
    if (typeof node.type === "function") return texts(node.type(node.props), out);
    if (node.props && node.props.children !== undefined) texts(node.props.children, out);
    return out;
  };
  const buttons = (node, out = []) => {
    if (!node || typeof node !== "object") return out;
    if (Array.isArray(node)) { node.forEach((child) => buttons(child, out)); return out; }
    if (node.type === "button") out.push(node);
    if (node.props && node.props.children !== undefined) buttons(node.props.children, out);
    return out;
  };
  const calls = [];
  const act = { loadQuality: () => calls.push("load"), generateQualityAdvice: () => calls.push("advice"), notifyCopied: () => {}, notifyCopyFailed: () => {} };
  const keys = ["activeFacts", "assistantOnlyActive", "proposalAcceptedActive", "stateMultiValueSlots", "pendingWaiting", "goldenHit5", "dbBytes", "searchAvgMs7d", "searchZeroRate7d"];
  const metrics = {};
  for (const key of keys) metrics[key] = { value: key === "goldenHit5" ? 0.956 : key === "dbBytes" ? 48103424 : key === "searchAvgMs7d" ? 123 : key === "stateMultiValueSlots" ? 2 : key === "pendingWaiting" ? 4 : key === "searchZeroRate7d" ? 0.05 : 1200, pass: key === "stateMultiValueSlots" ? false : key === "activeFacts" || key === "assistantOnlyActive" || key === "proposalAcceptedActive" || key === "searchZeroRate7d" ? null : true, delta: key === "pendingWaiting" ? 2 : null };
  const report = { stamp: "2026-12-24", generatedAt: "2026-12-24T01:00:00.000Z", signature: "sig1", status: "FAIL", metrics, detail: { previousReport: "2026-12-23-weekly-report.json" } };
  const advice = { summary: "先处理状态槽", items: [{ severity: "high", title: "修复重复状态", evidence: "stateMultiValueSlots=2", advice: "在面板逐条判断", command: "node scripts/migrate-state-slots.mjs" }], reportStatus: "FAIL", model: "fake/model", generatedAt: "2026-12-24T01:01:00.000Z" };
  const t = (key, params) => key + (params ? JSON.stringify(params) : "");
  const base = { loading: false, data: null, error: null, busy: "", adviceError: "", adviceCode: "" };
  // Loading, first error, and full failure report with advice.
  assert.ok(texts(QualityPanel({ quality: base, t, actions: act })).includes("page.loading"));
  assert.ok(texts(QualityPanel({ quality: { ...base, error: "db failure" }, t, actions: act })).length > 0);
  const full = texts(QualityPanel({ quality: { ...base, data: { report, advice, staleAdvice: null } }, t, actions: act })).join("|");
  assert.ok(full.includes("page.quality.needAttention"));
  assert.ok(full.includes("45.9 MB"), "bytes formatted: " + full.slice(0, 400));
  assert.ok(full.includes("95.6%"));
  assert.ok(full.includes("+2"), "delta rendered");
  assert.ok(full.includes("page.quality.notComparable"), "missing prior value is not reported as unchanged");
  assert.ok(!full.includes("page.quality.flat"), "null delta with a previous report must not claim flat");
  assert.ok(full.includes("修复重复状态"));
  assert.ok(full.includes("node scripts/migrate-state-slots.mjs"));
  // PASS report, stale advice, busy and error states.
  const pass = { ...report, signature: "sig2", status: "PASS", metrics: { ...metrics, stateMultiValueSlots: { value: 0, pass: true, delta: -2 } } };
  const passText = texts(QualityPanel({ quality: { ...base, data: { report: pass, advice: null, staleAdvice: { generatedAt: "2026-12-23T01:00:00.000Z", reportDate: "2026-12-23" } } }, t, actions: act })).join("|");
  assert.ok(passText.includes("page.quality.allGood"));
  assert.ok(passText.includes("page.quality.aiStale"));
  const allClear = texts(QualityPanel({ quality: { ...base, data: { report: pass, advice: { summary: "全部通过", items: [], reportStatus: "PASS" }, staleAdvice: null } }, t, actions: act })).join("|");
  assert.ok(allClear.includes("page.quality.allClear"), "all-pass advice shows the no-action state");
  assert.ok(!allClear.includes("page.quality.aiNoItems"), "all-pass empty items are not framed as a failed model reply");
  assert.ok(full.includes("page.quality.metric.assistantOnlyActive.label"));
  assert.ok(full.includes("page.quality.metric.proposalAcceptedActive.label"));
  assert.ok(texts(QualityPanel({ quality: { ...base, data: { report, advice: null, staleAdvice: null }, busy: "advice" }, t, actions: act })).includes("page.quality.aiBusy"));
  const noModel = texts(QualityPanel({ quality: { ...base, data: { report, advice: null, staleAdvice: null }, adviceError: "没有可用的模型", adviceCode: "no_model" }, t, actions: act })).join("|");
  assert.ok(noModel.includes("page.quality.noModelHint"));
  const btns = buttons(QualityPanel({ quality: { ...base, data: { report, advice: null, staleAdvice: null } }, t, actions: act }));
  assert.ok(btns.length >= 3);
  btns.forEach((b) => b.props.onClick && b.props.onClick());
  assert.ok(calls.includes("load") && calls.includes("advice"));
});

test("M2 QualityPanel shows model coverage and provenance without changing the verdict", () => {
  const start = source.indexOf("const QUALITY_PERCENT");
  const end = source.indexOf("function MemoryPage(", start);
  const errStart = source.indexOf("function loadErrorText(");
  const errEnd = source.indexOf("function StatusPill(", errStart);
  const jsx = (type, props) => ({ type, props });
  const factory = new Function("jsx", "jsxs", "LoadError", "shortTime", source.slice(errStart, errEnd) + source.slice(start, end) + "\nreturn QualityPanel;");
  const QualityPanel = factory(jsx, jsx, ({ error }) => ({ type: "error", props: { children: String(error) } }), (value) => String(value ?? ""));
  const texts = (node, out = []) => {
    if (node === null || node === undefined || typeof node === "boolean") return out;
    if (typeof node === "string" || typeof node === "number") { out.push(String(node)); return out; }
    if (Array.isArray(node)) { node.forEach((child) => texts(child, out)); return out; }
    if (typeof node.type === "function") return texts(node.type(node.props), out);
    if (node.props && node.props.children !== undefined) texts(node.props.children, out);
    return out;
  };
  const t = (key, params) => key + (params ? JSON.stringify(params) : "");
  const definitions = {
    metrics: {
      assistantOnlyActive: { kind: "reference" },
      modelConfidenceKnown: { kind: "reference" },
      modelLowConfidenceActive: { kind: "reference" },
      stateMultiValueSlots: { kind: "threshold" },
      searchDegradedRate7d: { kind: "threshold" },
    },
  };
  const report = {
    reportVersion: 2,
    ruleVersion: "2026-12-24.2",
    stamp: "2026-12-24",
    generatedAt: "2026-12-24T01:00:00.000Z",
    status: "PASS",
    definitions,
    metrics: {
      assistantOnlyActive: { value: 500, pass: null, delta: null },
      modelConfidenceKnown: { value: 4, pass: null, delta: null },
      modelLowConfidenceActive: { value: 1, pass: null, delta: null },
      stateMultiValueSlots: { value: 0, pass: true, delta: null },
      searchDegradedRate7d: { value: null, pass: null, delta: null },
    },
    provenance: {
      origin: { assistant_asserted: 500, user_stated: 12, tool_observed: 3, none: 1 },
      approval: { proposal_accepted: 7, none: 509 },
      modelConfidence: { known: 4, unknown: 512, lt060: 1, gte060: 3 },
    },
    detail: { previousReport: "2026-12-23-weekly-report.json" },
  };
  const actions = { loadQuality: () => {}, generateQualityAdvice: () => {}, notifyCopied: () => {}, notifyCopyFailed: () => {} };
  const node = QualityPanel({ quality: { loading: false, busy: "", error: null, adviceError: "", adviceCode: "", data: { report, advice: null, staleAdvice: null } }, t, zone: "UTC", actions });
  const body = texts(node).join("|");
  for (const key of ["modelConfidenceKnown", "modelLowConfidenceActive", "assistantOnlyActive"]) {
    assert.ok(body.includes("page.quality.metric." + key + ".label"), key + " label renders");
    assert.ok(body.includes("page.quality.metric." + key + ".hint"), key + " hint renders");
  }
  assert.ok(body.includes("page.quality.allGood"), "reference values and sample-less thresholds do not turn the hero red");
  assert.equal((body.match(/page\.quality\.noSamples/g) || []).length, 1, "a threshold with no samples is labelled instead of shown as passing");
  assert.ok(body.includes('page.quality.checks{"pass":1,"total":1}'), "sample-less thresholds stay out of the pass/total denominator");
  assert.ok(body.includes("page.quality.provenanceTitle"));
  assert.ok(body.includes("page.quality.provenanceNote"));
  for (const key of ["user_stated", "tool_observed", "assistant_asserted", "none"]) assert.ok(body.includes("page.quality.origin." + key), key + " origin row");
  for (const key of ["proposal_accepted", "none"]) assert.ok(body.includes("page.quality.approval." + key), key + " approval row");
  assert.ok(body.includes('{"known":4,"low":1}'), "model coverage shows known and low counts");
  assert.ok(body.includes('{"unknown":512}'), "model coverage shows unknown count");
  assert.ok(body.includes('page.quality.provenanceKnown{"known":4,"low":1}'), "model coverage renders one translated line with its counts, not a placeholder label");
  assert.ok(body.includes('page.quality.provenanceUnknown{"unknown":512}'), "unknown count follows the same single-line translation");
  assert.ok(body.includes("page.quality.notComparable"), "a null delta with a prior report is not called flat");
  const zhStart = source.indexOf("const zhPage = {");
  const enStart = source.indexOf("const enPage = {", zhStart);
  const enEnd = source.indexOf("const useState = react.useState", enStart);
  const zhDict = source.slice(zhStart, enStart);
  const enDict = source.slice(enStart, enEnd);
  // Both dictionaries carry every new key.
  for (const key of ["page.quality.provenanceTitle", "page.quality.provenanceNote", "page.quality.provenanceOrigin", "page.quality.provenanceApproval", "page.quality.provenanceModel", "page.quality.provenanceKnown", "page.quality.provenanceUnknown", "page.quality.origin.user_stated", "page.quality.origin.tool_observed", "page.quality.origin.assistant_asserted", "page.quality.origin.none", "page.quality.approval.proposal_accepted", "page.quality.approval.none", "page.quality.metric.modelConfidenceKnown.label", "page.quality.metric.modelConfidenceKnown.hint", "page.quality.metric.modelLowConfidenceActive.label", "page.quality.metric.modelLowConfidenceActive.hint", "page.metaModelConfidence"]) {
    assert.ok(zhDict.includes('"' + key + '":'), key + " exists in the zh dictionary");
    assert.ok(enDict.includes('"' + key + '":'), key + " exists in the en dictionary");
  }
  assert.ok(source.includes("模型自评覆盖") && source.includes("Model self-score coverage"));
  assert.ok(source.includes("未经提案采纳") || source.includes("not proposal-accepted"));
});
