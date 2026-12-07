// 《鸣潮》声骸对比决策重构 · 可交互原型逻辑引擎

(function () {
  const MAX_COST = 12;

  const state = {
    mode: 'v9',                      // 'v9' | 'original'
    equippedIds: [...INITIAL_EQUIPPED_IDS],
    activeSlotIdx: 1,                // 默认选中 2 号槽位（COST 3 · 双极·渊陨重锋）
    costFilter: 3,                   // v9 默认自动联动同 COST 3
    setFilter: 'all',
    onlyCurrentSet: false,
    sortMode: 'unequipped',
    sortReverse: false,
    pinnedLeftId: null,              // null = 锚定当前槽位已穿戴声骸；非 null = 背包 Pin 标杆
    selectedRightId: 'echo_c3_cangsun', // 默认对比样本：共鸣回响·冠顶苍隼
    presetId: 'amis_crit',
    coreKeys: [...TIER_PRESETS.amis_crit.core],
    subKeys: [...TIER_PRESETS.amis_crit.sub],
    skillExpanded: false,
    setDetailExpanded: false,
    // 本地可变收藏/锁定状态
    favorites: new Set(ECHO_LIBRARY.filter(e => e.favorite).map(e => e.id)),
    locks: new Set(ECHO_LIBRARY.filter(e => e.locked).map(e => e.id))
  };

  // 临时自定义分档草稿
  let draftCore = [];
  let draftSub = [];
  let toastTimer = null;

  // ---------- Helpers ----------
  const byId = id => ECHO_LIBRARY.find(e => e.id === id);

  // Authentic Kuro minimal geometric SVG icons for Sonata sets & 4-point star substats
  const SET_SVGS = {
    long_road: '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L19 9L12 22L5 9L12 2Z" opacity="0.9"/><circle cx="12" cy="10" r="2.2" fill="#0c0f13"/></svg>',
    mottled_foam: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>',
    gold_shield: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z"/><path d="M12 8l1.6 3.2L17 12l-3.4.8L12 16l-1.6-3.2L7 12l3.4-.8z" fill="currentColor" stroke="none"/></svg>',
    wind_gale: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 12a8 8 0 0 1 13.5-5.8M20 12a8 8 0 0 1-13.5 5.8"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/></svg>',
    void_eclipse: '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z"/></svg>'
  };

  function starSvg(color) {
    return `<svg class="stat-star-svg" viewBox="0 0 16 16" fill="${color}"><path d="M8 1L9.6 6.4L15 8L9.6 9.6L8 15L6.4 9.6L1 8L6.4 6.4Z"/></svg>`;
  }

  function setBadgeHtml(setObj) {
    return `<span class="set-svg-badge" style="color:${setObj.color}" title="${setObj.name}">${SET_SVGS[setObj.id] || setObj.icon}</span>`;
  }

  function fmtVal(key, val) {
    const meta = STAT_META[key] || { unit: '' };
    if (meta.unit === '%') return `${Number(val).toFixed(1)}%`;
    return `${Math.round(val)}`;
  }

  function fmtDiff(key, delta) {
    const meta = STAT_META[key] || { unit: '' };
    const abs = Math.abs(delta);
    const num = meta.unit === '%' ? `${abs.toFixed(1)}%` : `${Math.round(abs)}`;
    if (Math.abs(delta) < 0.05) return { text: '持平', cls: 'neu' };
    if (delta > 0) return { text: `+${num} ↑`, cls: 'pos' };
    return { text: `-${num} ↓`, cls: 'neg' };
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function getTotalCost(ids) {
    return ids.reduce((sum, id) => sum + (byId(id)?.cost || 0), 0);
  }

  // 计算 5 个槽位的有效合鸣计数（遵守《鸣潮》真实规则：同名声骸不重复计入合鸣！）
  function calcSonataCounts(ids) {
    const seenSpeciesBySet = {};
    const counts = {};
    ids.forEach(id => {
      const e = byId(id);
      if (!e) return;
      if (!seenSpeciesBySet[e.setId]) seenSpeciesBySet[e.setId] = new Set();
      if (!seenSpeciesBySet[e.setId].has(e.species)) {
        seenSpeciesBySet[e.setId].add(e.species);
        counts[e.setId] = (counts[e.setId] || 0) + 1;
      }
    });
    return counts;
  }

  function getLeftEcho() {
    if (state.pinnedLeftId) return byId(state.pinnedLeftId);
    return byId(state.equippedIds[state.activeSlotIdx]);
  }

  function getRightEcho() {
    return byId(state.selectedRightId) || ECHO_LIBRARY.find(e => e.id !== getLeftEcho().id);
  }

  function getStatMap(echo, includeMain = false) {
    const m = {};
    if (includeMain) {
      echo.mainStats.forEach(s => {
        m[s.key] = (m[s.key] || 0) + s.value;
      });
    }
    echo.substats.forEach(s => {
      m[s.key] = (m[s.key] || 0) + s.value;
    });
    return m;
  }

  function getTierOf(key) {
    if (state.coreKeys.includes(key)) return 'core';
    if (state.subKeys.includes(key)) return 'sub';
    return 'gen';
  }

  function calcEffectiveScore(echo) {
    let score = 0;
    echo.substats.forEach(s => {
      const t = getTierOf(s.key);
      if (t === 'core') score += s.key === 'crit_rate' ? s.value * 4 : s.value * 2;
      else if (t === 'sub') score += s.value * 1.1;
    });
    return score;
  }

  // 评估替换后的三类全局防呆规则（COST 超限、合鸣破坏、同名冲突）
  function evaluateReplacementRules(leftEcho, rightEcho) {
    const isPinMode = Boolean(state.pinnedLeftId);
    const simulatedIds = [...state.equippedIds];
    const targetSlot = state.activeSlotIdx;
    const prevCost = getTotalCost(state.equippedIds);

    // 若右侧已在别的槽位装配，模拟交换位置；否则替换当前槽位
    const existingOtherIdx = simulatedIds.findIndex((id, i) => id === rightEcho.id && i !== targetSlot);
    if (existingOtherIdx !== -1) {
      const tmp = simulatedIds[targetSlot];
      simulatedIds[targetSlot] = simulatedIds[existingOtherIdx];
      simulatedIds[existingOtherIdx] = tmp;
    } else {
      simulatedIds[targetSlot] = rightEcho.id;
    }

    const nextCost = getTotalCost(simulatedIds);
    const prevCounts = calcSonataCounts(state.equippedIds);
    const nextCounts = calcSonataCounts(simulatedIds);

    // 1. COST 超限检查
    const costExceeded = nextCost > MAX_COST;

    // 2. 同名声骸冲突检查（与其他4槽位是否存在相同 species）
    const dupSlotIdx = simulatedIds.findIndex((id, i) => i !== targetSlot && byId(id)?.species === rightEcho.species);
    const hasDuplicateName = dupSlotIdx !== -1;

    // 3. 套装破坏检查（原有 5 件套或 2 件套跌破阈值）
    let brokenSet = null;
    Object.keys(prevCounts).forEach(setId => {
      const before = prevCounts[setId] || 0;
      const after = nextCounts[setId] || 0;
      if (before >= 5 && after < 5) {
        brokenSet = { setId, tier: 5, before, after };
      } else if (!brokenSet && before >= 2 && after < 2) {
        brokenSet = { setId, tier: 2, before, after };
      }
    });

    return {
      isPinMode,
      prevCost,
      nextCost,
      costExceeded,
      hasDuplicateName,
      dupSlotIdx,
      brokenSet,
      prevCounts,
      nextCounts,
      sameEcho: leftEcho.id === rightEcho.id
    };
  }

  // ---------- Render: Set Filter Dropdown ----------
  function initSetFilterOptions() {
    const sel = document.getElementById('setFilterSelect');
    sel.innerHTML = '<option value="all">合鸣筛选 / 全部</option>';
    Object.values(SONATA_SETS).forEach(set => {
      const opt = document.createElement('option');
      opt.value = set.id;
      opt.textContent = `合鸣筛选 / ${set.name}`;
      sel.appendChild(opt);
    });
  }

  // ---------- Render: Left Vertical Slot Dock ----------
  function renderSlotDock() {
    const totalCost = getTotalCost(state.equippedIds);
    const costEl = document.getElementById('dockCostValue');
    costEl.textContent = `${totalCost}/${MAX_COST}`;
    costEl.classList.toggle('over', totalCost > MAX_COST);

    const listEl = document.getElementById('slotList');
    listEl.innerHTML = '';

    state.equippedIds.forEach((id, idx) => {
      const echo = byId(id);
      const btn = document.createElement('button');
      btn.className = `slot-item ${idx === 0 ? 'slot-main' : ''} ${idx === state.activeSlotIdx ? 'active' : ''}`;
      btn.title = `${idx + 1}号槽位：${echo.name} (COST ${echo.cost})`;
      btn.innerHTML = `
        ${idx === 0 ? '<span class="slot-main-crown">首位主技</span>' : ''}
        <img class="slot-img" src="${echo.icon}" alt="${echo.name}" />
        <span class="slot-cost-chip">${echo.cost}</span>
        <span class="slot-lv-chip">+${echo.level}</span>
      `;
      btn.addEventListener('click', () => {
        state.activeSlotIdx = idx;
        state.pinnedLeftId = null; // 切换槽位时恢复锚定当前已装配声骸
        if (state.mode === 'v9') {
          state.costFilter = echo.cost; // v9 核心优化：同 COST 默认自动联动筛选！
        }
        // 自动挑选一枚同 COST 且非自身的备选作为右侧对比
        const candidates = getFilteredBackpack().filter(e => e.id !== echo.id);
        if (candidates.length > 0 && (state.selectedRightId === echo.id || byId(state.selectedRightId)?.cost !== echo.cost)) {
          state.selectedRightId = candidates[0].id;
        }
        renderAll();
      });
      listEl.appendChild(btn);
    });
  }

  // ---------- Render: Backpack Filter & Grid ----------
  function getFilteredBackpack() {
    let items = [...ECHO_LIBRARY];
    if (state.costFilter !== 'all') {
      items = items.filter(e => e.cost === Number(state.costFilter));
    }
    if (state.setFilter !== 'all') {
      items = items.filter(e => e.setId === state.setFilter);
    }
    if (state.onlyCurrentSet) {
      const curSet = byId(state.equippedIds[state.activeSlotIdx]).setId;
      items = items.filter(e => e.setId === curSet);
    }

    const eqSet = new Set(state.equippedIds);
    items.sort((a, b) => {
      let cmp = 0;
      if (state.sortMode === 'unequipped') {
        const aEq = eqSet.has(a.id) ? 1 : 0;
        const bEq = eqSet.has(b.id) ? 1 : 0;
        if (aEq !== bEq) cmp = aEq - bEq;
        else cmp = b.cost - a.cost;
      } else if (state.sortMode === 'crit') {
        cmp = calcEffectiveScore(b) - calcEffectiveScore(a);
      } else if (state.sortMode === 'cost_desc') {
        cmp = b.cost - a.cost;
      }
      return state.sortReverse ? -cmp : cmp;
    });
    return items;
  }

  function renderBackpack() {
    // Sync COST tab buttons
    document.querySelectorAll('#costTabs .cost-tab').forEach(btn => {
      const val = btn.dataset.cost;
      btn.classList.toggle('active', String(state.costFilter) === val);
    });
    document.getElementById('setFilterSelect').value = state.setFilter;
    document.getElementById('btnFilterOnlySameSet').classList.toggle('active', state.onlyCurrentSet);

    const grid = document.getElementById('backpackGrid');
    const items = getFilteredBackpack();
    const eqSet = new Set(state.equippedIds);

    if (items.length === 0) {
      grid.innerHTML = '<div class="backpack-empty">当前筛选条件下暂无声骸<br/>可点击顶部「全部」切回完整背包</div>';
      return;
    }

    grid.innerHTML = '';
    items.forEach(echo => {
      const isSelected = echo.id === state.selectedRightId;
      const isPinned = echo.id === state.pinnedLeftId;
      const isEquipped = eqSet.has(echo.id);
      const tile = document.createElement('button');
      tile.className = `echo-tile ${isSelected ? 'selected' : ''} ${isPinned ? 'pinned' : ''}`;
      const isDupSample = echo.id === 'echo_c3_yuanyun_dup';
      tile.innerHTML = `
        <div class="tile-thumb-wrap">
          <img class="tile-thumb" src="${echo.icon}" alt="${echo.name}" />
          ${isPinned ? '<span class="tile-tag tag-pin">标杆</span>' : (isEquipped ? '<span class="tile-tag tag-equipped">已装</span>' : (isDupSample ? '<span class="tile-tag tag-dup">同名</span>' : ''))}
        </div>
        <div class="tile-gold-bar"></div>
        <div class="tile-footer">+${echo.level}</div>
      `;
      tile.addEventListener('click', () => {
        state.selectedRightId = echo.id;
        renderAll();
      });
      grid.appendChild(tile);
    });
  }

  // ---------- Render: v9 Refactored Comparison Stage ----------
  function renderV9Compare(left, right) {
    const leftSet = SONATA_SETS[left.setId];
    const rightSet = SONATA_SETS[right.setId];
    const rules = evaluateReplacementRules(left, right);

    // Build main stat summary & diff status
    const leftMainText = left.mainStats.map(s => `${STAT_META[s.key].label} <b>${fmtVal(s.key, s.value)}</b>`).join(' ');
    const rightMainText = right.mainStats.map(s => `${STAT_META[s.key].label} <b>${fmtVal(s.key, s.value)}</b>`).join(' ');
    const mainIdentical =
      left.mainStats.length === right.mainStats.length &&
      left.mainStats.every((s, i) => s.key === right.mainStats[i].key && Math.abs(s.value - right.mainStats[i].value) < 0.05);

    // Build 3-tier substat maps
    const leftSubMap = getStatMap(left, false);
    const rightSubMap = getStatMap(right, false);

    function renderTierRows(keys, tierClass) {
      const presentKeys = keys.filter(k => leftSubMap[k] !== undefined || rightSubMap[k] !== undefined);
      if (presentKeys.length === 0) return '';
      const starColor = tierClass === 'tier-core' ? '#ecd391' : '#dfd9b2';
      return presentKeys.map(k => {
        const lVal = leftSubMap[k];
        const rVal = rightSubMap[k];
        const diff = fmtDiff(k, (rVal || 0) - (lVal || 0));
        const label = STAT_META[k].label;
        return `
          <div class="stat-row-pair">
            <div class="stat-cell ${tierClass}">
              <span class="stat-name">${starSvg(starColor)}${label}</span>
              <span class="stat-val-group">
                ${lVal !== undefined ? `<span class="stat-val">${fmtVal(k, lVal)}</span>` : '<span class="stat-missing">—</span>'}
              </span>
            </div>
            <div class="stat-cell ${tierClass}">
              <span class="stat-name">${starSvg(starColor)}${label}</span>
              <span class="stat-val-group">
                ${rVal !== undefined ? `<span class="stat-val">${fmtVal(k, rVal)}</span>` : '<span class="stat-missing">—</span>'}
                <span class="diff-text ${diff.cls}">(${diff.text})</span>
              </span>
            </div>
          </div>
        `;
      }).join('');
    }

    const coreRowsHtml = renderTierRows(state.coreKeys, 'tier-core');
    const subRowsHtml = renderTierRows(state.subKeys, 'tier-sub');

    // General tier: list each side's OWN real non-effective stats independently (exact v9 spec!)
    const leftGen = left.substats.filter(s => getTierOf(s.key) === 'gen');
    const rightGen = right.substats.filter(s => getTierOf(s.key) === 'gen');
    const maxGenLen = Math.max(leftGen.length, rightGen.length);
    let genRowsHtml = '';
    for (let i = 0; i < maxGenLen; i++) {
      const l = leftGen[i];
      const r = rightGen[i];
      genRowsHtml += `
        <div class="stat-row-pair">
          <div class="stat-cell tier-gen">
            ${l ? `<span class="stat-name">${starSvg('#6c7582')}${STAT_META[l.key].label}</span><span class="stat-val">${fmtVal(l.key, l.value)}</span>` : ''}
          </div>
          <div class="stat-cell tier-gen">
            ${r ? `<span class="stat-name">${starSvg('#6c7582')}${STAT_META[r.key].label}</span><span class="stat-val">${fmtVal(r.key, r.value)}</span>` : ''}
          </div>
        </div>
      `;
    }

    // Skill collapse status
    const isMainSlot = state.activeSlotIdx === 0 && !rules.isPinMode;
    const skillDiffers = left.species !== right.species;
    const skillNoteHtml = isMainSlot
      ? (skillDiffers ? '<span class="ct-note warn">⚠ 首位主槽位：异名声骸将变更主动技</span>' : '<span class="ct-note">首位主槽位 · 同名技能不变</span>')
      : '<span class="ct-note">非首位槽位，战斗不触发主动技</span>';

    // Sonata Set Bar (Merged when same set, Split when different set!)
    const sameSet = left.setId === right.setId;
    const leftBeforeCnt = rules.prevCounts[left.setId] || 0;
    const leftAfterCnt = rules.nextCounts[left.setId] || 0;
    const rightBeforeCnt = rules.prevCounts[right.setId] || 0;
    const rightAfterCnt = rules.nextCounts[right.setId] || 0;

    let sonataHtml = '';
    if (sameSet && !rules.hasDuplicateName) {
      sonataHtml = `
        <div class="sonata-merged">
          <span class="sonata-name">
            ${setBadgeHtml(leftSet)}
            ${leftSet.name}
          </span>
          <div>
            <span class="sonata-count keep">${leftAfterCnt}/5（同合鸣 · 套装保持）</span>
            <button class="detail-link-btn" id="btnToggleSetDetail">[详情 ${state.setDetailExpanded ? '▴' : '▾'}]</button>
          </div>
        </div>
      `;
    } else {
      const leftDrop = leftAfterCnt < leftBeforeCnt;
      sonataHtml = `
        <div class="sonata-split">
          <div class="sonata-half ${leftDrop ? 'breaking' : ''}">
            <span class="sonata-name">
              ${setBadgeHtml(leftSet)}
              ${leftSet.name}
            </span>
            <span class="sonata-count ${leftDrop ? 'drop' : ''}">${leftBeforeCnt}/5 → ${leftAfterCnt}/5</span>
          </div>
          <div class="sonata-half">
            <span class="sonata-name">
              ${setBadgeHtml(rightSet)}
              ${rightSet.name}
            </span>
            <div>
              <span class="sonata-count">${rightBeforeCnt}/5 → ${rightAfterCnt}/5</span>
              <button class="detail-link-btn" id="btnToggleSetDetail">[详情 ${state.setDetailExpanded ? '▴' : '▾'}]</button>
            </div>
          </div>
        </div>
      `;
    }

    if (state.setDetailExpanded) {
      sonataHtml += `
        <div class="sonata-detail-box">
          <div><strong>${leftSet.name}</strong><br/>2件：${leftSet.desc2}<br/>5件：${leftSet.desc5}</div>
          <div><strong>${rightSet.name}</strong><br/>2件：${rightSet.desc2}<br/>5件：${rightSet.desc5}</div>
        </div>
      `;
    }

    // Net Panel Impact Calculator (Effective Core + Sub + Main Stat Changes)
    const leftTotal = getStatMap(left, true);
    const rightTotal = getStatMap(right, true);
    const orderedEffectiveKeys = [...new Set([
      ...state.coreKeys,
      ...state.subKeys,
      ...left.mainStats.map(s => s.key),
      ...right.mainStats.map(s => s.key)
    ])].filter(k => k !== 'atk_flat' && k !== 'hp_flat'); // 排除固定小主词条噪音

    const netDeltas = [];
    orderedEffectiveKeys.forEach(k => {
      const delta = (rightTotal[k] || 0) - (leftTotal[k] || 0);
      if (Math.abs(delta) >= 0.05) {
        netDeltas.push({ key: k, delta, ...fmtDiff(k, delta) });
      }
    });

    const netChipsHtml = netDeltas.length > 0
      ? netDeltas.map(d => `<div class="net-chip ${d.cls}">${STAT_META[d.key].short} ${d.text}</div>`).join('')
      : '<div class="net-chip neu">有效面板数值持平（无净变化）</div>';

    // Global Foolproof Alert Banner (Borderless Open-Ended Light Bar!)
    let alertHtml = '';
    if (rules.sameEcho) {
      alertHtml = `
        <div class="alert-open-bar safe">
          <div class="alert-left"><span class="alert-diamond">❖</span><span>当前左右为同一枚声骸，请从左侧背包点击其他备选进行对比</span></div>
          <span class="alert-right">COST ${rules.prevCost}/${MAX_COST}</span>
        </div>
      `;
    } else if (rules.isPinMode) {
      alertHtml = `
        <div class="alert-open-bar warning">
          <div class="alert-left"><span class="alert-diamond">📌</span><span>当前为「背包自由横评模式（已解绑已穿戴标杆）」— 仅对比数值，不直接变更角色槽位</span></div>
          <span class="alert-right">Pin 对比态</span>
        </div>
      `;
    } else if (rules.costExceeded) {
      alertHtml = `
        <div class="alert-open-bar danger">
          <div class="alert-left"><span class="alert-diamond">◈</span><span>替换预警：将超出角色总 COST 上限，无法直接装配</span></div>
          <span class="alert-right">(${rules.prevCost}/${MAX_COST} → ${rules.nextCost}/${MAX_COST})</span>
        </div>
      `;
    } else if (rules.hasDuplicateName) {
      alertHtml = `
        <div class="alert-open-bar danger">
          <div class="alert-left"><span class="alert-diamond">◈</span><span>替换预警：与 ${rules.dupSlotIdx + 1} 号位「${right.species}」同名，合鸣计数将不重复生效</span></div>
          <span class="alert-right">(${leftBeforeCnt}/5 → ${leftAfterCnt}/5)</span>
        </div>
      `;
    } else if (rules.brokenSet) {
      const bSet = SONATA_SETS[rules.brokenSet.setId];
      alertHtml = `
        <div class="alert-open-bar danger">
          <div class="alert-left"><span class="alert-diamond">◈</span><span>替换预警：将破坏「${bSet.name}」${rules.brokenSet.tier}件套效果</span></div>
          <span class="alert-right">(${rules.brokenSet.before}/5 → ${rules.brokenSet.after}/5)</span>
        </div>
      `;
    } else {
      alertHtml = `
        <div class="alert-open-bar safe">
          <div class="alert-left"><span class="alert-diamond">✓</span><span>规则校验通过：COST ${rules.nextCost}/${MAX_COST} 合规，「${leftSet.name}」5件套效果完整保留</span></div>
          <span class="alert-right">可安全替换</span>
        </div>
      `;
    }

    const isFav = state.favorites.has(right.id);
    const isLock = state.locks.has(right.id);

    return `
      <!-- Echo Headers -->
      <div class="two-col">
        <div class="echo-head-card">
          <div class="echo-title-row">
            <span class="echo-name">${left.name}</span>
            <span class="echo-lv-group">
              <span class="echo-lv">+${left.level}</span>
              ${setBadgeHtml(leftSet)}
            </span>
          </div>
          <div class="echo-meta-row">
            <span class="cost-badge-inline">COST ${left.cost}</span>
            ${rules.isPinMode
              ? '<span class="char-badge">背包自定义标杆</span><button class="pin-pill is-action" id="btnUnpinLeft">恢复已装配</button>'
              : `<span class="char-badge"><img src="assets/icons/char_aimisi.png" alt="爱弥斯" />爱弥斯装配中</span><span class="pin-pill is-benchmark">📌 当前标杆</span>`
            }
          </div>
        </div>

        <div class="echo-head-card is-right">
          <div class="echo-title-row">
            <span class="echo-name candidate">${right.name}</span>
            <span class="echo-lv-group">
              <span class="echo-lv">+${right.level}</span>
              ${setBadgeHtml(rightSet)}
            </span>
          </div>
          <div class="echo-meta-row">
            <span class="cost-badge-inline">COST ${right.cost}</span>
            <button class="pin-pill is-action" id="btnPinRight" title="将此声骸钉在左侧作为标杆，对比背包任意两枚声骸">设为标杆 📌</button>
            <button class="mini-icon-btn ${isFav ? 'on' : ''}" id="btnFavRight" title="标记喜爱">♥</button>
            <button class="mini-icon-btn ${isLock ? 'on' : ''}" id="btnLockRight" title="锁定保护">🔒</button>
          </div>
        </div>
      </div>

      <!-- Compact 1-Row Main Stat Alignment Bar -->
      <div class="two-col">
        <div class="main-stat-strip">
          <div class="main-stat-vals"><span class="main-stat-label">主词条</span>${leftMainText}</div>
        </div>
        <div class="main-stat-strip">
          <div class="main-stat-vals">${rightMainText}</div>
          <span class="status-chip ${mainIdentical ? 'flat' : 'changed'}">${mainIdentical ? '持平' : '属性变更'}</span>
        </div>
      </div>

      <!-- Tier 1: Core Effective Substats -->
      ${coreRowsHtml ? `
        <div class="tier-group">
          <div class="tier-title core">★ 核心有效词条</div>
          ${coreRowsHtml}
        </div>
      ` : ''}

      <!-- Tier 2: Secondary Effective Substats -->
      ${subRowsHtml ? `
        <div class="tier-group">
          <div class="tier-title sub">● 次级有效词条</div>
          ${subRowsHtml}
        </div>
      ` : ''}

      <!-- Tier 3: General Non-Effective Substats -->
      ${genRowsHtml ? `
        <div class="tier-group">
          <div class="tier-title gen">○ 一般词条</div>
          ${genRowsHtml}
        </div>
      ` : ''}

      <!-- Dual-Sync Collapsible Echo Skill Bar -->
      <div class="collapse-bar">
        <button class="collapse-trigger" id="btnToggleSkill">
          <span class="ct-left">
            <span class="ct-title">声骸技能</span>
            <span class="ct-pill">[${state.skillExpanded ? '已同步展开 · 点击收起 ▴' : '双边已折叠 · 同步展开 ▾'}]</span>
          </span>
          ${skillNoteHtml}
        </button>
        ${state.skillExpanded ? `
          <div class="skill-expanded-body">
            <div><strong>${left.name}：</strong>${left.skill}</div>
            <div><strong>${right.name}：</strong>${right.skill}</div>
          </div>
        ` : ''}
      </div>

      <!-- Sonata Set Bar (Merged / Split) -->
      <div class="sonata-bar-wrap">
        ${sonataHtml}
      </div>

      <!-- Bottom-Anchored Net Panel Impact Decision Box -->
      <div class="net-impact-box">
        <div class="net-impact-title">
          <span>替换后角色有效面板净变化</span>
          <span style="font-size:11px;color:#7f8b9c;">${rules.isPinMode ? '基于 Pin 标杆计算' : `对应 ${state.activeSlotIdx + 1} 号槽位`}</span>
        </div>
        <div class="net-impact-chips">
          ${netChipsHtml}
        </div>
      </div>

      <!-- Borderless Open-Ended Risk Alert / Safe Confirm Bar -->
      ${alertHtml}
    `;
  }

  // ---------- Render: Original In-Game Pain-Point Mode ----------
  function renderOriginalCompare(left, right) {
    const leftSet = SONATA_SETS[left.setId];
    const rightSet = SONATA_SETS[right.setId];

    function renderOrigCard(echo, setObj, isEquippedCard) {
      return `
        <div class="echo-head-card">
          <div class="echo-title-row">
            <span class="echo-name ${isEquippedCard ? '' : 'candidate'}">${echo.name}</span>
            <span class="echo-lv-group">
              <span class="echo-lv">+${echo.level}</span>
              ${setBadgeHtml(setObj)}
            </span>
          </div>
          <div class="echo-meta-row">
            <span class="cost-badge-inline">COST ${echo.cost}</span>
            ${isEquippedCard ? '<span class="char-badge"><img src="assets/icons/char_aimisi.png" alt="爱弥斯" />爱弥斯装配中</span>' : ''}
          </div>
          <div class="orig-main-box" style="margin-top:4px;">
            ${echo.mainStats.map(s => `
              <div class="orig-stat-line">
                <span>${STAT_META[s.key].label}</span>
                <strong>${fmtVal(s.key, s.value)}</strong>
              </div>
            `).join('')}
          </div>
          <div class="orig-main-box" style="margin-top:2px;">
            ${echo.substats.map((s, idx) => `
              <div class="orig-sub-line ${idx % 2 === 0 ? 'even' : ''}">
                <span>✦ ${STAT_META[s.key].label}</span>
                <span>${fmtVal(s.key, s.value)}</span>
              </div>
            `).join('')}
          </div>
          <div class="orig-wall-block">
            <h5>声骸技能</h5>
            <p>${echo.skill}</p>
            <h5 style="margin-top:10px;">合鸣效果</h5>
            <p>○ ${setObj.name} (2件)：${setObj.desc2}</p>
            <p>○ ${setObj.name} (5件)：${setObj.desc5}</p>
          </div>
        </div>
      `;
    }

    return `
      <div class="two-col">
        ${renderOrigCard(left, leftSet, true)}
        ${renderOrigCard(right, rightSet, false)}
      </div>
    `;
  }

  // ---------- Render: Compare Panel Container & Bind Dynamic Events ----------
  function renderComparePanel() {
    const left = getLeftEcho();
    const right = getRightEcho();
    const isV9 = state.mode === 'v9';

    document.getElementById('originalCallout').hidden = isV9;
    document.getElementById('origTopExtras').hidden = isV9;
    document.getElementById('presetBarRow').hidden = !isV9;

    const container = document.getElementById('compareContent');
    container.innerHTML = isV9 ? renderV9Compare(left, right) : renderOriginalCompare(left, right);

    // Update bottom action button state
    const btnEquip = document.getElementById('btnEquipAction');
    const rules = evaluateReplacementRules(left, right);
    if (!isV9) {
      btnEquip.textContent = '装配';
      btnEquip.disabled = rules.sameEcho;
    } else if (rules.isPinMode) {
      btnEquip.textContent = '退出 Pin 态';
      btnEquip.disabled = false;
    } else if (rules.costExceeded) {
      btnEquip.textContent = 'COST 超限';
      btnEquip.disabled = true;
    } else {
      btnEquip.textContent = rules.sameEcho ? '已装配' : '替换';
      btnEquip.disabled = rules.sameEcho;
    }

    // Bind dynamic buttons inside Compare Surface
    const btnPin = document.getElementById('btnPinRight');
    if (btnPin) {
      btnPin.addEventListener('click', () => {
        state.pinnedLeftId = right.id;
        // 挑另一枚备选放到右侧，方便立即横评
        const other = getFilteredBackpack().find(e => e.id !== right.id);
        if (other) state.selectedRightId = other.id;
        showToast(`已将「${right.name}」设为左侧标杆，现可自由对比背包内任意声骸`);
        renderAll();
      });
    }

    const btnUnpin = document.getElementById('btnUnpinLeft');
    if (btnUnpin) {
      btnUnpin.addEventListener('click', () => {
        state.pinnedLeftId = null;
        showToast('已恢复锚定当前槽位已装配声骸');
        renderAll();
      });
    }

    const btnFav = document.getElementById('btnFavRight');
    if (btnFav) {
      btnFav.addEventListener('click', () => {
        if (state.favorites.has(right.id)) state.favorites.delete(right.id);
        else state.favorites.add(right.id);
        renderComparePanel();
      });
    }

    const btnLock = document.getElementById('btnLockRight');
    if (btnLock) {
      btnLock.addEventListener('click', () => {
        if (state.locks.has(right.id)) state.locks.delete(right.id);
        else state.locks.add(right.id);
        renderComparePanel();
      });
    }

    const btnSkill = document.getElementById('btnToggleSkill');
    if (btnSkill) {
      btnSkill.addEventListener('click', () => {
        state.skillExpanded = !state.skillExpanded;
        renderComparePanel();
      });
    }

    const btnSetDetail = document.getElementById('btnToggleSetDetail');
    if (btnSetDetail) {
      btnSetDetail.addEventListener('click', () => {
        state.setDetailExpanded = !state.setDetailExpanded;
        renderComparePanel();
      });
    }
  }

  function renderModeButtons() {
    document.querySelectorAll('.mode-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === state.mode);
    });
  }

  function renderAll() {
    renderModeButtons();
    renderSlotDock();
    renderBackpack();
    renderComparePanel();
  }

  // ---------- Quick Guided Scenarios ----------
  function applyScenario(key) {
    state.mode = 'v9';
    state.equippedIds = [...INITIAL_EQUIPPED_IDS];
    state.setFilter = 'all';
    state.onlyCurrentSet = false;
    state.skillExpanded = false;
    state.setDetailExpanded = false;
    state.pinnedLeftId = null;
    applyPreset('amis_crit', true);

    if (key === 'default') {
      state.activeSlotIdx = 1;
      state.costFilter = 3;
      state.selectedRightId = 'echo_c3_cangsun';
      showToast('已加载 v9 终稿样本：破坏「长路启航之星」5件套红预警');
    } else if (key === 'safe_upgrade') {
      state.activeSlotIdx = 1;
      state.costFilter = 3;
      state.selectedRightId = 'echo_c3_chiyu_longroad';
      showToast('已加载：同合鸣单行融合态 + 安全升级校验通过');
    } else if (key === 'cost_overflow') {
      state.activeSlotIdx = 1; // COST 3 slot
      state.costFilter = 'all';
      state.selectedRightId = 'echo_c4_heishimao'; // COST 4 -> 13/12!
      showToast('已加载：跨 COST 对比触发 12/12 → 13/12 超限拦截');
    } else if (key === 'duplicate_name') {
      state.activeSlotIdx = 2; // 3号槽位（铁甲护卫）
      state.costFilter = 3;
      state.selectedRightId = 'echo_c3_yuanyun_dup'; // 与2号槽位双极·渊陨重锋同名！
      showToast('已加载：3号位误装同名声骸 → 触发同名冲突预警');
    } else if (key === 'pin_compare') {
      state.activeSlotIdx = 1;
      state.costFilter = 3;
      state.pinnedLeftId = 'echo_c3_cangsun';
      state.selectedRightId = 'echo_c3_chiyu_longroad';
      showToast('已加载：Pin 解绑标杆，直接横评背包内两枚未装配声骸');
    } else if (key === 'main_slot_skill') {
      state.activeSlotIdx = 0; // 1号首位槽位
      state.costFilter = 4;
      state.selectedRightId = 'echo_c4_chiyan';
      state.skillExpanded = true;
      showToast('已加载：1号首位主槽位，提示主动技能变更并同步展开对比');
    }
    renderAll();
  }

  // ---------- Tier Preset & Custom Modal ----------
  function applyPreset(presetId, silent = false) {
    const p = TIER_PRESETS[presetId];
    if (!p) return;
    state.presetId = presetId;
    state.coreKeys = [...p.core];
    state.subKeys = [...p.sub];
    document.getElementById('currentPresetName').textContent = p.name;
    document.querySelectorAll('.preset-option[data-preset]').forEach(el => {
      el.classList.toggle('active', el.dataset.preset === presetId);
    });
    if (!silent) {
      showToast(`已切换词条分档：${p.name}`);
      renderAll();
    }
  }

  function openTierModal() {
    draftCore = [...state.coreKeys];
    draftSub = [...state.subKeys];
    renderTierEditorGrid();
    document.getElementById('shareCodeInput').value = buildShareCode(draftCore, draftSub);
    document.getElementById('tierModalBackdrop').hidden = false;
  }

  function buildShareCode(core, sub) {
    return `WW-CUSTOM-C[${core.join(',')}]-S[${sub.join(',')}]`;
  }

  function renderTierEditorGrid() {
    const grid = document.getElementById('tierEditorGrid');
    grid.innerHTML = '';
    EDITABLE_SUBSTAT_KEYS.forEach(k => {
      const t = draftCore.includes(k) ? 'core' : (draftSub.includes(k) ? 'sub' : 'gen');
      const labelMap = { core: '★ 核心', sub: '● 次级', gen: '○ 一般' };
      const btn = document.createElement('button');
      btn.className = `tier-chip-btn ${t}`;
      btn.innerHTML = `<span>${STAT_META[k].short}</span><small>${labelMap[t]}</small>`;
      btn.addEventListener('click', () => {
        // Cycle: gen -> core -> sub -> gen
        draftCore = draftCore.filter(x => x !== k);
        draftSub = draftSub.filter(x => x !== k);
        if (t === 'gen') draftCore.push(k);
        else if (t === 'core') draftSub.push(k);
        document.getElementById('shareCodeInput').value = buildShareCode(draftCore, draftSub);
        renderTierEditorGrid();
      });
      grid.appendChild(btn);
    });
  }

  function importShareCode(raw) {
    const code = raw.trim().toUpperCase();
    if (code === 'WW-AMIS-CRIT-V9') {
      draftCore = [...TIER_PRESETS.amis_crit.core];
      draftSub = [...TIER_PRESETS.amis_crit.sub];
      renderTierEditorGrid();
      showToast('已导入「爱弥斯双暴方案」分享码');
      return;
    }
    if (code === 'WW-AMIS-ER-V9') {
      draftCore = [...TIER_PRESETS.amis_er.core];
      draftSub = [...TIER_PRESETS.amis_er.sub];
      renderTierEditorGrid();
      showToast('已导入「共鸣效率循环方案」分享码');
      return;
    }
    const m = raw.trim().match(/C\[([^\]]*)\]-S\[([^\]]*)\]/i);
    if (m) {
      const cKeys = m[1].split(',').map(s => s.trim()).filter(k => EDITABLE_SUBSTAT_KEYS.includes(k));
      const sKeys = m[2].split(',').map(s => s.trim()).filter(k => EDITABLE_SUBSTAT_KEYS.includes(k) && !cKeys.includes(k));
      draftCore = cKeys;
      draftSub = sKeys;
      renderTierEditorGrid();
      showToast('已解析自定义分档代码');
      return;
    }
    showToast('分享码格式无效，示例：WW-AMIS-CRIT-V9 或 WW-AMIS-ER-V9');
  }

  // ---------- Static UI Event Bindings ----------
  function bindEvents() {
    // Mode switch
    document.getElementById('btnModeV9').addEventListener('click', () => {
      state.mode = 'v9';
      state.costFilter = byId(state.equippedIds[state.activeSlotIdx]).cost;
      renderAll();
    });
    document.getElementById('btnModeOriginal').addEventListener('click', () => {
      state.mode = 'original';
      state.costFilter = 'all'; // 还原原版痛点：默认停在“全部”
      state.pinnedLeftId = null;
      renderAll();
    });
    document.getElementById('btnQuickToV9').addEventListener('click', () => {
      state.mode = 'v9';
      state.costFilter = byId(state.equippedIds[state.activeSlotIdx]).cost;
      renderAll();
    });
    document.getElementById('btnSwapModeIcon').addEventListener('click', () => {
      if (state.mode === 'v9') {
        state.mode = 'original';
        state.costFilter = 'all';
        state.pinnedLeftId = null;
        showToast('已切换至「原版实机痛点模式」进行前后对照');
      } else {
        state.mode = 'v9';
        state.costFilter = byId(state.equippedIds[state.activeSlotIdx]).cost;
        showToast('已切换至「改版方案 v9」');
      }
      renderAll();
    });

    // COST filter tabs
    document.querySelectorAll('#costTabs .cost-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.cost;
        state.costFilter = val === 'all' ? 'all' : Number(val);
        renderBackpack();
      });
    });

    // Set filter dropdown & quick same-set toggle
    document.getElementById('setFilterSelect').addEventListener('change', e => {
      state.setFilter = e.target.value;
      state.onlyCurrentSet = false;
      renderBackpack();
    });

    document.getElementById('btnFilterOnlySameSet').addEventListener('click', () => {
      state.onlyCurrentSet = !state.onlyCurrentSet;
      if (state.onlyCurrentSet) state.setFilter = 'all';
      renderBackpack();
      showToast(state.onlyCurrentSet ? '已筛选：仅看当前槽位同合鸣声骸' : '已取消同合鸣限定');
    });

    document.getElementById('sortSelect').addEventListener('change', e => {
      state.sortMode = e.target.value;
      renderBackpack();
    });

    document.getElementById('btnReverseSort').addEventListener('click', () => {
      state.sortReverse = !state.sortReverse;
      renderBackpack();
    });

    // Reset buttons
    document.getElementById('btnResetEquip').addEventListener('click', () => applyScenario('default'));
    document.getElementById('btnResetDemo').addEventListener('click', () => applyScenario('default'));

    // Scenario dropdown
    const scMenu = document.getElementById('scenarioMenu');
    document.getElementById('btnScenarios').addEventListener('click', e => {
      e.stopPropagation();
      scMenu.classList.toggle('open');
      document.getElementById('presetMenu').classList.remove('open');
    });
    document.querySelectorAll('.scenario-item').forEach(btn => {
      btn.addEventListener('click', () => {
        scMenu.classList.remove('open');
        applyScenario(btn.dataset.scenario);
      });
    });

    // Preset dropdown
    const prMenu = document.getElementById('presetMenu');
    document.getElementById('btnPresetToggle').addEventListener('click', e => {
      e.stopPropagation();
      prMenu.classList.toggle('open');
      scMenu.classList.remove('open');
    });
    document.querySelectorAll('.preset-option[data-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        prMenu.classList.remove('open');
        applyPreset(btn.dataset.preset);
      });
    });
    document.getElementById('btnOpenCustomTier').addEventListener('click', () => {
      prMenu.classList.remove('open');
      openTierModal();
    });

    // Close dropdowns on outside click
    document.addEventListener('click', () => {
      scMenu.classList.remove('open');
      prMenu.classList.remove('open');
    });

    // Tier Modal events
    document.getElementById('btnCloseTierModal').addEventListener('click', () => {
      document.getElementById('tierModalBackdrop').hidden = true;
    });
    document.getElementById('btnImportCode').addEventListener('click', () => {
      importShareCode(document.getElementById('shareCodeInput').value);
    });
    document.getElementById('btnCopyCode').addEventListener('click', () => {
      const code = document.getElementById('shareCodeInput').value;
      if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
      showToast(`已复制分档代码：${code}`);
    });
    document.getElementById('btnResetTiers').addEventListener('click', () => {
      draftCore = [...TIER_PRESETS.amis_crit.core];
      draftSub = [...TIER_PRESETS.amis_crit.sub];
      document.getElementById('shareCodeInput').value = TIER_PRESETS.amis_crit.code;
      renderTierEditorGrid();
    });
    document.getElementById('btnApplyTiers').addEventListener('click', () => {
      state.coreKeys = [...draftCore];
      state.subKeys = [...draftSub];
      state.presetId = 'custom';
      document.getElementById('currentPresetName').textContent = '自定义分档方案';
      document.querySelectorAll('.preset-option[data-preset]').forEach(el => el.classList.remove('active'));
      document.getElementById('tierModalBackdrop').hidden = true;
      showToast('已应用自定义词条分档，对比光条与净变化已实时更新');
      renderAll();
    });

    // Case Study Drawer events
    const drawer = document.getElementById('drawerBackdrop');
    document.getElementById('btnCaseStudy').addEventListener('click', () => { drawer.hidden = false; });
    document.getElementById('btnHudHelp').addEventListener('click', () => { drawer.hidden = false; });
    document.getElementById('btnCloseDrawer').addEventListener('click', () => { drawer.hidden = true; });
    drawer.addEventListener('click', e => {
      if (e.target === drawer) drawer.hidden = true;
    });

    // Equip / Replace real interactive action!
    document.getElementById('btnEquipAction').addEventListener('click', () => {
      const left = getLeftEcho();
      const right = getRightEcho();
      const rules = evaluateReplacementRules(left, right);

      if (state.mode === 'v9' && rules.isPinMode) {
        state.pinnedLeftId = null;
        showToast('已退出 Pin 横评态，恢复已装配标杆');
        renderAll();
        return;
      }
      if (rules.costExceeded) {
        showToast(`无法装配：总 COST 将达到 ${rules.nextCost}/${MAX_COST}`);
        return;
      }

      const otherIdx = state.equippedIds.findIndex((id, i) => id === right.id && i !== state.activeSlotIdx);
      if (otherIdx !== -1) {
        state.equippedIds[otherIdx] = state.equippedIds[state.activeSlotIdx];
      }
      state.equippedIds[state.activeSlotIdx] = right.id;
      state.selectedRightId = left.id; // 把被换下来的旧声骸放在右侧方便对比/换回
      showToast(`已将「${right.name}」装配至 ${state.activeSlotIdx + 1} 号位（可点左下角↺一键重置配装）`);
      renderAll();
    });

    document.getElementById('btnUpgradeHint').addEventListener('click', () => {
      showToast('当前原型聚焦「声骸对比与决策重构」核心场景，强化面板已做轻量收敛');
    });

    // Immersive Full-Client Mode toggle
    const pBar = document.getElementById('portfolioBar');
    const stageShell = document.getElementById('stageShell');
    const btnRestore = document.getElementById('btnRestoreBar');
    document.getElementById('btnToggleImmersive').addEventListener('click', () => {
      pBar.classList.add('hidden-bar');
      stageShell.classList.add('full-immersive');
      btnRestore.hidden = false;
      showToast('已进入纯客户端沉浸视野，点击顶部悬浮钮可恢复控制台');
    });
    btnRestore.addEventListener('click', () => {
      pBar.classList.remove('hidden-bar');
      stageShell.classList.remove('full-immersive');
      btnRestore.hidden = true;
    });

    // Footer helper buttons
    document.getElementById('btnFooterCompareTip').addEventListener('click', () => {
      document.getElementById('drawerBackdrop').hidden = false;
    });
    document.getElementById('btnFooterExpandAll').addEventListener('click', () => {
      const next = !(state.skillExpanded && state.setDetailExpanded);
      state.skillExpanded = next;
      state.setDetailExpanded = next;
      renderComparePanel();
    });
  }

  // ---------- Bootstrap ----------
  initSetFilterOptions();
  bindEvents();
  renderAll();
})();
