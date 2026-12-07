// 《鸣潮》声骸对比重构交互原型 · 数据层
// 基于实机 1080p 样本「爱弥斯 · 双极·渊陨重锋 vs 共鸣回响·冠顶苍隼」及扩展验收用例构建

const STAT_META = {
  crit_rate: { label: '暴击', short: '暴击率', unit: '%' },
  crit_dmg: { label: '暴击伤害', short: '暴击伤害', unit: '%' },
  atk_pct: { label: '攻击', short: '攻击', unit: '%' },
  er: { label: '共鸣效率', short: '共鸣效率', unit: '%' },
  basic_dmg: { label: '普攻伤害加成', short: '普攻增伤', unit: '%' },
  heavy_dmg: { label: '重击伤害加成', short: '重击增伤', unit: '%' },
  skill_dmg: { label: '共鸣技能伤害加成', short: '技能增伤', unit: '%' },
  lib_dmg: { label: '共鸣解放伤害加成', short: '解放增伤', unit: '%' },
  atk_flat: { label: '攻击', short: '固定攻击', unit: '' },
  hp_flat: { label: '生命', short: '生命', unit: '' },
  hp_pct: { label: '生命', short: '生命%', unit: '%' },
  def_flat: { label: '防御', short: '防御', unit: '' },
  def_pct: { label: '防御', short: '防御%', unit: '%' },
  fusion_dmg: { label: '热熔伤害加成', short: '热熔增伤', unit: '%' }
};

const SONATA_SETS = {
  long_road: {
    id: 'long_road',
    name: '长路启航之星',
    color: '#e57b72',
    icon: '♦',
    desc2: '热熔伤害提升 10%',
    desc5: '角色施放共鸣解放后，自身热熔伤害额外提升 30%，暴击率提升 8%，持续 15 秒。'
  },
  mottled_foam: {
    id: 'mottled_foam',
    name: '斑驳粉饰之沫',
    color: '#de8363',
    icon: '◎',
    desc2: '热熔伤害提升 10%',
    desc5: '角色为敌人添加【聚爆效应】时，自身热熔伤害提升 10%，持续 15 秒（可叠加）。'
  },
  gold_shield: {
    id: 'gold_shield',
    name: '浮星祛暗',
    color: '#e2c572',
    icon: '◈',
    desc2: '衍射伤害提升 10%',
    desc5: '使用变奏技能登场时，衍射伤害提升 30%，持续 15 秒。'
  },
  wind_gale: {
    id: 'wind_gale',
    name: '啸谷长风',
    color: '#5cc89a',
    icon: '❂',
    desc2: '气动伤害提升 10%',
    desc5: '使用变奏技能登场时，气动伤害提升 30%，持续 15 秒。'
  },
  void_eclipse: {
    id: 'void_eclipse',
    name: '沉日劫明',
    color: '#a889ea',
    icon: '✦',
    desc2: '湮灭伤害提升 10%',
    desc5: '使用普攻或重击时，湮灭伤害提升 7.5%，最多叠加 4 层。'
  }
};

// 角色分档方案（支持下拉切换 + 自定义 + 分享码导入）
const TIER_PRESETS = {
  amis_crit: {
    id: 'amis_crit',
    name: '爱弥斯双暴方案',
    code: 'WW-AMIS-CRIT-V9',
    core: ['crit_dmg', 'crit_rate'],
    sub: ['atk_pct', 'er']
  },
  amis_er: {
    id: 'amis_er',
    name: '共鸣效率循环方案',
    code: 'WW-AMIS-ER-V9',
    core: ['er', 'crit_rate'],
    sub: ['crit_dmg', 'atk_pct']
  },
  amis_basic: {
    id: 'amis_basic',
    name: '普攻主C混伤方案',
    code: 'WW-AMIS-BASIC-V9',
    core: ['crit_dmg', 'crit_rate'],
    sub: ['atk_pct', 'basic_dmg']
  }
};

// 可自由编辑的副词条键池
const EDITABLE_SUBSTAT_KEYS = [
  'crit_dmg', 'crit_rate', 'atk_pct', 'er',
  'basic_dmg', 'heavy_dmg', 'skill_dmg', 'lib_dmg',
  'atk_flat', 'hp_pct', 'hp_flat', 'def_pct', 'def_flat'
];

// 初始 5 个已装配槽位（4-3-3-1-1 = 12/12，全套 长路启航之星 5/5）
const INITIAL_EQUIPPED_IDS = [
  'echo_c4_xingsheng',   // 1号首位 COST 4
  'echo_c3_yuanyun',     // 2号槽位 COST 3 (v9 默认标杆!)
  'echo_c3_tiejia',      // 3号槽位 COST 3
  'echo_c1_hanshuang',   // 4号槽位 COST 1
  'echo_c1_youming'      // 5号槽位 COST 1
];

// 15 枚真实截图图标对应的声骸库
const ECHO_LIBRARY = [
  // --- 5 枚初始已装配 ---
  {
    id: 'echo_c4_xingsheng',
    species: '双极·星升辉铳',
    name: '双极·星升辉铳',
    cost: 4,
    level: 25,
    setId: 'long_road',
    icon: 'assets/icons/c4_shuangji_xingsheng.png',
    locked: true,
    favorite: true,
    mainStats: [
      { key: 'crit_rate', value: 22.0 },
      { key: 'atk_flat', value: 150 }
    ],
    substats: [
      { key: 'crit_dmg', value: 18.6 },
      { key: 'atk_pct', value: 8.6 },
      { key: 'hp_flat', value: 390 },
      { key: 'crit_rate', value: 7.5 },
      { key: 'er', value: 10.0 }
    ],
    skill: '使用声骸技能，召唤双极·星升辉铳齐射目标造成多段热熔伤害；首位装配时自身热熔伤害提升 12.00%，共鸣解放伤害提升 12.00%。冷却：20秒。'
  },
  {
    id: 'echo_c3_yuanyun',
    species: '双极·渊陨重锋',
    name: '双极·渊陨重锋',
    cost: 3,
    level: 25,
    setId: 'long_road',
    icon: 'assets/icons/c3_shuangji_yuanyun.png',
    locked: true,
    favorite: true,
    mainStats: [
      { key: 'fusion_dmg', value: 30.0 },
      { key: 'atk_flat', value: 100 }
    ],
    // 严格对齐 1080p 原图 & v9 终稿数据!
    substats: [
      { key: 'crit_dmg', value: 21.0 },
      { key: 'def_flat', value: 70 },
      { key: 'atk_pct', value: 10.1 },
      { key: 'hp_flat', value: 430 },
      { key: 'crit_rate', value: 8.7 }
    ],
    skill: '使用声骸技能，幻形为双极·渊陨重锋快速射击敌人，持续 5 秒；在首位装配时自身导电伤害加成提升 12.00%，普攻伤害加成提升 12.00%。技能冷却：8 秒。自身同时装配双极·星升辉铳时，声骸技能在两者间交替变更。'
  },
  {
    id: 'echo_c3_tiejia',
    species: '铁甲护卫',
    name: '铁甲护卫',
    cost: 3,
    level: 25,
    setId: 'long_road',
    icon: 'assets/icons/c3_tiejia_huwei.png',
    locked: true,
    favorite: false,
    mainStats: [
      { key: 'fusion_dmg', value: 30.0 },
      { key: 'atk_flat', value: 100 }
    ],
    substats: [
      { key: 'crit_dmg', value: 15.0 },
      { key: 'def_flat', value: 50 },
      { key: 'er', value: 9.2 },
      { key: 'basic_dmg', value: 7.9 },
      { key: 'crit_rate', value: 6.9 }
    ],
    skill: '使用声骸技能，幻形为铁甲护卫架盾冲撞，造成 182.40% 物理伤害并击退轻型目标。冷却：15 秒。'
  },
  {
    id: 'echo_c1_hanshuang',
    species: '寒霜棱镜',
    name: '寒霜棱镜',
    cost: 1,
    level: 25,
    setId: 'long_road',
    icon: 'assets/icons/c1_hanshuang_lengjing.png',
    locked: true,
    favorite: false,
    mainStats: [
      { key: 'atk_pct', value: 18.0 },
      { key: 'hp_flat', value: 2280 }
    ],
    substats: [
      { key: 'crit_rate', value: 8.1 },
      { key: 'def_pct', value: 8.1 },
      { key: 'crit_dmg', value: 13.8 },
      { key: 'atk_pct', value: 7.9 },
      { key: 'skill_dmg', value: 7.1 }
    ],
    skill: '使用声骸技能，释放冰晶射线穿透前方敌人，造成 115.20% 冷凝伤害。冷却：8 秒。'
  },
  {
    id: 'echo_c1_youming',
    species: '幽冥乐师',
    name: '幽冥乐师',
    cost: 1,
    level: 25,
    setId: 'long_road',
    icon: 'assets/icons/c1_youming_yueshi.png',
    locked: true,
    favorite: false,
    mainStats: [
      { key: 'atk_pct', value: 18.0 },
      { key: 'hp_flat', value: 2280 }
    ],
    substats: [
      { key: 'crit_dmg', value: 16.2 },
      { key: 'hp_pct', value: 7.9 },
      { key: 'er', value: 10.8 },
      { key: 'crit_rate', value: 6.3 },
      { key: 'heavy_dmg', value: 8.6 }
    ],
    skill: '使用声骸技能，召唤幽冥乐师演奏音波震荡，造成 108.00% 湮灭伤害。冷却：8 秒。'
  },

  // --- 10 枚未装配背包备选（覆盖所有规则与边缘案例） ---
  {
    id: 'echo_c3_cangsun',
    species: '共鸣回响·冠顶苍隼',
    name: '共鸣回响·冠顶苍隼',
    cost: 3,
    level: 25,
    setId: 'mottled_foam',
    icon: 'assets/icons/c3_guanding_cangsun.png',
    locked: true,
    favorite: false,
    mainStats: [
      { key: 'fusion_dmg', value: 30.0 },
      { key: 'atk_flat', value: 100 }
    ],
    // 严格对齐 1080p 原图 & v9 终稿数据!
    substats: [
      { key: 'crit_dmg', value: 13.8 },
      { key: 'def_flat', value: 60 },
      { key: 'atk_pct', value: 7.9 },
      { key: 'crit_rate', value: 9.3 },
      { key: 'basic_dmg', value: 10.1 }
    ],
    skill: '使用声骸技能，幻形为冠顶苍隼，飞向高空对敌人造成至多八段 8.04% 和两段 24.13% 的气动伤害，随后跃下造成一段 155.55% 的气动伤害。技能冷却：15 秒。'
  },
  {
    id: 'echo_c3_chiyu_longroad',
    species: '赤羽火枭',
    name: '赤羽火枭',
    cost: 3,
    level: 25,
    setId: 'long_road',
    icon: 'assets/icons/c3_chiyu_niao_a.png',
    locked: true,
    favorite: true,
    mainStats: [
      { key: 'fusion_dmg', value: 30.0 },
      { key: 'atk_flat', value: 100 }
    ],
    // 同合鸣高质量升级样本（触发同合鸣融合条 + 全绿净提升 + 合规校验通过）
    substats: [
      { key: 'crit_dmg', value: 19.8 },
      { key: 'crit_rate', value: 9.9 },
      { key: 'atk_pct', value: 10.9 },
      { key: 'er', value: 11.6 },
      { key: 'def_flat', value: 40 }
    ],
    skill: '使用声骸技能，振翅俯冲并留下炽焰羽刃，造成 224.00% 热熔伤害。技能冷却：15 秒。'
  },
  {
    id: 'echo_c3_yuanyun_dup',
    species: '双极·渊陨重锋',
    name: '双极·渊陨重锋',
    cost: 3,
    level: 25,
    setId: 'long_road',
    icon: 'assets/icons/c3_shuangji_yuanyun.png',
    locked: false,
    favorite: false,
    mainStats: [
      { key: 'fusion_dmg', value: 30.0 },
      { key: 'atk_flat', value: 100 }
    ],
    // 同名冲突验测样本（给3号位装时，与2号位同名 -> 触发同名红预警！）
    substats: [
      { key: 'crit_dmg', value: 18.6 },
      { key: 'crit_rate', value: 8.7 },
      { key: 'er', value: 10.0 },
      { key: 'hp_flat', value: 360 },
      { key: 'lib_dmg', value: 8.6 }
    ],
    skill: '使用声骸技能，幻形为双极·渊陨重锋快速射击敌人，持续 5 秒。技能冷却：8 秒。'
  },
  {
    id: 'echo_c3_chiyu_foam',
    species: '赤羽火枭',
    name: '赤羽火枭',
    cost: 3,
    level: 25,
    setId: 'mottled_foam',
    icon: 'assets/icons/c3_chiyu_niao_b.png',
    locked: true,
    favorite: false,
    mainStats: [
      { key: 'er', value: 32.0 },
      { key: 'atk_flat', value: 100 }
    ],
    substats: [
      { key: 'crit_rate', value: 10.5 },
      { key: 'crit_dmg', value: 17.4 },
      { key: 'er', value: 12.4 },
      { key: 'hp_flat', value: 470 },
      { key: 'basic_dmg', value: 8.6 }
    ],
    skill: '使用声骸技能，振翅俯冲并留下炽焰羽刃，造成 224.00% 热熔伤害。技能冷却：15 秒。'
  },
  {
    id: 'echo_c3_chijia',
    species: '炽甲骑士',
    name: '炽甲骑士',
    cost: 3,
    level: 25,
    setId: 'gold_shield',
    icon: 'assets/icons/c3_chijia_qishi.png',
    locked: true,
    favorite: false,
    mainStats: [
      { key: 'fusion_dmg', value: 30.0 },
      { key: 'atk_flat', value: 100 }
    ],
    substats: [
      { key: 'crit_dmg', value: 21.0 },
      { key: 'crit_rate', value: 9.3 },
      { key: 'atk_pct', value: 9.4 },
      { key: 'def_pct', value: 9.4 },
      { key: 'heavy_dmg', value: 7.9 }
    ],
    skill: '使用声骸技能，幻形为炽甲骑士挥斩重剑，对前方造成 238.50% 衍射伤害。冷却：15 秒。'
  },
  {
    id: 'echo_c3_baoxiang',
    species: '异相·宝箱怪',
    name: '异相·宝箱怪',
    cost: 3,
    level: 25,
    setId: 'void_eclipse',
    icon: 'assets/icons/c3_baoxiang_guai.png',
    locked: false,
    favorite: false,
    mainStats: [
      { key: 'atk_pct', value: 30.0 },
      { key: 'atk_flat', value: 100 }
    ],
    substats: [
      { key: 'crit_dmg', value: 16.2 },
      { key: 'atk_pct', value: 11.6 },
      { key: 'er', value: 10.8 },
      { key: 'def_flat', value: 60 },
      { key: 'hp_pct', value: 8.6 }
    ],
    skill: '使用声骸技能，弹出奇异能量弹幕造成随机属性范围伤害。冷却：12 秒。'
  },
  {
    id: 'echo_c4_heishimao',
    species: '黑石猫·异响',
    name: '黑石猫·异响',
    cost: 4,
    level: 25,
    setId: 'mottled_foam',
    icon: 'assets/icons/c4_heishi_mao.png',
    locked: true,
    favorite: false,
    mainStats: [
      { key: 'crit_dmg', value: 44.0 },
      { key: 'atk_flat', value: 150 }
    ],
    substats: [
      { key: 'crit_rate', value: 9.3 },
      { key: 'crit_dmg', value: 19.8 },
      { key: 'atk_pct', value: 9.4 },
      { key: 'def_flat', value: 50 },
      { key: 'basic_dmg', value: 9.4 }
    ],
    skill: '使用声骸技能，召唤黑石巨猫拍击地面引发爆震，造成 264.00% 热熔伤害。冷却：20 秒。'
  },
  {
    id: 'echo_c4_chiyan',
    species: '炽炎巨兽',
    name: '炽炎巨兽',
    cost: 4,
    level: 25,
    setId: 'long_road',
    icon: 'assets/icons/c4_chiyan_jushou.png',
    locked: true,
    favorite: true,
    mainStats: [
      { key: 'crit_rate', value: 22.0 },
      { key: 'atk_flat', value: 150 }
    ],
    substats: [
      { key: 'crit_dmg', value: 21.0 },
      { key: 'crit_rate', value: 8.7 },
      { key: 'er', value: 12.4 },
      { key: 'atk_pct', value: 9.4 },
      { key: 'hp_flat', value: 430 }
    ],
    skill: '使用声骸技能，幻形为炽炎巨兽喷吐熔岩核心，造成 312.00% 热熔伤害；首位装配时热熔伤害提升 12.00%，普攻伤害提升 12.00%。冷却：20 秒。'
  },
  {
    id: 'echo_c4_cuiying',
    species: '翠影女妖',
    name: '翠影女妖',
    cost: 4,
    level: 25,
    setId: 'wind_gale',
    icon: 'assets/icons/c4_cuiying_nvyao.png',
    locked: true,
    favorite: false,
    mainStats: [
      { key: 'crit_dmg', value: 44.0 },
      { key: 'atk_flat', value: 150 }
    ],
    substats: [
      { key: 'crit_rate', value: 8.1 },
      { key: 'er', value: 11.6 },
      { key: 'atk_pct', value: 8.6 },
      { key: 'hp_pct', value: 7.9 },
      { key: 'skill_dmg', value: 9.4 }
    ],
    skill: '使用声骸技能，释放翠风领域牵引并持续切割敌人，造成多段气动伤害。冷却：20 秒。'
  },
  {
    id: 'echo_c1_youming_foam',
    species: '幽冥乐师',
    name: '幽冥乐师',
    cost: 1,
    level: 25,
    setId: 'mottled_foam',
    icon: 'assets/icons/c1_youming_yueshi_b.png',
    locked: false,
    favorite: false,
    mainStats: [
      { key: 'atk_pct', value: 18.0 },
      { key: 'hp_flat', value: 2280 }
    ],
    substats: [
      { key: 'crit_rate', value: 9.9 },
      { key: 'crit_dmg', value: 17.4 },
      { key: 'atk_pct', value: 8.6 },
      { key: 'def_flat', value: 50 },
      { key: 'basic_dmg', value: 7.9 }
    ],
    skill: '使用声骸技能，召唤幽冥乐师演奏音波震荡，造成 108.00% 湮灭伤害。冷却：8 秒。'
  },
  {
    id: 'echo_c1_zijing',
    species: '紫晶甲虫',
    name: '紫晶甲虫',
    cost: 1,
    level: 25,
    setId: 'gold_shield',
    icon: 'assets/icons/c1_zijing_chong.png',
    locked: false,
    favorite: false,
    mainStats: [
      { key: 'atk_pct', value: 18.0 },
      { key: 'hp_flat', value: 2280 }
    ],
    substats: [
      { key: 'crit_dmg', value: 15.0 },
      { key: 'er', value: 10.0 },
      { key: 'atk_pct', value: 7.1 },
      { key: 'hp_flat', value: 470 },
      { key: 'def_pct', value: 9.4 }
    ],
    skill: '使用声骸技能，紫晶甲虫钻地突袭目标造成 112.00% 衍射伤害。冷却：8 秒。'
  }
];
