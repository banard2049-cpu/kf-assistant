(() => {
  "use strict";
  const monsterLabel = value => window.KFMonsterLabels?.name(value) ?? (typeof value === "string" ? value : value?.name || value?.id || "");
  const monsterRank = value => window.KFMonsterLabels?.rank(value) ?? "";

  const DATA = window.KF_MOD_DATA;
  const FOG_RULES = window.KF_FOG_RULES;
  const MERCENARY_RULES = window.KF_MERCENARY_RULES;
  const POI_RULES = window.KF_POINT_OF_INTEREST_RULES;
  const SAVE_VERSION = 8;
  const bootstrap = window.KF_MODULE_BOOTSTRAP;
  const SAVE_KEY = bootstrap?.storageKey || "kf-map-host-v8";
  const LEGACY_SAVE_KEYS = bootstrap?.storageKey ? [] : ["kf-map-host-v7", "kf-map-host-v6", "kf-map-host-v5"];
  const ENCOUNTER_HANDOFF_KEY = window.KF_MODULE_BRIDGE?.handoffKey?.("kfEncounterHandoff") || "kfEncounterHandoff";
  const campaignId = () => bootstrap?.campaignId ?? (localStorage.getItem("kfActiveCampaign") || "");
  const campaignUrl = path => window.KF_MODULE_BRIDGE?.campaignUrl?.(path) || path;
  const TTS_CARD_HEIGHT = 3.06;
  const MAP_ZOOM_MIN = 1;
  const MAP_ZOOM_MAX = 6;
  const MAP_FOCUS_PADDING = 28;
  // Party token sizing: as many map units as it spans, the smallest it may get, and the
  // share of --map-token-size it maxes out at (the rest of the map uses 1).
  const PARTY_TOKEN_UNITS = 2;
  const PARTY_TOKEN_MIN_PX = 16;
  const PARTY_TOKEN_MAX_RATIO = .84;
  const CUSTOM_MARKER_MAX_LENGTH = 12;
  const TRACK_NOTE_MAX_LENGTH = 24;
  const STEPS = ["旅行", "王国板块", "探索", "故事"];
  const TOOL_TABS = [
    ["travel", "旅行"],
    ["exploration", "探索"],
    ["tile", "板块"],
    ["encounter", "遭遇"],
    ["mercenary", "佣兵"],
    ["party", "队伍"]
  ];
  const STEP_TOOL = ["travel", "tile", "exploration"];
  const TILE_REGION_CORRECTIONS = Object.freeze([
    { kingdom: "SK", tileId: "SK_Tile_EL:1", from: "drowned", to: "marsh" }
  ]);
  for (const correction of TILE_REGION_CORRECTIONS) {
    const item = DATA.maps?.[correction.kingdom]?.tiles?.find(tileItem => tileItem.id === correction.tileId);
    if (item?.rules?.region === correction.from) item.rules.region = correction.to;
  }
  const KINGDOM_PANEL_ZONES = Object.freeze({
    SK: {
      active: { x: 72.5, y: 50, width: 31 },
      wheelCenter: { x: 25.6, y: 75.7, width: 6.7 },
      monsterSlots: {
        drowned: { x: 14.6, y: 80.9, width: 9.4 },
        marsh: { x: 25.7, y: 64, width: 9.4 },
        mud: { x: 36.3, y: 82.1, width: 9.4 }
      }
    },
    POS: {
      active: { x: 72.5, y: 50, width: 31 },
      wheelCenter: { x: 26, y: 73, width: 6.7 },
      monsterSlots: {
        noble: { x: 14, y: 64.5, width: 9.4 },
        craftsman: { x: 31, y: 63.3, width: 9.4 },
        merchant: { x: 20.2, y: 82.5, width: 9.4 },
        port: { x: 38.1, y: 80.8, width: 9.4 }
      }
    }
  });
  const THREAT_HUNT = Object.freeze({ 3: 1, 4: 2, 7: 1, 8: 1, 9: 2 });
  const CLUES = [
    ["martial", "武艺", "/assets/tokens/红-token.png?v=1"],
    ["errant", "游侠", "/assets/tokens/绿-token.png?v=1"],
    ["historic", "历史", "/assets/tokens/黄-token.png?v=1"],
    ["mystic", "神秘", "/assets/tokens/蓝-token.png?v=1"]
  ];
  const DIRECTIONS = [
    ["north", "北"],
    ["east", "东"],
    ["south", "南"],
    ["west", "西"]
  ];
  const EXTRA_CLUE_DIRECTION_WEIGHTS = Object.freeze([
    ["north", 1],
    ["south", 1],
    ["west", 1],
    ["east", 1]
  ]);
  const PATH_MARKERS = [
    ["armored", "单联装甲门"],
    ["triple-armored", "三联装甲门"],
    ["fog", "弥雾"],
    ["blocked", "其他阻挡"],
    ["shortcut", "已解锁捷径"]
  ];
  // Path markers placed by dragging onto a passage between two tiles; shortcuts link distant
  // tiles and keep the "add to the selected tile" button.
  const PASSAGE_MARKER_TYPES = PATH_MARKERS.map(([id]) => id).filter(id => id !== "shortcut");
  const DOOR_MARKER_TYPES = ["armored", "triple-armored"];
  // How far (map units) from a passage a dropped path marker still snaps onto it.
  const PASSAGE_SNAP_UNITS = .9;
  const TILE_MARKERS = [
    ...CLUES.map(([id, name]) => [id, `${name}线索`]),
    ["surge", "涌水标记"],
    ["flood", "洪水标记"],
    ["rubble", "瓦砾"],
    ["generic", "通用标记"]
  ];
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
  const campaignParty = () => Array.isArray(window.KF_CAMPAIGN_PARTY) ? window.KF_CAMPAIGN_PARTY : [];
  // Five-player mode (rulebook p.77): a fifth member joins; set by the module bridge.
  const fivePlayerMode = () => window.KF_CAMPAIGN_OPTIONS?.fivePlayer === true;
  const partyLimit = () => fivePlayerMode() ? 5 : 4;
  const memberOptions = member => {
    const groups = [
      ["骑士", Array.isArray(window.KF_CAMPAIGN_KNIGHTS) ? window.KF_CAMPAIGN_KNIGHTS : []],
      ["侍从", Array.isArray(window.KF_CAMPAIGN_SQUIRES) ? window.KF_CAMPAIGN_SQUIRES : []],
    ];
    return `<option value="">请选择队伍成员</option>${groups.filter(([,items])=>items.length).map(([label,items])=>`<optgroup label="${label}">${items.map(item =>
      `<option value="${esc(item.id)}" ${(member.sheetId === item.id || (!member.sheetId && member.name === item.name)) ? "selected" : ""}>${esc(item.name)}${item.title && item.title !== item.name ? ` · ${esc(item.title)}` : ""}</option>`
    ).join("")}</optgroup>`).join("")}`;
  };
  const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const deepCopy = value => JSON.parse(JSON.stringify(value));
  const recordOrEmpty = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value) || 0));

  function shuffle(values) {
    const copy = [...values];
    for (let index = copy.length - 1; index > 0; index -= 1) {
      const other = Math.floor(Math.random() * (index + 1));
      [copy[index], copy[other]] = [copy[other], copy[index]];
    }
    return copy;
  }

  function kingdomData(code = state.kingdom) {
    return DATA.maps[code];
  }

  function rules(code = state.kingdom) {
    return DATA.kingdomRules[code];
  }

  function tile(id, code = state.kingdom) {
    return kingdomData(code).tiles.find(item => item.id === id);
  }

  function tileLabel(item) {
    if (!item) return "未知";
    return `${item.size === "EXTRA" ? "支线" : item.size}-${item.number}`;
  }

  function card(id, code = state.kingdom) {
    const source = rules(code);
    return [...source.exploration, ...source.specialExploration, ...source.deepFog].find(item => item.id === id);
  }

  function fogCardValue(item) {
    return FOG_RULES.cardValue(item);
  }

  function makeFogEntry(cardId, corrected = false) {
    return FOG_RULES.makeEntry(cardId, card(cardId), corrected);
  }

  function updateFogTotal(fog) {
    return FOG_RULES.updateTotal(fog);
  }

  function fogOutcome(fog) {
    return FOG_RULES.outcome(fog);
  }

  function lowestFogEntries(fog) {
    return FOG_RULES.lowestEntries(fog);
  }

  function fogPeekState(fog = mapState().fog) {
    fog.peek ||= { source: "top", cards: [], destinations: [] };
    fog.peek.source = fog.peek.source === "bottom" ? "bottom" : "top";
    if (!Array.isArray(fog.peek.cards)) fog.peek.cards = [];
    if (!Array.isArray(fog.peek.destinations)) fog.peek.destinations = [];
    fog.peek.destinations = fog.peek.cards.map((_, index) =>
      ["bottom", "shuffle", "discard"].includes(fog.peek.destinations[index]) ? fog.peek.destinations[index] : "top"
    );
    return fog.peek;
  }

  function clearFogPeek(fog = mapState().fog) {
    fog.peek = { source: "top", cards: [], destinations: [] };
  }

  function fogPeekDestinationLabel(destination) {
    if (destination === "bottom") return "牌底";
    if (destination === "shuffle") return "洗回牌库";
    if (destination === "discard") return "弃牌堆";
    return "牌顶";
  }

  function fogPeekConfirmationLabel(peek) {
    const top = peek.destinations.filter(destination => destination === "top").length;
    const bottom = peek.destinations.filter(destination => destination === "bottom").length;
    const shuffled = peek.destinations.filter(destination => destination === "shuffle").length;
    const discarded = peek.destinations.filter(destination => destination === "discard").length;
    return `确认放置（顶 ${top} · 底 ${bottom} · 洗 ${shuffled} · 弃 ${discarded}）`;
  }

  function explorationEffectType(item) {
    const value = item?.effectType || "";
    if (value === "immediate" || value === "instant") return "instant";
    if (value === "region" || value === "district") return "district";
    if (value === "activation" || value === "active") return "active";
    return "instant";
  }

  function tileDistrict(tileId, current = mapState()) {
    return current.tileMeta?.[tileId]?.district
      || tile(tileId)?.rules?.region
      || "";
  }

  function currentMapDistrict() {
    const currentDistrict = tileDistrict(mapState().current);
    return rules().districts.some(d => d.id === currentDistrict) ? currentDistrict : "";
  }

  function explorationEffectDistrict() {
    const currentDistrict = currentMapDistrict();
    return rules().districts.some(d => d.id === currentDistrict)
      ? currentDistrict
      : rules().districts[0]?.id || "";
  }

  function markerToken(type) {
    if (type === "fog") return "/assets/tokens/httpssteamusercontentaakamaihdnetugc107925210701773996ECA849F992C7EA67C78D97A03A7992F61BD241B.png";
    const clue = CLUES.find(([id]) => id === type);
    if (clue) return clue[2];
    const tokens = DATA.tokens?.markers || {};
    return tokens[type] || tokens.generic || "";
  }

  function customMarkerText(value) {
    return [...String(value ?? "").trim()].slice(0, CUSTOM_MARKER_MAX_LENGTH).join("");
  }

  function tileMarkerLabel(marker) {
    if (marker?.type === "custom") return customMarkerText(marker.text) || "自定义标记";
    return TILE_MARKERS.find(([id]) => id === marker?.type)?.[1] || marker?.type || "板块标记";
  }

  function tileMarkerPreview(marker) {
    const label = tileMarkerLabel(marker);
    return marker?.type === "custom"
      ? `<span class="custom-marker-preview" title="${esc(label)}">${esc(label)}</span>`
      : tokenImage(markerToken(marker?.type), label);
  }

  function monsterToken(monsterId) {
    return DATA.tokens?.monsters?.[monsterId] || "";
  }

  function tokenImage(source, label, className = "") {
    const portraitClass = /\/assets\/tokens\/(boss|monsters)\//.test(source || "") ? " monster-portrait" : "";
    return source
      ? `<img class="token-icon ${className}${portraitClass}" src="${esc(source)}" alt="${esc(label)}" title="${esc(label)}">`
      : `<span class="token-fallback ${className}" title="${esc(label)}">●</span>`;
  }

  const TOKEN_SLOTS = [
    [12.5, 12.5], [37.5, 12.5], [62.5, 12.5], [87.5, 12.5],
    [12.5, 87.5], [37.5, 87.5], [62.5, 87.5], [87.5, 87.5],
    [12.5, 37.5], [12.5, 62.5], [87.5, 37.5], [87.5, 62.5],
    [37.5, 37.5], [62.5, 37.5], [37.5, 62.5], [62.5, 62.5]
  ];
  const EFFECT_MARKER_SLOTS = [
    [82, 18], [18, 82], [82, 82], [50, 50],
    [50, 18], [18, 50], [82, 50], [50, 82]
  ];

  function effectMarkerPosition(marker, index = 0) {
    const fallback = EFFECT_MARKER_SLOTS[index % EFFECT_MARKER_SLOTS.length];
    const x = Number(marker?.x);
    const y = Number(marker?.y);
    return {
      x: Number.isFinite(x) ? clamp(x, 0, 100) : fallback[0],
      y: Number.isFinite(y) ? clamp(y, 0, 100) : fallback[1]
    };
  }

  const KINGDOM_MARKER_STARTS = [
    [50, 50], [58, 50], [42, 50], [50, 58], [50, 42],
    [58, 58], [42, 58], [58, 42], [42, 42]
  ];

  function savedTokenPosition(record, kind, tileId) {
    const value = kind === "path" ? record.positions?.[tileId] : record.position;
    if (!value || !Number.isFinite(value.x) || !Number.isFinite(value.y)) return null;
    return { x: clamp(value.x, 0, 100), y: clamp(value.y, 0, 100) };
  }

  function mapTokenImage(source, label, record, kind, tileId, index) {
    const position = savedTokenPosition(record, kind, tileId);
    const fallback = TOKEN_SLOTS[index % TOKEN_SLOTS.length];
    const x = position?.x ?? fallback[0];
    const y = position?.y ?? fallback[1];
    const tokenData = `draggable="false" data-map-token="${esc(record.id)}" data-token-kind="${kind}"
      data-token-tile="${esc(tileId)}" data-token-x="${x}" data-token-y="${y}"
      style="left:${x}%;top:${y}%"`;
    if (kind === "tile" && record.type === "custom") {
      return `<span class="map-token custom-map-token" title="${esc(label)}" aria-label="自定义标记：${esc(label)}"
        ${tokenData}>${esc(label)}</span>`;
    }
    if (!source) return "";
    return `<img class="token-icon map-token"
      src="${esc(source)}" alt="${esc(label)}" title="${esc(label)}"
      ${tokenData}>`;
  }

  function setTokenPosition(kind, id, tileId, position) {
    const current = mapState();
    if (kind === "party") {
      current.partyPositions ||= {};
      current.partyPositions[tileId] = position;
      return;
    }
    if (kind === "monster") {
      const record = current.monsters.find(item => item.id === id);
      if (record) record.position = position;
      return;
    }
    if (kind === "tile") {
      const record = current.tileMarkers.find(item => item.id === id);
      if (record) record.position = position;
      return;
    }
    const record = current.pathMarkers.find(item => item.id === id);
    if (!record) return;
    record.positions ||= {};
    record.positions[tileId] = position;
  }

  function initialPlaced(code, startId = kingdomData(code).start) {
    return [...new Set([startId, ...(tile(startId, code)?.neighbors || [])])];
  }

  function trackNoteText(value) {
    return [...String(value ?? "").trim()].slice(0, TRACK_NOTE_MAX_LENGTH).join("");
  }

  function normalizeTrackNotes(value) {
    const notes = { threat: {}, curse: {}, time: {} };
    for (const track of Object.keys(notes)) {
      const source = value?.[track];
      // A PHP JSON round trip turns consecutive keys starting at 0 into a list.
      if (!source || typeof source !== "object") continue;
      Object.entries(source).forEach(([position, text]) => {
        if (!/^\d+$/.test(position)) return;
        const note = trackNoteText(text);
        if (note) notes[track][String(Number(position))] = note;
      });
    }
    return notes;
  }

  function trackerValue(value) {
    return Math.max(0, Math.trunc(Number(value) || 0));
  }

  function normalizeTrackers(value) {
    return {
      threat: trackerValue(value?.threat),
      curse: trackerValue(value?.curse),
      time: trackerValue(value?.time),
      unassignedClues: trackerValue(value?.unassignedClues)
    };
  }

  function normalizeTrackNotePositions(values, limit) {
    const maximum = Math.max(0, Math.trunc(Number(limit) || 0));
    return [...new Set((Array.isArray(values) ? values : [])
      .map(Number)
      .filter(position => Number.isInteger(position) && position >= 0 && position <= maximum))]
      .sort((left, right) => left - right);
  }

  function selectedTrackNotePositions(form, key) {
    return normalizeTrackNotePositions(
      [...form.querySelectorAll(`[data-track-note-value="${key}"]:checked`)].map(input => input.value),
      rules().limits[key]
    );
  }

  function defaultMap(code, requestedStart = kingdomData(code).start) {
    const map = kingdomData(code);
    const rule = rules(code);
    const startId = tile(requestedStart, code) ? requestedStart : map.start;
    const placed = initialPlaced(code, startId);
    const current = {
      placed,
      tileState: Object.fromEntries(placed.map(id => [id, id === startId ? "explored" : "hidden"])),
      randomTileHighlights: [],
      startingTile: startId,
      current: startId,
      selected: startId,
      showAll: false,
      zoom: 1,
      autoFocus: true,
      scrollLeft: 0,
      scrollTop: 0,
      travelMode: "unexplored",
      travelRoute: [],
      tileResolution: null,
      tileMeta: {},
      pathMarkers: [],
      tileMarkers: [],
      partyPositions: {},
      kingdomMarkers: [],
      monsters: [],
      pendingEncounter: null,
      encounterSuppressions: [],
      districtWheel: Object.fromEntries(rule.districts.map(district => [district.id, ""])),
      districtWheelLevels: Object.fromEntries(rule.districts.map(district => [district.id, null])),
      districtWheelLocations: Object.fromEntries(rule.districts.map(district => [district.id, ""])),
      districtWheelSource: null,
      exploration: {
        deck: shuffle(rule.exploration.map(item => item.id)),
        discard: [],
        current: null,
        forcedCurrent: false,
        littleSer: false,
        littleSerChoice: null,
        peek: false,
        poiAdjustment: 0,
        districtEffects: {},
        activeEffect: null,
        effectMarkers: {},
        resolvedRound: null,
        scouting: { surveyAddedCount: 0, lastPeek: [], reordering: false },
        pendingClueDirections: [],
        lastClueResolution: null
      },
      fog: {
        active: false,
        origin: "",
        target: "",
        deck: shuffle(rule.deepFog.map(item => item.id)),
        discard: [],
        peek: { source: "top", cards: [], destinations: [] },
        current: null,
        route: [],
        used: [],
        total: 0,
        intensity: 0,
        hazardPending: false,
        started: false,
        correctedEver: false,
        baneHalf: false,
        baneFull: 0,
        heading: 0
      },
      storyQueue: [],
      pointOfInterestReminder: null,
      explorationCodes: [],
      history: [],
      threatSevenSpawned: false,
      threatSevenPending: false,
      failed: ""
    };
    placePrintedDoors(current, startId, { code, log: () => {} });
    return current;
  }

  function defaultState() {
    return {
      version: SAVE_VERSION,
      kingdom: campaignKingdom() || "SK",
      step: 0,
      round: 1,
      taskMode: false,
      mainKnightId: "",
      trackers: normalizeTrackers(),
      trackNotes: normalizeTrackNotes(),
      maps: { SK: defaultMap("SK"), POS: defaultMap("POS") },
      knights: rosterKnights(),
      mercenaries: MERCENARY_RULES.createState(),
      log: []
    };
  }

  function rosterKnights(existing = []) {
    const roster = campaignParty().slice(0, partyLimit());
    if (!roster.length) return [
      { id: uid(), name: "骑士 1", clues: { martial: 0, errant: 0, historic: 0, mystic: 0 }, primary: "", secondary: "", task: "" }
    ];
    const usedPrevious = new Set();
    return roster.map(member => {
      const previous = existing.find(item => !usedPrevious.has(item.id) && (item.sheetId === member.id || (!item.sheetId && item.name === member.name)));
      if (previous) usedPrevious.add(previous.id);
      return {
        id: previous?.id || uid(), sheetId: member.id, memberType: member.type || "knight", name: member.name,
        heroId: member.type === "squire" ? member.squireId || "" : member.knightId || "",
        knightId: member.knightId || "", squireId: member.squireId || "",
        clues: { martial: 0, errant: 0, historic: 0, mystic: 0, ...(previous?.clues || {}) },
        primary: previous?.primary || "", secondary: previous?.secondary || "", task: previous?.task || "",
        fivePlayerTarget: previous?.fivePlayerTarget === true
      };
    });
  }

  function applySavedTileRegionCorrections(saved) {
    for (const correction of TILE_REGION_CORRECTIONS) {
      const meta = saved.maps?.[correction.kingdom]?.tileMeta?.[correction.tileId];
      if (meta?.district === correction.from) meta.district = correction.to;
    }
    return saved;
  }

  function normalizeSavedMapState(saved) {
    saved.kingdom = campaignKingdom() || saved.kingdom;
    saved.trackNotes = normalizeTrackNotes(saved.trackNotes);
    saved.trackers = normalizeTrackers(saved.trackers);
    Object.entries(saved.maps || {}).forEach(([code, current]) => {
      if (!current || typeof current !== "object") return;
      if (!Array.isArray(current.placed)) current.placed = [];
      current.tileState = recordOrEmpty(current.tileState);
      current.tileMeta = recordOrEmpty(current.tileMeta);
      current.pointOfInterestReminder = POI_RULES.normalize(current.pointOfInterestReminder);
      current.districtWheel = recordOrEmpty(current.districtWheel);
      current.districtWheelLevels = recordOrEmpty(current.districtWheelLevels);
      current.districtWheelLocations = recordOrEmpty(current.districtWheelLocations);
      if (!Array.isArray(current.pathMarkers)) current.pathMarkers = [];
      current.pathMarkers.forEach(marker => {
        if (marker && typeof marker === "object" && Object.hasOwn(marker, "positions")) {
          marker.positions = recordOrEmpty(marker.positions);
        }
      });
      if (!Array.isArray(current.randomTileHighlights)) current.randomTileHighlights = [];
      current.randomTileHighlights = [...new Set(current.randomTileHighlights)]
        .filter(tileId => current.placed.includes(tileId) && tile(tileId, code));
      Object.entries(current.tileState).forEach(([tileId, status]) => {
        if (["revealed", "explored"].includes(status)) placeConnectedTiles(current, tileId, code);
      });
      current.zoom = clamp(Number(current.zoom) || 1, MAP_ZOOM_MIN, MAP_ZOOM_MAX);
      if (typeof current.autoFocus !== "boolean") current.autoFocus = true;
      if (!Array.isArray(current.kingdomMarkers)) current.kingdomMarkers = [];
      if (!Array.isArray(current.encounterSuppressions)) current.encounterSuppressions = [];
      current.partyPositions = recordOrEmpty(current.partyPositions);
      const fog = current.fog;
      if (fog && typeof fog === "object") {
        if (fog.active && !fog.origin) fog.origin = current.current;
        if (!Array.isArray(fog.deck)) fog.deck = [];
        if (!Array.isArray(fog.discard)) fog.discard = [];
        if (!fog.peek || typeof fog.peek !== "object" || Array.isArray(fog.peek)) {
          fog.peek = { source: "top", cards: [], destinations: [] };
        }
        fog.peek.source = fog.peek.source === "bottom" ? "bottom" : "top";
        if (!Array.isArray(fog.peek.cards)) fog.peek.cards = [];
        if (!Array.isArray(fog.peek.destinations)) fog.peek.destinations = [];
        fog.peek.destinations = fog.peek.cards.map((_, index) =>
          ["bottom", "shuffle", "discard"].includes(fog.peek.destinations[index]) ? fog.peek.destinations[index] : "top"
        );
        const expectedPeekCards = FOG_RULES.peekCards(fog.deck, fog.peek.cards.length, fog.peek.source);
        if (fog.peek.cards.some((cardId, index) => expectedPeekCards[index] !== cardId)) {
          fog.peek = { source: "top", cards: [], destinations: [] };
        }
        if (!Array.isArray(fog.route)) fog.route = [];
        if (!Array.isArray(fog.used)) fog.used = [...fog.route];
        fog.baneHalf = fog.baneHalf === true;
        fog.baneFull = Math.max(0, Math.trunc(Number(fog.baneFull) || 0));
        fog.hazardPending = fog.hazardPending === true;
        fog.correctedEver = fog.correctedEver === true;
        fog.started = fog.started === true;
        if (fog.active && fog.started && fog.current && !fog.pendingDraw) {
          if (!fog.deck.includes(fog.current)) fog.deck.unshift(fog.current);
          fog.current = null;
        }
        FOG_RULES.normalizeLayout(fog);
        updateFogTotal(fog);
      }
      const exp = current.exploration;
      if (!exp) return;
      exp.districtEffects = recordOrEmpty(exp.districtEffects);
      exp.effectMarkers = recordOrEmpty(exp.effectMarkers);
      Object.entries(exp.effectMarkers).forEach(([slotKey, records]) => {
        if (!Array.isArray(records)) {
          delete exp.effectMarkers[slotKey];
          return;
        }
        exp.effectMarkers[slotKey] = records
          .filter(marker => marker && typeof marker === "object")
          .slice(0, EFFECT_MARKER_SLOTS.length)
          .map((marker, index) => ({ ...marker, ...effectMarkerPosition(marker, index) }));
      });
      exp.littleSer = exp.littleSer === true;
      if (!exp.littleSerChoice || !Array.isArray(exp.littleSerChoice.drawn) || exp.littleSerChoice.drawn.length !== 2 || exp.littleSerChoice.drawn.some((id, index) => exp.deck[index] !== id)) exp.littleSerChoice = null;
      if (!Object.hasOwn(exp, "resolvedRound")) exp.resolvedRound = null;
      if (!exp.scouting || typeof exp.scouting !== "object" || Array.isArray(exp.scouting)) {
        exp.scouting = { surveyAddedCount: 0, lastPeek: [], reordering: false };
      }
      exp.scouting.surveyAddedCount = Math.max(0, Number(exp.scouting.surveyAddedCount) || 0);
      if (!Array.isArray(exp.scouting.lastPeek)) exp.scouting.lastPeek = [];
      exp.scouting.reordering = exp.scouting.reordering === true;
    });
    saved.mercenaries = MERCENARY_RULES.normalizeState(saved.mercenaries);
    return saved;
  }

  function readState() {
    for (const key of [SAVE_KEY, ...LEGACY_SAVE_KEYS]) {
      try {
        const saved = JSON.parse(localStorage.getItem(key));
        if ([5, 6, 7, SAVE_VERSION].includes(saved?.version)) {
          saved.version = SAVE_VERSION;
          applySavedTileRegionCorrections(saved);
          normalizeSavedMapState(saved);
          saved.knights = rosterKnights(saved.knights);
          if (!saved.knights.some(knight => knight.id === saved.mainKnightId && knight.memberType !== "squire")) {
            saved.mainKnightId = "";
          }
          return saved;
        }
      } catch {
        // Try the next storage key before falling back to a new state.
      }
    }
    return defaultState();
  }

  let state = readState();
  const normalizedInitialState = JSON.stringify(state);
  // PHP returns empty dictionaries as []. Restoring those dictionaries on
  // load must not turn a second viewer into a concurrent map writer.
  const comparableMap = value => JSON.stringify(value, (_, item) =>
    Array.isArray(item) && !item.length ? {} : item);
  if (localStorage.getItem(SAVE_KEY) !== normalizedInitialState &&
      (!bootstrap?.serverState || comparableMap(bootstrap.serverState) !== comparableMap(state))) {
    localStorage.setItem(SAVE_KEY, normalizedInitialState);
  }
  let activeTool = STEP_TOOL[state.step] || (state.step === 3 ? "exploration" : "tile");
  let saveTimer = 0;
  let encounterNavigationTimer = 0;
  let backtrackTimer = 0;
  let pendingEncounterAutoStart = false;
  let kingdomPanelExpanded = true;
  let kingdomPanelDialogOpen = false;
  let kingdomCardSizeObserver = null;
  let mapFocusFrame = 0;
  // The board is a scroll container, so a smooth camera move means tweening the zoom and the
  // scroll offsets together instead of snapping them to the freshly computed view.
  let mapViewFrame = 0;
  let lastMapGeometry = null;
  const MAP_VIEW_TWEEN_MS = 340;
  let focusStoryReminder = state.step === 3;
  // Marker drops re-render the map; keep the player's view instead of re-centring on the party.
  let keepMapViewOnce = false;
  const mapState = () => state.maps[state.kingdom];
  const mainlineKnight = () => state.knights.find(knight =>
    knight.id === state.mainKnightId && knight.memberType !== "squire"
  ) || null;
  const clueAssignmentKnights = () => state.knights.filter(knight => !state.mainKnightId || knight.id !== state.mainKnightId);
  // Five-player mode with nobody on a quest: the leader takes one random clue as their target
  // clue and needs four of it; the other four draw clue cards as usual (rulebook p.77). The
  // digital version only records which clue the leader needs — no token is handed out.
  function fivePlayerClueLeader(recipients = clueAssignmentKnights()) {
    if (!fivePlayerMode() || state.mainKnightId || recipients.length < 5) return null;
    const leaderSheetId = window.KF_CAMPAIGN_OPTIONS?.leaderSheetId || "";
    return recipients.find(knight => leaderSheetId && knight.sheetId === leaderSheetId)
      || recipients.find(knight => knight.memberType !== "squire")
      || recipients[0];
  }

  // Distinct primary clues for the members drawing clue cards (each one's secondary is the next
  // member's primary); in five-player mode the leader gets the random target clue instead.
  function assignClueRequirements(recipients) {
    const leader = fivePlayerClueLeader(recipients);
    const drawing = recipients.filter(knight => knight !== leader);
    if (drawing.length > CLUES.length) return { ok: false, reason: "队伍成员超过四种线索颜色，无法保证主线索不重复" };
    const primaryClues = shuffle(CLUES.map(([id]) => id)).slice(0, drawing.length);
    drawing.forEach((knight, index) => {
      knight.primary = primaryClues[index];
      knight.fivePlayerTarget = false;
    });
    drawing.forEach((knight, index) => {
      knight.secondary = drawing[(index + 1) % drawing.length].primary;
    });
    if (leader) {
      const target = shuffle(CLUES.map(([id]) => id))[0];
      leader.primary = target;
      leader.secondary = "";
      leader.fivePlayerTarget = true;
    }
    return { ok: true, leader, drawing };
  }
  const activeMercenary = cardId => state.mercenaries.active.find(item => item.cardId === cardId) || null;
  const activeRogues = face => state.mercenaries.active.filter(item =>
    item.face === face && MERCENARY_RULES.CATALOG[item.cardId]?.role === "rogue"
  );

  function openKingdomPanelDialog() {
    kingdomPanelDialogOpen = true;
    const dialog = $("#kingdomPanelDialog");
    if (dialog && !dialog.open) dialog.showModal();
  }

  function closeKingdomPanelDialog() {
    kingdomPanelDialogOpen = false;
    const dialog = $("#kingdomPanelDialog");
    if (dialog?.open) dialog.close();
  }

  function setCurrentTile(current, tileId) {
    if (current.current !== tileId) current.encounterSuppressions = [];
    current.current = tileId;
  }

  function placeConnectedTiles(current, tileId, code = state.kingdom) {
    const item = tile(tileId, code);
    if (!item) return [];
    const connected = (item.neighbors || []).filter(id => tile(id, code));
    current.placed = [...new Set([...current.placed, tileId, ...connected])];
    current.tileState[tileId] ||= "hidden";
    connected.forEach(id => { current.tileState[id] ||= "hidden"; });
    return connected;
  }

  function revealMapTile(current, tileId, code = state.kingdom) {
    placeConnectedTiles(current, tileId, code);
    if (current.tileState[tileId] !== "explored") current.tileState[tileId] = "revealed";
  }

  function forceMoveParty(tileId) {
    const destination = tile(tileId);
    if (!destination) return toast("目标板块不存在");
    const current = mapState();
    if (current.current === tileId) return toast("队伍已经位于该板块");
    const previousTileId = current.current;
    snapshot(`强制移动队伍至 ${tileLabel(destination)}`);
    current.placed = [...new Set([...current.placed, tileId])];
    current.tileState[tileId] ||= "hidden";
    setCurrentTile(current, tileId);
    current.selected = tileId;
    current.travelRoute = [previousTileId, tileId];
    addLog(`强制移动队伍：${tileLabel(tile(previousTileId))} → ${tileLabel(destination)}；未结算旅行、板块或探索效果`);
    save(true);
  }

  function mageTargets(cardId, current = mapState()) {
    const exploredTileIds = Object.entries(current.tileState || {})
      .filter(([, status]) => status === "explored")
      .map(([tileId]) => tileId)
      .filter(tileId => Boolean(tile(tileId)));
    return MERCENARY_RULES.mageTargetIds(cardId, {
      currentTileId: current.current,
      exploredTileIds,
      adjacentTileIds: tile(current.current)?.neighbors || [],
      currentDistrict: tileDistrict(current.current, current),
      tileDistricts: Object.fromEntries(exploredTileIds.map(tileId => [tileId, tileDistrict(tileId, current)])),
      pointOfInterestTileIds: exploredTileIds.filter(tileId => Boolean(current.tileMeta?.[tileId]?.poi))
    });
  }

  function mageMoveBlockReason(cardId, current = mapState()) {
    if (current.fog?.active) return "弥雾流程进行中，不能放置队伍。";
    if (current.tileResolution) return "请先完成当前王国板块结算。";
    if (current.pendingEncounter) return "请先完成当前遭遇。";
    if (state.mercenaries.pendingAction) return "请先完成盗贼探索牌选择。";
    if (!mageTargets(cardId, current).length) return "当前没有符合此法师等级的已探索目的地。";
    return "";
  }

  function encounterBacktrackTarget(current = mapState()) {
    const route = Array.isArray(current.travelRoute) ? current.travelRoute : [];
    return route.length >= 2 && route.at(-1) === current.current ? route.at(-2) : "";
  }

  function encounterRogues() {
    if (!mapState().pendingEncounter) return [];
    return activeRogues("B").filter(item =>
      ["skip", "skip-and-backtrack"].includes(MERCENARY_RULES.CATALOG[item.cardId]?.faces.B.action)
    );
  }

  function enterStep(index) {
    const previousStep = state.step;
    state.step = clamp(Math.trunc(Number(index) || 0), 0, STEPS.length - 1);
    activeTool = STEP_TOOL[state.step] || activeTool;
    if (state.step === 3 && previousStep !== 3) {
      const reminder = storyStepReminderText();
      addLog(reminder);
      focusStoryReminder = true;
    }
  }

  function canSkipTravelStep() {
    const current = mapState();
    return state.step === 0
      && !current.fog.active
      && !current.tileResolution
      && !current.pendingEncounter
      && !state.mercenaries.pendingAction;
  }

  function skipTravelStep() {
    if (!canSkipTravelStep()) return toast("当前有待处理的旅行、板块或遭遇，不能跳过移动");
    const current = mapState();
    snapshot("跳过移动阶段");
    current.travelRoute = [];
    enterStep(2);
    addLog(`跳过移动：队伍留在 ${tileLabel(tile(current.current))}，进入探索步骤`);
    save(true);
  }

  function canSkipExplorationStep() {
    const exp = mapState().exploration;
    return state.step === 2
      && exp.resolvedRound !== state.round
      && !exp.current
      && !state.mercenaries.pendingAction
      && !exp.littleSerChoice
      && !scoutingState(exp).reordering;
  }

  function skipExplorationStep() {
    if (!canSkipExplorationStep()) return toast("当前有待处理的探索牌或选牌操作，不能跳过抽牌");
    const exp = mapState().exploration;
    snapshot("跳过抽探索卡阶段");
    exp.resolvedRound = state.round;
    exp.peek = false;
    clearScoutingPeek(exp);
    enterStep(3);
    addLog("跳过抽探索卡：直接进入故事步骤");
    save(true);
  }

  function readEncounterHandoff() {
    try {
      return JSON.parse(localStorage.getItem(ENCOUNTER_HANDOFF_KEY) || "null");
    } catch {
      return null;
    }
  }

  function rotateDistrictWheel(current, direction = 1, count = 1, markManual = false) {
    ensureDistrictWheel(current, state.kingdom);
    const districts = rules().districts.map(item => item.id);
    const values = districts.map(id => current.districtWheel[id]);
    const levels = districts.map(id => current.districtWheelLevels[id]);
    const locations = districts.map(id => current.districtWheelLocations[id]);
    for (let index = 0; index < Math.max(1, Number(count) || 1); index += 1) {
      if (Number(direction) > 0) {
        values.unshift(values.pop());
        levels.unshift(levels.pop());
        locations.unshift(locations.pop());
      } else {
        values.push(values.shift());
        levels.push(levels.shift());
        locations.push(locations.shift());
      }
    }
    districts.forEach((id, index) => {
      current.districtWheel[id] = values[index];
      current.districtWheelLevels[id] = levels[index];
      current.districtWheelLocations[id] = locations[index];
    });
    if (markManual && current.districtWheelSource) current.districtWheelSource.manuallyAdjusted = true;
  }

  function encounterLevelFor(marker, current) {
    const district = rules().districts.find(item => current.districtWheel[item.id] === marker.monsterId);
    const level = district ? Number(current.districtWheelLevels[district.id]) : 0;
    return Number.isFinite(level) && level > 0 ? level : 1;
  }

  async function openPendingEncounter() {
    clearTimeout(encounterNavigationTimer);
    const current = mapState();
    const marker = current.monsters.find(item => item.id === current.pendingEncounter);
    if (!marker) {
      current.pendingEncounter = null;
      return save(true);
    }
    const existing = readEncounterHandoff();
    if (existing?.source === "map" && existing?.mapEncounter?.monsterTokenId === marker.id && !existing.completedEncounter) {
      await window.KF_MODULE_BRIDGE?.flush?.();
      location.href = campaignUrl("/modules/encounter/");
      return;
    }
    const monster = DATA.monsters.find(item => item.id === marker.monsterId);
    if (!monster) return toast("无法识别该怪物，不能自动建立遭遇");
    clearTimeout(saveTimer);
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    localStorage.setItem(ENCOUNTER_HANDOFF_KEY, JSON.stringify({
      id: uid(),
      createdAt: Date.now(),
      campaignId: campaignId(),
      source: "map",
      destination: "encounter",
      monsterId: marker.monsterId,
      monster: monster.name,
      level: encounterLevelFor(marker, current),
      type: "normal",
      returnUrl: "/modules/map/",
      mapEncounter: {
        monsterTokenId: marker.id,
        interruptedKingdom: state.kingdom,
        interruptedStep: state.step,
        interruptedRound: state.round,
        tileId: current.current
      }
    }));
    await window.KF_MODULE_BRIDGE?.flush?.();
    location.href = campaignUrl("/modules/encounter/");
  }

  function schedulePendingEncounter() {
    clearTimeout(encounterNavigationTimer);
    if (!mapState().pendingEncounter) return;
    if (encounterRogues().length) {
      activeTool = "mercenary";
      render();
      toast("遭遇战待处理：可使用 B 面盗贼，或选择继续进入遭遇");
      return;
    }
    const motionRemaining = window.KFMapView.partyMotionRemaining?.() || 0;
    encounterNavigationTimer = setTimeout(openPendingEncounter, Math.max(180, motionRemaining));
  }

  async function openKingdomWheelMonster(monsterId, level, districtId, destination, conflictLocation = "") {
    const monster = DATA.monsters.find(item => item.id === monsterId);
    if (!monster) return toast("无法识别该怪物，不能建立遭遇或冲突");
    const target = destination === "conflict" ? "/modules/aibp/" : "/modules/encounter/";
    const resolvedLevel = Math.max(1, Math.trunc(Number(level) || 1));
    clearTimeout(saveTimer);
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    localStorage.setItem(ENCOUNTER_HANDOFF_KEY, JSON.stringify({
      id: uid(),
      createdAt: Date.now(),
      campaignId: campaignId(),
      source: "map-wheel",
      destination: destination === "conflict" ? "aibp" : "encounter",
      monsterId,
      monster: monster.name,
      level: resolvedLevel,
      type: "normal",
      returnUrl: "/modules/map/",
      mapWheel: {
        kingdom: state.kingdom,
        districtId,
        level: resolvedLevel,
        conflictLocation: destination === "conflict" ? String(conflictLocation || "") : ""
      }
    }));
    await window.KF_MODULE_BRIDGE?.flush?.();
    location.href = campaignUrl(target);
  }

  function triggerPendingEncounter(markerId) {
    if (!markerId) return;
    const current = mapState();
    if (current.pendingEncounter) return;
    const marker = current.monsters.find(item => item.id === markerId);
    const suppressed = current.encounterSuppressions.some(item =>
      item.markerId === markerId && item.tileId === current.current && marker?.tileId === current.current
    );
    if (suppressed) return;
    current.pendingEncounter = markerId;
    pendingEncounterAutoStart = true;
  }

  function movePartyWithMage(cardId, targetTileId) {
    const current = mapState();
    const hired = activeMercenary(cardId);
    const definition = MERCENARY_RULES.CATALOG[cardId];
    if (!hired || definition?.role !== "mage") return toast("该法师当前不可用");
    const blockReason = mageMoveBlockReason(cardId, current);
    if (blockReason) return toast(blockReason);
    if (!mageTargets(cardId, current).includes(targetTileId)) return toast("所选板块不符合该法师的深入效果");

    const face = hired.face;
    const previousTileId = current.current;
    snapshot(`法师 ${definition.level} ${face} 放置队伍`);
    setCurrentTile(current, targetTileId);
    current.selected = targetTileId;
    const transition = MERCENARY_RULES.advance(state.mercenaries, cardId);
    addLog(`法师 ${definition.level} 级 ${face} 面：将队伍从 ${tileLabel(tile(previousTileId))} 放置到 ${tileLabel(tile(targetTileId))}，不消耗时间或威胁；${transition.to === "B" ? "翻至 B 面" : "B 面结算后弃置"}`);

    const destinationMonster = current.monsters.find(item => item.tileId === targetTileId);
    if (destinationMonster) triggerPendingEncounter(destinationMonster.id);
    save(true);
  }

  function skipPendingEncounter(cardId) {
    const current = mapState();
    const hired = activeMercenary(cardId);
    const definition = MERCENARY_RULES.CATALOG[cardId];
    const marker = current.monsters.find(item => item.id === current.pendingEncounter);
    if (!hired || hired.face !== "B" || !definition || !marker) return toast("该盗贼不能结算当前遭遇");
    const outcome = MERCENARY_RULES.encounterSkip(cardId, current.current, current.travelRoute);
    if (!outcome) return toast("没有最近旅行路线的上一板块，不能使用该效果");

    const monsterName = monsterLabel(DATA.monsters.find(item => item.id === marker.monsterId)?.name || "怪物");
    const encounterTileId = current.current;
    snapshot(`盗贼 ${definition.level} B 忽略遭遇`);
    clearTimeout(encounterNavigationTimer);
    pendingEncounterAutoStart = false;
    current.pendingEncounter = null;

    const handoff = readEncounterHandoff();
    if (handoff?.source === "map" && handoff.mapEncounter?.monsterTokenId === marker.id) {
      localStorage.removeItem(ENCOUNTER_HANDOFF_KEY);
    }
    if (current.tileResolution?.stage === "complete-after-encounter") {
      finalizeTileResolution(current.tileResolution);
    }

    if (outcome.action === "skip-and-backtrack") {
      setCurrentTile(current, outcome.targetTileId);
      current.selected = outcome.targetTileId;
      current.travelRoute = [encounterTileId, outcome.targetTileId];
      addLog(`盗贼 ${definition.level} B：忽略 ${monsterName} 遭遇，怪物保留在 ${tileLabel(tile(encounterTileId))}，队伍无额外时间或威胁退回 ${tileLabel(tile(outcome.targetTileId))}`);
    } else {
      current.encounterSuppressions.push({ markerId: marker.id, tileId: encounterTileId });
      addLog(`盗贼 ${definition.level} B：在 ${tileLabel(tile(encounterTileId))} 忽略 ${monsterName} 遭遇；队伍离开前不再重复触发该怪物`);
    }
    MERCENARY_RULES.advance(state.mercenaries, cardId);
    save(true);
  }

  function consumeCompletedEncounter() {
    const handoff = readEncounterHandoff();
    if (!handoff?.completedEncounter || handoff.source !== "map" || !handoff.mapEncounter) return false;
    if (handoff.campaignId && handoff.campaignId !== campaignId()) return false;
    const kingdom = handoff.mapEncounter.interruptedKingdom;
    if (!state.maps[kingdom]) return false;
    const current = state.maps[kingdom];
    const marker = current.monsters.find(item => item.id === handoff.mapEncounter.monsterTokenId);
    const monsterName = monsterLabel(DATA.monsters.find(item => item.id === marker?.monsterId)?.name || handoff.monster || "怪物");
    snapshotMap(current, `完成 ${monsterName} 遭遇`);
    current.monsters = current.monsters.filter(item => item.id !== handoff.mapEncounter.monsterTokenId);
    current.pendingEncounter = null;
    rotateDistrictWheel(current, 1, 1, false);
    addLog(`完成 ${monsterName} 遭遇：移除怪物标记，地区轮盘顺时针移动 1 格，并保留当前地图进度`);
    if (current.tileResolution?.stage === "complete-after-encounter") {
      finalizeTileResolution(current.tileResolution);
    }
    localStorage.removeItem(ENCOUNTER_HANDOFF_KEY);
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    return true;
  }

  function normalizedMonsterName(value) {
    return String(value || "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, "");
  }

  function upstreamKingdom(value) {
    const normalized = String(value || "").trim().toLowerCase();
    if (["sk", "sunken", "sunken kingdom"].includes(normalized)) return "SK";
    if (["pos", "stone", "principality of stone"].includes(normalized)) return "POS";
    return "";
  }

  function campaignKingdom() {
    return upstreamKingdom(window.KF_MAP_UPSTREAM?.kingdom)
      || upstreamKingdom(window.KF_CAMPAIGN_KINGDOM);
  }

  function syncCampaignKingdom() {
    const kingdom = campaignKingdom();
    if (!kingdom || !state.maps[kingdom] || state.kingdom === kingdom) return false;
    state.kingdom = kingdom;
    return true;
  }

  function upstreamMonsterPool() {
    const upstream = window.KF_MAP_UPSTREAM;
    if (!upstream || typeof upstream !== "object") return null;
    const pool = upstream.monsterPool && typeof upstream.monsterPool === "object"
      ? upstream.monsterPool
      : upstream;
    const districts = Array.isArray(pool.districts) ? pool.districts : [];
    const kingdom = upstreamKingdom(pool.kingdom || upstream.kingdom);
    return kingdom && districts.length ? { kingdom, districts } : null;
  }

  function ensureDistrictWheel(current, code) {
    const districtIds = rules(code).districts.map(district => district.id);
    current.districtWheel ||= {};
    current.districtWheelLevels ||= {};
    current.districtWheelLocations ||= {};
    districtIds.forEach(id => {
      if (typeof current.districtWheel[id] !== "string") current.districtWheel[id] = "";
      if (!(id in current.districtWheelLevels)) current.districtWheelLevels[id] = null;
      if (typeof current.districtWheelLocations[id] !== "string") current.districtWheelLocations[id] = "";
    });
  }

  function syncDistrictWheelFromUpstream({ force = false, notify = false } = {}) {
    const pool = upstreamMonsterPool();
    if (!pool || !state.maps[pool.kingdom]) {
      if (notify) toast("上层还没有可用的遭遇战怪物池");
      return false;
    }
    const current = state.maps[pool.kingdom];
    ensureDistrictWheel(current, pool.kingdom);
    current.districtWheelLocations ||= {};
    const ordered = [...pool.districts].sort((left, right) =>
      (Number(left?.district) || Number(left?.index) || 0) - (Number(right?.district) || Number(right?.index) || 0)
    );
    const signature = JSON.stringify([
      pool.kingdom,
      ordered.map(item => [Number(item?.district) || Number(item?.index) || 0, String(item?.name || ""), Number(item?.level) || 0, String(item?.conflictLocation || "")])
    ]);
    if (!force && current.districtWheelSource?.signature === signature) {
      return false;
    }

    const districtIds = rules(pool.kingdom).districts.map(district => district.id);
    const unresolved = [];
    let matched = 0;
    districtIds.forEach((districtId, index) => {
      const assignment = ordered[index];
      const suppliedId = String(assignment?.monsterId || assignment?.id || "");
      const monster = DATA.monsters.find(item => item.id === suppliedId)
        || DATA.monsters.find(item => normalizedMonsterName(item.name) === normalizedMonsterName(assignment?.name));
      current.districtWheel[districtId] = monster?.id || "";
      current.districtWheelLevels[districtId] = monster && Number.isFinite(Number(assignment?.level))
        ? Number(assignment.level)
        : null;
      current.districtWheelLocations[districtId] = monster ? String(assignment?.conflictLocation || "") : "";
      if (monster) matched += 1;
      else if (assignment?.name) unresolved.push(String(assignment.name));
    });
    current.districtWheelSource = {
      signature,
      importedAt: new Date().toISOString(),
      matched,
      total: districtIds.length,
      unresolved,
      manuallyAdjusted: false
    };
    addLog(`从上层遭遇战怪物池填充地区轮盘：${matched}/${current.districtWheelSource.total}`);
    if (notify) {
      toast(unresolved.length
        ? `已填充 ${matched} 个地区；${unresolved.length} 个怪物未匹配`
        : `地区轮盘已从上层填充（${matched} 个地区）`);
    }
    return true;
  }

  function save(shouldRender = false) {
    clearTimeout(saveTimer);
    saveTimer = 0;
    if (shouldRender) localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    else saveTimer = setTimeout(() => {
      saveTimer = 0;
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    }, 80);
    if (shouldRender) {
      render();
      window.KF_MODULE_BRIDGE?.flush?.();
    }
    if (pendingEncounterAutoStart) {
      pendingEncounterAutoStart = false;
      if (mapState().pendingEncounter) schedulePendingEncounter();
    }
  }

  function saveCritical(shouldRender = true) {
    if (shouldRender) return save(true);
    clearTimeout(saveTimer);
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    return window.KF_MODULE_BRIDGE?.flush?.();
  }

  function addLog(text) {
    state.log.unshift({ id: uid(), at: new Date().toISOString(), text });
    state.log = state.log.slice(0, 200);
  }

  function toast(text, duration = 2600) {
    const node = $("#toast");
    node.textContent = text;
    node.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { node.hidden = true; }, duration);
  }

  function snapshot(label) {
    snapshotMap(mapState(), label);
  }

  function snapshotMap(current, label) {
    current.history ||= [];
    current.history.push({
      label,
      map: { ...deepCopy(current), history: [] },
      trackers: deepCopy(state.trackers),
      trackNotes: deepCopy(state.trackNotes),
      mercenaries: deepCopy(state.mercenaries),
      knightClues: Object.fromEntries(state.knights.map(knight => [knight.id, deepCopy(knight.clues)])),
      step: state.step,
      round: state.round
    });
    current.history = current.history.slice(-20);
  }

  function undo() {
    const current = mapState();
    const item = current.history?.pop();
    if (!item) return toast("没有可撤销的地图结算");
    const remaining = current.history;
    state.maps[state.kingdom] = { ...item.map, history: remaining };
    state.trackers = normalizeTrackers(item.trackers);
    state.trackNotes = normalizeTrackNotes(item.trackNotes || state.trackNotes);
    state.mercenaries = MERCENARY_RULES.normalizeState(item.mercenaries || state.mercenaries);
    state.knights.forEach(knight => {
      if (item.knightClues?.[knight.id]) knight.clues = deepCopy(item.knightClues[knight.id]);
    });
    enterStep(item.step);
    state.round = item.round;
    addLog(`撤销：${item.label}`);
    save(true);
  }

  function pathKey(a, b) {
    return [a, b].sort().join("|");
  }

  function pathMarker(a, b) {
    return mapState().pathMarkers.find(item => item.to && pathKey(item.from, item.to) === pathKey(a, b));
  }

  function blocked(a, b) {
    const marker = pathMarker(a, b);
    return marker && marker.type !== "shortcut";
  }

  function linkedIds(id) {
    const linked = new Set(tile(id)?.neighbors || []);
    for (const marker of mapState().pathMarkers) {
      if (marker.type !== "shortcut" || !marker.to) continue;
      if (marker.from === id) linked.add(marker.to);
      if (marker.to === id) linked.add(marker.from);
    }
    return [...linked];
  }

  function tileIsFaceUp(tileId, current = mapState()) {
    return current.placed.includes(tileId)
      && ["revealed", "explored"].includes(current.tileState[tileId]);
  }

  function shortestPath(from, to, { exploredOnly = false, faceUpOnly = false, ignoreBlocking = false } = {}) {
    if (from === to) return [from];
    const current = mapState();
    const allowed = new Set(current.placed.filter(id =>
      (!exploredOnly || current.tileState[id] === "explored")
      && (!faceUpOnly || tileIsFaceUp(id, current))
    ));
    const queue = [[from]];
    const seen = new Set([from]);
    while (queue.length) {
      const route = queue.shift();
      const last = route.at(-1);
      for (const next of linkedIds(last)) {
        if (!allowed.has(next) || seen.has(next) || (!ignoreBlocking && blocked(last, next))) continue;
        const candidate = [...route, next];
        if (next === to) return candidate;
        seen.add(next);
        queue.push(candidate);
      }
    }
    return [];
  }

  function legalUnexplored() {
    const current = mapState();
    return linkedIds(current.current).filter(id =>
      current.placed.includes(id) &&
      current.tileState[id] !== "explored" &&
      !blocked(current.current, id)
    );
  }

  function eligibleFogTargets() {
    const current = mapState();
    const explored = new Set(Object.entries(current.tileState).filter(([, status]) => status === "explored").map(([id]) => id));
    return kingdomData().tiles.filter(item =>
      current.tileState[item.id] !== "explored" &&
      FOG_RULES.hasFogIntensity(item) &&
      item.neighbors.some(neighbor => explored.has(neighbor))
    ).map(item => item.id);
  }

  // Deep fog is the only legal way into a tile that no open path reaches.
  // fogMoveTargetIntensity answers "is this tile fog-reachable at all" (button label),
  // fogMoveIntensity answers "can the fog session start right now" (button action).
  function fogMoveTargetIntensity(id) {
    const item = tile(id);
    if (!item || !FOG_RULES.hasFogIntensity(item)) return 0;
    return eligibleFogTargets().includes(id) ? Number(item.rules.back.fogIntensity) || 0 : 0;
  }

  function fogMoveIntensity(id) {
    const current = mapState();
    const item = tile(id);
    if (!item) return 0;
    const busy = Boolean(current.tileResolution || current.pendingEncounter || current.fog.active
      || state.mercenaries.pendingAction);
    return FOG_RULES.travelIntensity(item, {
      eligible: eligibleFogTargets().includes(id),
      step: state.step,
      busy
    });
  }

  function checkLimits() {
    const current = mapState();
    state.trackers = normalizeTrackers(state.trackers);
    const limits = rules().limits;
    const failures = [];
    if (state.trackers.threat > limits.threat) failures.push("威胁轨溢出");
    if (state.trackers.curse > limits.curse) failures.push("诅咒轨溢出");
    if (state.trackers.time > limits.time) failures.push("时间轨溢出");
    current.failed = failures.join("；");
  }

  function tileSize(item) {
    const aligned = alignedTileLayout(item);
    if (aligned) return { width: aligned.width, height: aligned.height };
    const height = TTS_CARD_HEIGHT * (Number(item.scale) || 1);
    return { width: height * (Number(item.image?.aspect) || .6657), height };
  }

  // Aligned layout (data/map-layout.js), solved from the printed path exits; without it the raw
  // TTS transform is used, so adjacency rules always match what the map shows.
  function alignedTileLayout(item) {
    const aligned = globalThis.KF_MAP_LAYOUT?.tiles?.[item?.id];
    return aligned && Number.isFinite(aligned.x) && Number.isFinite(aligned.y) && aligned.width > 0 && aligned.height > 0
      ? aligned : null;
  }

  function ttsAngle(item) {
    const angle = (Number(item.rotation) || 180) - 180;
    return ((angle + 540) % 360) - 180;
  }

  function kingdomTileBounds(item) {
    if (!item || !Number.isFinite(item.x) || !Number.isFinite(item.y)) return null;
    const aligned = alignedTileLayout(item);
    const centerX = aligned ? aligned.x : item.x;
    const centerY = aligned ? aligned.y : item.y;
    const size = tileSize(item);
    const radians = ttsAngle(item) * Math.PI / 180;
    const halfWidth = Math.abs(Math.cos(radians)) * size.width / 2
      + Math.abs(Math.sin(radians)) * size.height / 2;
    const halfHeight = Math.abs(Math.sin(radians)) * size.width / 2
      + Math.abs(Math.cos(radians)) * size.height / 2;
    return {
      left: centerX - halfWidth,
      right: centerX + halfWidth,
      top: centerY - halfHeight,
      bottom: centerY + halfHeight
    };
  }

  function kingdomTilesAreAdjacent(leftTile, rightTile) {
    const left = kingdomTileBounds(leftTile);
    const right = kingdomTileBounds(rightTile);
    if (!left || !right) return false;
    const horizontalSeparation = Math.max(left.left, right.left) - Math.min(left.right, right.right);
    const verticalSeparation = Math.max(left.top, right.top) - Math.min(left.bottom, right.bottom);
    const horizontalOverlap = -horizontalSeparation;
    const verticalOverlap = -verticalSeparation;
    const edgeTolerance = .2;
    const minimumSharedEdge = .25;
    return (Math.abs(horizontalSeparation) <= edgeTolerance && verticalOverlap >= minimumSharedEdge)
      || (Math.abs(verticalSeparation) <= edgeTolerance && horizontalOverlap >= minimumSharedEdge);
  }

  function adjacentPlacedTileIds(tileId, current = mapState()) {
    const origin = tile(tileId);
    if (!origin) return [];
    return [...new Set(current.placed || [])]
      .filter(id => id !== tileId)
      .filter(id => kingdomTilesAreAdjacent(origin, tile(id)));
  }

  function adjacentFaceUpTileIds(tileId, current = mapState()) {
    return adjacentPlacedTileIds(tileId, current)
      .filter(id => tileIsFaceUp(id, current));
  }

  function partyLocationMarker(tileId) {
    const current = mapState();
    const party = campaignParty();
    const selectedKnight = mainlineKnight();
    const member = selectedKnight
      ? party.find(item => item.id === selectedKnight.sheetId || item.sheetId === selectedKnight.sheetId || item.name === selectedKnight.name)
      : party.find(item => item.type !== "squire") || party[0] || null;
    const knight = selectedKnight || state.knights.find(item =>
      item.sheetId === member?.id
      || item.sheetId === member?.sheetId
      || (!item.sheetId && item.name === member?.name)
    ) || state.knights[0];
    const name = member?.name || knight?.name || "当前队伍";
    const portraitId = member?.type === "squire" ? member.squireId : member?.knightId;
    const saved = current.partyPositions?.[tileId];
    const x = Number.isFinite(saved?.x) ? clamp(saved.x, 0, 100) : 50;
    const y = Number.isFinite(saved?.y) ? clamp(saved.y, 0, 100) : 50;
    return `<span class="party-location-token" role="img" aria-label="当前队伍：${esc(name)}" title="当前队伍：${esc(name)}（可拖动）"
      data-map-token="party" data-token-kind="party" data-token-tile="${esc(tileId)}"
      data-token-x="${x}" data-token-y="${y}" style="left:${x}%;top:${y}%">
      ${portraitId
        ? `<img src="/assets/heroes/${esc(portraitId)}-avatar.jpg?v=story-1" alt="" draggable="false">`
        : `<span class="party-location-fallback" aria-hidden="true">${esc(name.slice(0, 1) || "?")}</span>`}
    </span>`;
  }

  function mapSvg() {
    return window.KFMapView.renderMapStage({
      state,
      data: DATA,
      legalTileIds: legalUnexplored(),
      party: campaignParty(),
      mainlineKnight: mainlineKnight(),
      interactive: true
    });
  }

  function keepPartyMarkerVisible(board, preferredPoint = null) {
    const marker = board?.querySelector(".party-location-token");
    if (!board || !marker) return;

    let markerRect = marker.getBoundingClientRect();
    const boardRect = board.getBoundingClientRect();
    const markerCenter = {
      x: (markerRect.left + markerRect.right) / 2,
      y: (markerRect.top + markerRect.bottom) / 2
    };
    const target = preferredPoint || {
      x: (boardRect.left + boardRect.right) / 2,
      y: (boardRect.top + boardRect.bottom) / 2
    };
    board.scrollLeft += markerCenter.x - target.x;
    board.scrollTop += markerCenter.y - target.y;

    markerRect = marker.getBoundingClientRect();
    const safeLeft = boardRect.left + MAP_FOCUS_PADDING;
    const safeRight = boardRect.right - MAP_FOCUS_PADDING;
    const safeTop = boardRect.top + MAP_FOCUS_PADDING;
    const safeBottom = boardRect.bottom - MAP_FOCUS_PADDING;
    if (markerRect.left < safeLeft) board.scrollLeft += markerRect.left - safeLeft;
    else if (markerRect.right > safeRight) board.scrollLeft += markerRect.right - safeRight;
    if (markerRect.top < safeTop) board.scrollTop += markerRect.top - safeTop;
    else if (markerRect.bottom > safeBottom) board.scrollTop += markerRect.bottom - safeBottom;
  }

  function updateZoomControls() {
    const percent = Math.round(mapState().zoom * 100);
    $$(".zoom-badge").forEach(badge => badge.replaceChildren(`${percent}%`));
    $$('[data-zoom-slider]').forEach(slider => { slider.value = String(percent); });
  }

  // The party token has to stay readable without swallowing a small tile: size it from
  // the map scale (one size for every tile) and let it shrink when the map is small.
  function applyPartyTokenSize(stage = $(".map-stage"), geometry = lastMapGeometry) {
    if (!stage || !geometry || !(geometry.worldWidth > 0)) return;
    const stageRect = stage.getBoundingClientRect();
    if (!(stageRect.width > 0)) return;
    const base = parseFloat(getComputedStyle(stage).getPropertyValue("--map-token-size")) || 56;
    const maxSize = base * PARTY_TOKEN_MAX_RATIO;
    const scale = stageRect.width / geometry.worldWidth;
    const size = clamp(scale * PARTY_TOKEN_UNITS, PARTY_TOKEN_MIN_PX, maxSize);
    stage.style.setProperty("--party-token-size", `${size.toFixed(1)}px`);
  }

  function mapViewMotionAllowed() {
    return typeof window.matchMedia !== "function"
      || window.matchMedia("(prefers-reduced-motion: no-preference)").matches;
  }

  function setMapViewZoom(board, canvas, zoom) {
    if (canvas) canvas.style.width = `${zoom * 100}%`;
    board?.style.setProperty("--map-fog-zoom", zoom);
    // The token is sized from the rendered scale, so it has to follow the zoom too.
    applyPartyTokenSize(canvas?.querySelector(".map-stage"));
  }

  function stopMapViewTween() {
    if (!mapViewFrame) return;
    cancelAnimationFrame(mapViewFrame);
    mapViewFrame = 0;
  }

  // Glide the board camera from where it is now to `zoom`/`scrollLeft`/`scrollTop` instead of
  // teleporting there. The stored camera follows the live frame so a rerender that lands in the
  // middle of a tween (marker drops, panel toggles) resumes from the frame on screen.
  function tweenMapView({ zoom, scrollLeft, scrollTop }) {
    const current = mapState();
    const board = $(".map-board");
    const canvas = board?.querySelector(".map-canvas");
    if (!board || !canvas) return;
    stopMapViewTween();
    const start = { zoom: current.zoom, left: board.scrollLeft, top: board.scrollTop };
    const end = {
      zoom: clamp(Number(zoom) || start.zoom, MAP_ZOOM_MIN, MAP_ZOOM_MAX),
      left: Number(scrollLeft) || 0,
      top: Number(scrollTop) || 0
    };
    const settle = () => {
      setMapViewZoom(board, canvas, end.zoom);
      board.scrollLeft = end.left;
      board.scrollTop = end.top;
      current.zoom = end.zoom;
      current.scrollLeft = board.scrollLeft;
      current.scrollTop = board.scrollTop;
      updateZoomControls();
      // Auto-focus is recomputed from this screen's dimensions on each render.
    };
    const distance = Math.hypot(end.left - start.left, end.top - start.top);
    const zoomMoves = Math.abs(end.zoom - start.zoom) >= .002;
    if (!mapViewMotionAllowed() || (distance < 1 && !zoomMoves)) {
      settle();
      return;
    }
    // Longer pans take a little longer, but never so long that the host outruns the map.
    const duration = clamp(240 + distance * .22, MAP_VIEW_TWEEN_MS, 520);
    const began = performance.now();
    const tick = now => {
      const progress = Math.min(1, (now - began) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const zoomNow = start.zoom + (end.zoom - start.zoom) * eased;
      // Most moves only pan; skip the style write (and the layout it costs) when the zoom holds.
      if (zoomMoves) setMapViewZoom(board, canvas, zoomNow);
      board.scrollLeft = start.left + (end.left - start.left) * eased;
      board.scrollTop = start.top + (end.top - start.top) * eased;
      current.zoom = zoomNow;
      current.scrollLeft = board.scrollLeft;
      current.scrollTop = board.scrollTop;
      if (progress < 1) {
        mapViewFrame = requestAnimationFrame(tick);
        return;
      }
      mapViewFrame = 0;
      settle();
    };
    mapViewFrame = requestAnimationFrame(tick);
  }

  // Every render rebuilds the stage, and a newly placed tile changes the stage's world extents,
  // so the same scroll offset would land on different map content and the view would jump.
  // Remember the world point under the middle of the board before the rebuild...
  function captureMapView() {
    const board = $(".map-board");
    const stage = board?.querySelector(".map-stage");
    const geometry = lastMapGeometry;
    if (!board || !stage || !geometry || !board.clientWidth || !board.clientHeight) return null;
    const stageRect = stage.getBoundingClientRect();
    if (!(stageRect.width > 0 && stageRect.height > 0)) return null;
    const boardRect = board.getBoundingClientRect();
    return {
      x: geometry.minX + (boardRect.left + board.clientLeft + board.clientWidth / 2 - stageRect.left)
        / stageRect.width * geometry.worldWidth,
      y: geometry.minY + (boardRect.top + board.clientTop + board.clientHeight / 2 - stageRect.top)
        / stageRect.height * geometry.worldHeight
    };
  }

  // ...and put that same world point back under the middle afterwards, so only the camera tween
  // moves the view and the rebuild itself stays invisible.
  function restoreMapViewAnchor(previous, board) {
    const stage = board?.querySelector(".map-stage");
    const geometry = lastMapGeometry;
    if (!previous || !board || !stage || !geometry) return;
    const stageRect = stage.getBoundingClientRect();
    if (!(stageRect.width > 0 && stageRect.height > 0)) return;
    const boardRect = board.getBoundingClientRect();
    const centerX = boardRect.left + board.clientLeft + board.clientWidth / 2;
    const centerY = boardRect.top + board.clientTop + board.clientHeight / 2;
    board.scrollLeft += stageRect.left + (previous.x - geometry.minX) / geometry.worldWidth * stageRect.width - centerX;
    board.scrollTop += stageRect.top + (previous.y - geometry.minY) / geometry.worldHeight * stageRect.height - centerY;
  }

  function setMapZoom(nextZoom) {
    const current = mapState();
    const board = $(".map-board");
    const canvas = board?.querySelector(".map-canvas");
    const marker = board?.querySelector(".party-location-token");
    let visiblePartyPoint = null;
    if (board && marker) {
      const boardRect = board.getBoundingClientRect();
      const markerRect = marker.getBoundingClientRect();
      const visible = markerRect.right > boardRect.left
        && markerRect.left < boardRect.right
        && markerRect.bottom > boardRect.top
        && markerRect.top < boardRect.bottom;
      if (visible) {
        visiblePartyPoint = {
          x: (markerRect.left + markerRect.right) / 2,
          y: (markerRect.top + markerRect.bottom) / 2
        };
      }
    }

    current.autoFocus = false;
    current.zoom = clamp(Number(nextZoom) || MAP_ZOOM_MIN, MAP_ZOOM_MIN, MAP_ZOOM_MAX);
    setMapViewZoom(board, canvas, current.zoom);
    keepPartyMarkerVisible(board, visiblePartyPoint);
    current.scrollLeft = board?.scrollLeft || 0;
    current.scrollTop = board?.scrollTop || 0;
    updateZoomControls();
    save();
  }

  function focusMapOnCurrent() {
    const current = mapState();
    const board = $(".map-board");
    const canvas = board?.querySelector(".map-canvas");
    const stage = canvas?.querySelector(".map-stage");
    if (!stage || !current.autoFocus || current.showAll || !board.clientWidth || !board.clientHeight) return;

    const geometry = window.KFMapView.stageGeometry(state, DATA);
    const currentTile = geometry?.boxes.get(current.current);
    if (!currentTile || !geometry.shown.some(item => item.id === current.current)) return;
    const nearbyRadius = Math.max(currentTile.halfWidth, currentTile.halfHeight) * 5.5;
    const nearby = geometry.shown.map(item => geometry.boxes.get(item.id)).filter(box =>
      Math.hypot(box.x - currentTile.x, box.y - currentTile.y) <= nearbyRadius
    );
    const focusWidth = Math.max(...nearby.map(box => box.x + box.halfWidth))
      - Math.min(...nearby.map(box => box.x - box.halfWidth));
    const focusHeight = Math.max(...nearby.map(box => box.y + box.halfHeight))
      - Math.min(...nearby.map(box => box.y - box.halfHeight));

    // Fit against the viewport before scrollbars, using tile sizes in map units.
    // Both inputs stay fixed when a previous zoom changes the stage size.
    const viewportWidth = board.offsetWidth - 2 * board.clientLeft;
    const viewportHeight = board.offsetHeight - 2 * board.clientTop;
    const availableWidth = Math.max(1, viewportWidth - MAP_FOCUS_PADDING * 2);
    const availableHeight = Math.max(1, viewportHeight - MAP_FOCUS_PADDING * 2);
    const scale = Math.min(availableWidth / focusWidth, availableHeight / focusHeight);
    const start = { zoom: current.zoom, left: board.scrollLeft, top: board.scrollTop };
    const targetZoom = clamp(geometry.worldWidth * scale / viewportWidth, MAP_ZOOM_MIN, MAP_ZOOM_MAX);

    // Measure where the focused tiles land at the target zoom, then rewind to the view that is
    // on screen: the tween needs both its destination and the place it starts from. Nothing is
    // painted between the measurement and the rewind, so this stays invisible.
    setMapViewZoom(board, canvas, targetZoom);
    const nearbyIds = new Set(nearby.map(box => box.item.id));
    const focusedRects = [...stage.querySelectorAll("[data-tile]")]
      .filter(node => nearbyIds.has(node.dataset.tile))
      .map(node => node.getBoundingClientRect());
    if (focusedRects.length) {
      const focusedBounds = {
        left: Math.min(...focusedRects.map(rect => rect.left)),
        right: Math.max(...focusedRects.map(rect => rect.right)),
        top: Math.min(...focusedRects.map(rect => rect.top)),
        bottom: Math.max(...focusedRects.map(rect => rect.bottom))
      };
      const boardRect = board.getBoundingClientRect();
      board.scrollLeft += (focusedBounds.left + focusedBounds.right) / 2
        - (boardRect.left + board.clientLeft + board.clientWidth / 2);
      board.scrollTop += (focusedBounds.top + focusedBounds.bottom) / 2
        - (boardRect.top + board.clientTop + board.clientHeight / 2);
    }
    const target = { zoom: targetZoom, scrollLeft: board.scrollLeft, scrollTop: board.scrollTop };
    setMapViewZoom(board, canvas, start.zoom);
    board.scrollLeft = start.left;
    board.scrollTop = start.top;
    if (!focusedRects.length) return;
    tweenMapView(target);
  }

  function scheduleMapFocus() {
    cancelAnimationFrame(mapFocusFrame);
    if (keepMapViewOnce) {
      keepMapViewOnce = false;
      return;
    }
    if (!mapState().autoFocus || mapState().showAll) return;
    mapFocusFrame = requestAnimationFrame(() => {
      mapFocusFrame = 0;
      focusMapOnCurrent();
    });
  }

  function cardStyle(image, side = "face") {
    if (!image) return "";
    const crop = image[`${side}Crop`];
    const usesAtlas = Boolean(crop) || side !== "back" || image.uniqueBack === true;
    const metadata = crop || image;
    const cols = usesAtlas ? Math.max(1, Number(metadata.width) || 1) : 1;
    const rows = usesAtlas ? Math.max(1, Number(metadata.height) || 1) : 1;
    const index = usesAtlas ? Math.max(0, Number(metadata.index) || 0) : 0;
    const x = metadata.x ?? (cols > 1 ? (index % cols) / (cols - 1) * 100 : 0);
    const y = metadata.y ?? (rows > 1 ? Math.floor(index / cols) / (rows - 1) * 100 : 0);
    return `--image:url("${image[side] || image.face}");--cols:${cols};--rows:${rows};--x:${x}%;--y:${y}%;--aspect:${metadata.aspect || image.aspect || .702}`;
  }

  function cardView(image, side = "face", extra = "") {
    return image ? `<div class="rule-card ${extra}" style='${cardStyle(image, side)}'></div>` : '<div class="muted">无卡面</div>';
  }

  function moveHunt(steps = 1) {
    const current = mapState();
    const playerAdjacentTiles = adjacentFaceUpTileIds(current.current, current);
    for (const monster of current.monsters) {
      for (let index = 0; index < steps; index += 1) {
        if (monster.tileId === current.current) break;
        const route = shortestPath(monster.tileId, current.current, { faceUpOnly: true, ignoreBlocking: true });
        if (route.length > 1) {
          monster.tileId = route[1];
          continue;
        }
        if (playerAdjacentTiles.includes(monster.tileId)) break;
        const fallbackTileId = shuffle([...playerAdjacentTiles])[0];
        if (fallbackTileId) {
          monster.tileId = fallbackTileId;
          addLog(`怪物无法沿正面朝上的王国板块接近队伍，随机移动到${tileLabel(tile(fallbackTileId))}`);
        } else {
          addLog("怪物无法沿正面朝上的王国板块移动，且队伍周围没有可用的正面板块");
        }
        break;
      }
      if (monster.tileId === current.current) triggerPendingEncounter(monster.id);
    }
  }

  function spawnThreatSeven(targetTileId, districtOverride = "") {
    const current = mapState();
    if (current.threatSevenSpawned) return true;
    ensureDistrictWheel(current, state.kingdom);
    const district = rules().districts.some(item => item.id === districtOverride)
      ? districtOverride
      : currentMapDistrict();
    const monsterId = district ? current.districtWheel[district] : "";
    const adjacentTiles = adjacentFaceUpTileIds(current.current, current);
    const target = adjacentTiles.includes(targetTileId) ? targetTileId : adjacentTiles[0];
    const districtName = rules().districts.find(item => item.id === district)?.name || "未识别地区";
    const monsterName = monsterLabel(DATA.monsters.find(item => item.id === monsterId)?.name || "未指定怪物");

    if (!district || !monsterId || !target) {
      current.threatSevenPending = true;
      const reason = !district
        ? "当前板块地区未确定"
        : !monsterId
          ? `${districtName}在地区轮盘上没有怪物`
          : "当前板块没有正面朝上的相邻王国板块";
      addLog(`威胁首次达到 7+，但未生成怪物：${reason}`);
      toast(reason);
      return false;
    }

    const existingCount = current.monsters.filter(item => item.monsterId === monsterId).length;
    if (existingCount) current.monsters = current.monsters.filter(item => item.monsterId !== monsterId);
    current.monsters.push({ id: uid(), monsterId, tileId: target, source: "threat-seven" });
    current.threatSevenSpawned = true;
    current.threatSevenPending = false;
    addLog(`威胁首次达到 7+：当前板块属于${districtName}，按地区轮盘将${monsterName}${existingCount ? "从原位置移除并重新" : ""}生成到${tileLabel(tile(target))}`);
    return true;
  }

  function changeThreat(amount, deferHunt = false) {
    const current = mapState();
    const before = trackerValue(state.trackers.threat);
    const after = trackerValue(before + Number(amount || 0));
    state.trackers.threat = after;
    let huntSteps = 0;
    for (const [cell, steps] of Object.entries(THREAT_HUNT)) {
      if (before < Number(cell) && after >= Number(cell)) huntSteps += Number(steps) || 1;
    }
    if (before < 7 && after >= 7 && !current.threatSevenSpawned) current.threatSevenPending = true;
    if (deferHunt && current.tileResolution) current.tileResolution.huntSteps = (current.tileResolution.huntSteps || 0) + huntSteps;
    else if (huntSteps) moveHunt(huntSteps);
    checkLimits();
  }

  function monsterStepRequired(current = mapState()) {
    const threatSpawnDue = !current.threatSevenSpawned
      && (current.threatSevenPending || state.trackers.threat >= 7);
    return current.monsters.some(monster => Boolean(monster?.tileId)) || threatSpawnDue;
  }

  function tileTravelBlockReason(id) {
    const current = mapState();
    if (!tile(id)) return "目标板块不存在";
    if (current.tileResolution) return "请先完成或撤销当前王国板块结算";
    if (current.pendingEncounter) return "请先完成当前遭遇";
    if (current.fog.active) return "请先完成当前弥雾流程";
    if (state.mercenaries.pendingAction) return "请先完成盗贼探索牌选择";
    if (state.step !== 0) return "请先完成当前轮次，再开始新的旅行";
    if (!legalUnexplored().includes(id)) return "请选择路径相连且未被阻挡的未探索板块";
    return "";
  }

  // Single entry point for "travel through deep fog": the travel panel and the selected-tile
  // panel both go through here, so a fog move always starts the same session.
  function beginFog(target, intensity) {
    const current = mapState();
    const item = tile(target);
    if (!item) return toast("目标板块不存在");
    if (current.fog.active) return toast("请先完成当前弥雾流程");
    const value = Number(intensity);
    if (!Number.isFinite(value) || value < 1) return toast("弥雾浓度至少为 1");
    snapshot(`进入弥雾，目标 ${tileLabel(item)}`);
    current.placed = [...new Set([...current.placed, target])];
    current.tileState[target] ||= "hidden";
    current.fog.deck = shuffle(current.fog.deck);
    if (!current.fog.deck.length) {
      current.failed = "进入弥雾时牌组为空";
      save(true);
      return false;
    }
    current.fog = {
      ...current.fog,
      active: true,
      origin: current.current,
      target,
      intensity: value,
      route: [],
      used: [],
      total: 0,
      current: current.fog.deck.shift(),
      hazardPending: false,
      started: false,
      correctedEver: false,
      baneHalf: false,
      baneFull: 0,
      heading: 0,
      peek: { source: "top", cards: [], destinations: [] }
    };
    changeThreat(1);
    addLog(`进入弥雾：威胁 +1，目标 ${tileLabel(item)}，浓度 ${value}`);
    save(true);
    const sidebar = $(".sidebar-scroll");
    if (sidebar) sidebar.scrollTop = 0;
    return true;
  }

  function fogMoveToSelected() {
    const current = mapState();
    const id = current.selected;
    const printed = fogMoveTargetIntensity(id);
    if (!printed) return toast("该板块不是有效的弥雾目标");
    const item = tile(id);
    // The concentration is printed on the tile back but may be labeled wrongly, so it stays editable here.
    let requested;
    try {
      requested = prompt(`弥雾移动至此：${tileLabel(item)}\n\n该板块无法沿通路抵达，只能穿越弥雾进入。\n进入弥雾将威胁 +1；出现时才结算该板块，撤回则返回${tileLabel(tile(current.current))}。\n\n确认或修改目标板块背面的弥雾浓度：`, String(printed));
    } catch {
      requested = String(printed);
    }
    if (requested === null) return;
    const intensity = Number(requested);
    if (!Number.isFinite(intensity) || intensity < 1) return toast("弥雾浓度至少为 1");
    beginFog(id, intensity);
  }

  function beginTile(id, force = false) {
    const current = mapState();
    const blockReason = tileTravelBlockReason(id);
    if (blockReason && !force) return toast(blockReason);
    const item = tile(id);
    if (!item) return toast("目标板块不存在");
    if (force && !confirm(`强制板块结算：${tileLabel(item)}\n\n当前限制：${blockReason || "无"}。\n将强制移动队伍至此，并重新开始该板块的背面与正面结算，包括已探索板块。当前未完成的板块、遭遇、弥雾及探索选择流程将中断；已生效的时间、威胁和奖励不会自动回退。\n\n确认继续？可通过“撤销一步”恢复。`)) return;
    const back = item?.rules?.back || {};
    snapshot(`${force ? "强制板块结算" : "前往"} ${tileLabel(item)}`);
    const origin = current.current;
    if (force) {
      current.pendingEncounter = null;
      current.pointOfInterestReminder = null;
      const fog = current.fog;
      if (fog.active) {
        const held = [...(fog.used || []).map(entry => entry.cardId), fog.current, fog.pendingDraw?.cardId].filter(Boolean);
        fog.deck = shuffle([...new Set([...fog.deck, ...held])].filter(cardId => !fog.discard.includes(cardId)));
        Object.assign(fog, { active: false, target: "", current: null, pendingDraw: null, route: [], used: [], hazardPending: false });
        clearFogPeek(fog);
      }
      state.mercenaries.pendingAction = null;
      const exp = current.exploration;
      if (exp.current && !exp.deck.includes(exp.current) && !exp.discard.includes(exp.current)) exp.deck.unshift(exp.current);
      exp.current = null;
      exp.forcedCurrent = false;
      exp.littleSerChoice = null;
      exp.resolvedRound = null;
      exp.pendingClueDirections = [];
      setCurrentTile(current, id);
    }
    current.placed = [...new Set([...current.placed, id])];
    current.tileState[id] ||= "hidden";
    current.selected = id;
    current.travelRoute = [origin, id];
    current.tileResolution = {
      tileId: id,
      stage: "back",
      backTime: typeof back.time === "number" ? back.time : 0,
      backThreat: typeof back.threat === "number" ? back.threat : 0,
      backClues: typeof back.clues === "number" ? back.clues : 0,
      backFogIntensity: typeof back.fogIntensity === "number" ? back.fogIntensity : 0,
      backIconTags: [...(back.iconTags || [])],
      backNotes: back.pathNotes || "",
      frontTime: 0,
      frontThreat: 0,
      frontClues: 0,
      district: item?.rules?.region || "",
      poi: "",
      code: "",
      notes: ""
    };
    enterStep(1);
    addLog(`${force ? "强制移动队伍并开始板块结算" : "开始结算"} ${tileLabel(item)}`);
    save(true);
  }

  function advanceTileResolution() {
    const current = mapState();
    const pending = current.tileResolution;
    if (!pending) return;
    if (pendingClueDirections().length) resolvePendingClueDirections();
    if (pending.stage === "back") {
      const clueResult = collectTileClues(pending.backClues, `${tileLabel(tile(pending.tileId))} 背面`);
      if (clueResult.blocked) return toast(clueResult.message);
      state.trackers.time += Number(pending.backTime) || 0;
      changeThreat(pending.backThreat, true);
      pending.stage = clueResult.pending ? "back-clues" : "resolve";
    } else if (pending.stage === "back-clues") {
      if (pendingClueDirections().length) return toast("请先按轻型伤亡牌确认全部额外线索方向");
      pending.stage = "resolve";
    } else if (["resolve", "flip", "spawn", "hunt", "front"].includes(pending.stage)) {
      const startingStage = pending.stage;

      if (["resolve", "flip"].includes(startingStage)) {
        revealMapTile(current, pending.tileId);
        placePrintedDoors(current, pending.tileId);
        setCurrentTile(current, pending.tileId);
      }
      if (startingStage === "spawn") placeConnectedTiles(current, pending.tileId);

      const splitAfterBc = ["resolve", "flip", "spawn"].includes(startingStage) && monsterStepRequired(current);
      if (splitAfterBc) {
        pending.monsterStepSplit = true;
        pending.stage = "hunt";
        addLog(`完成板块步骤 b-c：${tileLabel(tile(pending.tileId))}；等待结算 d-e`);
      } else {
        if (["resolve", "flip", "spawn", "hunt"].includes(startingStage)) {
          if (pending.huntSteps) moveHunt(pending.huntSteps);
          if ((current.threatSevenPending || state.trackers.threat >= 7) && !current.threatSevenSpawned) {
            spawnThreatSeven(pending.spawnTileId, pending.district);
          }
        }

        if (current.pendingEncounter) pending.stage = "complete-after-encounter";
        else finalizeTileResolution(pending);
      }
    } else if (pending.stage === "front-clues") {
      if (pendingClueDirections().length) return toast("请先按轻型伤亡牌确认全部额外线索方向");
      finalizeTileResolution(pending);
    }
    save(true);
  }

  function finalizeTileResolution(pending) {
    const current = mapState();
    // Rulebook p.33: resolve PoI with the top card before the exploration draw.
    // Keep this snapshot for the story-step reminder, even if the deck changes later.
    current.pointOfInterestReminder = POI_RULES.capture(pending.tileId, state.round, card(current.exploration.deck[0]));
    current.tileMeta ||= {};
    current.tileMeta[pending.tileId] = {
      backTime: Number(pending.backTime) || 0,
      backThreat: Number(pending.backThreat) || 0,
      backClues: Number(pending.backClues) || 0,
      backFogIntensity: Number(pending.backFogIntensity) || 0,
      frontTime: Number(pending.frontTime) || 0,
      frontThreat: Number(pending.frontThreat) || 0,
      frontClues: Number(pending.frontClues) || 0,
      district: pending.district,
      poi: pending.poi,
      code: pending.code,
      notes: pending.notes
    };
    current.tileState[pending.tileId] = "explored";
    addLog(`完成板块结算：${tileLabel(tile(pending.tileId))}`);
    current.tileResolution = null;
    enterStep(2);
    checkLimits();
  }

  // Keep the route in the save so a refresh can continue an interrupted playback.
  function advanceBacktrack() {
    const current = mapState();
    const pending = current.backtrackPlayback;
    if (!pending) return;
    if (pending.index >= pending.route.length - 1) {
      const route = pending.route;
      current.backtrackPlayback = null;
      enterStep(2);
      addLog(`走回头路：${route.map(id => tileLabel(tile(id))).join(" → ")}；时间 +1，额外威胁 +${Math.max(0, route.length - 2)}`);
    } else {
      pending.index += 1;
      setCurrentTile(current, pending.route[pending.index]);
      current.travelRoute = pending.route.slice(0, pending.index + 1);
      if (pending.index === 1) {
        state.trackers.time += 1;
        checkLimits();
      } else changeThreat(1);
    }
    save(true);
  }

  function scheduleBacktrack() {
    if (backtrackTimer || !mapState().backtrackPlayback) return;
    const current = mapState();
    backtrackTimer = setTimeout(() => {
      backtrackTimer = 0;
      if (mapState() === current && current.backtrackPlayback) advanceBacktrack();
      else scheduleBacktrack();
    }, 800);
  }

  function resolveBacktrack(target) {
    const current = mapState();
    if (state.step !== 0 || current.fog.active || current.backtrackPlayback) return toast("请先完成当前步骤，再结算走回头路");
    const route = shortestPath(current.current, target, { exploredOnly: true });
    if (route.length < 2) return toast("所选目标没有合法的已探索路线");
    snapshot(`走回头路至 ${tileLabel(tile(target))}`);
    current.backtrackPlayback = { route, index: 0 };
    advanceBacktrack();
  }

  function explorationTopBack() {
    const top = card(mapState().exploration.deck[0]);
    return top ? cardView(top.image, "back") : '<div class="alert danger">探索牌组为空：远征失败</div>';
  }

  function travelDirectionKey() {
    const route = mapState().travelRoute;
    if (route.length < 2) return "";
    const from = tile(route.at(-2));
    const to = tile(route.at(-1));
    if (!from || !to) return "";
    const pathDirection = from.rules?.paths?.find(path => path.target === to.id)?.direction;
    const exactDirection = { N: "north", E: "east", S: "south", W: "west" }[pathDirection];
    if (exactDirection) return exactDirection;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "east" : "west";
    return dy >= 0 ? "south" : "north";
  }

  function directionName(direction) {
    return DIRECTIONS.find(([id]) => id === direction)?.[1] || "未记录";
  }

  function randomExtraClueDirection(randomValue = Math.random()) {
    const totalWeight = EXTRA_CLUE_DIRECTION_WEIGHTS.reduce((sum, [, weight]) => sum + weight, 0);
    const normalized = Number.isFinite(Number(randomValue))
      ? Math.min(1 - Number.EPSILON, Math.max(0, Number(randomValue)))
      : 0;
    let ticket = normalized * totalWeight;
    for (const [direction, weight] of EXTRA_CLUE_DIRECTION_WEIGHTS) {
      if (ticket < weight) return direction;
      ticket -= weight;
    }
    return EXTRA_CLUE_DIRECTION_WEIGHTS.at(-1)[0];
  }

  function clueName(clueType) {
    return CLUES.find(([id]) => id === clueType)?.[1] || "未知线索";
  }

  function travelDirection() {
    return directionName(travelDirectionKey());
  }

  function pendingClueDirections() {
    const exp = mapState().exploration;
    exp.pendingClueDirections ||= [];
    return exp.pendingClueDirections;
  }

  function knightMatchesClue(knight, clueType) {
    if (state.mainKnightId && knight.id === state.mainKnightId) return false;
    if (state.taskMode && knight.task) return knight.task === clueType;
    return knight.primary === clueType || knight.secondary === clueType;
  }

  function awardClueType(clueType, { direction, source, cardId, ordinal = 1 }) {
    const recipients = state.knights.filter(knight => knightMatchesClue(knight, clueType));
    recipients.forEach(knight => {
      knight.clues[clueType] = Math.max(0, Number(knight.clues[clueType]) || 0) + 1;
    });
    const result = {
      id: uid(),
      clueType,
      direction,
      source,
      cardId,
      ordinal,
      recipients: recipients.map(knight => knight.name),
      at: new Date().toISOString()
    };
    mapState().exploration.lastClueResolution = result;
    addLog(`${source}第 ${ordinal} 枚线索：${directionName(direction)}向为${clueName(clueType)}；${recipients.length ? `${recipients.map(knight => knight.name).join("、")}各获得 1 枚` : "没有队伍成员的线索需求匹配"}`);
    return result;
  }

  function collectTileClues(amount, source) {
    const count = Math.max(0, Math.trunc(Number(amount) || 0));
    if (!count) return { blocked: false, pending: 0 };
    const direction = travelDirectionKey();
    if (!direction) return { blocked: true, pending: 0, message: "没有最近旅行方向，无法按探索卡背确定线索" };
    const exp = mapState().exploration;
    const topCard = card(exp.deck[0]);
    if (!topCard || topCard.special || topCard.blankBack) {
      return { blocked: true, pending: 0, message: "探索卡组顶部不是普通探索卡；请先按规则结算或洗走特殊探索卡" };
    }
    const clueType = topCard.cluesByDirection?.[direction];
    if (!clueType) return { blocked: true, pending: 0, message: "顶部探索卡缺少该方向的线索标注" };
    if (count > 1 && EXTRA_CLUE_DIRECTION_WEIGHTS.some(([extraDirection]) => !topCard.cluesByDirection?.[extraDirection])) {
      return { blocked: true, pending: 0, message: "顶部探索卡缺少额外线索所需的方向标注" };
    }

    awardClueType(clueType, { direction, source, cardId: topCard.id, ordinal: 1 });
    const extraDirections = [];
    for (let ordinal = 2; ordinal <= count; ordinal += 1) {
      const extraDirection = randomExtraClueDirection();
      extraDirections.push(extraDirection);
      awardClueType(topCard.cluesByDirection[extraDirection], {
        direction: extraDirection,
        source,
        cardId: topCard.id,
        ordinal
      });
    }
    if (extraDirections.length) {
      addLog(`${source}额外 ${extraDirections.length} 枚线索按上／下／左／右 = 1／1／1／1 随机产生方向：${extraDirections.map(directionName).join("、")}`);
    }
    return { blocked: false, pending: 0, directions: [direction, ...extraDirections] };
  }

  function resolvePendingClueDirections() {
    const exp = mapState().exploration;
    const pending = [...pendingClueDirections()];
    if (!pending.length) return 0;
    const resolvedDirections = [];
    for (const item of pending) {
      const clueCard = card(item.cardId);
      const direction = randomExtraClueDirection();
      const clueType = clueCard?.cluesByDirection?.[direction];
      if (clueType) {
        awardClueType(clueType, {
          direction,
          source: item.source,
          cardId: item.cardId,
          ordinal: item.ordinal
        });
        resolvedDirections.push(direction);
      } else {
        addLog(`${item.source}第 ${item.ordinal} 枚线索无法自动结算：探索卡缺少${directionName(direction)}向标注`);
      }
    }
    exp.pendingClueDirections = [];
    addLog(`旧存档的 ${pending.length} 枚额外线索已按上／下／左／右 = 1／1／1／1 自动产生方向${resolvedDirections.length ? `：${resolvedDirections.map(directionName).join("、")}` : ""}`);
    return pending.length;
  }

  function pendingCluePanel() {
    const pending = pendingClueDirections();
    if (!pending.length) return "";
    return `<div class="alert">
      <strong>旧存档额外线索待自动结算</strong>
      <p class="tiny">继续当前板块结算后，将按上／下／左／右 = 1／1／1／1 自动产生方向。</p>
    </div>`;
  }

  function travelPanel() {
    const current = mapState();
    const legal = legalUnexplored();
    const explored = current.placed.filter(id => id !== current.current && current.tileState[id] === "explored");
    const startId = current.startingTile || kingdomData().start;
    const sizeOrder = { S: 0, M: 1, LS: 2, L: 3, EL: 4, EXTRA: 5 };
    const startTiles = [...kingdomData().tiles].sort((left, right) =>
      (sizeOrder[left.size] ?? 99) - (sizeOrder[right.size] ?? 99)
      || Number(left.number) - Number(right.number)
    );
    return `<section class="panel">
      <div class="panel-header"><div><div class="eyebrow">TRAVEL</div><h3>旅行</h3></div><span class="badge gold">当前位置 ${esc(tileLabel(tile(current.current)))}</span></div>
      ${current.backtrackPlayback ? `<p class="alert" role="status">走回头路播放中：${current.backtrackPlayback.index} / ${current.backtrackPlayback.route.length - 1} 格</p>` : ""}
      <strong>正常移动</strong>
      <p class="muted">绿色高亮板块可双击直接前往。</p>
      <div class="legend">${legal.map(id => `<button class="small" data-begin="${esc(id)}">${esc(tileLabel(tile(id)))}</button>`).join("") || '<span class="muted">没有可直接前往的未探索板块</span>'}</div>
      <div class="travel-action-list">
        <div class="travel-action-row">
          <label>走回头路目标<select id="backtrackTarget"><option value="">选择已探索板块</option>${explored.map(id => `<option value="${esc(id)}">${esc(tileLabel(tile(id)))}</option>`).join("")}</select></label>
          <button id="backtrackButton" class="secondary">结算走回头路</button>
        </div>
        <div class="travel-action-row">
          <label>弥雾目标<select id="fogTarget"><option value="">选择未探索板块</option>${eligibleFogTargets().map(id => `<option value="${esc(id)}">${esc(tileLabel(tile(id)))}</option>`).join("")}</select></label>
          <button id="startFogButton" class="secondary">进入弥雾</button>
        </div>
      </div>
      <div class="toolbar"><button id="skipTravelButton" class="secondary" ${canSkipTravelStep() ? "" : "disabled"}>跳过移动</button></div>
      ${current.travelRoute.length ? `<p class="tiny">最近路线：${current.travelRoute.map(id => esc(tileLabel(tile(id)))).join(" → ")}</p>` : ""}
      <details class="travel-start-settings">
        <summary>起始板块设置</summary>
        <div class="fields">
          <label>起始板块<select id="startingTileSelect">${startTiles.map(item => `<option value="${esc(item.id)}" ${item.id === startId ? "selected" : ""}>${esc(tileLabel(item))}${item.id === startId ? " · 当前起点" : ""}</option>`).join("")}</select></label>
          <button id="applyStartingTile" class="secondary">以此板块重新开局</button>
        </div>
      </details>
    </section>`;
  }

  function tileResolutionPanel() {
    const pending = mapState().tileResolution;
    if (!pending) return "";
    const current = mapState();
    const labels = {
      back: "a. 结算板块背面全部图标",
      "back-clues": "a. 结算背面额外线索",
      resolve: "b-e. 完成板块正面流程",
      flip: "b-e. 完成板块正面流程",
      spawn: "b-e. 完成板块正面流程",
      hunt: "d-e. 结算怪物与板块正面流程",
      front: "b-e. 完成板块正面流程",
      "front-clues": "e. 结算正面额外线索",
      "complete-after-encounter": "b-e. 等待遭遇战结算"
    };
    const item = tile(pending.tileId);
    const resolvingClues = pending.stage === "back-clues" || pending.stage === "front-clues";
    const resolvingFront = ["resolve", "flip", "spawn", "hunt", "front"].includes(pending.stage);
    const waitingEncounter = pending.stage === "complete-after-encounter";
    const splittingBc = ["resolve", "flip", "spawn"].includes(pending.stage) && monsterStepRequired(current);
    const resolvingDe = pending.stage === "hunt";
    const threatSevenDue = resolvingDe
      && !current.threatSevenSpawned
      && (current.threatSevenPending || state.trackers.threat >= 7);
    const stageLabel = splittingBc ? "b-c. 翻开板块、移动队伍并放置连接板块" : labels[pending.stage];
    const waitingSteps = pending.monsterStepSplit ? "d-e" : "b-e";
    const adjacentTiles = adjacentFaceUpTileIds(pending.tileId, current);
    const selectedSpawnTile = adjacentTiles.includes(pending.spawnTileId) ? pending.spawnTileId : adjacentTiles[0] || "";
    const pendingDistrictName = rules().districts.find(district => district.id === pending.district)?.name || "未识别地区";
    const pendingMonsterId = mapState().districtWheel[pending.district] || "";
    const pendingMonsterName = monsterLabel(DATA.monsters.find(monster => monster.id === pendingMonsterId)?.name || "地区轮盘未指定");
    return `<section class="panel resolution">
      <div class="panel-header"><div><div class="eyebrow">KINGDOM TILE</div><h3>${esc(stageLabel)}</h3></div><span class="badge gold">${esc(tileLabel(item))}</span></div>
      ${cardView(item.image, pending.stage.startsWith("back") ? "back" : "face", "tile-card")}
      ${pending.stage === "back" ? `<div class="fields">
        <label>时间<input id="backTime" type="number" min="0" value="${pending.backTime}"></label>
        <label>威胁<input id="backThreat" type="number" min="-1" value="${pending.backThreat}"></label>
        <label>线索<input id="backClues" type="number" min="0" value="${pending.backClues}"></label>
        <label>弥雾浓度<input id="backFogIntensity" type="number" min="0" value="${pending.backFogIntensity}"></label>
      </div>${pending.backNotes ? `<p class="tiny">人工标注：${esc(pending.backNotes)}</p>` : ""}` : ""}
      ${resolvingFront ? `<div class="resolution-sequence">
        <div><strong>b.</strong><span>翻开板块并移动队伍</span></div>
        <div><strong>c.</strong><span>放置其他路径相连板块</span></div>
        <div><strong>d.</strong><span>结算遭遇战怪物生成和移动</span></div>
        <div><strong>e.</strong><span>结算板块正面全部图标</span></div>
      </div>${splittingBc ? `<div class="alert"><strong>步骤 d 待结算：</strong>${current.monsters.length ? `地图上有 ${current.monsters.length} 个怪物` : "需要生成怪物"}，完成 b-c 后继续结算 d-e。</div>` : ""}${threatSevenDue ? `<div class="alert"><strong>首次威胁 7+：</strong>当前为${esc(pendingDistrictName)}，地区轮盘对应<strong>${esc(pendingMonsterName)}</strong>。先移动其他怪物，再生成此怪物。</div>
      <label>7+ 怪物生成位置（正面相邻板块）<select id="threatSevenSpawnTile">${adjacentTiles.length ? adjacentTiles.map(id => `<option value="${esc(id)}" ${id === selectedSpawnTile ? "selected" : ""}>${esc(tileLabel(tile(id)))}</option>`).join("") : '<option value="">没有可用的正面相邻板块</option>'}</select></label>` : ""}` : ""}
      ${waitingEncounter ? `<div class="alert">${waitingSteps} 已提交，正在等待遭遇战结算；返回地图后会自动完成板块步骤。</div>` : ""}
      ${!resolvingFront && !waitingEncounter && pending.stage !== "back" && !resolvingClues ? '<p class="muted">按规则顺序确认这一项后才能继续。</p>' : ""}
      ${resolvingClues ? pendingCluePanel() : ""}
      <div class="toolbar"><button id="advanceTileButton" ${waitingEncounter ? "disabled" : ""}>${waitingEncounter ? "等待遭遇战返回" : splittingBc ? "完成 b-c，进入 d-e" : resolvingDe ? "完成 d-e" : resolvingFront ? "一次完成 b-e" : pending.stage === "front-clues" ? "完成板块结算" : "完成 a，显示 b-e"}</button><button id="cancelTileButton" class="danger">取消并撤销</button></div>
    </section>`;
  }

  function unshownKingdomTiles(size = "") {
    const placed = new Set(mapState().placed || []);
    return kingdomData().tiles.filter(item => !placed.has(item.id) && (!size || item.size === size));
  }

  function randomKingdomTilePool(size = "") {
    const current = mapState();
    return kingdomData().tiles.filter(item =>
      (current.tileState[item.id] || "hidden") === "hidden" && (!size || item.size === size)
    );
  }

  function showKingdomTiles(tileIds, label = "展示王国板块", options = {}) {
    const current = mapState();
    const placed = new Set(current.placed || []);
    const items = [...new Set(tileIds)]
      .map(id => tile(id))
      .filter(item => item && (options.includePlacedHidden
        ? (current.tileState[item.id] || "hidden") === "hidden"
        : !placed.has(item.id)));
    if (!items.length) return toast("没有可展示的未揭示板块");

    snapshot(`${label}：${items.map(tileLabel).join("、")}`);
    items.forEach(item => {
      if (!placed.has(item.id)) current.placed.push(item.id);
      current.tileState[item.id] ||= "hidden";
    });
    current.placed = [...new Set(current.placed)];
    if (options.highlightRandom) current.randomTileHighlights = items.map(item => item.id);
    current.selected = items[0].id;
    current.showAll = false;
    addLog(`${label}：${items.map(tileLabel).join("、")}（背面朝上${options.highlightRandom ? "，紫框标记" : ""}）`);
    save(true);
  }

  function showKingdomTilesPanel() {
    const available = unshownKingdomTiles();
    const randomAvailable = randomKingdomTilePool();
    const sizes = [...new Set(kingdomData().tiles.map(item => item.size))];
    const counts = Object.fromEntries(sizes.map(size => [size, randomKingdomTilePool(size).length]));
    const defaultSize = sizes.find(size => counts[size] > 0) || sizes[0] || "";
    const specificDisabled = available.length ? "" : "disabled";
    const randomDisabled = randomAvailable.length ? "" : "disabled";
    return `<section class="panel kingdom-tile-show-panel">
      <div class="panel-header"><div><div class="eyebrow">SHOW KINGDOM TILES</div><h3>展示王国板块</h3></div><div class="legend"><span class="badge">未上图 ${available.length}</span><span class="badge random-highlight-badge">随机池 ${randomAvailable.length}</span></div></div>
      <p class="muted">指定未上图的板块，或从仍未揭示的同类型板块中随机抽取；随机池包含地图上已经背面朝上的板块。本次随机结果会以紫色框标记，且仍保持背面朝上。</p>
      <div class="kingdom-tile-show-grid">
        <div class="kingdom-tile-show-group">
          <strong>指定板块</strong>
          <div class="kingdom-tile-show-row">
            <label>板块<select id="showKingdomTileSelect" ${specificDisabled}>${available.length
              ? available.map(item => `<option value="${esc(item.id)}">${esc(tileLabel(item))}</option>`).join("")
              : '<option value="">已全部展示</option>'}</select></label>
            <button id="showSpecificKingdomTile" ${specificDisabled}>展示</button>
          </div>
        </div>
        <div class="kingdom-tile-show-group">
          <strong>随机展示</strong>
          <div class="kingdom-tile-show-row random">
            <label>类型<select id="showKingdomTileType" ${randomDisabled}>${sizes.map(size => `<option value="${esc(size)}" ${size === defaultSize ? "selected" : ""}>${esc(size)}（${counts[size]}）</option>`).join("")}</select></label>
            <label>数量<input id="showKingdomTileCount" type="number" min="1" max="${Math.max(1, counts[defaultSize] || 1)}" value="1" ${randomDisabled}></label>
            <button id="showRandomKingdomTiles" ${randomDisabled}>随机展示</button>
          </div>
          <p id="showKingdomTileAvailable" class="tiny">${defaultSize ? `${esc(defaultSize)} 类型随机池 ${counts[defaultSize]} 块` : "没有可用类型"}</p>
        </div>
      </div>
    </section>`;
  }

  function selectedTilePanel() {
    const current = mapState();
    const selected = tile(current.selected);
    const status = current.tileState[selected.id] || "hidden";
    const back = selected.rules?.back || {};
    const region = rules().districts.find(item => item.id === selected.rules?.region);
    const travelBlockReason = tileTravelBlockReason(selected.id);
    // Fog coverage decides the label; a blocked path into a fog target never offers the
    // destructive forced settlement any more.
    const fogReachable = travelBlockReason ? fogMoveTargetIntensity(selected.id) : 0;
    const beginButton = fogReachable
      ? `<button id="selectedBeginButton" title="沿通路无法抵达，但该板块可通过弥雾进入（浓度 ${fogReachable}）；点击开始弥雾流程，威胁 +1">弥雾移动至此</button>`
      : travelBlockReason
        ? `<button id="selectedBeginButton" class="danger" title="${esc(travelBlockReason)}；点击确认后强制移动并结算">强制板块结算</button>`
        : '<button id="selectedBeginButton">开始板块结算</button>';
    return `<section class="panel">
      <div class="panel-header"><div><div class="eyebrow">SELECTED TILE</div><h3>${esc(tileLabel(selected))}</h3></div><span class="badge ${status === "explored" ? "green" : ""}">${status === "hidden" ? "面朝下未探索" : status === "revealed" ? "已揭示未探索" : "已探索"}</span></div>
      ${cardView(selected.image, current.showAll || status !== "hidden" ? "face" : "back", "tile-card")}
      <div class="legend">
        <span class="badge">时间 ${Number(back.time) || 0}</span>
        <span class="badge">威胁 ${typeof back.threat === "number" ? back.threat : 0}</span>
        <span class="badge">线索 ${Number(back.clues) || 0}</span>
        <span class="badge">弥雾 ${Number(back.fogIntensity) || 0}</span>
        ${region ? `<span class="badge gold">${esc(region.name)}</span>` : ""}
      </div>
      <div class="toolbar">
        ${beginButton}
        <button id="earlyRevealButton" class="secondary" ${status === "hidden" && !current.showAll ? "" : "disabled"}>提前揭示</button>
        <button id="forceMovePartyButton" class="secondary" ${selected.id === current.current ? "disabled" : ""}>强制移动队伍至此</button>
      </div>
    </section>`;
  }

  // Map-marker drop rules, shared by the palette and by moving markers that are already placed.
  function passageHasDoor(current, from, to, ignoreId = "") {
    return current.pathMarkers.some(marker => marker.id !== ignoreId && marker.to
      && DOOR_MARKER_TYPES.includes(marker.type)
      && pathKey(marker.from, marker.to) === pathKey(from, to));
  }

  // Panzergates printed on a tile (rules.front.armoredDoors) take effect at starting setup
  // or in its kingdom tile step:
  // a door of the printed type goes on that path; a path already blocked by a door discards the
  // new one (Principality of Stone special rules).
  function placePrintedDoors(current, tileId, { code = state.kingdom, log = addLog } = {}) {
    const placed = [];
    for (const door of tile(tileId, code)?.rules?.front?.armoredDoors || []) {
      if (!DOOR_MARKER_TYPES.includes(door?.type) || !door.target) continue;
      const label = PATH_MARKERS.find(([id]) => id === door.type)?.[1] || door.type;
      const where = `${tileLabel(tile(tileId, code))} ↔ ${tileLabel(tile(door.target, code))}`;
      if (passageHasDoor(current, tileId, door.target)) {
        log(`印刷的${label}：${where} 已被装甲门拦阻，按规则弃置`);
        continue;
      }
      const marker = { id: uid(), from: tileId, to: door.target, type: door.type, printed: true };
      current.pathMarkers.push(marker);
      placed.push(marker);
      log(`印刷的${label}：放在 ${where}`);
    }
    return placed;
  }

  function placePathMarker(current, type, passage, existingId = "") {
    if (!PASSAGE_MARKER_TYPES.includes(type)) return { ok: false, reason: "这种标记不吸附到通道" };
    if (!passage) return { ok: false, reason: "请把门、弥雾或阻挡拖到两张板块之间的通道上" };
    if (DOOR_MARKER_TYPES.includes(type) && passageHasDoor(current, passage.a, passage.b, existingId)) {
      return { ok: false, reason: "这条路径已被装甲门拦阻，按规则新的装甲门直接弃置" };
    }
    const existing = existingId ? current.pathMarkers.find(marker => marker.id === existingId) : null;
    if (existing) {
      existing.from = passage.a;
      existing.to = passage.b;
      delete existing.positions;
      return { ok: true, marker: existing };
    }
    const marker = { id: uid(), from: passage.a, to: passage.b, type };
    current.pathMarkers.push(marker);
    return { ok: true, marker };
  }

  function placeTileMarker(current, type, tileId, position, existingId = "", text = "") {
    if (!tileId) return { ok: false, reason: "请把标记拖到地图板块上" };
    const existing = existingId ? current.tileMarkers.find(marker => marker.id === existingId) : null;
    if (existing) {
      existing.tileId = tileId;
      existing.position = position;
      return { ok: true, marker: existing };
    }
    const marker = { id: uid(), tileId, type, position };
    if (type === "custom") marker.text = text;
    current.tileMarkers.push(marker);
    return { ok: true, marker };
  }

  function removeMapMarker(current, kind, id) {
    const key = kind === "path" ? "pathMarkers" : "tileMarkers";
    const marker = current[key].find(item => item.id === id);
    if (!marker) return null;
    current[key] = current[key].filter(item => item.id !== id);
    return marker;
  }

  function markerPalette() {
    const item = ([type, label]) => `<button type="button" class="marker-palette-item" data-palette-marker="${type}" title="${esc(label)}：拖到地图上放置" aria-label="${esc(label)}">${tokenImage(markerToken(type), label)}</button>`;
    return `<aside class="marker-palette" aria-label="地图标记栏：拖到地图放置；拖动地图上的标记到此删除">
      <p class="marker-palette-heading">通道</p>
      ${PATH_MARKERS.filter(([id]) => PASSAGE_MARKER_TYPES.includes(id)).map(item).join("")}
      <p class="marker-palette-heading">板块</p>
      ${TILE_MARKERS.map(item).join("")}
      <p class="marker-palette-hint">拖到地图放置<br>拖回这里删除</p>
      <div class="marker-palette-trash" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false">
          <path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v5M14 11v5"/>
        </svg>
        <span>放在这里删除</span>
      </div>
    </aside>`;
  }

  function markerPanel() {
    const current = mapState();
    return `<section class="panel">
      <div class="panel-header"><div><div class="eyebrow">MARKERS</div><h3>阻挡、捷径与板块标记</h3></div></div>
      <div class="fields">
        <label>自定义标记文字<input id="customMarkerText" maxlength="${CUSTOM_MARKER_MAX_LENGTH}" placeholder="例如：宝箱"></label>
        <button id="addCustomTileMarker" class="secondary">添加文字标记</button>
      </div>
      <div class="list">
        ${current.pathMarkers.map(item => `<div class="list-row"><span class="token-label">${tokenImage(markerToken(item.type), PATH_MARKERS.find(([id]) => id === item.type)?.[1] || item.type)}<span>${esc(PATH_MARKERS.find(([id]) => id === item.type)?.[1] || item.type)}：${esc(tileLabel(tile(item.from)))}${item.to ? ` ↔ ${esc(tileLabel(tile(item.to)))}` : ""}</span></span><button class="small danger" data-remove-path="${item.id}">删除</button></div>`).join("")}
        ${current.tileMarkers.map(item => `<div class="list-row"><span class="token-label">${tileMarkerPreview(item)}<span>${item.type === "custom" ? "自定义标记" : esc(tileMarkerLabel(item))}：${esc(item.type === "custom" ? `${tileMarkerLabel(item)} · ${tileLabel(tile(item.tileId))}` : tileLabel(tile(item.tileId)))}</span></span><button class="small danger" data-remove-tile-marker="${item.id}">删除</button></div>`).join("")}
      </div>
    </section>`;
  }

  function scoutingState(exp = mapState().exploration) {
    exp.scouting ||= { surveyAddedCount: 0, lastPeek: [], reordering: false };
    exp.scouting.surveyAddedCount = Math.max(0, Number(exp.scouting.surveyAddedCount) || 0);
    if (!Array.isArray(exp.scouting.lastPeek)) exp.scouting.lastPeek = [];
    exp.scouting.reordering = exp.scouting.reordering === true;
    return exp.scouting;
  }

  function clearScoutingPeek(exp = mapState().exploration) {
    const scouting = scoutingState(exp);
    scouting.lastPeek = [];
    scouting.reordering = false;
  }

  function containSameCards(left, right) {
    if (left.length !== right.length) return false;
    const counts = new Map();
    left.forEach(id => counts.set(id, (counts.get(id) || 0) + 1));
    for (const id of right) {
      const remaining = counts.get(id) || 0;
      if (!remaining) return false;
      counts.set(id, remaining - 1);
    }
    return true;
  }

  function surveyExplorationCards() {
    return rules().specialExploration.filter(item => item.special && /survey/i.test(item.name || ""));
  }

  function explorationCardsInUse(exp) {
    return new Set([
      ...exp.deck,
      ...exp.discard,
      exp.current,
      exp.activeEffect,
      ...Object.values(exp.districtEffects || {})
    ].filter(Boolean));
  }

  function addSpecialExplorationCards(sourceCards, count = Infinity) {
    const exp = mapState().exploration;
    const existing = explorationCardsInUse(exp);
    const additions = sourceCards
      .map(item => item.id)
      .filter(id => !existing.has(id))
      .slice(0, Math.max(0, Number(count) || 0));
    if (!additions.length) return [];
    exp.deck.push(...additions);
    safeShuffleExploration();
    return additions;
  }

  function scoutingPanel() {
    const current = mapState();
    const exp = current.exploration;
    const mercenaryPending = Boolean(state.mercenaries.pendingAction);
    const scouting = scoutingState(exp);
    const deckLocked = mercenaryPending || scouting.reordering || exp.littleSerChoice;
    const start = tile(current.startingTile);
    const startNeighbors = (start?.neighbors || []).filter(id => tile(id));
    const surveys = surveyExplorationCards();
    const existing = explorationCardsInUse(exp);
    const availableSurveyCount = surveys.filter(item => !existing.has(item.id)).length;
    const lastPeek = scouting.lastPeek.map(id => card(id)).filter(Boolean);
    const defaultPeekCount = Math.min(3, Math.max(1, exp.deck.length));
    return `<section class="panel">
      <div class="panel-header"><div><div class="eyebrow">SCOUTING</div><h3>斥候操作</h3></div><span class="badge">Survey ${surveys.length - availableSurveyCount}/${surveys.length}</span></div>
      <div class="fields">
        <label>起始相邻板块<select id="scoutRevealTile">${startNeighbors.map(id => `<option value="${esc(id)}">${esc(tileLabel(tile(id)))}</option>`).join("")}</select></label>
        <button id="scoutRevealNeighbor" class="secondary" ${startNeighbors.length && !deckLocked ? "" : "disabled"}>揭示为未探索</button>
      </div>
      <div class="toolbar">
        <button id="scoutPeekTop3" class="small secondary" ${exp.deck.length && !deckLocked ? "" : "disabled"}>查看牌顶 3 张正面</button>
        ${[1, 2, 3].map(count => `<button class="small secondary" data-add-survey="${count}" ${availableSurveyCount >= count && !deckLocked ? "" : "disabled"}>洗入 ${count} 张 Survey</button>`).join("")}
      </div>
      <div class="fields scouting-reorder-fields">
        <label>自由查看数量<input id="scoutReorderCount" type="number" min="1" max="${Math.max(1, exp.deck.length)}" step="1" value="${defaultPeekCount}" ${deckLocked ? "disabled" : ""}></label>
        <button id="scoutStartReorder" class="secondary" ${exp.deck.length && !deckLocked ? "" : "disabled"}>查看并调整顺序</button>
      </div>
      ${lastPeek.length ? `
        <div class="scouting-peek-header"><strong>${scouting.reordering ? "调整牌顶顺序" : "牌顶正面"}</strong><span class="badge">${lastPeek.length} 张</span></div>
        <div class="scouting-peek-grid">${lastPeek.map((item, index) => `<div class="scouting-peek-card">
          <div class="scouting-peek-order"><span class="badge">第 ${index + 1} 张</span>${scouting.reordering ? `<span class="scouting-order-buttons">
            <button type="button" class="small secondary icon-button" data-scout-move="${index}" data-scout-offset="-1" title="上移" aria-label="将第 ${index + 1} 张牌上移" ${index ? "" : "disabled"}>&#8593;</button>
            <button type="button" class="small secondary icon-button" data-scout-move="${index}" data-scout-offset="1" title="下移" aria-label="将第 ${index + 1} 张牌下移" ${index < lastPeek.length - 1 ? "" : "disabled"}>&#8595;</button>
          </span>` : ""}</div>
          ${cardView(item.image, "face")}
          <strong class="scouting-card-name">${esc(item.name)}</strong>
        </div>`).join("")}</div>
        <div class="toolbar scouting-peek-actions">${scouting.reordering
          ? '<button id="scoutConfirmReorder" class="small">按当前顺序放回</button><button id="scoutCancelReorder" class="small secondary">取消调整</button>'
          : '<button id="scoutClosePeek" class="small secondary">收起</button>'}
        </div>
      ` : ""}
    </section>`;
  }

  function explorationPanel() {
    const current = mapState();
    const exp = current.exploration;
    const mercenaryPending = state.mercenaries.pendingAction;
    const scoutingReorderPending = scoutingState(exp).reordering;
    const deckLocked = mercenaryPending || scoutingReorderPending || exp.littleSerChoice;
    const hasSonch = state.knights.some(knight => knight.memberType !== "squire" && knight.knightId === "ser-sonch");
    exp.pendingClueDirections ||= [];
    const active = card(exp.current);
    const top = card(exp.deck[0]);
    const shown = active || top;
    const direction = travelDirectionKey();
    const directionalClue = top?.cluesByDirection?.[direction] || "";
    const selectedEffectType = explorationEffectType(active);
    const selectedEffectDistrict = explorationEffectDistrict();
    const forceDraw = state.step !== 2 || exp.resolvedRound === state.round;
    const primaryActionId = active ? "resolveExploration" : forceDraw ? "forceDrawExploration" : "drawExploration";
    const primaryActionLabel = active ? "确认效果" : forceDraw ? "强制抽牌" : "抽牌";
    const primaryActionDisabled = active
      ? (state.step !== 2 && !exp.forcedCurrent) || mercenaryPending
      : !top || deckLocked;
    return `<section class="panel">
      <div class="panel-header"><div><div class="eyebrow">EXPLORATION DECK</div><h3>探索牌与兴趣点</h3></div><span class="badge">${exp.deck.length} 张 · 弃 ${exp.discard.length}</span></div>
      ${shown ? `<div class="exploration-card-stack">${cardView(shown.image, active || exp.peek ? "face" : "back")}${hasSonch && exp.littleSer && !active ? '<img class="exploration-little-ser" src="/assets/tokens/little-ser.png?v=5" alt="小猴子已放在探索牌组上" title="小猴子在探索牌组上">' : ""}</div>` : '<div class="alert danger">牌组为空：远征失败</div>'}
      <p class="tiny">${active ? `${esc(active.name)}${active.special ? " · 特殊探索牌：结算后继续抽牌" : ""}` : "顶部只显示背面；兴趣点可以看正面但不抽走。"}</p>
      <div class="alert">
        最近旅行方向：<strong>${travelDirection()}</strong>。
        ${top?.special || top?.blankBack
          ? "顶部是空白卡背的特殊探索牌，不能用于获取线索。"
          : direction && directionalClue
            ? `顶部普通探索卡在该方向为<strong>${clueName(directionalClue)}</strong>；结算板块线索图标时会自动给所有需求匹配的骑士。`
            : "尚不能确定方向线索。"}
        ${top && !top.blankBack ? `<div class="legend">${DIRECTIONS.map(([key, label]) => `<span class="badge">${label} ${clueName(top.cluesByDirection?.[key])}</span>`).join("")}</div>` : ""}
      </div>
      <div class="toolbar">
        ${hasSonch ? `<button id="toggleLittleSer" class="small secondary" ${exp.littleSerChoice ? "disabled" : ""}>${exp.littleSer ? "移除小猴子" : "放置小猴子"}</button>` : ""}
        <button id="shuffleExploration" class="small secondary" ${deckLocked ? "disabled" : ""}>洗混</button>
        <button id="addSpecialExploration" class="small secondary" ${rules().specialExploration.length && !deckLocked ? "" : "disabled"}>加入特殊探索牌</button>
        <button id="peekExploration" class="small secondary" ${active || !top || deckLocked ? "disabled" : ""}>${exp.peek ? "盖回" : "兴趣点窥牌"}</button>
        <button id="${primaryActionId}" class="small" ${primaryActionDisabled ? "disabled" : ""}>${primaryActionLabel}</button>
        <button id="skipExplorationButton" class="small secondary" ${canSkipExplorationStep() ? "" : "disabled"}>跳过抽探索卡</button>
      </div>
      ${hasSonch && exp.littleSer ? '<div class="alert">小猴子在探索牌组上：抽牌时抽两张，选择一张结算，另一张置于牌底。</div>' : ""}
      ${exp.littleSerChoice ? `<div class="alert"><strong>小猴子：选择一张探索牌结算</strong><div class="mercenary-exploration-grid">${exp.littleSerChoice.drawn.map((id, index) => {
        const item = card(id);
        return `<div class="mercenary-exploration-card">${cardView(item?.image, "face")}<strong>${esc(item?.name || id)}</strong><button type="button" data-little-ser-choice="${index}">选择这张结算</button></div>`;
      }).join("")}</div><p>另一张将放到牌组底部。</p></div>` : ""}
      ${active ? `<div class="fields">
        <label>效果类型<select id="effectType"><option value="instant" ${selectedEffectType === "instant" ? "selected" : ""}>立即</option><option value="district" ${selectedEffectType === "district" ? "selected" : ""}>地区</option><option value="active" ${selectedEffectType === "active" ? "selected" : ""}>激活</option></select></label>
        <label>地区<select id="effectDistrict">${rules().districts.map(d => `<option value="${d.id}" ${d.id === selectedEffectDistrict ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select></label>
      </div>` : ""}
      ${mercenaryPending ? '<div class="alert"><strong>盗贼选牌尚未完成：</strong>请在佣兵面板确认或取消。</div>' : ""}
      ${scoutingReorderPending ? '<div class="alert"><strong>斥候正在调整牌序：</strong>请先确认放回或取消调整。</div>' : ""}
    </section>`;
  }

  function explorationToolsPanel() {
    return `${explorationPanel()}${scoutingPanel()}`;
  }

  function mercenaryCardImage(definition, face, extra = "") {
    const source = definition.faces[face]?.image;
    return `<img class="mercenary-card-image ${extra}" src="${esc(source)}" alt="${esc(definition.name)} ${definition.level} 级 ${face} 面">`;
  }

  function mercenaryExplorationChoice() {
    const pending = state.mercenaries.pendingAction;
    if (!pending) return "";
    const definition = MERCENARY_RULES.CATALOG[pending.cardId];
    if (!definition) return "";
    const options = pending.drawn.map((cardId, index) => {
      const item = card(cardId);
      return `<option value="${esc(cardId)}">${index + 1}. ${esc(item?.name || cardId)}</option>`;
    }).join("");
    return `<section class="mercenary-choice" aria-label="盗贼探索牌选择">
      <div class="panel-header"><div><div class="eyebrow">ROGUE DELVE</div><h3>盗贼 ${definition.level} · 选择探索牌</h3></div><span class="badge gold">A 面待结算</span></div>
      <div class="mercenary-exploration-grid">${pending.drawn.map((cardId, index) => {
        const item = card(cardId);
        return `<div class="mercenary-exploration-card"><span class="badge">${index + 1}</span>${cardView(item?.image, "face")}<strong>${esc(item?.name || cardId)}</strong></div>`;
      }).join("")}</div>
      <div class="muted">点击卡牌查看大图</div>
      <div class="fields">
        <label>结算<select id="mercenaryResolveCard">${options}</select></label>
        ${definition.level === 3 ? `<label>弃置<select id="mercenaryDiscardCard">${pending.drawn.map((cardId, index) => {
          const item = card(cardId);
          return `<option value="${esc(cardId)}" ${index === 1 ? "selected" : ""}>${index + 1}. ${esc(item?.name || cardId)}</option>`;
        }).join("")}</select></label>` : ""}
      </div>
      <div class="toolbar"><button id="confirmMercenaryChoice">确认选牌并翻至 B 面</button><button id="cancelMercenaryChoice" class="secondary">取消</button></div>
    </section>`;
  }

  function mercenaryPanel() {
    const mercenaries = state.mercenaries;
    const current = mapState();
    const exp = current.exploration;
    const available = MERCENARY_RULES.availableCards(mercenaries);
    const previousTileId = encounterBacktrackTarget(current);
    const pendingMarker = current.monsters.find(item => item.id === current.pendingEncounter);
    const pendingMonsterName = monsterLabel(DATA.monsters.find(item => item.id === pendingMarker?.monsterId)?.name || "当前怪物");

    const activeCards = mercenaries.active.map(item => {
      const definition = MERCENARY_RULES.CATALOG[item.cardId];
      const face = definition.faces[item.face];
      let delveAction = "";
      let actionNote = "";

      if (definition.role === "rogue") {
        const count = MERCENARY_RULES.drawCount(item.cardId);
        const canUseA = item.face === "A"
          && state.step === 2
          && exp.resolvedRound !== state.round
          && !mercenaries.pendingAction
          && !exp.littleSerChoice
          && (definition.level === 1 ? Boolean(exp.current && exp.deck.length) : Boolean(!exp.current && exp.deck.length >= count));
        const encounterAction = item.face === "B" && current.pendingEncounter
          ? face.action
          : "";
        const encounterDisabled = encounterAction === "skip-and-backtrack" && !previousTileId;
        delveAction = item.face === "A"
          ? definition.level === 1
            ? `<button class="small" data-mercenary-redraw="${esc(item.cardId)}" ${canUseA ? "" : "disabled"}>忽略当前探索牌并重抽</button>`
            : `<button class="small" data-mercenary-choice="${esc(item.cardId)}" ${canUseA ? "" : "disabled"}>抽 ${count} 张并选择</button>`
          : encounterAction
            ? `<button class="small" data-mercenary-skip="${esc(item.cardId)}" ${encounterDisabled ? "disabled" : ""}>忽略 ${esc(pendingMonsterName)}${encounterAction === "skip-and-backtrack" ? "并退回" : ""}</button>`
            : '<span class="tiny">深入效果将在遭遇或伏击触发时可用。</span>';
        if (encounterDisabled) actionNote = "没有以当前板块结尾的最近旅行路线，不能执行退回效果。";
      } else {
        const targets = mageTargets(item.cardId, current);
        const blockReason = mageMoveBlockReason(item.cardId, current);
        delveAction = `<div class="mercenary-move-controls">
          <label>目的地<select data-mercenary-target="${esc(item.cardId)}" ${blockReason ? "disabled" : ""}>${targets.map(tileId => `<option value="${esc(tileId)}">${esc(tileLabel(tile(tileId)))}</option>`).join("")}</select></label>
          <button class="small" data-mercenary-move="${esc(item.cardId)}" ${blockReason ? "disabled" : ""}>放置队伍并结算</button>
        </div>`;
        actionNote = blockReason;
      }

      return `<article class="mercenary-card active role-${esc(definition.role)}">
        <div class="mercenary-card-visual">${mercenaryCardImage(definition, item.face)}<span class="mercenary-face-badge">${item.face} 面</span></div>
        <div class="mercenary-card-copy">
          <div class="panel-header"><div><div class="eyebrow">${esc(definition.en)} · LEVEL ${definition.level}</div><h3>${esc(definition.name)} ${definition.level} 级</h3></div><span class="badge gold">数值 ${definition.value}</span></div>
          <div class="mercenary-rule"><strong>深入</strong><p>${esc(face.delve)}</p></div>
          <div class="mercenary-rule"><strong>冲突</strong><p>${esc(face.conflict)}</p></div>
          <div class="mercenary-card-actions">${delveAction}<button class="small secondary" data-mercenary-conflict="${esc(item.cardId)}">冲突效果已人工结算</button></div>
          ${actionNote ? `<p class="tiny">${esc(actionNote)}</p>` : ""}
        </div>
      </article>`;
    }).join("");

    const availableCards = available.map(definition => `<article class="mercenary-card compact role-${esc(definition.role)}">
      ${mercenaryCardImage(definition, "A")}
      <div class="mercenary-card-copy">
        <div><div class="eyebrow">${esc(definition.en)} · LEVEL ${definition.level}</div><h3>${esc(definition.name)} ${definition.level} 级</h3></div>
        <p class="tiny">${esc(definition.faces.A.delve)}</p>
        <button class="small" data-hire-mercenary="${esc(definition.id)}">雇佣 · 数值 ${definition.value}</button>
      </div>
    </article>`).join("");

    const discardedCards = mercenaries.discard.map(cardId => {
      const definition = MERCENARY_RULES.CATALOG[cardId];
      return definition ? `<div class="mercenary-discard-card role-${esc(definition.role)}">${mercenaryCardImage(definition, "B")}<span>${esc(definition.name)} ${definition.level} · 已弃置</span></div>` : "";
    }).join("");

    return `<section class="panel mercenary-panel">
      <div class="panel-header"><div><div class="eyebrow">MERCENARIES</div><h3>佣兵</h3></div><span class="badge">${mercenaries.active.length} 雇佣 · ${mercenaries.discard.length} 弃置</span></div>
      ${current.pendingEncounter ? `<div class="alert"><strong>遭遇待处理：</strong>${esc(pendingMonsterName)}。可使用符合条件的 B 面盗贼，或从遭遇面板继续进入。</div>` : ""}
      ${mercenaryExplorationChoice()}
      <div class="mercenary-section"><h3>已雇佣</h3><div class="mercenary-active-list">${activeCards || '<p class="muted">尚未雇佣佣兵。</p>'}</div></div>
      <div class="mercenary-section"><h3>可雇佣</h3><div class="mercenary-market">${availableCards || '<p class="muted">没有可雇佣的佣兵。</p>'}</div></div>
      <div class="mercenary-section"><h3>弃牌</h3><div class="mercenary-discard">${discardedCards || '<p class="muted">弃牌区为空。</p>'}</div></div>
    </section>`;
  }

  function wheelAndMonsterPanel() {
    const current = mapState();
    ensureDistrictWheel(current, state.kingdom);
    const source = current.districtWheelSource;
    const upstreamAvailable = Boolean(upstreamMonsterPool());
    const selectedTileIsFaceUp = tileIsFaceUp(current.selected, current);
    return `<section class="panel">
      <div class="panel-header"><div><div class="eyebrow">DISTRICT WHEEL & HUNT</div><h3>地区轮盘与追击</h3></div>
        ${source ? `<span class="badge${source.unresolved?.length ? " danger" : ""}">上层已同步 ${source.matched}/${source.total}${source.manuallyAdjusted ? " · 已手动调整" : ""}</span>` : '<span class="badge">尚未从上层同步</span>'}
      </div>
      <div class="fields">
        ${rules().districts.map(d => `<label>${esc(d.name)}${Number.isFinite(current.districtWheelLevels[d.id]) ? `<small class="muted">上层等级 ${current.districtWheelLevels[d.id]}${current.districtWheelLocations[d.id] ? ` · ${esc(current.districtWheelLocations[d.id])}` : ""}</small>` : ""}<select data-wheel="${d.id}"><option value="">未指定</option>${DATA.monsters.map(monster => `<option value="${monster.id}" ${current.districtWheel[d.id] === monster.id ? "selected" : ""}>${esc(monsterLabel(monster))} · ${esc(monsterRank(monster))}</option>`).join("")}</select></label>`).join("")}
      </div>
      ${source?.unresolved?.length ? `<div class="alert danger">未匹配怪物：${source.unresolved.map(esc).join("、")}</div>` : ""}
      <div class="toolbar"><button id="syncDistrictWheel" class="small secondary" ${upstreamAvailable ? "" : "disabled"}>从上层刷新</button><label class="rotate-count-label">轮换<input id="rotateCount" type="number" min="1" value="1" style="width:72px"></label><button class="small secondary" data-rotate="-1">逆时针</button><button class="small secondary" data-rotate="1">顺时针</button><button id="huntButton" class="small">追击 1 格</button></div>
      <div class="fields">
        <label>怪物<select id="monsterSelect">${DATA.monsters.map(monster => `<option value="${monster.id}">${esc(monsterLabel(monster))}</option>`).join("")}</select></label>
        <button id="spawnMonster" class="secondary" ${selectedTileIsFaceUp ? "" : "disabled"}>在所选正面板块生成</button>
      </div>
      <div class="list">${current.monsters.map(item => {
        const monsterName = monsterLabel(DATA.monsters.find(monster => monster.id === item.monsterId)?.name || item.monsterId);
        return `<div class="list-row"><span class="token-label">${tokenImage(monsterToken(item.monsterId), monsterName)}<span>${esc(monsterName)} · ${esc(tileLabel(tile(item.tileId)))}</span></span><span class="toolbar"><button class="small secondary" data-move-monster="${item.id}" ${selectedTileIsFaceUp ? "" : "disabled"}>移到所选正面板块</button><button class="small danger" data-remove-monster="${item.id}">移除</button></span></div>`;
      }).join("") || '<span class="muted">地图上没有怪物</span>'}</div>
      ${current.pendingEncounter ? '<div class="alert"><strong>遭遇战待处理：</strong>若有可用的 B 面盗贼，会先在佣兵面板等待选择；否则首次触发时自动进入。完成遭遇后会自动处理怪物标记与地区轮盘。<button id="openPendingEncounter" class="small">继续进入遭遇</button></div>' : ""}
    </section>`;
  }

  function fogBoard(fog) {
    const entries = fog.used || [];
    if (!entries.length) return '<p class="muted">尚未建立弥雾路径</p>';
    const activeIds = new Set(fog.route.map(item => item.cardId));
    const currentId = fog.route.at(-1)?.cardId;
    const xs = entries.map(item => Number(item.x) || 0);
    const ys = entries.map(item => Number(item.y) || 0);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const columns = Math.max(...xs) - minX + 1;
    const rows = Math.max(...ys) - minY + 1;
    return `<div class="fog-board-shell"><div class="fog-board" style="--fog-columns:${columns};--fog-rows:${rows}">
      ${entries.map(item => {
        const isActive = activeIds.has(item.cardId);
        const isCurrent = item.cardId === currentId;
        const gridX = (Number(item.x) || 0) - minX + 1;
        const gridY = (Number(item.y) || 0) - minY + 1;
        return `<div class="fog-board-card ${isActive ? "active" : "flipped"} ${isCurrent ? "current" : ""}" style="grid-column:${gridX};grid-row:${gridY}" title="${isActive ? "当前直线路径" : "修正方向后翻回卡背"}">
          ${cardView(card(item.cardId)?.image, isActive ? "face" : "back", "fog-mini")}
          ${isCurrent ? '<span class="fog-party" title="队伍位置">队</span>' : ""}
        </div>`;
      }).join("")}
    </div></div>`;
  }

  function focusFogPath() {
    requestAnimationFrame(() => {
      const shell = $(".fog-board-shell");
      if (!shell) return;
      const currentCard = shell.querySelector(".fog-board-card.current");
      if (currentCard && shell.scrollWidth > shell.clientWidth) {
        const shellRect = shell.getBoundingClientRect();
        const cardRect = currentCard.getBoundingClientRect();
        shell.scrollLeft += (cardRect.left + cardRect.right - shellRect.left - shellRect.right) / 2;
      }
      const tracks = $(".delve-tracks-sticky");
      const sticky = tracks && getComputedStyle(tracks).position === "sticky" ? tracks : $(".history-panel");
      const topInset = sticky ? sticky.offsetHeight + (parseFloat(getComputedStyle(sticky).top) || 0) + 12 : 12;
      const rect = shell.getBoundingClientRect();
      const available = Math.max(0, window.innerHeight - topInset - 12);
      const desiredTop = topInset + Math.max(0, (available - rect.height) / 2);
      window.scrollBy({ top: rect.top - desiredTop, behavior: "smooth" });
    });
  }

  function fogPanel() {
    const current = mapState();
    const fog = current.fog;
    const peek = fogPeekState(fog);
    const peekActive = peek.cards.length > 0;
    const peekCards = peek.cards.map(id => card(id));
    const defaultPeekCount = Math.min(3, Math.max(1, fog.deck.length));
    const active = card(fog.current);
    const pathValue = fog.route.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
    const outcome = fogOutcome(fog);
    const outcomeLabel = outcome === "perfect" ? "完美穿越" : outcome === "minor" ? "轻微惩罚" : outcome === "grave" ? "严重惩罚" : "";
    const lowest = lowestFogEntries(fog);
    const hazardEntry = fog.hazardPending ? fog.used.at(-1) : null;
    const hazardCard = card(hazardEntry?.cardId);
    const actionDisabled = fog.hazardPending || peekActive || fog.pendingDraw ? "disabled" : "";
    const stayBlocked = fog.started && !FOG_RULES.canPlace(fog, false);
    const headingLabel = ["东", "南", "西", "北"][Number(fog.heading) || 0];
    return `<section class="panel">
      <div class="panel-header"><div><div class="eyebrow">DEEP FOG</div><h3>弥雾路径</h3></div><span class="badge">牌堆 ${fog.deck.length} · 弃牌 ${fog.discard.length}</span></div>
      <div class="toolbar"><button id="fogDiscardTop" class="small danger" ${fog.deck.length && !peekActive ? "" : "disabled"}>弃置牌堆顶 1 张</button><button id="fogReshuffleDeck" class="small secondary" ${(fog.discard.length || fog.deck.length > 1) && !peekActive ? "" : "disabled"}>重洗牌组</button><span class="tiny">弃牌洗回未抽牌堆；当前牌与路径牌保持不变。</span></div>
      ${fog.active ? `
        <div class="fog-section-divider" aria-hidden="true"></div>
        <p>进入位置 <strong>${esc(tileLabel(tile(fog.origin || current.current)))}</strong> · 目标 <strong>${esc(tileLabel(tile(fog.target)))}</strong> · 直线路径 ${fog.route.length}/${fog.intensity} 张 · 当前方向 ${headingLabel}<br>弥雾值 ${pathValue} + 满杯 ${fog.baneFull} = <strong>${fog.total}</strong></p>
        <div class="fog-section-divider" aria-hidden="true"></div>
        <div class="fields fog-peek-fields">
          <label>查看数量<input id="fogPeekCount" type="number" min="1" max="${Math.max(1, fog.deck.length)}" step="1" value="${defaultPeekCount}" ${peekActive ? "disabled" : ""}></label>
          <button id="fogStartPeekTop" class="secondary" ${fog.deck.length && !fog.hazardPending && !peekActive ? "" : "disabled"}>查看牌顶</button>
          <button id="fogStartPeekBottom" class="secondary" ${fog.deck.length && !fog.hazardPending && !peekActive ? "" : "disabled"}>查看牌底</button>
        </div>
        ${peekActive ? `
          <div class="scouting-peek-header"><strong>弥雾牌堆${peek.source === "bottom" ? "底" : "顶"}</strong><span class="badge">${peek.cards.length} 张</span></div>
          <div class="scouting-peek-grid fog-peek-grid">${peekCards.map((item, index) => `<div class="scouting-peek-card fog-peek-card">
            <div class="scouting-peek-order"><span class="badge">第 ${index + 1} 张</span><span class="badge fog-peek-status" data-fog-peek-status="${index}" data-destination="${peek.destinations[index]}">去向：${fogPeekDestinationLabel(peek.destinations[index])}</span></div>
            ${cardView(item?.image, "face")}
            <strong class="scouting-card-name">${esc(item?.name || peek.cards[index])}</strong>
            <div class="fog-peek-choice" role="group" aria-label="第 ${index + 1} 张牌的放置位置">
              <button type="button" class="small secondary" data-fog-peek-index="${index}" data-fog-peek-destination="top" aria-pressed="${peek.destinations[index] === "top"}">盖回牌顶</button>
              <button type="button" class="small secondary" data-fog-peek-index="${index}" data-fog-peek-destination="bottom" aria-pressed="${peek.destinations[index] === "bottom"}">放到牌底</button>
              <button type="button" class="small secondary" data-fog-peek-index="${index}" data-fog-peek-destination="shuffle" aria-pressed="${peek.destinations[index] === "shuffle"}">洗回牌库</button>
              <button type="button" class="small secondary" data-fog-peek-index="${index}" data-fog-peek-destination="discard" aria-pressed="${peek.destinations[index] === "discard"}">弃置</button>
            </div>
          </div>`).join("")}</div>
          <div class="toolbar scouting-peek-actions"><button id="fogConfirmPeek" class="small">${fogPeekConfirmationLabel(peek)}</button><button id="fogCancelPeek" class="small secondary">全部放回牌${peek.source === "bottom" ? "底" : "顶"}</button></div>
        ` : ""}
        ${active && (!fog.started || fog.pendingDraw) ? `<div class="fog-section-divider" aria-hidden="true"></div><div class="fog-current">${cardView(active.image, "face")}<div class="alert">${fog.started ? "新抽弥雾卡" : "起始弥雾卡"} · 值 ${fogCardValue(active)}${active.hazard ? " · 有侵害" : ""}</div><div class="fog-current-actions"><button id="${fog.started ? "fogConfirmDraw" : "fogStartCard"}" ${peekActive ? "disabled" : ""}>使用此牌</button><button id="fogRedraw" class="secondary" ${peekActive || !fog.deck.length ? "disabled" : ""}>弃置重抽</button><button id="fogBottomRedraw" class="secondary" ${peekActive || !fog.deck.length ? "disabled" : ""}>放底重抽</button></div></div>` : ""}
        ${fog.started ? `
          <div class="fog-section-divider" aria-hidden="true"></div>
          <div class="fields">
            <label class="check"><input id="fogBaneHalf" type="checkbox" ${fog.baneHalf ? "checked" : ""}>半杯侵害指示物</label>
            <label>满杯侵害指示物<input id="fogBaneFull" type="number" min="0" step="1" value="${fog.baneFull}"></label>
          </div>
          ${fog.hazardPending ? `<div class="alert danger"><strong>侵害待结算：</strong>${esc(hazardCard?.name || hazardEntry?.cardId || "当前弥雾卡")}。完成卡面效果并更新侵害指示物后确认。<div class="toolbar"><button id="fogHazardResolved">确认侵害已结算</button></div></div>` : `<p class="tiny">${fog.correctedEver ? "已修正过方向，之后抽到的侵害效果均需结算。" : "首次修正方向后，才开始结算新抽弥雾卡的侵害效果。"}</p>`}
          <div class="fog-section-divider" aria-hidden="true"></div>
          ${lowest.length ? `<label>离开时弃置的最低值牌<select id="fogLowestCard">${lowest.map(item => `<option value="${esc(item.cardId)}">${esc(card(item.cardId)?.name || item.cardId)} · 值 ${item.value}</option>`).join("")}</select></label>` : ""}
          ${fog.route.length < fog.intensity ? `
            <div class="fields">
              <label>修正方向保留的枢轴卡<select id="fogPivot">${fog.route.map((item, index) => `<option value="${index}">第 ${index + 1} 张 · 值 ${item.value}</option>`).join("")}</select></label>
              <label>转向<select id="fogTurn"><option value="left">向左转</option><option value="right">向右转</option></select></label>
            </div>
            <div class="toolbar fog-direction-actions"><button id="fogStay" ${fog.hazardPending || peekActive || stayBlocked || fog.pendingDraw ? "disabled" : ""}>${stayBlocked ? "前方已有弥雾卡" : "保持方向并抽牌"}</button><button id="fogCorrect" class="secondary" ${actionDisabled}>修正方向并抽牌</button><button id="fogWithdraw" class="danger" ${actionDisabled}>撤回</button></div>
          ` : `
            <div class="alert">已达到目标浓度。最终弥雾值 ${fog.total}：<strong>${outcomeLabel}</strong></div>
            ${outcome === "minor" ? `<label>选择结算一项严重惩罚的牌<select id="fogPenaltyCard">${fog.route.map(item => `<option value="${esc(item.cardId)}">${esc(card(item.cardId)?.name || item.cardId)} · 值 ${item.value}</option>`).join("")}</select></label>` : ""}
            ${outcome === "grave" ? `<div class="alert danger"><strong>结算本次所有已揭示弥雾卡的全部严重惩罚：</strong><div class="fog-route">${fog.used.map(item => `<div><span class="tiny">值 ${item.value}</span>${cardView(card(item.cardId)?.image, "face", "fog-mini")}</div>`).join("")}</div></div>` : ""}
            <button id="fogEmerge" ${actionDisabled}>确认惩罚已结算并出现</button>
          `}
        ` : ""}
      ` : '<p class="muted">在旅行面板选择目标并输入该板块的弥雾浓度后开始。</p>'}
      ${current.failed ? `<div class="alert danger">远征失败：${esc(current.failed)}</div>` : ""}
    </section>`;
  }

  function storyPointOfInterestReminder() {
    const current = mapState();
    return POI_RULES.currentReminder(current.pointOfInterestReminder, {
      step: state.step, round: state.round, tileId: current.current
    });
  }

  function adjustStoryPointOfInterest(index, delta) {
    const reminder = storyPointOfInterestReminder();
    if (!reminder) return;
    const updated = POI_RULES.adjustResult(reminder, index, delta);
    if (!updated || updated.points[index]?.result === reminder.points[index]?.result) return;
    snapshot("手动修正兴趣点结果");
    mapState().pointOfInterestReminder = updated;
    addLog(`手动修正兴趣点结果：\n${storyStepReminderText()}`);
    save(true);
  }

  function storyStepReminderText() {
    const lines = [`进入故事步骤（第 ${state.round} 轮，时间 ${state.trackers.time}）。`, "阅读本轮故事段落，并检查时间事件。"];
    const reminder = storyPointOfInterestReminder();
    const kingdomName = state.kingdom === "POS" ? "巨石公国" : "沉没王国";
    for (const point of reminder?.points || []) {
      if (point.type === "number") {
        const automatic = reminder.modifier === null ? null : point.value + reminder.modifier;
        lines.push(point.result !== automatic
          ? `${kingdomName} · 兴趣点：${point.value} + ${reminder.modifier ?? "?"}${automatic === null ? "" : ` = ${automatic}`}，手动修正为 ${point.result}，查王国面板第 ${point.result} 项。`
          : point.result === null
          ? `${kingdomName} · 兴趣点：${point.value}，按当时探索牌顶修正后查表。`
          : `${kingdomName} · 兴趣点：${point.value} + ${reminder.modifier} = ${point.result}，查王国面板第 ${point.result} 项。`);
      } else {
        lines.push(`${kingdomName} · 兴趣点：${point.name}，查王国面板同名条目。`);
      }
      const result = POI_RULES.result(state.kingdom, point);
      if (result) lines.push(`${result.title}（${result.name}）：${result.text}`);
    }
    return lines.join("\n");
  }

  function storyPointOfInterestAction(result) {
    if (["Faraway Landslide", "A Distant Rumble"].includes(result?.name)) return "轮换 1";
    if (result?.name === "A Convenient Hideaway") return "威胁 −2";
    return "";
  }

  function executeStoryPointOfInterest(index) {
    const reminder = storyPointOfInterestReminder();
    if (!reminder || !Number.isInteger(index) || reminder.executed?.[index]) return;
    const result = POI_RULES.result(state.kingdom, reminder.points[index]);
    const action = storyPointOfInterestAction(result);
    if (!action) return;
    snapshot(`兴趣点：${action}`);
    if (action === "轮换 1") rotateDistrictWheel(mapState(), 1, 1, true);
    else changeThreat(-2);
    reminder.executed ||= [];
    reminder.executed[index] = true;
    addLog(`执行兴趣点「${result.title}」：${action}`);
    save(true);
  }

  function storyReminderPanel() {
    if (state.step !== 3) return "";
    const reminder = storyPointOfInterestReminder();
    const kingdomName = state.kingdom === "POS" ? "巨石公国" : "沉没王国";
    const points = (reminder?.points || []).map((point, index) => {
      const result = POI_RULES.result(state.kingdom, point);
      const action = storyPointOfInterestAction(result);
      const executed = reminder.executed?.[index] === true;
      const conditions = result?.text.split(/(?=DEVIL：|成功：|失败：)/).filter(Boolean) || [];
      const automatic = reminder.modifier === null ? null : point.value + reminder.modifier;
      const correction = point.result === automatic ? 0 : automatic === null ? null : point.result - automatic;
      const correctionText = correction === null ? "?" : correction < 0 ? `(${correction})` : correction;
      return `<article class="story-poi-block">
        <div class="story-section-heading"><h4>兴趣点</h4><span class="tiny">${esc(kingdomName)}</span></div>
        ${point.type === "number" ? `<div class="story-poi-calculation"><span class="tiny">板块数字 + 牌顶修正 + 手动修正</span>
          <div class="story-poi-calculation-row">
            <strong class="story-poi-formula">${esc(point.value)} + ${esc(reminder.modifier ?? "?")} + ${esc(correctionText)} = <output class="story-poi-value" aria-label="兴趣点结果" aria-live="polite">${esc(point.result ?? "?")}</output></strong>
            <div class="story-poi-adjustment" role="group" aria-label="手动修正兴趣点结果">
              <button type="button" class="small secondary" data-poi-index="${index}" data-poi-delta="-1" aria-label="兴趣点结果减一" ${executed || point.result !== null && point.result <= 1 ? "disabled" : ""}>−</button>
              <button type="button" class="small secondary" data-poi-index="${index}" data-poi-delta="1" aria-label="兴趣点结果加一" ${executed || point.result !== null && point.result >= 9 ? "disabled" : ""}>＋</button>
            </div>
          </div><span class="tiny">${point.result === null ? "按当时探索牌顶修正后查表，也可用 − / ＋ 手动设置结果" : `王国面板第 ${esc(point.result)} 项 · 可用 − / ＋ 修正`}</span></div>` : '<p class="tiny">按名称查找王国面板同名条目</p>'}
        <div class="story-poi-result"><h4>${esc(result?.title || point.name || "待确认结果")}</h4>${result ? `<p class="tiny story-poi-name">${esc(result.name)}</p>` : ""}
          ${conditions.map(text => `<p class="story-effect${text.startsWith("DEVIL") ? " story-condition" : ""}">${esc(text)}</p>`).join("")}
          ${action ? `<div class="toolbar"><button type="button" class="small" data-execute-poi="${index}" ${executed ? "disabled" : ""}>${executed ? "已执行" : `执行：${esc(action)}`}</button>${executed ? '<span class="tiny">可通过“撤销一步”恢复。</span>' : ""}</div>` : ""}
        </div>
      </article>`;
    }).join("");
    return `<section class="panel resolution story-reminder-panel" aria-label="故事步骤提醒">
      <div class="panel-header"><div><div class="eyebrow">STORY STEP</div><h3>故事步骤提醒</h3></div><span class="badge gold">第 ${esc(state.round)} 轮 · 时间 ${esc(state.trackers.time)}</span></div>
      <div class="story-section"><h4>本步处理</h4><ul><li>阅读本轮故事段落。</li><li>检查并结算当前时间事件。</li></ul></div>
      ${points || '<p class="tiny story-empty">本轮没有新的兴趣点需要结算。</p>'}
      <p class="tiny story-reminder-footer">全部结算完成后，点击下方“完成本轮”。</p>
    </section>`;
  }

  function cluesAndStoryPanel() {
    const current = mapState();
    const lastClue = current.exploration.lastClueResolution;
    const selectableMainKnights = state.knights.filter(knight => knight.memberType !== "squire");
    const clueKnights = clueAssignmentKnights();
    return `<section class="panel">
      <div class="panel-header"><div><div class="eyebrow">CLUES</div><h3>队伍线索</h3></div><span class="badge">自选未分配 ${state.trackers.unassignedClues}</span></div>
      <div class="fields">
        <label>主线骑士（可选）<select id="mainKnightSelect"><option value="">未指定</option>${selectableMainKnights.map(knight => `<option value="${esc(knight.id)}" ${knight.id === state.mainKnightId ? "selected" : ""}>${esc(knight.name)}</option>`).join("")}</select></label>
        <button id="autoAssignClueRequirements" type="button" class="secondary">自动分配可分配队员主次线索</button>
      </div>
      <label class="check"><input id="taskMode" type="checkbox" ${state.taskMode ? "checked" : ""}>任务模式（冲突与休息按骑士手册／故事段落人工确认）</label>
      ${lastClue ? `<div class="alert"><strong>最近自动线索：</strong>${directionName(lastClue.direction)}向 · ${clueName(lastClue.clueType)} · ${lastClue.recipients.length ? `${lastClue.recipients.map(esc).join("、")}各获得 1 枚` : "无人需求匹配"}</div>` : ""}
      ${pendingCluePanel()}
      ${clueKnights.map(knight => `<div class="clue-row">
        <div><select data-knight-name="${knight.id}">${memberOptions(knight)}</select>${knight.fivePlayerTarget && knight.primary ? `<span class="badge gold" title="五人模式：队长的目标线索，远征结束时需至少 4 枚">队长目标${esc(clueName(knight.primary))} ${Math.max(0, Number(knight.clues[knight.primary]) || 0)}/4</span>` : ""}</div>
        <div class="legend clue-records">${CLUES.map(([id, name, icon]) => `<span class="badge clue-record" title="${esc(name)}线索"><img class="clue-token-icon" src="${esc(icon)}" alt="${esc(name)}线索"><strong>${knight.clues[id]}</strong><button class="inline-step" data-clue="${knight.id}|${id}|-1">−</button><button class="inline-step" data-clue="${knight.id}|${id}|1">＋</button></span>`).join("")}</div>
        <div class="fields three">
          <label>主要需求<select data-requirement="${knight.id}|primary"><option value="">无</option>${CLUES.map(([id, name]) => `<option value="${id}" ${knight.primary === id ? "selected" : ""}>${name}</option>`).join("")}</select></label>
          <label>次要需求<select data-requirement="${knight.id}|secondary"><option value="">无</option>${CLUES.map(([id, name]) => `<option value="${id}" ${knight.secondary === id ? "selected" : ""}>${name}</option>`).join("")}</select></label>
          <label>任务需求<select data-requirement="${knight.id}|task"><option value="">无</option>${CLUES.map(([id, name]) => `<option value="${id}" ${knight.task === id ? "selected" : ""}>${name}</option>`).join("")}</select></label>
        </div>
      </div>`).join("")}
    </section>`;
  }

  function effectMarkersFor(exp, slotKey) {
    const records = exp.effectMarkers?.[slotKey];
    return Array.isArray(records) ? records : [];
  }

  function effectMarkerLayer(exp, slotKey) {
    return `<div class="effect-card-markers">${effectMarkersFor(exp, slotKey).map((marker, index) => {
      const { x, y } = effectMarkerPosition(marker, index);
      const label = TILE_MARKERS.find(([id]) => id === marker.type)?.[1] || marker.type;
      return `<button type="button" class="effect-card-marker" data-effect-marker="${esc(marker.id)}" data-effect-slot="${esc(slotKey)}"
        data-remove-effect-marker="${esc(marker.id)}" data-marker-x="${x}" data-marker-y="${y}"
        style="left:${x}%;top:${y}%" title="${esc(label)}（可拖动，点击移除）" aria-label="${esc(label)}标记，可拖动，点击移除">
        ${tokenImage(markerToken(marker.type), label, "effect-marker-token")}
      </button>`;
    }).join("")}</div>`;
  }

  function effectCardControls(slotKey) {
    return `<div class="effect-card-controls">
      <select data-effect-marker-select="${esc(slotKey)}" aria-label="选择效果牌标记">
        ${TILE_MARKERS.map(([id, name]) => `<option value="${id}" ${id === "generic" ? "selected" : ""}>${esc(name.replace(/(?:标记|线索)$/, ""))}</option>`).join("")}
      </select>
      <button type="button" class="small secondary" data-add-effect-marker="${esc(slotKey)}">添加</button>
      <button type="button" class="small danger" data-discard-effect="${esc(slotKey)}">弃置</button>
    </div>`;
  }

  function placedEffectCard(item, slotKey) {
    const exp = mapState().exploration;
    return `<div class="effect-card-stage" style='${cardStyle(item.image, "face")}'>
      <div class="rule-card" role="img" aria-label="${esc(item.name)}" title="${esc(item.name)}" style='${cardStyle(item.image, "face")}'></div>
      ${effectMarkerLayer(exp, slotKey)}
    </div>${effectCardControls(slotKey)}`;
  }

  function bindCardPreviews() {
    let dialog = document.getElementById("cardPreviewDialog");
    if (!dialog) {
      dialog = document.createElement("dialog");
      dialog.id = "cardPreviewDialog";
      dialog.className = "card-preview-dialog";
      dialog.setAttribute("aria-label", "卡牌大图");
      dialog.innerHTML = '<div class="card-preview-bar"><strong>卡牌大图</strong><button type="button" class="small secondary">关闭</button></div><div class="card-preview-content"></div>';
      document.body.appendChild(dialog);
      dialog.querySelector("button").addEventListener("click", () => dialog.close());
      dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
    }
    $$("#app .rule-card, #app .mercenary-card-image").forEach(source => {
      source.setAttribute("role", "button");
      source.setAttribute("tabindex", "0");
      source.setAttribute("aria-label", `查看${source.getAttribute("alt") || source.getAttribute("aria-label") || "卡牌"}大图`);
      source.title = "点击查看大图";
      const open = event => {
        event.stopPropagation();
        const content = dialog.querySelector(".card-preview-content");
        const preview = source.cloneNode(false);
        preview.removeAttribute("tabindex");
        preview.removeAttribute("role");
        preview.removeAttribute("id");
        preview.className = source.matches("img") ? "card-preview-image" : "rule-card card-preview-image";
        content.replaceChildren(preview);
        dialog.showModal();
      };
      source.addEventListener("click", open);
      source.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(event); }
      });
    });
  }

  function kingdomEffectPlacements() {
    const zones = KINGDOM_PANEL_ZONES[state.kingdom];
    if (!zones) return "";
    const exp = mapState().exploration;
    const placements = exp.activeEffect
      ? [{ cardId: exp.activeEffect, label: "激活效果", zone: zones.active, kind: "active" }]
      : [];
    return placements.map(placement => {
      const item = card(placement.cardId);
      if (!item) return "";
      return `<figure class="kingdom-effect-placement ${placement.kind}" style="--zone-x:${placement.zone.x}%;--zone-y:${placement.zone.y}%;--zone-width:${placement.zone.width}%" title="${esc(placement.label)} · ${esc(item.name)}">
        ${placedEffectCard(item, "active")}
      </figure>`;
    }).join("");
  }

  function kingdomDistrictRail() {
    const exp = mapState().exploration;
    return `<aside class="kingdom-district-rail" aria-label="地区探索效果">
      ${rules().districts.map(district => {
        const item = card(exp.districtEffects[district.id]);
        return `<section class="kingdom-district-slot ${item ? "occupied" : "empty"}">
          <div class="kingdom-district-slot-label"><span>${esc(district.name.split(/\s+/)[0])}</span></div>
          ${item
            ? placedEffectCard(item, `district:${district.id}`)
            : '<div class="kingdom-district-empty"><span>地区效果</span><strong>空</strong></div>'}
        </section>`;
      }).join("")}
    </aside>`;
  }

  function kingdomMonsterWheelTokens() {
    const zones = KINGDOM_PANEL_ZONES[state.kingdom]?.monsterSlots || {};
    const current = mapState();
    ensureDistrictWheel(current, state.kingdom);
    return rules().districts.map(district => {
      const monsterId = current.districtWheel[district.id];
      const zone = zones[district.id];
      if (!monsterId || !zone) return "";
      const monster = DATA.monsters.find(item => item.id === monsterId);
      const source = monsterToken(monsterId);
      const configuredLevel = Number(current.districtWheelLevels[district.id]);
      const level = Number.isFinite(configuredLevel) && configuredLevel > 0 ? configuredLevel : 1;
      const conflictLocation = String(current.districtWheelLocations[district.id] || "");
      const label = `${district.name} · ${monsterLabel(monster) || monsterId} · ${monsterRank(monster)} · 等级 ${level}${conflictLocation ? ` · 冲突地点：${conflictLocation}` : ""}`;
      return `<button type="button" class="kingdom-monster-wheel-token" data-wheel-monster="${esc(monsterId)}" data-wheel-district="${esc(district.id)}" data-wheel-level="${level}" data-wheel-location="${esc(conflictLocation)}" style="--token-x:${zone.x}%;--token-y:${zone.y}%;--token-width:${zone.width}%" aria-label="${esc(label)}，选择进入遭遇或冲突" title="${esc(label)} · 点击进入遭遇或冲突">
        ${source ? `<img src="${esc(source)}" alt="">` : `<span class="kingdom-monster-wheel-fallback">${esc((monsterLabel(monster) || "?").slice(0, 1))}</span>`}
      </button>`;
    }).join("");
  }

  function kingdomWheelRotateButton() {
    const zone = KINGDOM_PANEL_ZONES[state.kingdom]?.wheelCenter;
    if (!zone) return "";
    return `<button type="button" class="kingdom-wheel-rotate" data-rotate-wheel-once style="--rotate-x:${zone.x}%;--rotate-y:${zone.y}%" aria-label="地区轮盘顺时针轮换一格" title="顺时针轮换一格"><span aria-hidden="true">↻</span></button>`;
  }

  function kingdomBoardMarkers() {
    const markers = Array.isArray(mapState().kingdomMarkers) ? mapState().kingdomMarkers : [];
    return markers.map(marker => {
      const source = markerToken(marker.type);
      const label = TILE_MARKERS.find(([id]) => id === marker.type)?.[1] || marker.type;
      const x = clamp(Number(marker.x) || 50, 2, 98);
      const y = clamp(Number(marker.y) || 50, 2, 98);
      return `<button type="button" class="kingdom-board-marker" data-kingdom-marker="${esc(marker.id)}" data-marker-x="${x}" data-marker-y="${y}" style="left:${x}%;top:${y}%" title="${esc(label)}（可拖动，点击移除）" aria-label="${esc(label)}标记，可拖动，点击移除">
        ${source
          ? `<img class="kingdom-board-marker-image" src="${esc(source)}" alt="${esc(label)}" draggable="false">`
          : `<span class="kingdom-board-marker-fallback">${esc(label.slice(0, 1) || "?")}</span>`}
      </button>`;
    }).join("");
  }

  function kingdomMarkerToolbar() {
    return `<div class="kingdom-marker-toolbar">
      <strong>王国版图标记</strong>
      <select data-kingdom-marker-select aria-label="选择王国版图标记">
        ${TILE_MARKERS.map(([id, name]) => `<option value="${id}">${esc(name.replace(/(?:标记|线索)$/, ""))}</option>`).join("")}
      </select>
      <button type="button" class="small secondary" data-add-kingdom-marker>添加</button>
    </div>`;
  }

  function kingdomBoardScene(panel) {
    return `<div class="kingdom-board-scene">
      <img src="${esc(panel)}" alt="${esc(kingdomData().label)}王国面板">
      ${kingdomMonsterWheelTokens()}
      ${kingdomWheelRotateButton()}
      ${kingdomEffectPlacements()}
      ${kingdomBoardMarkers()}
    </div>`;
  }

  function kingdomBoardLayout(panel) {
    return `<div class="kingdom-board-layout">
      <div class="kingdom-board-main">
        ${kingdomMarkerToolbar()}
        ${kingdomBoardScene(panel)}
      </div>
      ${kingdomDistrictRail()}
    </div>`;
  }

  function kingdomPanel() {
    const panel = rules().panel;
    if (!panel) return "";
    return `<details id="kingdomPanelDetails" class="kingdom-panel-section" ${kingdomPanelExpanded ? "open" : ""}>
      <summary>
        <span><span class="eyebrow">KINGDOM PANEL</span><strong>${esc(kingdomData().label)} · 王国面板</strong></span>
        <span class="kingdom-panel-toggle-copy"><span class="tiny">点击展开或折叠</span><span class="kingdom-panel-chevron" aria-hidden="true">⌄</span></span>
      </summary>
      <div class="kingdom-panel-inline">${kingdomBoardLayout(panel)}</div>
    </details>
    <dialog id="kingdomPanelDialog" class="kingdom-board-dialog">
      <div class="kingdom-dialog-bar">
        <strong>${esc(kingdomData().label)} · 王国面板</strong>
        <button id="closeKingdomPanel" class="small secondary" type="button">关闭</button>
      </div>
      ${kingdomBoardLayout(panel)}
    </dialog>
    <dialog id="kingdomMonsterActionDialog" class="kingdom-monster-action-dialog">
      <div class="kingdom-monster-action-heading">
        <div><span class="eyebrow">MONSTER ACTION</span><h3 data-wheel-action-title>选择怪物行动</h3></div>
        <button type="button" class="small secondary" data-close-wheel-action>关闭</button>
      </div>
      <p class="muted" data-wheel-action-detail></p>
      <div class="kingdom-monster-action-buttons">
        <button type="button" class="primary" data-wheel-monster-action="encounter">进入遭遇</button>
        <button type="button" class="secondary" data-wheel-monster-action="conflict">进入冲突</button>
      </div>
    </dialog>`;
  }

  function partyOverviewPanel() {
    const party = campaignParty();
    const clueKnights = clueAssignmentKnights();
    const memberFor = knight => party.find(member =>
      member.id === knight.sheetId
      || member.sheetId === knight.sheetId
      || (!knight.sheetId && member.name === knight.name)
    );
    const resourceView = knight => {
      const selected = state.taskMode && knight.task
        ? [[knight.task, "任务"]]
        : [[knight.primary, "主要"], [knight.secondary, "次要"]].filter(([id]) => id);
      const resources = selected.length
        ? selected.filter(([id], index, items) => items.findIndex(([other]) => other === id) === index)
        : CLUES.map(([id]) => [id, ""]);
      return resources.map(([id, role]) => {
        const clue = CLUES.find(([clueId]) => clueId === id);
        const label = clue?.[1] || id;
        const icon = clue?.[2] || "";
        const amount = Number(knight.clues[id]) || 0;
        const roleShort = role === "主要" ? "主" : role === "次要" ? "次" : role === "任务" ? "任" : "";
        return `<span class="party-resource resource-${esc(id)}" title="${role ? `${role}需求 · ` : ""}${esc(label)}">
          <span class="party-resource-adjust">
            <span class="party-resource-label">
              <span class="party-resource-role" aria-label="${role || "线索"}">${roleShort}</span>
              ${icon ? `<img class="clue-token-icon" src="${esc(icon)}" alt="${esc(label)}线索">` : ""}
            </span>
            <button type="button" class="party-resource-step" data-clue="${knight.id}|${id}|-1" aria-label="${esc(knight.name)}${role || label}线索减一" ${amount <= 0 ? "disabled" : ""}>−</button>
            <strong>${amount}</strong>
            <button type="button" class="party-resource-step" data-clue="${knight.id}|${id}|1" aria-label="${esc(knight.name)}${role || label}线索加一">＋</button>
          </span>
        </span>`;
      }).join("");
    };
    return `<section class="party-overview" aria-label="当前出征队伍">
      <div class="party-overview-heading">
        <div><div class="eyebrow">EXPEDITION PARTY</div><h3>当前出征队伍</h3></div>
        <div class="legend"><span class="badge">${clueKnights.length} 条线索记录</span><span class="badge gold">自选线索 ${state.trackers.unassignedClues}</span></div>
      </div>
      <div class="party-roster" style="--party-records:${Math.max(1, clueKnights.length)}">
        ${clueKnights.map(knight => {
          const member = memberFor(knight);
          const portraitId = member?.type === "squire" ? member.squireId : member?.knightId;
          return `<article class="party-member">
            <div class="party-portrait">
              ${portraitId ? `<img src="/assets/heroes/${esc(portraitId)}-avatar.jpg?v=story-1" alt="${esc(knight.name)}立绘" loading="lazy">` : `<span aria-hidden="true">${esc(knight.name.slice(0, 1) || "?")}</span>`}
            </div>
            <div class="party-member-info">
              <strong title="${esc(knight.name)}">${esc(knight.name)}</strong>
            </div>
            <div class="party-resources">${resourceView(knight)}</div>
          </article>`;
        }).join("")}
      </div>
    </section>`;
  }

  function tracksPanel() {
    return window.KFMapView.renderDelveTracks({
      state,
      data: DATA,
      limits: rules().limits,
      interactive: true,
      maxNoteLength: TRACK_NOTE_MAX_LENGTH,
    });
  }

  function roundStepAction() {
    if (state.step === 0) return { label: "先选择旅行方式", disabled: true };
    if (state.step === 1) return { label: "完成王国板块结算", disabled: true };
    if (state.step === 2) {
      const exp = mapState().exploration;
      if (state.mercenaries.pendingAction) return { label: "先完成盗贼选牌", disabled: true };
      if (exp.littleSerChoice) return { label: "先完成小猴子选牌", disabled: true };
      if (exp.current) return { label: "先结算探索牌", disabled: true };
      if (exp.resolvedRound === state.round) return { label: "进入故事步骤", disabled: false };
      return { label: exp.current ? "先结算探索牌" : "先抽取探索牌", disabled: true };
    }
    return { label: "完成本轮", disabled: false };
  }

  function render() {
    const current = mapState();
    // Read the camera before the rebuild: the tween has to stop on the frame that is actually on
    // screen, and the anchor point can only be measured while the old stage is still mounted.
    stopMapViewTween();
    const previousView = captureMapView();
    const sidebarScrollTop = $(".sidebar-scroll")?.scrollTop || 0;
    if (!TOOL_TABS.some(([id]) => id === activeTool)) activeTool = STEP_TOOL[state.step] || "tile";

    $("#campaignKingdom").textContent = state.kingdom === "POS" ? "石之公国" : "沉没王国";
    $("#undoButton").disabled = !current.history.length;
    const toolTabs = TOOL_TABS.map(([id, label]) => `<button id="tool-tab-${id}" type="button" role="tab" data-tool-tab="${id}" aria-controls="tool-panel-${id}" aria-selected="${activeTool === id}" tabindex="${activeTool === id ? "0" : "-1"}" class="${activeTool === id ? "active" : ""}">${label}</button>`).join("");
    const toolPanel = (id, content) => `<div id="tool-panel-${id}" class="tool-panel stack" role="tabpanel" aria-labelledby="tool-tab-${id}" data-tool-panel="${id}" tabindex="0" ${activeTool === id ? "" : "hidden"}>${content}</div>`;

    const stepAction = roundStepAction();
    const outlineKey = [
      ["selected", "当前选中"], ["legal", "可前往探索"],
      ["revealed", "已揭示未探索"], ["random", "本次随机展示"], ["drop-target", "标记放置目标"]
    ].map(([kind, label]) => `<li><span class="map-outline-swatch ${kind}" aria-hidden="true"></span>${label}</li>`).join("");
    $("#app").innerHTML = `<div class="host-layout">
      <div class="map-column stack">
        <div class="delve-tracks-sticky">${tracksPanel()}</div>
        ${current.fog.active && current.fog.started ? `<section class="panel"><div class="panel-header"><h3>弥雾路径</h3></div>${fogBoard(current.fog)}</section>` : ""}
        <section class="panel map-shell">
          <div class="map-heading">
            <div class="map-title">
              <div class="eyebrow">KINGDOM MAP · ROUND ${state.round}</div>
              <h2>${esc(kingdomData().label)}</h2>
              <details class="map-outline-legend-compact">
                <summary>外框图例</summary>
                <ul aria-label="板块外框图例">${outlineKey}</ul>
              </details>
            </div>
            <div class="map-outline-legend">
              <strong>外框</strong>
              <ul aria-label="板块外框图例">${outlineKey}</ul>
            </div>
            <div class="toolbar map-actions" aria-label="地图视图控制">
              <button class="small secondary" data-zoom="-0.2">缩小</button>
              <span class="badge zoom-badge">${Math.round(current.zoom * 100)}%</span>
              <button class="small secondary" data-zoom="0.2">放大</button>
              <input class="map-zoom-slider" type="range" min="${MAP_ZOOM_MIN * 100}" max="${MAP_ZOOM_MAX * 100}" step="1" value="${Math.round(current.zoom * 100)}" data-zoom-slider aria-label="地图缩放比例" title="拖动调节地图缩放比例">
              <button id="fitMap" class="small secondary">适合窗口</button>
              <button id="toggleAll" class="small secondary">${current.showAll ? "返回探索地图" : "预览全图"}</button>
              <button id="openKingdomPanelToolbar" class="small secondary">查看王国面板</button>
            </div>
          </div>
          <div class="map-workspace has-marker-palette">
            <section class="map-board" aria-label="王国地图" style="--map-fog-zoom:${current.zoom}"><div class="map-canvas" style="width:${current.zoom * 100}%">${mapSvg()}</div></section>
            ${markerPalette()}
          </div>
        </section>
        ${partyOverviewPanel()}
        ${kingdomPanel()}
      </div>

      <div class="host-sidebar">
        <section class="panel history-panel" aria-label="最近记录与流程控制">
          <div class="history-actions">
            <details class="history-details">
              <summary><span><span class="eyebrow">SETTLEMENT HISTORY</span><strong>最近记录</strong></span><span class="tiny">${state.log.length} 条</span></summary>
              <div class="list">${state.log.slice(0, 8).map(item => `<div class="list-row"><span>${esc(window.KFMonsterLabels?.text(item.text) ?? item.text)}</span><time class="tiny">${new Date(item.at).toLocaleTimeString()}</time></div>`).join("") || '<span class="muted">暂无结算记录</span>'}</div>
            </details>
            <button id="nextStep" ${stepAction.disabled ? "disabled" : ""}>${stepAction.label}</button>
          </div>
        </section>

        <aside class="sidebar-scroll stack" aria-label="主持工具">
          ${state.step === 3 ? `<div class="sidebar-priority">${storyReminderPanel()}</div>` : ""}
          ${current.tileResolution ? `<div class="sidebar-priority">${tileResolutionPanel()}</div>` : ""}
          ${current.fog.active ? `<div class="sidebar-priority">${fogPanel()}</div>` : ""}
          <section class="tool-deck" aria-label="主持工具组">
            <div class="tool-deck-heading">
              <div><div class="eyebrow">HOST CONSOLE</div><h3>主持工具</h3></div>
              <span class="badge gold">第 ${state.round} 轮 · ${esc(STEPS[state.step])}</span>
            </div>
            <div class="tool-tabs" role="tablist" aria-label="主持工具">${toolTabs}</div>
            ${toolPanel("travel", `${travelPanel()}${current.fog.active ? "" : fogPanel()}`)}
            ${toolPanel("exploration", explorationToolsPanel())}
            ${toolPanel("tile", `${selectedTilePanel()}${markerPanel()}${showKingdomTilesPanel()}`)}
            ${toolPanel("encounter", wheelAndMonsterPanel())}
            ${toolPanel("mercenary", mercenaryPanel())}
            ${toolPanel("party", cluesAndStoryPanel())}
          </section>
        </aside>
      </div>
    </div>`;
    $("#app").inert = Boolean(current.backtrackPlayback);
    lastMapGeometry = window.KFMapView?.stageGeometry?.(state, DATA) || null;
    bind();
    bindCardPreviews();
    scheduleBacktrack();
    const sidebar = $(".sidebar-scroll");
    const focusStory = focusStoryReminder && state.step === 3;
    focusStoryReminder = false;
    if (sidebar) sidebar.scrollTop = focusStory ? 0 : sidebarScrollTop;
    if (focusStory) $(".story-reminder-panel")?.scrollIntoView({ block: "nearest" });
    if (kingdomPanelDialogOpen) openKingdomPanelDialog();
    const board = $(".map-board");
    board.scrollLeft = current.scrollLeft || 0;
    board.scrollTop = current.scrollTop || 0;
    restoreMapViewAnchor(previousView, board);
    applyPartyTokenSize();
    scheduleMapFocus();
  }

  function renderLegacy() {
    const current = mapState();
    const selected = tile(current.selected);
    $("#campaignKingdom").textContent = state.kingdom === "POS" ? "石之公国" : "沉没王国";
    $("#undoButton").disabled = !current.history.length;
    $("#app").innerHTML = `<div class="stack">
      <section class="panel">
        <div class="panel-header">
          <div><div class="eyebrow">TTS FIXED GEOMETRY · ROUND ${state.round}</div><h2>${esc(kingdomData().label)}</h2><p class="muted">保持 TTS 3.06 单位基准尺寸、原坐标和原方向。全图预览只供参考，不改变探索状态。</p></div>
          <div class="toolbar">
            <button class="small secondary" data-zoom="-0.2">缩小</button>
            <span class="badge zoom-badge">${Math.round(current.zoom * 100)}%</span>
            <button class="small secondary" data-zoom="0.2">放大</button>
            <input class="map-zoom-slider" type="range" min="${MAP_ZOOM_MIN * 100}" max="${MAP_ZOOM_MAX * 100}" step="1" value="${Math.round(current.zoom * 100)}" data-zoom-slider aria-label="地图缩放比例" title="拖动调节地图缩放比例">
            <button id="fitMap" class="small secondary">适合窗口</button>
            <button id="toggleAll" class="small secondary">${current.showAll ? "返回探索地图" : "预览全图"}</button>
          </div>
        </div>
        <div class="legend">
          <span class="badge gold">当前 ${esc(tileLabel(tile(current.current)))}</span>
          <span class="badge green">已探索 ${Object.values(current.tileState).filter(value => value === "explored").length}</span>
          <span class="badge">已揭示未探索 ${Object.values(current.tileState).filter(value => value === "revealed").length}</span>
          <span class="badge">已生成 ${current.placed.length} / ${kingdomData().tiles.length}</span>
          <span class="badge">所选 ${esc(tileLabel(selected))}</span>
        </div>
      </section>
      <div class="layout">
        <div class="stack">
          ${current.fog.active && current.fog.started ? fogBoard(current.fog) : ""}
          <div class="map-workspace">
            <section class="map-board" style="--map-fog-zoom:${current.zoom}"><div class="map-canvas" style="width:${current.zoom * 100}%">${mapSvg()}</div></section>
          </div>
          ${kingdomPanel()}
          ${tracksPanel()}
          ${state.step === 0 ? travelPanel() : ""}
          ${tileResolutionPanel()}
           ${state.step === 2 ? explorationToolsPanel() : ""}
          ${mercenaryPanel()}
          ${state.step === 3 ? `${storyReminderPanel()}${cluesAndStoryPanel()}` : ""}
          <section class="panel">
            <div class="panel-header"><div><div class="eyebrow">SETTLEMENT HISTORY</div><h3>最近记录</h3></div><button id="nextStep" class="small">${state.step === 3 ? "完成本轮" : "进入下一步"}</button></div>
            <div class="list">${state.log.slice(0, 8).map(item => `<div class="list-row"><span>${esc(window.KFMonsterLabels?.text(item.text) ?? item.text)}</span><time class="tiny">${new Date(item.at).toLocaleTimeString()}</time></div>`).join("") || '<span class="muted">暂无结算记录</span>'}</div>
          </section>
        </div>
        <aside class="stack side">
          ${selectedTilePanel()}
          ${markerPanel()}
          ${wheelAndMonsterPanel()}
          ${fogPanel()}
          ${state.step !== 2 ? explorationToolsPanel() : ""}
          ${state.step !== 3 ? cluesAndStoryPanel() : ""}
        </aside>
      </div>
    </div>`;
    bind();
    bindCardPreviews();
    if (kingdomPanelDialogOpen) openKingdomPanelDialog();
    const board = $(".map-board");
    board.scrollLeft = current.scrollLeft || 0;
    board.scrollTop = current.scrollTop || 0;
    applyPartyTokenSize();
  }

  function readResolutionFields() {
    const pending = mapState().tileResolution;
    if (!pending) return;
    const values = {
      backTime: "#backTime", backThreat: "#backThreat", backClues: "#backClues",
      backFogIntensity: "#backFogIntensity",
      spawnTileId: "#threatSevenSpawnTile"
    };
    for (const [key, selector] of Object.entries(values)) {
      const input = $(selector);
      if (!input) continue;
      pending[key] = input.type === "number" ? Number(input.value) : input.value.trim();
    }
  }

  function safeShuffleExploration() {
    const exp = mapState().exploration;
    exp.deck = shuffle(exp.deck);
    let attempts = 0;
    while (card(exp.deck[0])?.special && attempts < exp.deck.length * 3) {
      exp.deck = shuffle(exp.deck);
      attempts += 1;
    }
  }

  function drawExplorationCard(force = false) {
    const current = mapState();
    const exp = current.exploration;
    if (!force && state.step !== 2) return toast("请先进入探索步骤");
    if (state.mercenaries.pendingAction) return toast("请先完成盗贼探索牌选择");
    if (exp.littleSerChoice) return toast("请先完成小猴子选牌");
    if (scoutingState(exp).reordering) return toast("请先确认或取消斥候牌序调整");
    if (!force && exp.resolvedRound === state.round) return toast("本轮探索步骤已经完成");
    if (exp.current) return toast("请先结算当前探索牌");
    if (!exp.deck.length) {
      current.failed = "探索牌组为空";
      return save(true);
    }
    const monkeyActive = exp.littleSer && state.knights.some(knight => knight.memberType !== "squire" && knight.knightId === "ser-sonch");
    if (monkeyActive && exp.deck.length < 2) return toast("小猴子效果需要至少两张探索牌；请先移除小猴子或补充牌组");
    snapshot(force ? "强制抽取探索牌" : "抽取探索牌");
    if (monkeyActive) {
      exp.littleSerChoice = { drawn: exp.deck.slice(0, 2), force };
      exp.peek = false;
      clearScoutingPeek(exp);
      addLog("小猴子：抽取两张探索牌，等待选择");
      return save(true);
    }
    exp.current = exp.deck.shift();
    exp.forcedCurrent = force;
    exp.peek = false;
    clearScoutingPeek(exp);
    if (force) addLog("强制抽取探索牌");
    save(true);
  }

  function chooseLittleSerCard(index) {
    const exp = mapState().exploration;
    const pending = exp.littleSerChoice;
    if (!pending || ![0, 1].includes(index) || pending.drawn.some((id, i) => exp.deck[i] !== id)) return toast("探索牌组已变化，无法完成选牌");
    snapshot("小猴子选择探索牌");
    exp.deck.splice(0, 2);
    exp.current = pending.drawn[index];
    exp.deck.push(pending.drawn[1 - index]);
    exp.forcedCurrent = pending.force === true;
    exp.littleSerChoice = null;
    addLog(`小猴子：选择 ${card(exp.current)?.name || exp.current} 结算，另一张置于牌底`);
    save(true);
  }

  // Drag a marker from the palette onto the map, move a placed marker anywhere on the map, or
  // drop it back on the palette to remove it. Passage markers snap to the nearest passage between
  // two tiles; tile markers land on the tile under the pointer.
  function bindMarkerDrag(board, current) {
    const palette = $(".marker-palette");
    const view = window.KFMapView;
    if (!board || !palette || !view?.stageGeometry) return;
    let drag = null;
    const pathLabel = type => PATH_MARKERS.find(([id]) => id === type)?.[1] || type;
    const inside = (rect, x, y) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;

    const dropTarget = (spec, clientX, clientY) => {
      if (inside(palette.getBoundingClientRect(), clientX, clientY)) return { palette: true };
      const stage = board.querySelector(".map-stage");
      const geometry = view.stageGeometry(state, DATA);
      if (!stage || !geometry || !inside(board.getBoundingClientRect(), clientX, clientY)) return {};
      const rect = stage.getBoundingClientRect();
      const point = {
        x: geometry.minX + (clientX - rect.left) / rect.width * geometry.worldWidth,
        y: geometry.minY + (clientY - rect.top) / rect.height * geometry.worldHeight
      };
      if (spec.kind === "path") {
        return { geometry, stage, point, passage: view.nearestPassage(view.mapPassages(state, DATA, geometry), point, PASSAGE_SNAP_UNITS) };
      }
      return { geometry, stage, point, box: view.tileAtWorld(geometry, point) };
    };

    const clearHints = () => {
      board.querySelectorAll(".map-passage-hint").forEach(node => node.remove());
      board.querySelectorAll(".marker-drop-target").forEach(node => node.classList.remove("marker-drop-target"));
      palette.classList.remove("delete-ready", "delete-target");
      drag?.ghost.classList.remove("will-delete");
    };

    const showHints = target => {
      clearHints();
      // A marker that is already on the map can be dragged back onto the palette to delete it, so
      // the palette turns into a red trash target for the whole drag (not only once the pointer is
      // over it).
      if (drag.existingId) palette.classList.add("delete-ready");
      if (target.palette) {
        if (drag.existingId) {
          palette.classList.add("delete-target");
          drag.ghost.classList.add("will-delete");
        }
        return;
      }
      if (target.passage) {
        const hint = document.createElement("span");
        hint.className = "map-passage-hint";
        hint.style.left = `${(target.passage.x - target.geometry.minX) / target.geometry.worldWidth * 100}%`;
        hint.style.top = `${(target.passage.y - target.geometry.minY) / target.geometry.worldHeight * 100}%`;
        hint.style.setProperty("--marker-size", `${view.MARKER_TOKEN_UNITS / target.geometry.worldWidth * 100}%`);
        target.stage.querySelector(".map-marker-layer")?.append(hint);
      }
      if (target.box) {
        [...board.querySelectorAll("[data-tile]")].find(node => node.dataset.tile === target.box.item.id)
          ?.classList.add("marker-drop-target");
      }
    };

    // Edge scrolling walks a marker across a map that is larger than the board. The palette
    // sits flush against the board's right edge, so a marker picked up there crosses that
    // edge on the way in: scrolling on entry yanked the map sideways before the host had
    // even picked a target. Only start scrolling once the pointer has been over the board
    // proper (or the drag never left the board to begin with).
    const autoScroll = (clientX, clientY) => {
      const rect = board.getBoundingClientRect();
      const edge = 28;
      if (!inside(rect, clientX, clientY)) return;
      if (!drag.edgeScrollArmed) {
        const overBoard = clientX > rect.left + edge && clientX < rect.right - edge
          && clientY > rect.top + edge && clientY < rect.bottom - edge;
        if (!overBoard && !drag.startedInBoard) return;
        drag.edgeScrollArmed = true;
      }
      if (clientX < rect.left + edge) board.scrollLeft -= 14;
      else if (clientX > rect.right - edge) board.scrollLeft += 14;
      if (clientY < rect.top + edge) board.scrollTop -= 14;
      else if (clientY > rect.bottom - edge) board.scrollTop += 14;
    };

    const begin = (event, handle, spec) => {
      if (event.button !== 0 || drag) return;
      event.preventDefault();
      event.stopPropagation();
      const ghost = document.createElement(spec.type === "custom" ? "span" : "img");
      ghost.className = `marker-drag-ghost${spec.type === "custom" ? " custom-marker-token" : ""}`;
      if (spec.type === "custom") ghost.textContent = customMarkerText(spec.text) || "自定义标记";
      else {
        ghost.src = markerToken(spec.type);
        ghost.alt = "";
      }
      ghost.hidden = true;
      document.body.append(ghost);
      handle.setPointerCapture(event.pointerId);
      drag = {
        ...spec,
        handle,
        ghost,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
        startedInBoard: inside(board.getBoundingClientRect(), event.clientX, event.clientY),
        edgeScrollArmed: false
      };
    };

    const move = event => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      event.preventDefault();
      if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 4) return;
      drag.moved = true;
      drag.source?.classList.add("drag-source");
      drag.ghost.hidden = false;
      drag.ghost.style.left = `${event.clientX}px`;
      drag.ghost.style.top = `${event.clientY}px`;
      autoScroll(event.clientX, event.clientY);
      showHints(dropTarget(drag, event.clientX, event.clientY));
    };

    const applyDrop = (spec, target) => {
      const label = spec.kind === "path" || spec.kind === "free-path"
        ? pathLabel(spec.type)
        : tileMarkerLabel({ type: spec.type, text: spec.text });
      if (target.palette) {
        if (!spec.existingId) return;
        snapshot(`删除标记：${label}`);
        removeMapMarker(current, spec.kind === "tile" ? "tile" : "path", spec.existingId);
        addLog(`删除地图标记：${label}`);
        keepMapViewOnce = true;
        return save(true);
      }
      if (spec.kind === "path") {
        const passage = target.passage;
        if (!passage) return toast(target.geometry ? "请把门、弥雾或阻挡拖到两张板块之间的通道上" : "请拖到地图上放置");
        const existing = spec.existingId ? current.pathMarkers.find(item => item.id === spec.existingId) : null;
        if (existing?.to && pathKey(existing.from, existing.to) === pathKey(passage.a, passage.b)) return;
        if (DOOR_MARKER_TYPES.includes(spec.type) && passageHasDoor(current, passage.a, passage.b, spec.existingId)) {
          return toast("这条路径已被装甲门拦阻，按规则新的装甲门直接弃置");
        }
        snapshot(`${spec.existingId ? "移动" : "放置"}${label}`);
        placePathMarker(current, spec.type, passage, spec.existingId);
        addLog(`${spec.existingId ? "移动" : "放置"}${label}：${tileLabel(tile(passage.a))} ↔ ${tileLabel(tile(passage.b))}`);
        keepMapViewOnce = true;
        return save(true);
      }
      if (!target.box) return toast(target.geometry ? "请把标记拖到地图板块上" : "请拖到地图上放置");
      const tileId = target.box.item.id;
      const position = view.worldToTileLocal(target.box, target.point);
      snapshot(`${spec.existingId ? "移动" : "放置"}${label}`);
      if (spec.kind === "free-path") {
        const marker = current.pathMarkers.find(item => item.id === spec.existingId);
        if (marker && !marker.to) {
          marker.from = tileId;
          marker.positions = { [tileId]: position };
        }
      } else {
        placeTileMarker(current, spec.type, tileId, position, spec.existingId, spec.text);
        if (!spec.existingId) addLog(`放置${label}：${tileLabel(tile(tileId))}`);
      }
      keepMapViewOnce = true;
      return save(true);
    };

    const finish = (event, cancelled = false) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      event.preventDefault();
      event.stopPropagation();
      const finished = drag;
      clearHints();
      drag = null;
      finished.ghost.remove();
      finished.source?.classList.remove("drag-source");
      if (finished.handle.hasPointerCapture?.(event.pointerId)) finished.handle.releasePointerCapture(event.pointerId);
      if (cancelled) return;
      if (!finished.moved) {
        if (!finished.existingId) toast("按住标记拖到地图上放置");
        return;
      }
      applyDrop(finished, dropTarget(finished, event.clientX, event.clientY));
    };

    palette.addEventListener("pointerdown", event => {
      const item = event.target.closest("[data-palette-marker]");
      if (!item) return;
      const type = item.dataset.paletteMarker;
      begin(event, item, { type, kind: PASSAGE_MARKER_TYPES.includes(type) ? "path" : "tile", existingId: "" });
    });
    board.addEventListener("pointerdown", event => {
      const node = event.target.closest("[data-map-marker]");
      if (!node) return;
      const kind = node.dataset.markerKind;
      const id = node.dataset.mapMarker;
      const marker = (kind === "path" ? current.pathMarkers : current.tileMarkers).find(item => item.id === id);
      if (!marker) return;
      const dragKind = kind === "tile" ? "tile" : PASSAGE_MARKER_TYPES.includes(marker.type) ? "path" : "free-path";
      begin(event, node, { type: marker.type, text: marker.text, kind: dragKind, existingId: id, source: node });
    });
    for (const target of [board, palette]) {
      target.addEventListener("pointermove", move);
      target.addEventListener("pointerup", event => finish(event));
      target.addEventListener("pointercancel", event => finish(event, true));
    }
  }

  function bind() {
    const current = mapState();
    const board = $(".map-board");
    kingdomCardSizeObserver?.disconnect();
    kingdomCardSizeObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        const layout = entry.target.closest(".kingdom-board-layout");
        const placement = layout?.querySelector(".kingdom-effect-placement.active");
        const width = entry.target.getBoundingClientRect().width;
        if (placement && width > 0) placement.style.setProperty("--district-card-width", `${width}px`);
      }
    });
    $$(".kingdom-board-layout").forEach(layout => {
      const districtCard = layout.querySelector(".kingdom-district-slot .effect-card-stage, .kingdom-district-slot .kingdom-district-empty");
      if (districtCard) kingdomCardSizeObserver.observe(districtCard);
    });
    window.KFMapView.bindMapStage(board.querySelector(".map-stage"), window.KFMapView.stageGeometry(state, DATA));
    let clickTimer = 0;
    let tokenDrag = null;
    board.addEventListener("scroll", () => {
      current.scrollLeft = board.scrollLeft;
      current.scrollTop = board.scrollTop;
      if (!current.autoFocus) save();
    });
    board.addEventListener("pointerdown", event => {
      const token = event.target.closest("[data-map-token]");
      if (!token || event.button !== 0) return;
      const tileNode = token.closest("[data-tile]");
      if (!tileNode) return;
      event.preventDefault();
      event.stopPropagation();
      clearTimeout(clickTimer);
      token.setPointerCapture(event.pointerId);
      const angle = Number(tileNode.dataset.angle) || 0;
      tokenDrag = {
        token,
        tileNode,
        pointerId: event.pointerId,
        kind: token.dataset.tokenKind,
        id: token.dataset.mapToken,
        tileId: token.dataset.tokenTile,
        startClientX: event.clientX,
        startClientY: event.clientY,
        startX: Number.parseFloat(token.style.left),
        startY: Number.parseFloat(token.style.top),
        radians: angle * Math.PI / 180,
        x: Number.parseFloat(token.style.left),
        y: Number.parseFloat(token.style.top),
        moved: false,
        snapshotted: false
      };
      token.classList.add("dragging");
    });
    board.addEventListener("pointermove", event => {
      if (!tokenDrag || event.pointerId !== tokenDrag.pointerId) return;
      event.preventDefault();
      const dx = event.clientX - tokenDrag.startClientX;
      const dy = event.clientY - tokenDrag.startClientY;
      if (!tokenDrag.snapshotted && Math.hypot(dx, dy) > 3) {
        snapshot("移动地图 Token");
        tokenDrag.snapshotted = true;
        tokenDrag.moved = true;
      }
      if (!tokenDrag.moved) return;
      const cosine = Math.cos(tokenDrag.radians);
      const sine = Math.sin(tokenDrag.radians);
      const localDx = cosine * dx + sine * dy;
      const localDy = -sine * dx + cosine * dy;
      const tileWidth = Math.max(1, tokenDrag.tileNode.offsetWidth);
      const tileHeight = Math.max(1, tokenDrag.tileNode.offsetHeight);
      const halfX = tokenDrag.token.offsetWidth / tileWidth * 50;
      const halfY = tokenDrag.token.offsetHeight / tileHeight * 50;
      const nextX = clamp(tokenDrag.startX + localDx / tileWidth * 100, halfX, 100 - halfX);
      const nextY = clamp(tokenDrag.startY + localDy / tileHeight * 100, halfY, 100 - halfY);
      const overlaps = [...tokenDrag.tileNode.querySelectorAll("[data-map-token]")].some(other => {
        if (other === tokenDrag.token) return false;
        const otherX = Number.parseFloat(other.style.left);
        const otherY = Number.parseFloat(other.style.top);
        const minimumX = (tokenDrag.token.offsetWidth + other.offsetWidth) / tileWidth * 50;
        const minimumY = (tokenDrag.token.offsetHeight + other.offsetHeight) / tileHeight * 50;
        return Math.abs(nextX - otherX) < minimumX && Math.abs(nextY - otherY) < minimumY;
      });
      if (overlaps) return;
      tokenDrag.x = nextX;
      tokenDrag.y = nextY;
      tokenDrag.token.style.left = `${tokenDrag.x}%`;
      tokenDrag.token.style.top = `${tokenDrag.y}%`;
    });
    const finishTokenDrag = event => {
      if (!tokenDrag || event.pointerId !== tokenDrag.pointerId) return;
      event.preventDefault();
      event.stopPropagation();
      tokenDrag.token.classList.remove("dragging");
      if (tokenDrag.token.hasPointerCapture(event.pointerId)) {
        tokenDrag.token.releasePointerCapture(event.pointerId);
      }
      if (tokenDrag.moved) {
        const view = window.KFMapView;
        const box = view?.stageGeometry(state, DATA)?.boxes.get(tokenDrag.tileId);
        const source = view?.tileWarpPoint(box, { x: tokenDrag.x, y: tokenDrag.y }, true)
          || { x: tokenDrag.x, y: tokenDrag.y };
        tokenDrag.token.dataset.tokenX = String(source.x);
        tokenDrag.token.dataset.tokenY = String(source.y);
        setTokenPosition(tokenDrag.kind, tokenDrag.id, tokenDrag.tileId, {
          x: Number(source.x.toFixed(2)),
          y: Number(source.y.toFixed(2))
        });
        save();
      }
      tokenDrag = null;
    };
    board.addEventListener("pointerup", finishTokenDrag);
    board.addEventListener("pointercancel", finishTokenDrag);
    bindMarkerDrag(board, current);
    board.addEventListener("click", event => {
      if (event.target.closest("[data-map-token]")) return;
      const node = event.target.closest("[data-tile]");
      if (!node) return;
      clearTimeout(clickTimer);
      clickTimer = setTimeout(() => {
        current.selected = node.dataset.tile;
        save(true);
      }, 210);
    });
    board.addEventListener("dblclick", event => {
      if (event.target.closest("[data-map-token]")) return;
      const node = event.target.closest("[data-tile]");
      if (!node) return;
      event.preventDefault();
      clearTimeout(clickTimer);
      beginTile(node.dataset.tile);
    });

    $$("[data-execute-poi]").forEach(button => button.addEventListener("click", () => {
      executeStoryPointOfInterest(Number(button.dataset.executePoi));
    }));
    $$("[data-poi-delta]").forEach(button => button.addEventListener("click", () => {
      const { poiIndex, poiDelta } = button.dataset;
      adjustStoryPointOfInterest(Number(poiIndex), Number(poiDelta));
      const replacement = $(`[data-poi-index="${poiIndex}"][data-poi-delta="${poiDelta}"]`);
      (replacement?.disabled
        ? $(`[data-poi-index="${poiIndex}"][data-poi-delta="${-Number(poiDelta)}"]`)
        : replacement)?.focus({ preventScroll: true });
    }));
    $$("[data-tool-tab]").forEach(button => button.addEventListener("click", () => {
      activeTool = button.dataset.toolTab;
      $$("[data-tool-tab]").forEach(tab => {
        const selected = tab.dataset.toolTab === activeTool;
        tab.classList.toggle("active", selected);
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
      });
      $$("[data-tool-panel]").forEach(panel => {
        panel.hidden = panel.dataset.toolPanel !== activeTool;
      });
    }));
    $$("[data-tool-tab]").forEach(button => button.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const tabs = $$("[data-tool-tab]");
      const index = tabs.indexOf(button);
      const target = event.key === "Home"
        ? tabs[0]
        : event.key === "End"
          ? tabs[tabs.length - 1]
          : tabs[(index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length];
      target?.focus();
      target?.click();
    }));
    $$("[data-zoom]").forEach(button => button.addEventListener("click", () => {
      setMapZoom(current.zoom + Number(button.dataset.zoom));
    }));
    $$('[data-zoom-slider]').forEach(slider => {
      slider.addEventListener("input", () => setMapZoom(slider.valueAsNumber / 100));

      const zoomFromPointer = event => {
        const { left, width } = slider.getBoundingClientRect();
        // The thumb's width leaves an eight-pixel endpoint target on each side.
        const inset = 8;
        const fraction = clamp((event.clientX - left - inset) / (width - 2 * inset), 0, 1);
        const percent = Math.round((MAP_ZOOM_MIN + fraction * (MAP_ZOOM_MAX - MAP_ZOOM_MIN)) * 100);
        if (percent !== slider.valueAsNumber || mapState().autoFocus) setMapZoom(percent / 100);
      };
      slider.addEventListener("pointerdown", event => {
        if (!event.isPrimary || event.button !== 0) return;
        event.preventDefault();
        slider.focus({ preventScroll: true });
        slider.setPointerCapture(event.pointerId);
        zoomFromPointer(event);
      });
      for (const type of ["pointermove", "pointerup"]) {
        slider.addEventListener(type, event => {
          if (slider.hasPointerCapture(event.pointerId)) zoomFromPointer(event);
        });
      }
    });
    $("#fitMap")?.addEventListener("click", () => {
      current.autoFocus = !current.showAll;
      current.zoom = 1;
      current.scrollLeft = 0;
      current.scrollTop = 0;
      save(true);
    });
    $("#toggleAll")?.addEventListener("click", () => { current.showAll = !current.showAll; save(true); });
    $("#openKingdomPanel")?.addEventListener("click", openKingdomPanelDialog);
    $("#openKingdomPanelToolbar")?.addEventListener("click", openKingdomPanelDialog);
    $("#kingdomPanelDetails")?.addEventListener("toggle", event => {
      kingdomPanelExpanded = event.currentTarget.open;
    });
    $("#closeKingdomPanel")?.addEventListener("click", closeKingdomPanelDialog);
    $("#kingdomPanelDialog")?.addEventListener("cancel", event => event.preventDefault());
    $("#selectedBeginButton")?.addEventListener("click", () => {
      const id = current.selected;
      const blockReason = tileTravelBlockReason(id);
      if (blockReason && fogMoveTargetIntensity(id)) {
        // Fog is the rules-legal way in; explain why it cannot start yet instead of forcing a settlement.
        if (!fogMoveIntensity(id)) return toast(blockReason === "请选择路径相连且未被阻挡的未探索板块" ? "该板块当前无法通过弥雾进入" : blockReason);
        return fogMoveToSelected();
      }
      beginTile(id, Boolean(blockReason));
    });
    $("#forceMovePartyButton")?.addEventListener("click", () => forceMoveParty(current.selected));
    $("#showSpecificKingdomTile")?.addEventListener("click", () => {
      const id = $("#showKingdomTileSelect")?.value;
      if (!id) return toast("没有可展示的未揭示板块");
      showKingdomTiles([id], "展示指定王国板块");
    });
    $("#showKingdomTileType")?.addEventListener("change", event => {
      const count = randomKingdomTilePool(event.currentTarget.value).length;
      const countInput = $("#showKingdomTileCount");
      if (countInput) {
        countInput.max = String(Math.max(1, count));
        countInput.value = String(Math.min(Math.max(1, Number(countInput.value) || 1), Math.max(1, count)));
      }
      const hint = $("#showKingdomTileAvailable");
      if (hint) hint.textContent = `${event.currentTarget.value} 类型随机池 ${count} 块`;
    });
    $("#showRandomKingdomTiles")?.addEventListener("click", () => {
      const size = $("#showKingdomTileType")?.value || "";
      const amount = Math.floor(Number($("#showKingdomTileCount")?.value) || 0);
      const candidates = randomKingdomTilePool(size);
      if (amount < 1) return toast("展示数量至少为 1");
      if (amount > candidates.length) return toast(`${size} 类型随机池只有 ${candidates.length} 块`);
      showKingdomTiles(
        shuffle(candidates).slice(0, amount).map(item => item.id),
        `随机展示 ${amount} 块 ${size} 类型王国板块`,
        { includePlacedHidden: true, highlightRandom: true }
      );
    });
    $("#earlyRevealButton")?.addEventListener("click", () => {
      if (current.tileState[current.selected] !== "hidden") return;
      snapshot(`提前揭示 ${tileLabel(tile(current.selected))}`);
      revealMapTile(current, current.selected);
      addLog(`提前揭示但未探索：${tileLabel(tile(current.selected))}`);
      save(true);
    });
    $$("[data-begin]").forEach(button => button.addEventListener("click", () => beginTile(button.dataset.begin)));
    $("#applyStartingTile")?.addEventListener("click", () => {
      const startId = $("#startingTileSelect").value;
      if (!tile(startId)) return toast("起始板块不存在");
      const hasProgress = state.step !== 0
        || state.round !== 1
        || Number(state.trackers.threat) !== 0
        || Number(state.trackers.curse) !== 0
        || Number(state.trackers.time) !== 0
        || current.tileResolution
        || current.monsters.length
        || state.mercenaries.active.length
        || state.mercenaries.discard.length
        || Object.values(current.tileState).filter(value => value === "explored").length > 1
        || state.knights.some(knight => Object.values(knight.clues).some(value => Number(value) > 0));
      if (hasProgress && !confirm("更换起始板块会清空当前地图进度、深入轨、佣兵和已获得线索。继续吗？")) return;

      const districtWheel = deepCopy(current.districtWheel || {});
      const districtWheelLevels = deepCopy(current.districtWheelLevels || {});
      const districtWheelLocations = deepCopy(current.districtWheelLocations || {});
      const districtWheelSource = deepCopy(current.districtWheelSource || null);
      state.maps[state.kingdom] = defaultMap(state.kingdom, startId);
      state.maps[state.kingdom].districtWheel = districtWheel;
      state.maps[state.kingdom].districtWheelLevels = districtWheelLevels;
      state.maps[state.kingdom].districtWheelLocations = districtWheelLocations;
      state.maps[state.kingdom].districtWheelSource = districtWheelSource;
      state.trackers = { threat: 0, curse: 0, time: 0, unassignedClues: 0 };
      state.mercenaries = MERCENARY_RULES.createState();
      state.knights.forEach(knight => {
        knight.clues = { martial: 0, errant: 0, historic: 0, mystic: 0 };
      });
      enterStep(0);
      state.round = 1;
      state.log = [];
      addLog(`选择起始板块：${tileLabel(tile(startId))}`);
      save(true);
    });
    $("#backtrackButton")?.addEventListener("click", () => {
      const target = $("#backtrackTarget").value;
      if (!target) return toast("请选择走回头路目标");
      resolveBacktrack(target);
    });
    $("#startFogButton")?.addEventListener("click", () => {
      if (state.step !== 0 || current.fog.active) return toast("请先完成当前步骤，再进入弥雾");
      const target = $("#fogTarget").value;
      if (!target) return toast("请选择弥雾目标");
      if (!eligibleFogTargets().includes(target)) return toast("该板块没有弥雾浓度或不是有效的弥雾目标");
      const labeledIntensity = Number(tile(target)?.rules?.back?.fogIntensity);
      const defaultIntensity = String(labeledIntensity);
      let requestedIntensity;
      try {
        requestedIntensity = prompt("输入目标板块背面的弥雾浓度：", defaultIntensity);
      } catch {
        requestedIntensity = defaultIntensity;
      }
      const intensity = Number(requestedIntensity);
      if (!Number.isFinite(intensity) || intensity < 1) return;
      beginFog(target, intensity);
    });
    $("#advanceTileButton")?.addEventListener("click", () => { readResolutionFields(); advanceTileResolution(); });
    $("#cancelTileButton")?.addEventListener("click", undo);
    $("#skipTravelButton")?.addEventListener("click", skipTravelStep);

    const addCustomTileMarker = () => {
      const text = customMarkerText($("#customMarkerText")?.value);
      if (!text) return toast("请输入自定义标记文字");
      current.tileMarkers.push({ id: uid(), tileId: current.selected, type: "custom", text });
      save(true);
    };
    $("#addCustomTileMarker")?.addEventListener("click", addCustomTileMarker);
    $("#customMarkerText")?.addEventListener("keydown", event => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      addCustomTileMarker();
    });
    $$("[data-remove-path]").forEach(button => button.addEventListener("click", () => {
      current.pathMarkers = current.pathMarkers.filter(item => item.id !== button.dataset.removePath);
      save(true);
    }));
    $$("[data-remove-tile-marker]").forEach(button => button.addEventListener("click", () => {
      current.tileMarkers = current.tileMarkers.filter(item => item.id !== button.dataset.removeTileMarker);
      save(true);
    }));

    $$("[data-add-kingdom-marker]").forEach(button => button.addEventListener("click", () => {
      current.kingdomMarkers ||= [];
      const type = button.closest(".kingdom-marker-toolbar")?.querySelector("[data-kingdom-marker-select]")?.value || "generic";
      const [x, y] = KINGDOM_MARKER_STARTS[current.kingdomMarkers.length % KINGDOM_MARKER_STARTS.length];
      snapshot("添加王国版图标记");
      current.kingdomMarkers.push({ id: uid(), type, x, y });
      saveCritical(true);
    }));
    $$("[data-kingdom-marker]").forEach(button => button.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      if (button.dataset.kingdomMarkerMoved === "true") {
        delete button.dataset.kingdomMarkerMoved;
        return;
      }
      snapshot("移除王国版图标记");
      current.kingdomMarkers = (current.kingdomMarkers || []).filter(marker => marker.id !== button.dataset.kingdomMarker);
      saveCritical(true);
    }));

    $$(".kingdom-board-scene").forEach(scene => {
      let markerDrag = null;
      scene.addEventListener("pointerdown", event => {
        if (event.button !== 0) return;
        const marker = event.target.closest("[data-kingdom-marker]");
        if (!marker) return;
        delete marker.dataset.kingdomMarkerMoved;
        event.preventDefault();
        event.stopPropagation();
        marker.setPointerCapture(event.pointerId);
        markerDrag = {
          marker,
          id: marker.dataset.kingdomMarker,
          pointerId: event.pointerId,
          rect: scene.getBoundingClientRect(),
          startClientX: event.clientX,
          startClientY: event.clientY,
          x: Number(marker.dataset.markerX) || 50,
          y: Number(marker.dataset.markerY) || 50,
          moved: false,
          snapshotted: false
        };
        marker.classList.add("dragging");
      });
      scene.addEventListener("pointermove", event => {
        if (!markerDrag || event.pointerId !== markerDrag.pointerId) return;
        event.preventDefault();
        const distance = Math.hypot(event.clientX - markerDrag.startClientX, event.clientY - markerDrag.startClientY);
        if (!markerDrag.snapshotted && distance > 3) {
          snapshot("移动王国版图标记");
          markerDrag.snapshotted = true;
          markerDrag.moved = true;
        }
        if (!markerDrag.moved) return;
        const halfX = (markerDrag.marker.offsetWidth / 2 + 12) / Math.max(1, markerDrag.rect.width) * 100;
        const halfY = (markerDrag.marker.offsetHeight / 2 + 12) / Math.max(1, markerDrag.rect.height) * 100;
        markerDrag.x = clamp((event.clientX - markerDrag.rect.left) / markerDrag.rect.width * 100, halfX, 100 - halfX);
        markerDrag.y = clamp((event.clientY - markerDrag.rect.top) / markerDrag.rect.height * 100, halfY, 100 - halfY);
        $$("[data-kingdom-marker]").forEach(node => {
          if (node.dataset.kingdomMarker !== markerDrag.id) return;
          node.style.left = `${markerDrag.x}%`;
          node.style.top = `${markerDrag.y}%`;
          node.dataset.markerX = String(markerDrag.x);
          node.dataset.markerY = String(markerDrag.y);
        });
      });
      const finishKingdomMarkerDrag = event => {
        if (!markerDrag || event.pointerId !== markerDrag.pointerId) return;
        event.preventDefault();
        event.stopPropagation();
        markerDrag.marker.classList.remove("dragging");
        if (markerDrag.marker.hasPointerCapture(event.pointerId)) markerDrag.marker.releasePointerCapture(event.pointerId);
        if (markerDrag.moved) {
          const record = (current.kingdomMarkers || []).find(marker => marker.id === markerDrag.id);
          if (record) {
            record.x = Number(markerDrag.x.toFixed(2));
            record.y = Number(markerDrag.y.toFixed(2));
            if (event.type === "pointerup") markerDrag.marker.dataset.kingdomMarkerMoved = "true";
            saveCritical(false);
          }
        }
        markerDrag = null;
      };
      scene.addEventListener("pointerup", finishKingdomMarkerDrag);
      scene.addEventListener("pointercancel", finishKingdomMarkerDrag);
    });

    $$(".effect-card-stage").forEach(stage => {
      let effectMarkerDrag = null;
      stage.addEventListener("pointerdown", event => {
        if (event.button !== 0) return;
        const marker = event.target.closest("[data-effect-marker]");
        if (!marker) return;
        event.preventDefault();
        event.stopPropagation();
        marker.setPointerCapture(event.pointerId);
        const startPosition = effectMarkerPosition({ x: marker.dataset.markerX, y: marker.dataset.markerY });
        effectMarkerDrag = {
          marker,
          id: marker.dataset.effectMarker,
          slotKey: marker.dataset.effectSlot,
          pointerId: event.pointerId,
          rect: stage.getBoundingClientRect(),
          startClientX: event.clientX,
          startClientY: event.clientY,
          x: startPosition.x,
          y: startPosition.y,
          moved: false,
          snapshotted: false
        };
        marker.classList.add("dragging");
      });
      stage.addEventListener("pointermove", event => {
        if (!effectMarkerDrag || event.pointerId !== effectMarkerDrag.pointerId) return;
        event.preventDefault();
        const distance = Math.hypot(event.clientX - effectMarkerDrag.startClientX, event.clientY - effectMarkerDrag.startClientY);
        if (!effectMarkerDrag.snapshotted && distance > 3) {
          snapshot("移动探索效果牌标记");
          effectMarkerDrag.snapshotted = true;
          effectMarkerDrag.moved = true;
        }
        if (!effectMarkerDrag.moved) return;
        const halfX = effectMarkerDrag.marker.offsetWidth / Math.max(1, effectMarkerDrag.rect.width) * 50;
        const halfY = effectMarkerDrag.marker.offsetHeight / Math.max(1, effectMarkerDrag.rect.height) * 50;
        effectMarkerDrag.x = clamp((event.clientX - effectMarkerDrag.rect.left) / effectMarkerDrag.rect.width * 100, halfX, 100 - halfX);
        effectMarkerDrag.y = clamp((event.clientY - effectMarkerDrag.rect.top) / effectMarkerDrag.rect.height * 100, halfY, 100 - halfY);
        $$('[data-effect-marker]').forEach(node => {
          if (node.dataset.effectMarker !== effectMarkerDrag.id || node.dataset.effectSlot !== effectMarkerDrag.slotKey) return;
          node.style.left = `${effectMarkerDrag.x}%`;
          node.style.top = `${effectMarkerDrag.y}%`;
          node.dataset.markerX = String(effectMarkerDrag.x);
          node.dataset.markerY = String(effectMarkerDrag.y);
        });
      });
      const finishEffectMarkerDrag = event => {
        if (!effectMarkerDrag || event.pointerId !== effectMarkerDrag.pointerId) return;
        event.preventDefault();
        event.stopPropagation();
        effectMarkerDrag.marker.classList.remove("dragging");
        if (effectMarkerDrag.marker.hasPointerCapture(event.pointerId)) effectMarkerDrag.marker.releasePointerCapture(event.pointerId);
        if (effectMarkerDrag.moved) {
          const markers = current.exploration.effectMarkers?.[effectMarkerDrag.slotKey] || [];
          const record = markers.find(marker => marker.id === effectMarkerDrag.id);
          if (record) {
            record.x = Number(effectMarkerDrag.x.toFixed(2));
            record.y = Number(effectMarkerDrag.y.toFixed(2));
            if (event.type === "pointerup") effectMarkerDrag.marker.dataset.effectMarkerMoved = "true";
            saveCritical(false);
          }
        }
        effectMarkerDrag = null;
      };
      stage.addEventListener("pointerup", finishEffectMarkerDrag);
      stage.addEventListener("pointercancel", finishEffectMarkerDrag);
    });

    $$("[data-add-effect-marker]").forEach(button => button.addEventListener("click", () => {
      const slotKey = button.dataset.addEffectMarker;
      const exp = current.exploration;
      exp.effectMarkers ||= {};
      const markers = Array.isArray(exp.effectMarkers[slotKey]) ? exp.effectMarkers[slotKey] : [];
      if (markers.length >= EFFECT_MARKER_SLOTS.length) return toast("每张效果牌最多放置 8 个标记");
      const type = button.closest(".effect-card-controls")?.querySelector("[data-effect-marker-select]")?.value || "generic";
      const position = effectMarkerPosition(null, markers.length);
      snapshot("添加效果牌标记");
      markers.push({ id: uid(), type, ...position });
      exp.effectMarkers[slotKey] = markers;
      saveCritical(true);
    }));
    $$("[data-remove-effect-marker]").forEach(button => button.addEventListener("click", () => {
      if (button.dataset.effectMarkerMoved === "true") {
        delete button.dataset.effectMarkerMoved;
        return;
      }
      const slotKey = button.dataset.effectSlot;
      const exp = current.exploration;
      const markers = Array.isArray(exp.effectMarkers?.[slotKey]) ? exp.effectMarkers[slotKey] : [];
      snapshot("移除效果牌标记");
      exp.effectMarkers[slotKey] = markers.filter(marker => marker.id !== button.dataset.removeEffectMarker);
      saveCritical(true);
    }));
    $$("[data-discard-effect]").forEach(button => button.addEventListener("click", () => {
      const slotKey = button.dataset.discardEffect;
      const exp = current.exploration;
      const districtId = slotKey.startsWith("district:") ? slotKey.slice("district:".length) : "";
      const cardId = slotKey === "active" ? exp.activeEffect : exp.districtEffects[districtId];
      if (!cardId) return;
      snapshot("弃置探索效果牌");
      exp.discard.push(cardId);
      if (slotKey === "active") exp.activeEffect = null;
      else delete exp.districtEffects[districtId];
      if (exp.effectMarkers) delete exp.effectMarkers[slotKey];
      addLog(`弃置探索效果牌：${card(cardId)?.name || cardId}`);
      saveCritical(true);
    }));

    $$("[data-wheel]").forEach(select => select.addEventListener("change", () => {
      current.districtWheel[select.dataset.wheel] = select.value;
      current.districtWheelLevels[select.dataset.wheel] = null;
      current.districtWheelLocations[select.dataset.wheel] = "";
      if (current.districtWheelSource) current.districtWheelSource.manuallyAdjusted = true;
      save(true);
    }));
    $("#syncDistrictWheel")?.addEventListener("click", () => {
      if (syncDistrictWheelFromUpstream({ force: true, notify: true })) save(true);
    });
    $$('[data-wheel-monster]').forEach(token => token.addEventListener("click", () => {
      const dialog = $("#kingdomMonsterActionDialog");
      const monster = DATA.monsters.find(item => item.id === token.dataset.wheelMonster);
      const district = rules().districts.find(item => item.id === token.dataset.wheelDistrict);
      const level = Math.max(1, Math.trunc(Number(token.dataset.wheelLevel) || 1));
      if (!dialog || !monster) return;
      dialog.dataset.monsterId = monster.id;
      dialog.dataset.districtId = token.dataset.wheelDistrict || "";
      dialog.dataset.level = String(level);
      dialog.dataset.conflictLocation = token.dataset.wheelLocation || "";
      dialog.querySelector("[data-wheel-action-title]").textContent = `${monsterLabel(monster)} · ${monsterRank(monster)} · 等级 ${level}`;
      dialog.querySelector("[data-wheel-action-detail]").textContent = token.dataset.wheelLocation
        ? `${district?.name || "未指定地区"}：遭遇照常进行；冲突改在${token.dataset.wheelLocation}中进行。`
        : `${district?.name || "未指定地区"}：选择进入对应等级的遭遇或冲突。`;
      dialog.querySelector('[data-wheel-monster-action="encounter"]').textContent = `进入 Lv.${level} 遭遇`;
      dialog.querySelector('[data-wheel-monster-action="conflict"]').textContent = `进入 Lv.${level} 冲突`;
      dialog.showModal();
    }));
    $("[data-close-wheel-action]")?.addEventListener("click", () => $("#kingdomMonsterActionDialog")?.close());
    $("#kingdomMonsterActionDialog")?.addEventListener("click", event => {
      if (event.target === event.currentTarget) event.currentTarget.close();
    });
    $$('[data-wheel-monster-action]').forEach(button => button.addEventListener("click", async () => {
      const dialog = $("#kingdomMonsterActionDialog");
      if (!dialog?.dataset.monsterId) return;
      dialog.close();
      await openKingdomWheelMonster(
        dialog.dataset.monsterId,
        dialog.dataset.level,
        dialog.dataset.districtId,
        button.dataset.wheelMonsterAction,
        dialog.dataset.conflictLocation
      );
    }));
    $$('[data-rotate-wheel-once]').forEach(button => button.addEventListener("click", () => {
      snapshot("地区轮盘顺时针轮换 1 格");
      rotateDistrictWheel(current, 1, 1, true);
      addLog("地区轮盘顺时针轮换 1 格");
      save(true);
    }));
    $$("[data-rotate]").forEach(button => button.addEventListener("click", () => {
      const count = Math.max(1, Number($("#rotateCount").value) || 1);
      rotateDistrictWheel(current, Number(button.dataset.rotate), count, true);
      addLog(`地区轮盘${Number(button.dataset.rotate) > 0 ? "顺" : "逆"}时针移动 ${count} 格`);
      save(true);
    }));
    $("#huntButton")?.addEventListener("click", () => { snapshot("追击怪物移动"); moveHunt(1); save(true); });
    $("#spawnMonster")?.addEventListener("click", () => {
      const monsterId = $("#monsterSelect").value;
      if (!tileIsFaceUp(current.selected, current)) {
        return toast("怪物只能生成在正面朝上的王国板块");
      }
      current.monsters = current.monsters.filter(item => item.monsterId !== monsterId);
      current.monsters.push({ id: uid(), monsterId, tileId: current.selected });
      save(true);
    });
    $$("[data-move-monster]").forEach(button => button.addEventListener("click", () => {
      if (!tileIsFaceUp(current.selected, current)) return toast("怪物只能移动到正面朝上的王国板块");
      const marker = current.monsters.find(item => item.id === button.dataset.moveMonster);
      if (marker) marker.tileId = current.selected;
      if (marker?.tileId === current.current) triggerPendingEncounter(marker.id);
      save(true);
    }));
    $$("[data-remove-monster]").forEach(button => button.addEventListener("click", () => {
      current.monsters = current.monsters.filter(item => item.id !== button.dataset.removeMonster);
      if (current.pendingEncounter === button.dataset.removeMonster) current.pendingEncounter = null;
      save(true);
    }));
    $("#openPendingEncounter")?.addEventListener("click", openPendingEncounter);
    $$("[data-hire-mercenary]").forEach(button => button.addEventListener("click", () => {
      const cardId = button.dataset.hireMercenary;
      const definition = MERCENARY_RULES.CATALOG[cardId];
      if (!definition) return;
      snapshot(`雇佣${definition.name} ${definition.level}`);
      if (!MERCENARY_RULES.hire(state.mercenaries, cardId)) {
        mapState().history.pop();
        return toast(`该${definition.name}已经雇佣或进入弃牌区`);
      }
      addLog(`雇佣${definition.name} ${definition.level} 级（左上角数值 ${definition.value}，未自动扣除资源）`);
      save(true);
    }));
    $$("[data-mercenary-conflict]").forEach(button => button.addEventListener("click", () => {
      const cardId = button.dataset.mercenaryConflict;
      const hired = activeMercenary(cardId);
      const definition = MERCENARY_RULES.CATALOG[cardId];
      if (!hired || !definition) return;
      const face = hired.face;
      if (!confirm(`确认${definition.name} ${definition.level} 级 ${face} 面的冲突效果已人工结算？`)) return;
      snapshot(`${definition.name} ${definition.level} ${face} 面冲突结算`);
      const transition = MERCENARY_RULES.advance(state.mercenaries, cardId);
      addLog(`${definition.name} ${definition.level} 级 ${face} 面冲突效果已人工结算；${transition.to === "B" ? "翻至 B 面" : "B 面结算后弃置"}`);
      save(true);
    }));
    $$("[data-mercenary-move]").forEach(button => button.addEventListener("click", () => {
      const cardId = button.dataset.mercenaryMove;
      const target = button.closest(".mercenary-card")?.querySelector("[data-mercenary-target]")?.value || "";
      movePartyWithMage(cardId, target);
    }));
    $$("[data-mercenary-redraw]").forEach(button => button.addEventListener("click", () => {
      const cardId = button.dataset.mercenaryRedraw;
      const hired = activeMercenary(cardId);
      const definition = MERCENARY_RULES.CATALOG[cardId];
      const exp = current.exploration;
      if (!hired || hired.face !== "A" || definition?.level !== 1) return;
      if (state.step !== 2 || exp.resolvedRound === state.round || !exp.current || !exp.deck.length || state.mercenaries.pendingAction) {
        return toast("当前不能使用盗贼 1 的重抽效果");
      }
      const previousCardId = exp.current;
      const result = MERCENARY_RULES.redrawExploration(previousCardId, exp.deck);
      if (!result) return toast("探索牌组没有可用于重抽的牌");
      snapshot("盗贼 1 A 忽略探索牌并重抽");
      exp.current = result.current;
      exp.deck = result.deck;
      exp.discard.push(...result.discarded);
      exp.peek = false;
      clearScoutingPeek(exp);
      MERCENARY_RULES.advance(state.mercenaries, cardId);
      addLog(`盗贼 1 级 A 面：忽略并弃置 ${card(previousCardId)?.name || previousCardId}，重抽 ${card(result.current)?.name || result.current}，佣兵翻至 B 面`);
      activeTool = "exploration";
      save(true);
    }));
    $$("[data-mercenary-choice]").forEach(button => button.addEventListener("click", () => {
      const cardId = button.dataset.mercenaryChoice;
      const hired = activeMercenary(cardId);
      const definition = MERCENARY_RULES.CATALOG[cardId];
      const exp = current.exploration;
      if (!hired || hired.face !== "A" || !definition || definition.level < 2) return;
      if (state.step !== 2 || exp.resolvedRound === state.round || exp.current || state.mercenaries.pendingAction || exp.littleSerChoice || scoutingState(exp).reordering) {
        return toast("当前不能开始盗贼探索牌选择");
      }
      const pending = MERCENARY_RULES.beginExplorationChoice(cardId, exp.deck);
      if (!pending) return toast(`探索牌组不足 ${MERCENARY_RULES.drawCount(cardId)} 张`);
      state.mercenaries.pendingAction = pending;
      activeTool = "mercenary";
      addLog(`盗贼 ${definition.level} 级 A 面：查看探索牌组顶部 ${pending.drawn.length} 张，等待选择`);
      save(true);
    }));
    $("#cancelMercenaryChoice")?.addEventListener("click", () => {
      if (!state.mercenaries.pendingAction) return;
      const definition = MERCENARY_RULES.CATALOG[state.mercenaries.pendingAction.cardId];
      state.mercenaries.pendingAction = null;
      addLog(`取消盗贼 ${definition?.level || ""} 级探索牌选择；牌序未改变`);
      save(true);
    });
    $("#confirmMercenaryChoice")?.addEventListener("click", () => {
      const pending = state.mercenaries.pendingAction;
      if (!pending) return;
      const definition = MERCENARY_RULES.CATALOG[pending.cardId];
      const exp = current.exploration;
      const resolvedCardId = $("#mercenaryResolveCard")?.value || "";
      const discardedCardId = definition.level === 3 ? $("#mercenaryDiscardCard")?.value || "" : "";
      if (definition.level === 3 && resolvedCardId === discardedCardId) {
        return toast("结算牌和弃置牌不能是同一张");
      }
      const result = MERCENARY_RULES.commitExplorationChoice(
        pending,
        exp.deck,
        resolvedCardId,
        discardedCardId
      );
      if (!result) return toast("探索牌组已变化，请取消后重试");

      state.mercenaries.pendingAction = null;
      snapshot(`盗贼 ${definition.level} A 选择探索牌`);
      state.mercenaries.pendingAction = pending;
      exp.current = result.current;
      exp.deck = result.deck;
      exp.discard.push(...result.discarded);
      exp.peek = false;
      clearScoutingPeek(exp);
      MERCENARY_RULES.advance(state.mercenaries, pending.cardId);
      const returned = result.returned?.length
        ? `，${result.returned.map(cardId => card(cardId)?.name || cardId).join("、")}放回牌组顶部`
        : "";
      addLog(`盗贼 ${definition.level} 级 A 面：选择 ${card(result.current)?.name || result.current} 结算，弃置 ${result.discarded.map(cardId => card(cardId)?.name || cardId).join("、")}${returned}，佣兵翻至 B 面`);
      activeTool = "exploration";
      save(true);
    });
    $$("[data-mercenary-skip]").forEach(button => button.addEventListener("click", () => {
      skipPendingEncounter(button.dataset.mercenarySkip);
    }));

    $("#shuffleExploration")?.addEventListener("click", () => {
      if (state.mercenaries.pendingAction) return toast("请先完成盗贼探索牌选择");
      if (scoutingState(current.exploration).reordering) return toast("请先确认或取消斥候牌序调整");
      snapshot("洗混探索牌组");
      safeShuffleExploration();
      current.exploration.peek = false;
      clearScoutingPeek(current.exploration);
      save(true);
    });
    $("#scoutRevealNeighbor")?.addEventListener("click", () => {
      if (state.mercenaries.pendingAction) return toast("请先完成盗贼探索牌选择");
      const target = $("#scoutRevealTile")?.value;
      if (!target || !tile(target)) return toast("请选择要揭示的起始相邻板块");
      if (current.tileState[target] === "explored") return toast("该板块已经探索");
      snapshot(`斥候揭示 ${tileLabel(tile(target))}`);
      current.placed = [...new Set([...current.placed, current.startingTile])];
      current.tileState[current.startingTile] ||= "explored";
      revealMapTile(current, target);
      current.selected = target;
      addLog(`斥候操作：揭示 ${tileLabel(tile(target))}，标记为未探索`);
      save(true);
    });
    $("#scoutPeekTop3")?.addEventListener("click", () => {
      if (state.mercenaries.pendingAction) return toast("请先完成盗贼探索牌选择");
      const exp = current.exploration;
      const scouting = scoutingState(exp);
      scouting.lastPeek = exp.deck.slice(0, 3);
      scouting.reordering = false;
      addLog(`斥候操作：查看探索牌组顶 ${scouting.lastPeek.length} 张，牌序未改变`);
      save(true);
    });
    $("#scoutStartReorder")?.addEventListener("click", () => {
      if (state.mercenaries.pendingAction) return toast("请先完成盗贼探索牌选择");
      const exp = current.exploration;
      const count = Math.trunc(Number($("#scoutReorderCount")?.value));
      if (!Number.isFinite(count) || count < 1) return toast("查看数量至少为 1 张");
      if (count > exp.deck.length) return toast(`探索牌组目前只有 ${exp.deck.length} 张`);
      const scouting = scoutingState(exp);
      scouting.lastPeek = exp.deck.slice(0, count);
      scouting.reordering = true;
      addLog(`斥候操作：查看探索牌组顶 ${count} 张并准备调整顺序`);
      save(true);
    });
    $$('[data-scout-move]').forEach(button => button.addEventListener("click", () => {
      const scouting = scoutingState(current.exploration);
      if (!scouting.reordering) return;
      const index = Number(button.dataset.scoutMove);
      const target = index + Number(button.dataset.scoutOffset);
      if (!Number.isInteger(index) || target < 0 || target >= scouting.lastPeek.length) return;
      [scouting.lastPeek[index], scouting.lastPeek[target]] = [scouting.lastPeek[target], scouting.lastPeek[index]];
      save(true);
    }));
    $("#scoutConfirmReorder")?.addEventListener("click", () => {
      const exp = current.exploration;
      const scouting = scoutingState(exp);
      if (!scouting.reordering || !scouting.lastPeek.length) return;
      const reordered = [...scouting.lastPeek];
      const original = exp.deck.slice(0, reordered.length);
      if (!containSameCards(original, reordered)) {
        clearScoutingPeek(exp);
        toast("探索牌组已变化，请重新查看后调整");
        return save(true);
      }
      const changed = reordered.some((id, index) => id !== original[index]);
      clearScoutingPeek(exp);
      if (changed) {
        snapshot(`斥候调整牌顶 ${reordered.length} 张`);
        exp.deck.splice(0, reordered.length, ...reordered);
      }
      const order = reordered.map(id => card(id)?.name || id).join(" → ");
      addLog(`斥候操作：${changed ? "调整并" : "按原顺序"}放回牌顶 ${reordered.length} 张：${order}`);
      save(true);
    });
    $("#scoutCancelReorder")?.addEventListener("click", () => {
      clearScoutingPeek(current.exploration);
      save(true);
    });
    $("#scoutClosePeek")?.addEventListener("click", () => {
      clearScoutingPeek(current.exploration);
      save(true);
    });
    $$("[data-add-survey]").forEach(button => button.addEventListener("click", () => {
      if (state.mercenaries.pendingAction) return toast("请先完成盗贼探索牌选择");
      const count = Number(button.dataset.addSurvey) || 0;
      const available = surveyExplorationCards().filter(item => !explorationCardsInUse(current.exploration).has(item.id));
      if (available.length < count) return toast(`可加入的 Survey 只剩 ${available.length} 张`);
      snapshot(`斥候洗入 ${count} 张 Survey`);
      const additions = addSpecialExplorationCards(surveyExplorationCards(), count);
      if (!additions.length) return toast("Survey 已经在牌组或结算区");
      const scouting = scoutingState(current.exploration);
      scouting.surveyAddedCount += additions.length;
      clearScoutingPeek(current.exploration);
      addLog(`斥候操作：洗入 ${additions.length} 张 Survey，探索牌组已洗混`);
      save(true);
    }));
    $("#addSpecialExploration")?.addEventListener("click", () => {
      if (state.mercenaries.pendingAction) return toast("请先完成盗贼探索牌选择");
      const additions = addSpecialExplorationCards(rules().specialExploration);
      clearScoutingPeek(current.exploration);
      if (!additions.length) return toast("特殊探索牌已经在牌组或结算区");
      snapshot("加入特殊探索牌");
      addLog(`加入 ${additions.length} 张特殊探索牌并洗混；若特殊牌在顶部已自动重洗`);
      save(true);
    });
    $("#peekExploration")?.addEventListener("click", () => {
      if (state.mercenaries.pendingAction) return toast("请先完成盗贼探索牌选择");
      current.exploration.peek = !current.exploration.peek;
      save(true);
    });
    $("#toggleLittleSer")?.addEventListener("click", () => {
      const exp = current.exploration;
      if (exp.littleSerChoice || !state.knights.some(knight => knight.memberType !== "squire" && knight.knightId === "ser-sonch")) return;
      snapshot(exp.littleSer ? "移除小猴子" : "放置小猴子");
      exp.littleSer = !exp.littleSer;
      addLog(exp.littleSer ? "将小猴子放在探索牌组上" : "从探索牌组移除小猴子");
      save(true);
    });
    $$('[data-little-ser-choice]').forEach(button => button.addEventListener("click", () => {
      chooseLittleSerCard(Number(button.dataset.littleSerChoice));
    }));
    $("#drawExploration")?.addEventListener("click", () => drawExplorationCard());
    $("#forceDrawExploration")?.addEventListener("click", () => drawExplorationCard(true));
    $("#skipExplorationButton")?.addEventListener("click", skipExplorationStep);
    $("#resolveExploration")?.addEventListener("click", () => {
      const exp = current.exploration;
      if (state.step !== 2 && !exp.forcedCurrent) return toast("请先进入探索步骤");
      const activeCard = card(exp.current);
      if (!activeCard) return;
      const type = $("#effectType").value;
      const district = $("#effectDistrict").value;
      if (type === "district") {
        if (exp.districtEffects[district]) {
          exp.discard.push(exp.current);
          toast("该地区已有探索效果，新牌已弃置");
        } else {
          exp.districtEffects[district] = exp.current;
        }
      } else if (type === "active") {
        if (exp.activeEffect) {
          exp.discard.push(exp.current);
          toast("已有激活效果，新牌已弃置");
        } else {
          exp.activeEffect = exp.current;
        }
      } else {
        exp.discard.push(exp.current);
      }
      const wasSpecial = activeCard.special;
      const wasForced = exp.forcedCurrent;
      if (!wasSpecial && !wasForced) exp.resolvedRound = state.round;
      addLog(`结算探索牌 ${activeCard.name}（${type === "instant" ? "立即" : type === "district" ? "地区" : "激活"}）`);
      exp.current = null;
      exp.forcedCurrent = false;
      if (wasSpecial) toast(wasForced ? "特殊探索牌已结算：请继续抽取下一张牌（必要时使用强制抽牌）" : "特殊探索牌已结算：请继续抽取下一张牌");
      save(true);
    });

    const selectedLowestFogEntry = fog => {
      const candidates = lowestFogEntries(fog);
      const selectedId = $("#fogLowestCard")?.value;
      return candidates.find(item => item.cardId === selectedId) || candidates[0] || null;
    };
    const clearFogSession = fog => {
      Object.assign(fog, {
        active: false,
        origin: "",
        target: "",
        current: null,
        pendingDraw: null,
        route: [],
        used: [],
        total: 0,
        intensity: 0,
        hazardPending: false,
        started: false,
        correctedEver: false,
        baneHalf: false,
        baneFull: 0,
        heading: 0,
        peek: { source: "top", cards: [], destinations: [] }
      });
    };
    const returnUsedFogCards = (fog, discardedEntry) => {
      FOG_RULES.returnUsed(fog, discardedEntry, shuffle);
    };
    const checkFogDeckExhaustion = fog => {
      const routeLength = fog.started ? fog.route.length : fog.current ? 1 : 0;
      if (fog.active && routeLength < fog.intensity && !fog.deck.length) {
        current.failed = "弥雾牌组耗尽，远征立即失败";
      }
    };

    $("#fogDiscardTop")?.addEventListener("click", () => {
      const fog = current.fog;
      if (fog.pendingDraw) return toast("请先确认或重抽当前弥雾卡");
      if (fogPeekState(fog).cards.length) return toast("请先确认或取消弥雾牌查看");
      if (!fog.deck.length) return toast("弥雾牌堆为空");
      snapshot("弃置弥雾牌堆顶 1 张");
      FOG_RULES.discardTop(fog);
      checkFogDeckExhaustion(fog);
      addLog("从弥雾牌堆顶弃置 1 张（未查看）");
      save(true);
    });

    $("#fogReshuffleDeck")?.addEventListener("click", () => {
      const fog = current.fog;
      if (fogPeekState(fog).cards.length) return toast("请先确认或取消弥雾牌查看");
      const discarded = fog.discard.length;
      const total = fog.deck.length + discarded;
      if (!discarded && total < 2) return toast("弥雾牌组不足 2 张");
      snapshot(`重洗弥雾牌组 ${total} 张`);
      FOG_RULES.reshuffleDeck(fog, shuffle);
      addLog(`重洗弥雾牌组：${discarded} 张弃牌已洗回，共 ${total} 张`);
      save(true);
    });

    const startFogPeek = source => {
      const fog = current.fog;
      if (!fog.active) return toast("当前未在穿越弥雾");
      if (fog.hazardPending) return toast("请先完成当前侵害效果");
      if (fogPeekState(fog).cards.length) return;
      const count = Math.trunc(Number($("#fogPeekCount")?.value));
      if (!Number.isFinite(count) || count < 1) return toast("查看数量至少为 1 张");
      if (count > fog.deck.length) return toast(`弥雾牌堆目前只有 ${fog.deck.length} 张`);
      fog.peek = {
        source,
        cards: FOG_RULES.peekCards(fog.deck, count, source),
        destinations: Array(count).fill(source === "bottom" ? "bottom" : "top")
      };
      addLog(`弥雾：查看牌堆${source === "bottom" ? "底" : "顶"} ${count} 张，等待选择放置位置`);
      save(true);
    };
    $("#fogStartPeekTop")?.addEventListener("click", () => startFogPeek("top"));
    $("#fogStartPeekBottom")?.addEventListener("click", () => startFogPeek("bottom"));

    $$('[data-fog-peek-destination]').forEach(button => button.addEventListener("click", () => {
      const fog = current.fog;
      const peek = fogPeekState(fog);
      const index = Number(button.dataset.fogPeekIndex);
      const destination = button.dataset.fogPeekDestination;
      if (!Number.isInteger(index) || !peek.cards[index] || !["top", "bottom", "shuffle", "discard"].includes(destination)) return;
      peek.destinations[index] = destination;
      const group = button.closest(".fog-peek-choice");
      $$('[data-fog-peek-destination]', group).forEach(option => {
        option.setAttribute("aria-pressed", String(option.dataset.fogPeekDestination === destination));
      });
      const status = $(`[data-fog-peek-status="${index}"]`);
      if (status) {
        status.dataset.destination = destination;
        status.textContent = `去向：${fogPeekDestinationLabel(destination)}`;
      }
      const confirmButton = $("#fogConfirmPeek");
      if (confirmButton) confirmButton.textContent = fogPeekConfirmationLabel(peek);
      save();
    }));

    $("#fogConfirmPeek")?.addEventListener("click", () => {
      const fog = current.fog;
      const peek = fogPeekState(fog);
      if (!peek.cards.length) return;
      const result = FOG_RULES.resolvePeek(fog.deck, peek.cards, peek.destinations, shuffle, peek.source);
      if (!result) {
        clearFogPeek(fog);
        toast("弥雾牌堆已变化，请重新查看");
        return save(true);
      }
      snapshot(`放置查看的弥雾牌 ${peek.cards.length} 张`);
      fog.deck = result.deck;
      fog.discard.push(...result.discardedCards);
      clearFogPeek(fog);
      addLog(`弥雾：查看的牌中 ${result.topCards.length} 张盖回牌顶，${result.bottomCards.length} 张放到牌底，${result.shuffledCards.length} 张洗回牌库，${result.discardedCards.length} 张弃置`);
      save(true);
    });

    $("#fogCancelPeek")?.addEventListener("click", () => {
      const fog = current.fog;
      const peek = fogPeekState(fog);
      const count = peek.cards.length;
      if (!count) return;
      clearFogPeek(fog);
      addLog(`弥雾：${count} 张查看牌按原顺序放回牌${peek.source === "bottom" ? "底" : "顶"}`);
      save(true);
    });

    $("#fogStartCard")?.addEventListener("click", () => {
      const fog = current.fog;
      if (fogPeekState(fog).cards.length) return toast("请先确认或取消弥雾牌查看");
      if (!fog.current || fog.started) return;
      snapshot("建立起始弥雾卡");
      const entry = makeFogEntry(fog.current);
      FOG_RULES.start(fog, entry);
      checkFogDeckExhaustion(fog);
      addLog(`弥雾：建立起始卡，路径 ${fog.route.length}/${fog.intensity}，牌面值 ${entry.value}`);
      save(true);
      focusFogPath();
    });

    $("#fogRedraw")?.addEventListener("click", () => {
      const fog = current.fog;
      if (!fog.active || !fog.current || (fog.started && !fog.pendingDraw) || fogPeekState(fog).cards.length || !fog.deck.length) return;
      snapshot("弃置弥雾卡并重抽");
      fog.discard.push(fog.current);
      fog.current = fog.deck.shift();
      addLog("弥雾：弃置刚抽取的牌并重抽 1 张");
      save(true);
      focusFogPath();
    });

    $("#fogBottomRedraw")?.addEventListener("click", () => {
      const fog = current.fog;
      if (!fog.active || !fog.current || (fog.started && !fog.pendingDraw) || fogPeekState(fog).cards.length || !fog.deck.length) return;
      snapshot("将弥雾卡放到牌底并重抽");
      fog.deck.push(fog.current);
      fog.current = fog.deck.shift();
      addLog("弥雾：将刚抽取的牌放到牌底并重抽 1 张");
      save(true);
      focusFogPath();
    });

    $("#fogConfirmDraw")?.addEventListener("click", () => {
      const fog = current.fog;
      if (!fog.active || !fog.started || !fog.current || !fog.pendingDraw || fogPeekState(fog).cards.length) return;
      const { corrected, pivotIndex, turn } = fog.pendingDraw;
      if (!FOG_RULES.canPlace(fog, corrected, pivotIndex, turn)) return toast("放置位置已变化，无法使用此牌");
      snapshot("放置抽取的弥雾卡");
      const entry = makeFogEntry(fog.current, corrected);
      FOG_RULES.place(fog, entry, corrected, pivotIndex, turn);
      fog.current = null;
      fog.pendingDraw = null;
      checkFogDeckExhaustion(fog);
      addLog(`弥雾：放置抽取的牌，路径 ${fog.route.length}/${fog.intensity}，弥雾值 ${fog.total}${fog.hazardPending ? "，等待结算侵害" : ""}`);
      save(true);
      focusFogPath();
    });

    const drawFogCard = corrected => {
      const fog = current.fog;
      if (!fog.active || !fog.started || fog.pendingDraw) return;
      if (fogPeekState(fog).cards.length) return toast("请先确认或取消弥雾牌查看");
      if (fog.hazardPending) return toast("请先完成当前侵害效果");
      if (fog.route.length >= fog.intensity) return toast("已达到目标弥雾浓度，请结算出现");
      if (!fog.deck.length) {
        current.failed = "弥雾牌组耗尽，远征立即失败";
        return save(true);
      }
      const pivotIndex = $("#fogPivot")?.value || 0;
      const turn = $("#fogTurn")?.value || "left";
      if (!FOG_RULES.canPlace(fog, corrected, pivotIndex, turn)) {
        return toast(corrected ? "该转向位置已有弥雾卡，请改选枢轴或转向" : "前方已有弥雾卡，不能保持方向");
      }
      snapshot(corrected ? "弥雾修正方向" : "弥雾保持方向");
      fog.current = fog.deck.shift();
      fog.pendingDraw = { corrected, pivotIndex, turn };
      addLog(`弥雾：${corrected ? "修正方向" : "保持方向"}并抽取 1 张，等待确认或重抽`);
      save(true);
      focusFogPath();
    };
    $("#fogStay")?.addEventListener("click", () => drawFogCard(false));
    $("#fogCorrect")?.addEventListener("click", () => drawFogCard(true));
    $("#fogHazardResolved")?.addEventListener("click", () => {
      const fog = current.fog;
      if (!fog.hazardPending) return;
      snapshot("确认弥雾侵害已结算");
      fog.hazardPending = false;
      addLog("弥雾：侵害效果已结算");
      save(true);
    });
    $("#fogBaneHalf")?.addEventListener("change", event => {
      const fog = current.fog;
      snapshot("调整半杯侵害指示物");
      fog.baneHalf = event.target.checked;
      updateFogTotal(fog);
      addLog(`弥雾：半杯侵害指示物${fog.baneHalf ? "获得" : "弃置"}`);
      save(true);
    });
    $("#fogBaneFull")?.addEventListener("change", event => {
      const fog = current.fog;
      snapshot("调整满杯侵害指示物");
      fog.baneFull = Math.max(0, Math.trunc(Number(event.target.value) || 0));
      updateFogTotal(fog);
      addLog(`弥雾：满杯侵害指示物调整为 ${fog.baneFull}，最终弥雾值 ${fog.total}`);
      save(true);
    });
    $("#fogWithdraw")?.addEventListener("click", () => {
      const fog = current.fog;
      if (fogPeekState(fog).cards.length) return toast("请先确认或取消弥雾牌查看");
      if (fog.hazardPending) return toast("请先完成当前侵害效果");
      if (!fog.active || !fog.started || fog.pendingDraw || fog.route.length >= fog.intensity || !lowestFogEntries(fog).length) return;
      snapshot("从弥雾撤回");
      const origin = fog.origin || current.current;
      const lowest = FOG_RULES.withdraw(fog, selectedLowestFogEntry(fog)?.cardId, shuffle);
      if (!lowest) return;
      clearFogSession(fog);
      setCurrentTile(current, origin);
      current.selected = origin;
      current.travelRoute = [];
      state.trackers.time += 1;
      checkLimits();
      enterStep(2);
      addLog(`从弥雾撤回至 ${tileLabel(tile(origin))}：弃置最低值牌 ${card(lowest.cardId)?.name || lowest.cardId}，时间 +1，进入探索步骤`);
      save(true);
    });
    $("#fogEmerge")?.addEventListener("click", () => {
      const fog = current.fog;
      if (fogPeekState(fog).cards.length) return toast("请先确认或取消弥雾牌查看");
      if (fog.hazardPending) return toast("请先完成当前侵害效果");
      if (fog.route.length !== fog.intensity) return;
      const outcome = fogOutcome(fog);
      snapshot(`从弥雾出现（${outcome}）`);
      const lowest = selectedLowestFogEntry(fog);
      const penaltyCardId = outcome === "minor" ? $("#fogPenaltyCard")?.value : "";
      if (lowest) fog.discard.push(lowest.cardId);
      returnUsedFogCards(fog, lowest);
      if (outcome !== "perfect") {
        if (fog.deck.length) fog.discard.push(fog.deck.shift());
        else current.failed = "弥雾惩罚要求弃牌时牌组耗尽";
      }
      state.trackers.unassignedClues += state.knights.filter(knight => knight.memberType !== "squire").length;
      const target = fog.target;
      const previousCurrent = current.current;
      current.selected = target;
      current.travelRoute = [previousCurrent, target];
      current.tileState[target] ||= "hidden";
      clearFogSession(fog);
      const penalty = outcome === "perfect"
        ? "完美穿越"
        : outcome === "minor"
          ? `轻微惩罚：${card(penaltyCardId)?.name || penaltyCardId || "所选路径牌"}结算一项严重惩罚`
          : "严重惩罚：结算路径上所有已揭示卡的全部严重惩罚";
      addLog(`从弥雾出现于 ${tileLabel(tile(target))}：${penalty}；每名骑士获得 1 枚自选线索`);
      if (current.tileState[target] !== "explored") {
        const targetTile = tile(target);
        const back = targetTile?.rules?.back || {};
        current.tileResolution = {
          tileId: target,
          stage: "back",
          backTime: typeof back.time === "number" ? back.time : 0,
          backThreat: typeof back.threat === "number" ? back.threat : 0,
          backClues: typeof back.clues === "number" ? back.clues : 0,
          backFogIntensity: typeof back.fogIntensity === "number" ? back.fogIntensity : 0,
          backIconTags: [...(back.iconTags || [])],
          backNotes: back.pathNotes || "",
          frontTime: 0,
          frontThreat: 0,
          frontClues: 0,
          district: targetTile?.rules?.region || "",
          poi: "",
          code: "",
          notes: ""
        };
        enterStep(1);
      } else {
        setCurrentTile(current, target);
        enterStep(2);
      }
      save(true);
    });

    $("#mainKnightSelect")?.addEventListener("change", event => {
      const selected = state.knights.find(knight => knight.id === event.target.value && knight.memberType !== "squire");
      state.mainKnightId = selected?.id || "";
      save(true);
    });
    $("#autoAssignClueRequirements")?.addEventListener("click", () => {
      const recipients = clueAssignmentKnights();
      if (!recipients.length) return toast("没有可分配线索需求的队伍成员");
      const result = assignClueRequirements(recipients);
      if (!result.ok) return toast(result.reason);
      addLog(`自动分配主次线索：${result.drawing.map(knight => `${knight.name} 主${clueName(knight.primary)}／次${clueName(knight.secondary)}`).join("；")}${result.leader ? `；五人模式队长 ${result.leader.name} 随机目标线索${clueName(result.leader.primary)}（需 4 枚）` : ""}`);
      save(true);
    });
    $$("[data-clue]").forEach(button => button.addEventListener("click", () => {
      const [knightId, clueType, delta] = button.dataset.clue.split("|");
      const knight = state.knights.find(item => item.id === knightId);
      if (!knight) return;
      knight.clues[clueType] = Math.max(0, Number(knight.clues[clueType]) + Number(delta));
      save(true);
    }));
    $$("[data-knight-name]").forEach(input => input.addEventListener("change", () => {
      const knight = state.knights.find(item => item.id === input.dataset.knightName);
      const selected = campaignParty().find(item => item.id === input.value);
      if (knight) { knight.sheetId = selected?.id || ""; knight.memberType=selected?.type||"knight";knight.name = selected?.name || "未选择队伍成员"; }
      save(true);
    }));
    $$("[data-requirement]").forEach(select => select.addEventListener("change", () => {
      const [knightId, key] = select.dataset.requirement.split("|");
      const knight = state.knights.find(item => item.id === knightId);
      if (knight) knight[key] = select.value;
      save(true);
    }));
    $("#addKnight")?.addEventListener("click", () => {
      state.knights.push({ id: uid(), name: `骑士 ${state.knights.length + 1}`, clues: { martial: 0, errant: 0, historic: 0, mystic: 0 }, primary: "", secondary: "", task: "" });
      save(true);
    });
    $("#taskMode")?.addEventListener("change", event => {
      state.taskMode = event.target.checked;
      checkLimits();
      save(true);
    });
    $$('[data-track-note-text]').forEach(input => input.addEventListener("input", () => {
      const form = input.closest("[data-track-note-form]");
      if (form) form.dataset.noteDirty = "true";
    }));
    $$('[data-track-note-value]').forEach(checkbox => checkbox.addEventListener("change", () => {
      const key = checkbox.dataset.trackNoteValue;
      const form = checkbox.closest("[data-track-note-form]");
      let positions = selectedTrackNotePositions(form, key);
      if (!positions.length) {
        checkbox.checked = true;
        positions = selectedTrackNotePositions(form, key);
        toast("至少选择一个轨道数值");
      }
      const input = form?.querySelector(`[data-track-note-text="${key}"]`);
      const clearButton = form?.querySelector(`[data-track-note-clear="${key}"]`);
      const summary = form?.querySelector(`[data-track-note-summary="${key}"]`);
      const notes = positions.map(position => state.trackNotes[key]?.[String(position)] || "");
      const sharedNote = notes.every(note => note === notes[0]) ? notes[0] : "";
      if (input && form.dataset.noteDirty !== "true") input.value = sharedNote;
      if (clearButton) clearButton.disabled = !notes.some(Boolean);
      if (summary) {
        summary.textContent = positions.join("、");
        summary.title = `已选数值 ${positions.join("、")}`;
      }
    }));
    $$('[data-track-note-form]').forEach(form => form.addEventListener("submit", event => {
      event.preventDefault();
      const key = form.dataset.trackNoteForm;
      const positions = selectedTrackNotePositions(form, key);
      if (!positions.length) return toast("请至少选择一个轨道数值");
      const note = trackNoteText(form.querySelector(`[data-track-note-text="${key}"]`)?.value);
      if (!note) return toast("请输入标记内容");
      state.trackNotes[key] ||= {};
      const changedPositions = positions.filter(position => state.trackNotes[key][String(position)] !== note);
      if (!changedPositions.length) return toast("轨道标记没有变化");
      const label = { threat: "威胁", curse: "诅咒", time: "时间" }[key] || key;
      snapshot(`标记${label}轨道 ${changedPositions.join("、")}`);
      changedPositions.forEach(position => { state.trackNotes[key][String(position)] = note; });
      addLog(`${label}轨道 ${changedPositions.join("、")}：${note}`);
      save(true);
    }));
    $$('[data-track-note-clear]').forEach(button => button.addEventListener("click", () => {
      const key = button.dataset.trackNoteClear;
      const form = button.closest("[data-track-note-form]");
      const positions = selectedTrackNotePositions(form, key);
      const markedPositions = positions.filter(position => state.trackNotes[key]?.[String(position)]);
      if (!markedPositions.length) return;
      const label = { threat: "威胁", curse: "诅咒", time: "时间" }[key] || key;
      snapshot(`清除${label}轨道 ${markedPositions.join("、")} 标记`);
      markedPositions.forEach(position => { delete state.trackNotes[key][String(position)]; });
      addLog(`清除${label}轨道 ${markedPositions.join("、")} 标记`);
      save(true);
    }));
    let trackCellClickTimer = 0;
    const setTrackValue = button => {
      const key = button.dataset.trackCell;
      const before = Number(state.trackers[key]) || 0;
      const after = Math.max(0, Number(button.dataset.trackValue) || 0);
      if (key === "threat") changeThreat(after - before);
      else state.trackers[key] = after;
      checkLimits();
      save(true);
    };
    // A single click pre-selects that value in the track's note editor and focuses its text input,
    // so the note can be typed immediately. Only a double click moves the track marker.
    const editTrackNote = button => {
      const key = button.dataset.trackCell;
      const position = Math.max(0, Math.trunc(Number(button.dataset.trackValue) || 0));
      const form = button.closest(".delve-track")?.querySelector("[data-track-note-form]");
      if (!form) return;
      $$(".delve-track-cell.note-target").forEach(node => node.classList.remove("note-target"));
      $$(".track-note-editor.note-target").forEach(node => node.classList.remove("note-target"));
      form.querySelectorAll(`[data-track-note-value="${key}"]`).forEach(input => {
        input.checked = Number(input.value) === position;
      });
      const summary = form.querySelector(`[data-track-note-summary="${key}"]`);
      const input = form.querySelector(`[data-track-note-text="${key}"]`);
      const clearButton = form.querySelector(`[data-track-note-clear="${key}"]`);
      const existing = state.trackNotes[key]?.[String(position)] || "";
      if (summary) {
        summary.textContent = String(position);
        summary.title = `已选数值 ${position}`;
      }
      if (input) {
        delete form.dataset.noteDirty;
        input.value = existing;
        input.focus({ preventScroll: true });
        input.select();
      }
      if (clearButton) clearButton.disabled = !existing;
      form.classList.add("note-target");
      button.classList.add("note-target");
    };
    $$("[data-track-cell]").forEach(button => {
      button.addEventListener("click", event => {
        // Keyboard activation (detail 0) keeps the original one-step value switch.
        if (event.detail === 0) {
          setTrackValue(button);
          return;
        }
        if (event.detail > 1) {
          clearTimeout(trackCellClickTimer);
          return;
        }
        clearTimeout(trackCellClickTimer);
        trackCellClickTimer = setTimeout(() => editTrackNote(button), 260);
      });
      button.addEventListener("dblclick", event => {
        event.preventDefault();
        clearTimeout(trackCellClickTimer);
        setTrackValue(button);
      });
    });
    $("#nextStep")?.addEventListener("click", () => {
      if (state.step === 2 && current.exploration.resolvedRound === state.round && !current.exploration.current) {
        enterStep(3);
      } else if (state.step === 3) {
        state.round += 1;
        addLog(`完成深入第 ${state.round - 1} 轮`);
        enterStep(0);
      } else {
        return;
      }
      save(true);
    });
  }

  $("#undoButton").addEventListener("click", undo);
  $("#resetButton").addEventListener("click", () => {
    if (!confirm(`彻底重置 ${kingdomData().label} 地图状态与本次远征佣兵？`)) return;
    const startId = mapState().startingTile || kingdomData().start;
    state.maps[state.kingdom] = defaultMap(state.kingdom, startId);
    state.trackers = { threat: 0, curse: 0, time: 0, unassignedClues: 0 };
    state.trackNotes = normalizeTrackNotes();
    state.mercenaries = MERCENARY_RULES.createState();
    enterStep(0);
    state.round = 1;
    addLog(`重置 ${kingdomData().label}`);
    save(true);
  });
  $("#exportButton").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `kf-map-v${SAVE_VERSION}-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  });
  function prepareImportedMap(imported) {
    const isRecord = value => value && typeof value === "object" && !Array.isArray(value);
    const isStep = value => Number.isInteger(value) && value >= 0 && value < STEPS.length;
    const isRound = value => Number.isInteger(value) && value > 0;
    const isRecordList = value => Array.isArray(value) && value.every(isRecord);
    const isStringList = value => Array.isArray(value) && value.every(item => typeof item === "string");
    const hasDeck = value => isRecord(value) && isStringList(value.deck) && isStringList(value.discard);
    const isMap = (current, code) => isRecord(current) && Boolean(tile(current.current, code))
      && isStringList(current.placed) && isRecord(current.tileState)
      && isRecordList(current.monsters) && isRecordList(current.tileMarkers)
      && (current.pathMarkers === undefined || isRecordList(current.pathMarkers))
      && isStringList(current.travelRoute) && hasDeck(current.exploration) && hasDeck(current.fog)
      && (current.exploration.pendingClueDirections === undefined || isRecordList(current.exploration.pendingClueDirections));
    const codes = ["SK", "POS"];
    if (!isRecord(imported) || ![5, 6, 7, SAVE_VERSION].includes(imported.version) || !codes.includes(imported.kingdom)) {
      throw new Error("不是兼容的 v5-v8 地图存档");
    }
    if (!isStep(imported.step) || !isRound(imported.round) || !Array.isArray(imported.knights)
        || !imported.knights.every(knight => isRecord(knight) && isRecord(knight.clues)) || !isRecordList(imported.log)) {
      throw new Error("地图存档缺少有效的轮次、队伍或结算记录");
    }
    for (const code of codes) {
      const current = imported.maps?.[code];
      if (!isMap(current, code) || !Array.isArray(current.history) || !current.history.every(item =>
        isRecord(item) && isMap(item.map, code) && isStep(item.step) && isRound(item.round)
        && (item.knightClues === undefined || (isRecord(item.knightClues) && Object.values(item.knightClues).every(isRecord)))
      )) {
        throw new Error(`${kingdomData(code).label}的地图、牌组或撤销记录不完整`);
      }
    }
    imported.version = SAVE_VERSION;
    return normalizeSavedMapState(applySavedTileRegionCorrections(imported));
  }

  $("#importInput").addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";
    try {
      const candidate = prepareImportedMap(JSON.parse(await file.text()));
      const previous = state;
      const previousTool = activeTool;
      const previousStoryFocus = focusStoryReminder;
      state = candidate;
      activeTool = STEP_TOOL[state.step] || "tile";
      focusStoryReminder = state.step === 3;
      try {
        render();
        localStorage.setItem(SAVE_KEY, JSON.stringify(state));
      } catch (error) {
        state = previous;
        activeTool = previousTool;
        focusStoryReminder = previousStoryFocus;
        render();
        throw error;
      }
      clearTimeout(saveTimer);
      clearTimeout(encounterNavigationTimer);
      pendingEncounterAutoStart = false;
      window.KF_MODULE_BRIDGE?.flush?.();
      toast("存档导入成功");
    } catch (error) {
      toast(`导入失败：${error.message}`);
    }
  });

  addEventListener("kf:map-upstream", event => {
    if (event.detail && typeof event.detail === "object") window.KF_MAP_UPSTREAM = event.detail;
    const kingdomChanged = syncCampaignKingdom();
    const wheelSynced = syncDistrictWheelFromUpstream();
    if (kingdomChanged || wheelSynced) save(true);
  });

  function canLoadMap(map) {
    return [5, 6, 7, SAVE_VERSION].includes(map?.version) && !!map.maps?.SK && !!map.maps?.POS && !!DATA.maps[map.kingdom];
  }
  addEventListener("kf:module-state", event => {
    const incoming = event.detail;
    if (!canLoadMap(incoming)) return;
    let replacement;
    try {
      replacement = JSON.parse(JSON.stringify(incoming));
    } catch {
      return;
    }
    replacement.version = SAVE_VERSION;
    applySavedTileRegionCorrections(replacement);
    normalizeSavedMapState(replacement);
    replacement.knights = rosterKnights(replacement.knights);
    if (!replacement.knights.some(knight => knight.id === replacement.mainKnightId && knight.memberType !== "squire")) {
      replacement.mainKnightId = "";
    }
    clearTimeout(saveTimer);
    saveTimer = 0;
    state = replacement;
    activeTool = STEP_TOOL[state.step] || (state.step === 3 ? "exploration" : "tile");
    pendingEncounterAutoStart = false;
    focusStoryReminder = state.step === 3;
    checkLimits();
    render();
    const updateMessage = `检测到并发修改，已同步服务器上的第 ${state.round} 轮进度`;
    toast(updateMessage);
  });

  function persistMap() {
    if (!saveTimer) return;
    clearTimeout(saveTimer);
    saveTimer = 0;
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  }
  if (window.KF_MODULE_BRIDGE) Object.assign(window.KF_MODULE_BRIDGE, { persist: persistMap, canLoadMap });
  addEventListener("pagehide", persistMap);
  const completedEncounterConsumed = consumeCompletedEncounter();
  const initialWheelSynced = syncDistrictWheelFromUpstream();
  if (completedEncounterConsumed) activeTool = STEP_TOOL[state.step] || activeTool;
  checkLimits();
  render();
  // The token size depends on the rendered scale, so re-check it when the window changes.
  let tokenSizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(tokenSizeTimer);
    tokenSizeTimer = setTimeout(() => applyPartyTokenSize(), 160);
  });
  if (completedEncounterConsumed || initialWheelSynced) save();
})();
