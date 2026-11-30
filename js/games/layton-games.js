import { GAME_CATALOG } from '../data/content.js';
import { drawFreshItems, hasSeenSignature, markSeenSignature } from '../data/seed-tracker.js';
import { renderStageHeader } from './engine.js';
import { t, pickText, randomPraise, playSfx, speakText, stopSpeaking } from '../i18n.js';
import { notifyStageBaoBo } from '../mascot-3d.js';

function escHtml(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, function (ch) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
  });
}

function shuffleList(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function getGameMeta(gameId, fallbackIcon, zhTitle, enTitle) {
  const found = GAME_CATALOG.find(function (g) {
    return g.id === gameId;
  });
  if (found) return found;
  return {
    id: gameId,
    icon: fallbackIcon,
    title: { zh: zhTitle, en: enTitle }
  };
}

function getSavedLevel(state, gameId) {
  if (
    state &&
    state.stats &&
    state.stats.perGameLevel &&
    typeof state.stats.perGameLevel[gameId] === 'number'
  ) {
    return state.stats.perGameLevel[gameId];
  }
  return 1;
}

function arraysMatch(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/* =========================================================================
   1. PICROSS / NONOGRAM (🖼️ 茶畫織錦數織 · Tea-House Picross)
   ========================================================================= */

const PICROSS_TEMPLATES = [
  // ---- 5x5 Named Pixel-Art Templates (16) ----
  {
    id: 'px5_teapot',
    size: 5,
    icon: '🫖',
    zh: '紫砂小茶壺',
    en: 'Yixing Teapot',
    colors: ['#9C4A2D', '#B85D3B', '#D07A52'],
    rows: ['00100', '01110', '11111', '01111', '01110']
  },
  {
    id: 'px5_teacup',
    size: 5,
    icon: '🍵',
    zh: '青花茗茶杯',
    en: 'Porcelain Teacup',
    colors: ['#1D6F58', '#2A8F73', '#52B395'],
    rows: ['01010', '11110', '11111', '01110', '11110']
  },
  {
    id: 'px5_cat',
    size: 5,
    icon: '🐱',
    zh: '招財阿喵臉',
    en: 'Lucky Mochi Face',
    colors: ['#D97724', '#E8963E', '#F3B363'],
    rows: ['10001', '11011', '11111', '10101', '01110']
  },
  {
    id: 'px5_paw',
    size: 5,
    icon: '🐾',
    zh: '粉紅貓肉球',
    en: 'Calico Pawprint',
    colors: ['#C94A6A', '#E06684', '#EE8CA4'],
    rows: ['10101', '10101', '01110', '11111', '01110']
  },
  {
    id: 'px5_heart',
    size: 5,
    icon: '❤️',
    zh: '暖心紅寶心',
    en: 'Warm Ruby Heart',
    colors: ['#C93B3B', '#E05252', '#F07575'],
    rows: ['01010', '11111', '11111', '01110', '00100']
  },
  {
    id: 'px5_sailboat',
    size: 5,
    icon: '⛵',
    zh: '維港紅帆船',
    en: 'Harbour Sailboat',
    colors: ['#B3392B', '#D4523E', '#2A6F97'],
    rows: ['00100', '01100', '01110', '11111', '01110']
  },
  {
    id: 'px5_ferry',
    size: 5,
    icon: '⛴️',
    zh: '天星小輪號',
    en: 'Star Ferry Boat',
    colors: ['#166E52', '#228B69', '#D99B26'],
    rows: ['00100', '01110', '10101', '11111', '01110']
  },
  {
    id: 'px5_umbrella',
    size: 5,
    icon: '☂️',
    zh: '港式遮仔傘',
    en: 'Classic Umbrella',
    colors: ['#3B6EA5', '#5289C4', '#8B5E34'],
    rows: ['01110', '11111', '00100', '10100', '01100']
  },
  {
    id: 'px5_lantern',
    size: 5,
    icon: '🏮',
    zh: '喜慶紅燈籠',
    en: 'Festive Lantern',
    colors: ['#C83228', '#E24A3B', '#E8A825'],
    rows: ['01110', '11111', '10101', '11111', '00100']
  },
  {
    id: 'px5_pine',
    size: 5,
    icon: '🌲',
    zh: '史丹利松樹',
    en: 'Stanley Park Pine',
    colors: ['#1E6B47', '#2D8A5E', '#7A5230'],
    rows: ['00100', '01110', '11111', '01110', '00110']
  },
  {
    id: 'px5_crown',
    size: 5,
    icon: '👑',
    zh: '點心狀元冠',
    en: 'Scholar Crown',
    colors: ['#C78814', '#E5A729', '#F5C451'],
    rows: ['10101', '10101', '11111', '01110', '01110']
  },
  {
    id: 'px5_flower',
    size: 5,
    icon: '🌸',
    zh: '春日櫻花瓣',
    en: 'Spring Blossom',
    colors: ['#C94F7C', '#E26D99', '#2E855A'],
    rows: ['01010', '11111', '01110', '00100', '01110']
  },
  {
    id: 'px5_fish',
    size: 5,
    icon: '🐟',
    zh: '茶園小錦鯉',
    en: 'Garden Koi Fish',
    colors: ['#D65A28', '#EB7A44', '#F49E6B'],
    rows: ['01100', '11111', '11110', '01101', '00100']
  },
  {
    id: 'px5_house',
    size: 5,
    icon: '🏠',
    zh: '溫西小木屋',
    en: 'Cozy Cottage',
    colors: ['#A84432', '#C7634C', '#D69F4E'],
    rows: ['00100', '01110', '11111', '10101', '11011']
  },
  {
    id: 'px5_key',
    size: 5,
    icon: '🔑',
    zh: '古銅錢箱匙',
    en: 'Brass Chest Key',
    colors: ['#A87519', '#CC9429', '#E6B44C'],
    rows: ['00111', '00101', '00111', '00100', '11100']
  },
  {
    id: 'px5_mushroom',
    size: 5,
    icon: '🍄',
    zh: '花菇冬菇仔',
    en: 'Shiitake Cap',
    colors: ['#8C4A27', '#AD6238', '#D9B382'],
    rows: ['01110', '10111', '11111', '00100', '01100']
  },

  // ---- 6x6 Named Pixel-Art Templates (16) ----
  {
    id: 'px6_teapot',
    size: 6,
    icon: '🫖',
    zh: '工夫紫砂壺',
    en: 'Kungfu Teapot',
    colors: ['#8F3F24', '#B35434', '#CF7350'],
    rows: ['001100', '011110', '111111', '101111', '011110', '001100']
  },
  {
    id: 'px6_cat',
    size: 6,
    icon: '🐱',
    zh: '三色茶貓頭',
    en: 'Calico Cat Portrait',
    colors: ['#D16E1F', '#E68D3A', '#F2B166'],
    rows: ['100001', '110011', '111111', '101101', '111111', '011110']
  },
  {
    id: 'px6_butterfly',
    size: 6,
    icon: '🦋',
    zh: '花間彩鳳蝶',
    en: 'Garden Butterfly',
    colors: ['#7A42A6', '#9B5CC7', '#DE87B0'],
    rows: ['110011', '111111', '011110', '111111', '101101', '001100']
  },
  {
    id: 'px6_ferry',
    size: 6,
    icon: '⛴️',
    zh: '維港渡海輪',
    en: 'Harbour Ferry',
    colors: ['#156B51', '#228B6B', '#DDA12A'],
    rows: ['001100', '011110', '010010', '111111', '111111', '011110']
  },
  {
    id: 'px6_lantern',
    size: 6,
    icon: '🏮',
    zh: '中秋花燈籠',
    en: 'Moonlit Lantern',
    colors: ['#BF2E26', '#DF483D', '#EBB02D'],
    rows: ['001100', '011110', '110011', '111111', '011110', '001100']
  },
  {
    id: 'px6_note',
    size: 6,
    icon: '🎵',
    zh: '粵曲雙音符',
    en: 'Cantonese Melody Note',
    colors: ['#266399', '#3A82BF', '#63A4DB'],
    rows: ['001111', '001001', '001001', '111011', '111011', '010001']
  },
  {
    id: 'px6_bell',
    size: 6,
    icon: '🔔',
    zh: '尖沙咀銅鐘',
    en: 'Golden Tower Bell',
    colors: ['#B87C14', '#DB9A25', '#F2BE54'],
    rows: ['001100', '011110', '011110', '111111', '111111', '001100']
  },
  {
    id: 'px6_glasses',
    size: 6,
    icon: '👓',
    zh: '學者金絲鏡',
    en: 'Scholar Spectacles',
    colors: ['#5B4636', '#7D604A', '#4A89A8'],
    rows: ['011011', '100100', '111111', '101101', '111111', '010010']
  },
  {
    id: 'px6_steamer',
    size: 6,
    icon: '🥟',
    zh: '手工蝦餃籠',
    en: 'Bamboo Steamer',
    colors: ['#B38038', '#CC994D', '#E3B971'],
    rows: ['011110', '101101', '111111', '100001', '111111', '011110']
  },
  {
    id: 'px6_swan',
    size: 6,
    icon: '🦢',
    zh: '湖畔白天鵝',
    en: 'Lagoon Swan',
    colors: ['#2B7A8C', '#4599AB', '#E89B2D'],
    rows: ['011000', '101000', '001110', '011111', '111111', '011110']
  },
  {
    id: 'px6_maple',
    size: 6,
    icon: '🍁',
    zh: '溫哥華楓葉',
    en: 'Vancouver Maple',
    colors: ['#BD3722', '#DE5338', '#EE7B58'],
    rows: ['001100', '101101', '111111', '011110', '001100', '001000']
  },
  {
    id: 'px6_trophy',
    size: 6,
    icon: '🏆',
    zh: '茶王金獎盃',
    en: 'Grand Tea Trophy',
    colors: ['#BA8116', '#DEA026', '#F4C453'],
    rows: ['111111', '101101', '011110', '001100', '001100', '011110']
  },
  {
    id: 'px6_anchor',
    size: 6,
    icon: '⚓',
    zh: '天星海港錨',
    en: 'Harbour Anchor',
    colors: ['#275278', '#3B6F9C', '#5C92BF'],
    rows: ['001100', '011110', '001100', '101101', '111111', '011110']
  },
  {
    id: 'px6_fan',
    size: 6,
    icon: '🪭',
    zh: '雕花檀香扇',
    en: 'Carved Folding Fan',
    colors: ['#9E4758', '#C26174', '#DBA065'],
    rows: ['011110', '111111', '101101', '011110', '001100', '001000']
  },
  {
    id: 'px6_bun',
    size: 6,
    icon: '🥯',
    zh: '金黃菠蘿包',
    en: 'Pineapple Bun',
    colors: ['#C2781E', '#E09634', '#F2B85C'],
    rows: ['011110', '101101', '110011', '111111', '111111', '011110']
  },
  {
    id: 'px6_tulip',
    size: 6,
    icon: '🌷',
    zh: '女皇園鬱金香',
    en: 'Garden Tulip',
    colors: ['#C93E67', '#E35D85', '#298256'],
    rows: ['101101', '111111', '011110', '001100', '011110', '001100']
  },

  // ---- 7x7 Named Pixel-Art Templates (16) ----
  {
    id: 'px7_teapot',
    size: 7,
    icon: '🫖',
    zh: '牡丹大茶壺',
    en: 'Peony Grand Teapot',
    colors: ['#8F3B24', '#B55337', '#D67A59'],
    rows: [
      '0001000',
      '0011100',
      '1011110',
      '1111111',
      '0111101',
      '0011110',
      '0011100'
    ]
  },
  {
    id: 'px7_cat',
    size: 7,
    icon: '🐱',
    zh: '招財貓店長',
    en: 'Shopkeeper Mochi',
    colors: ['#CF6C1D', '#E88B38', '#F4B469'],
    rows: [
      '1000001',
      '1100011',
      '1111111',
      '1011101',
      '1110111',
      '0111110',
      '0011100'
    ]
  },
  {
    id: 'px7_ferry',
    size: 7,
    icon: '⛴️',
    zh: '經典天星輪',
    en: 'Iconic Star Ferry',
    colors: ['#14694E', '#218A69', '#DF9F28'],
    rows: [
      '0001000',
      '0011100',
      '0110110',
      '0111110',
      '1111111',
      '0111110',
      '0011100'
    ]
  },
  {
    id: 'px7_clocktower',
    size: 7,
    icon: '🕰️',
    zh: '尖沙咀鐘樓',
    en: 'Harbour Clock Tower',
    colors: ['#9E3E2F', '#BF5645', '#D99E32'],
    rows: [
      '0001000',
      '0011100',
      '0010100',
      '0011100',
      '0111110',
      '0110110',
      '1111111'
    ]
  },
  {
    id: 'px7_sailboat',
    size: 7,
    icon: '⛵',
    zh: '鴨靈號帆船',
    en: 'Dukling Junk Boat',
    colors: ['#A83326', '#CA4B3B', '#7A4E2D'],
    rows: [
      '0001000',
      '0011100',
      '0111100',
      '0001110',
      '1111111',
      '0111110',
      '0011100'
    ]
  },
  {
    id: 'px7_lantern',
    size: 7,
    icon: '🏮',
    zh: '宮燈賀良宵',
    en: 'Palace Silk Lantern',
    colors: ['#BF2C24', '#E0473E', '#EAA92A'],
    rows: [
      '0011100',
      '0111110',
      '1101011',
      '1111111',
      '1101011',
      '0111110',
      '0001000'
    ]
  },
  {
    id: 'px7_butterfly',
    size: 7,
    icon: '🦋',
    zh: '錦繡雙飛蝶',
    en: 'Brocade Butterfly',
    colors: ['#743DA1', '#9758C7', '#E382AE'],
    rows: [
      '1100011',
      '1110111',
      '1111111',
      '0011100',
      '1111111',
      '1101011',
      '0001000'
    ]
  },
  {
    id: 'px7_tree',
    size: 7,
    icon: '🌲',
    zh: '北溫雪松樹',
    en: 'Grouse Cedar Tree',
    colors: ['#1A6644', '#28875C', '#7D5432'],
    rows: [
      '0001000',
      '0011100',
      '0111110',
      '0011100',
      '1111111',
      '0001000',
      '0011100'
    ]
  },
  {
    id: 'px7_house',
    size: 7,
    icon: '🏠',
    zh: '漁人碼頭屋',
    en: 'Steveston Boathouse',
    colors: ['#A64232', '#C75E4B', '#3A7CA5'],
    rows: [
      '0001000',
      '0011100',
      '0111110',
      '1111111',
      '0101010',
      '0110110',
      '0110110'
    ]
  },
  {
    id: 'px7_crown',
    size: 7,
    icon: '👑',
    zh: '港溫茶王冠',
    en: 'Grandmaster Crown',
    colors: ['#BD8215', '#DEA028', '#F5C453'],
    rows: [
      '1001001',
      '1011101',
      '1111111',
      '1101011',
      '0111110',
      '0111110',
      '0011100'
    ]
  },
  {
    id: 'px7_flower',
    size: 7,
    icon: '🌺',
    zh: '洋紫荊盛放',
    en: 'Bauhinia Bloom',
    colors: ['#B8376C', '#D9558C', '#2B8559'],
    rows: [
      '0010100',
      '0111110',
      '1110111',
      '0111110',
      '0001000',
      '0101010',
      '0011100'
    ]
  },
  {
    id: 'px7_fish',
    size: 7,
    icon: '🐠',
    zh: '如意大金魚',
    en: 'Lucky Goldfish',
    colors: ['#D15424', '#EA7542', '#F5A06E'],
    rows: [
      '0011100',
      '0111110',
      '1101111',
      '1111101',
      '0111110',
      '0011001',
      '0001000'
    ]
  },
  {
    id: 'px7_tram',
    size: 7,
    icon: '🚋',
    zh: '雙層叮叮車',
    en: 'Double-Decker Tram',
    colors: ['#1B6E4F', '#298E68', '#D99B26'],
    rows: [
      '0011100',
      '0111110',
      '0101010',
      '1111111',
      '0101010',
      '0111110',
      '0010100'
    ]
  },
  {
    id: 'px7_paw',
    size: 7,
    icon: '🐾',
    zh: '福氣大貓掌',
    en: 'Lucky Giant Paw',
    colors: ['#C44768', '#DF6686', '#EE8FA8'],
    rows: [
      '0101010',
      '1101011',
      '0001000',
      '0111110',
      '1111111',
      '1111111',
      '0111110'
    ]
  },
  {
    id: 'px7_heart',
    size: 7,
    icon: '💖',
    zh: '雙喜同心結',
    en: 'Sweetheart Knot',
    colors: ['#C4354B', '#E05268', '#F27E90'],
    rows: [
      '0110110',
      '1111111',
      '1111111',
      '1111111',
      '0111110',
      '0011100',
      '0001000'
    ]
  },
  {
    id: 'px7_steamer',
    size: 7,
    icon: '🥟',
    zh: '頂點大蒸籠',
    en: 'Dim Sum Steamer',
    colors: ['#AD7A32', '#C99449', '#E3B76E'],
    rows: [
      '0011100',
      '0101010',
      '1111111',
      '1011101',
      '1111111',
      '1000001',
      '0111110'
    ]
  }
];

const BROCADE_THEMES = [
  { icon: '💠', zh: '青花如意紋', en: 'Porcelain Ruyi Tile', colors: ['#1E5F8A', '#2F7BB0', '#58A2D4'] },
  { icon: '🪷', zh: '嶺南花窗錦', en: 'Lingnan Lattice', colors: ['#196E53', '#27916F', '#52B594'] },
  { icon: '🏮', zh: '朱砂織錦紋', en: 'Cinnabar Brocade', colors: ['#AD342B', '#CC4E43', '#E3776B'] },
  { icon: '🍂', zh: '琥珀茶席紋', en: 'Amber Tea Weave', colors: ['#A6691C', '#C9852C', '#E5A953'] },
  { icon: '🔮', zh: '紫檀八寶格', en: 'Rosewood Medallion', colors: ['#6B3F8A', '#8A56B0', '#AE7FD1'] },
  { icon: '🌿', zh: '翡翠回紋磚', en: 'Jade Fretwork', colors: ['#236B48', '#338C60', '#60B389'] }
];

function computeLineClues(bits) {
  const runs = [];
  let count = 0;
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === 1) {
      count += 1;
    } else if (count > 0) {
      runs.push(count);
      count = 0;
    }
  }
  if (count > 0) runs.push(count);
  return runs.length > 0 ? runs : [0];
}

function normalizeGridAndValidate(grid) {
  const n = grid.length;
  for (let r = 0; r < n; r++) {
    let rSum = 0;
    for (let c = 0; c < n; c++) rSum += grid[r][c];
    if (rSum === 0) grid[r][Math.floor(n / 2)] = 1;
  }
  for (let c = 0; c < n; c++) {
    let cSum = 0;
    for (let r = 0; r < n; r++) cSum += grid[r][c];
    if (cSum === 0) grid[Math.floor(n / 2)][c] = 1;
  }
  let total = 0;
  const bits = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      total += grid[r][c];
      bits.push(grid[r][c] ? '1' : '0');
    }
  }
  return { total: total, bitSig: n + ':' + bits.join('') };
}

let cachedPicrossPools = null;

function getPicrossPoolBySize(size) {
  if (!cachedPicrossPools) {
    cachedPicrossPools = { 5: [], 6: [], 7: [] };
    const seenBits = {};

    // 1) Add all 48 named pixel-art templates
    for (let i = 0; i < PICROSS_TEMPLATES.length; i++) {
      const tpl = PICROSS_TEMPLATES[i];
      const n = tpl.size;
      const grid = [];
      for (let r = 0; r < n; r++) {
        const rowArr = [];
        for (let c = 0; c < n; c++) {
          rowArr.push(tpl.rows[r].charAt(c) === '1' ? 1 : 0);
        }
        grid.push(rowArr);
      }
      const norm = normalizeGridAndValidate(grid);
      seenBits[norm.bitSig] = true;
      cachedPicrossPools[n].push({
        id: tpl.id,
        sig: tpl.id + '_' + norm.bitSig,
        size: n,
        icon: tpl.icon,
        title: { zh: tpl.zh, en: tpl.en },
        colors: tpl.colors,
        grid: grid,
        totalFilled: norm.total
      });
    }

    // 2) Deterministically generate 75+ symmetric motif puzzles per size (48 + 225 = 273+ unique puzzles!)
    const sizes = [5, 6, 7];
    for (let sIdx = 0; sIdx < sizes.length; sIdx++) {
      const n = sizes[sIdx];
      const minFill = Math.ceil(n * n * 0.45);
      const maxFill = Math.floor(n * n * 0.68);
      const halfCols = Math.ceil(n / 2);
      let seed = n * 9781 + 1337;
      let addedForSize = 0;
      let guard = 0;

      while (addedForSize < 76 && guard < 3500) {
        guard += 1;
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const grid = [];
        for (let r = 0; r < n; r++) {
          const row = [];
          for (let c = 0; c < n; c++) row.push(0);
          grid.push(row);
        }

        const symMode = guard % 3; // 0: vertical mirror, 1: 4-way brocade, 2: shifted motif
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < halfCols; c++) {
            seed = (seed * 22695477 + 1) >>> 0;
            const on = (seed >>> 13) % 100 < 56 ? 1 : 0;
            if (symMode === 1 && r >= Math.ceil(n / 2)) {
              const mirrorR = n - 1 - r;
              grid[r][c] = grid[mirrorR][c];
              grid[r][n - 1 - c] = grid[mirrorR][n - 1 - c];
            } else {
              grid[r][c] = on;
              grid[r][n - 1 - c] = symMode === 2 && r === c ? 1 : on;
            }
          }
        }

        const norm = normalizeGridAndValidate(grid);
        if (norm.total < minFill || norm.total > maxFill) continue;
        if (seenBits[norm.bitSig]) continue;
        seenBits[norm.bitSig] = true;
        addedForSize += 1;

        const theme = BROCADE_THEMES[(addedForSize + sIdx) % BROCADE_THEMES.length];
        const codeNum = String(addedForSize).padStart(2, '0');
        const id = 'px' + n + '_motif_' + codeNum;
        cachedPicrossPools[n].push({
          id: id,
          sig: id + '_' + norm.bitSig,
          size: n,
          icon: theme.icon,
          title: {
            zh: theme.zh + '・第' + addedForSize + '式',
            en: theme.en + ' #' + addedForSize
          },
          colors: theme.colors,
          grid: grid,
          totalFilled: norm.total
        });
      }
    }
  }
  return cachedPicrossPools[size] || cachedPicrossPools[5];
}

export function mountPicrossGame(ctx) {
  const container = ctx.container;
  const state = ctx.state;
  const onBack = ctx.onBack;
  const onComplete = ctx.onComplete;
  const onLevelChange = ctx.onLevelChange;

  const lang = state.lang;
  const zh = lang !== 'en';
  const level = getSavedLevel(state, 'picross');
  const gameMeta = getGameMeta('picross', '🖼️', '茶畫織錦數織', 'Tea-House Picross');

  const totalSteps = 2;
  const gridSize = level === 0 ? 5 : level === 1 ? 6 : 7;
  const pool = getPicrossPoolBySize(gridSize);

  const unseenInSigs = pool.filter(function (p) {
    return !hasSeenSignature(state, 'picross_sigs', p.sig);
  });
  const sourcePool = unseenInSigs.length >= totalSteps ? unseenInSigs : pool;
  const sessionPuzzles = drawFreshItems(
    state,
    'picross_pool_' + gridSize,
    sourcePool,
    totalSteps,
    function (p) {
      return p.id;
    }
  );
  for (let i = 0; i < sessionPuzzles.length; i++) {
    markSeenSignature(state, 'picross_sigs', sessionPuzzles[i].sig, 450);
  }

  let stepIdx = 0;
  let mistakes = 0;
  let totalHints = 0;
  let toolMode = 'fill'; // 'fill' | 'mark'
  let board = []; // 0 = empty, 1 = filled, 2 = marked X
  let rowClues = [];
  let colClues = [];
  let solved = false;
  let lastHintCell = null; // { r, c }
  let lastGentleCell = null; // { r, c }
  const timers = [];

  function later(fn, ms) {
    const id = setTimeout(function () {
      if (!container.isConnected) return;
      fn();
    }, ms);
    timers.push(id);
    return id;
  }

  function clearAllTimers() {
    while (timers.length > 0) {
      clearTimeout(timers.pop());
    }
  }

  function initPuzzle() {
    const puz = sessionPuzzles[stepIdx];
    const n = puz.size;
    board = [];
    for (let r = 0; r < n; r++) {
      const row = [];
      for (let c = 0; c < n; c++) row.push(0);
      board.push(row);
    }
    rowClues = [];
    colClues = [];
    for (let r = 0; r < n; r++) {
      rowClues.push(computeLineClues(puz.grid[r]));
    }
    for (let c = 0; c < n; c++) {
      const colBits = [];
      for (let r = 0; r < n; r++) colBits.push(puz.grid[r][c]);
      colClues.push(computeLineClues(colBits));
    }
    toolMode = 'fill';
    solved = false;
    lastHintCell = null;
    lastGentleCell = null;
  }

  function getFilledRowRuns(r, n) {
    const bits = [];
    for (let c = 0; c < n; c++) {
      bits.push(board[r][c] === 1 ? 1 : 0);
    }
    return computeLineClues(bits);
  }

  function getFilledColRuns(c, n) {
    const bits = [];
    for (let r = 0; r < n; r++) {
      bits.push(board[r][c] === 1 ? 1 : 0);
    }
    return computeLineClues(bits);
  }

  function countFilledOnes(n) {
    let cnt = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (board[r][c] === 1) cnt += 1;
      }
    }
    return cnt;
  }

  function checkAndCelebrateIfSolved() {
    const puz = sessionPuzzles[stepIdx];
    const n = puz.size;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (puz.grid[r][c] === 1 && board[r][c] !== 1) {
          return false;
        }
      }
    }
    solved = true;
    lastHintCell = null;
    lastGentleCell = null;
    playSfx('fanfare', state.sound);
    const titleStr = pickText(puz.title, lang);
    notifyStageBaoBo(
      'correct',
      lang,
      0,
      zh
        ? '🎉 好靚呀！成功織出 ' + puz.icon + '「' + titleStr + '」茶畫織錦喵～！'
        : '🎉 Gorgeous weave! You revealed ' + puz.icon + ' "' + titleStr + '", meow~!'
    );
    renderCardBody();
    const doneEl = container.querySelector('#picrossDoneBanner');
    if (doneEl && typeof doneEl.scrollIntoView === 'function') {
      later(function () {
        doneEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 120);
    }
    return true;
  }

  function handleCellTap(r, c) {
    if (solved) return;
    const puz = sessionPuzzles[stepIdx];
    const isTargetOne = puz.grid[r][c] === 1;
    const cur = board[r][c];

    if (toolMode === 'mark') {
      if (cur === 1) return;
      board[r][c] = cur === 2 ? 0 : 2;
      playSfx('tap', state.sound);
      renderCardBody();
      return;
    }

    // Fill mode (forgiving senior-friendly rules!)
    if (cur === 1) return;

    if (isTargetOne) {
      board[r][c] = 1;
      lastHintCell = null;
      lastGentleCell = null;
      playSfx('tap', state.sound);
      if (!checkAndCelebrateIfSolved()) {
        const rowDone = arraysMatch(getFilledRowRuns(r, puz.size), rowClues[r]);
        const colDone = arraysMatch(getFilledColRuns(c, puz.size), colClues[c]);
        if (rowDone || colDone) {
          notifyStageBaoBo(
            'correct',
            lang,
            0,
            zh
              ? '✨ 呢一行／列嘅數字線索已經齊晒變咗翠綠色喇，繼續加油喵！'
              : '✨ That row/column clue turned jade green — all runs matched, meow!'
          );
        }
        renderCardBody();
      }
    } else {
      if (cur === 2) return;
      board[r][c] = 2;
      mistakes += 1;
      lastGentleCell = { r: r, c: c };
      playSfx('gentle', state.sound);
      notifyStageBaoBo(
        'gentle',
        lang,
        0,
        zh
          ? '🐾 呢格係留空位嚟㗎～阿喵已經幫你輕輕畫咗「✕」記號，唔怕亂喵！'
          : '🐾 That square stays empty~ Mochi gently marked an "✕" there to help you track!'
      );
      renderCardBody();
    }
  }

  function triggerHint() {
    if (solved) return;
    const puz = sessionPuzzles[stepIdx];
    const n = puz.size;
    const candidates = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (puz.grid[r][c] === 1 && board[r][c] !== 1) {
          candidates.push({ r: r, c: c });
        }
      }
    }
    if (candidates.length === 0) return;

    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    board[pick.r][pick.c] = 1;
    totalHints += 1;
    lastHintCell = pick;
    lastGentleCell = null;
    playSfx('switch', state.sound);

    if (!checkAndCelebrateIfSolved()) {
      notifyStageBaoBo(
        'intro',
        lang,
        0,
        zh
          ? '💡 阿喵貼士：幫你填好第 ' + (pick.r + 1) + ' 行、第 ' + (pick.c + 1) + ' 列嗰一格錦線喇喵～'
          : '💡 Mochi Hint: Woven row ' + (pick.r + 1) + ', column ' + (pick.c + 1) + ' for you!'
      );
      renderCardBody();
    }
  }

  function renderCardBody() {
    const host = container.querySelector('#picrossCardHost');
    if (!host) return;
    const puz = sessionPuzzles[stepIdx];
    const n = puz.size;
    const filledCount = countFilledOnes(n);
    const cellPx = n === 5 ? 46 : n === 6 ? 41 : 37;

    const rowMatched = [];
    const colMatched = [];
    for (let r = 0; r < n; r++) {
      rowMatched.push(arraysMatch(getFilledRowRuns(r, n), rowClues[r]));
    }
    for (let c = 0; c < n; c++) {
      colMatched.push(arraysMatch(getFilledColRuns(c, n), colClues[c]));
    }

    let gridTableHtml =
      '<div style="display:flex;justify-content:center;overflow-x:auto;padding:0.35rem 0;">' +
      '<table style="border-collapse:separate;border-spacing:4px;margin:0 auto;user-select:none;">' +
      '<thead><tr>' +
      '<th style="width:52px;height:52px;border-radius:10px;background:#F5ECDC;border:2px solid #D9C7A7;font-size:1.2rem;text-align:center;vertical-align:middle;">' +
      (solved ? escHtml(puz.icon) : '🧶') +
      '</th>';

    for (let c = 0; c < n; c++) {
      const cDone = colMatched[c];
      const cBg = cDone ? '#DFF5EA' : '#FAF2E3';
      const cBorder = cDone ? '#16805D' : '#CDB896';
      const cColor = cDone ? '#0F6347' : '#2B2118';
      gridTableHtml +=
        '<th style="min-width:' +
        cellPx +
        'px;padding:6px 3px;border-radius:10px;background:' +
        cBg +
        ';border:2px solid ' +
        cBorder +
        ';color:' +
        cColor +
        ';font-weight:900;font-size:0.92rem;line-height:1.25;vertical-align:bottom;text-align:center;">' +
        colClues[c].map(escHtml).join('<br>') +
        '</th>';
    }
    gridTableHtml += '</tr></thead><tbody>';

    for (let r = 0; r < n; r++) {
      const rDone = rowMatched[r];
      const rBg = rDone ? '#DFF5EA' : '#FAF2E3';
      const rBorder = rDone ? '#16805D' : '#CDB896';
      const rColor = rDone ? '#0F6347' : '#2B2118';

      gridTableHtml +=
        '<tr>' +
        '<th style="padding:4px 8px;border-radius:10px;background:' +
        rBg +
        ';border:2px solid ' +
        rBorder +
        ';color:' +
        rColor +
        ';font-weight:900;font-size:0.94rem;text-align:right;white-space:nowrap;letter-spacing:0.06em;">' +
        rowClues[r].map(escHtml).join(' ') +
        '</th>';

      for (let c = 0; c < n; c++) {
        const st = board[r][c];
        const isHinted = lastHintCell && lastHintCell.r === r && lastHintCell.c === c;
        const isGentle = lastGentleCell && lastGentleCell.r === r && lastGentleCell.c === c;

        let bg = '#FFFDF8';
        let border = '2px solid #8C7860';
        let fg = '#2B2118';
        let inner = '';
        let shadow = 'inset 0 2px 0 #FFFFFF';

        if (st === 1) {
          if (solved) {
            const pal = puz.colors || ['#16805D', '#259B74', '#D98B2B'];
            bg = pal[(r + c) % pal.length];
            border = '2px solid #2B2118';
            fg = '#FFFFFF';
            shadow = 'inset 0 2px 0 rgba(255,255,255,0.35)';
          } else {
            bg = '#246B53';
            border = isHinted ? '3px solid #F59F00' : '2px solid #154535';
            fg = '#FFFFFF';
            inner = '■';
          }
        } else if (st === 2 || solved) {
          bg = solved ? '#FAF4E8' : isGentle ? '#FFF0D6' : '#F4ECE0';
          border = isGentle ? '2.5px solid #E67E22' : '2px solid #C8B79E';
          fg = '#9E8A72';
          inner = solved ? '' : '✕';
        }

        gridTableHtml +=
          '<td style="padding:0;">' +
          '<button type="button" class="picross-cell-btn" data-r="' +
          r +
          '" data-c="' +
          c +
          '" aria-label="Row ' +
          (r + 1) +
          ' Col ' +
          (c + 1) +
          '" style="width:' +
          cellPx +
          'px;height:' +
          cellPx +
          'px;border-radius:9px;background:' +
          bg +
          ';border:' +
          border +
          ';color:' +
          fg +
          ';box-shadow:' +
          shadow +
          ';font-size:1.05rem;font-weight:900;display:flex;align-items:center;justify-content:center;cursor:' +
          (solved ? 'default' : 'pointer') +
          ';padding:0;transition:transform 0.08s ease,background 0.15s ease;">' +
          inner +
          '</button>' +
          '</td>';
      }
      gridTableHtml += '</tr>';
    }
    gridTableHtml += '</tbody></table></div>';

    const titleText = pickText(puz.title, lang);
    const isLast = stepIdx >= totalSteps - 1;

    host.innerHTML =
      '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.55rem;">' +
      '<div>' +
      '<span class="news-tag">' +
      (zh
        ? '第 ' + (stepIdx + 1) + ' / ' + totalSteps + ' 幅・' + n + '×' + n + ' 織錦'
        : 'Weave ' + (stepIdx + 1) + ' / ' + totalSteps + ' · ' + n + '×' + n + ' Grid') +
      '</span>' +
      '<h3 style="margin:0.3rem 0 0;font-size:1.15rem;">' +
      (solved
        ? escHtml(puz.icon + ' ' + titleText)
        : zh
        ? '🧵 神秘茶樓織錦圖（填齊揭曉！）'
        : '🧵 Mystery Tea-House Weave (Fill to Reveal!)') +
      '</h3>' +
      '</div>' +
      '<div style="display:flex;gap:0.45rem;align-items:center;">' +
      '<span class="spot-progress-pill" style="font-weight:800;">' +
      (zh
        ? '已織 ' + filledCount + ' / ' + puz.totalFilled + ' 格'
        : 'Woven ' + filledCount + ' / ' + puz.totalFilled) +
      '</span>' +
      '<button type="button" class="chip-btn" id="picrossCardHintBtn">' +
      t(lang, 'hintBtn') +
      '</button>' +
      '</div>' +
      '</div>' +
      '<p style="margin:0 0 0.6rem;font-size:0.95rem;color:#5A4938;line-height:1.45;">' +
      (zh
        ? '📐 數字代表嗰行／列「連續填色格數」（例如「2 1」即係先連填 2 格、隔開至少 1 格空白、再填 1 格）。線索達標會自動變翠綠色！'
        : '📐 Clues show consecutive filled blocks in each row/column (e.g. "2 1" = 2 blocks, a gap, then 1 block). Matched clues turn jade green!') +
      '</p>' +
      '<div style="display:flex;justify-content:center;gap:0.55rem;margin-bottom:0.55rem;">' +
      '<button type="button" id="picrossModeFillBtn" style="padding:0.55rem 1.05rem;border-radius:999px;font-weight:900;font-size:0.96rem;cursor:pointer;border:2.5px solid ' +
      (toolMode === 'fill' ? '#16805D' : '#C8B79E') +
      ';background:' +
      (toolMode === 'fill' ? '#16805D' : '#FFFDF8') +
      ';color:' +
      (toolMode === 'fill' ? '#FFFFFF' : '#3C2E21') +
      ';">' +
      (zh ? '🖌️ 填格模式' : '🖌️ Fill Mode') +
      '</button>' +
      '<button type="button" id="picrossModeMarkBtn" style="padding:0.55rem 1.05rem;border-radius:999px;font-weight:900;font-size:0.96rem;cursor:pointer;border:2.5px solid ' +
      (toolMode === 'mark' ? '#8C5A2B' : '#C8B79E') +
      ';background:' +
      (toolMode === 'mark' ? '#8C5A2B' : '#FFFDF8') +
      ';color:' +
      (toolMode === 'mark' ? '#FFFFFF' : '#3C2E21') +
      ';">' +
      (zh ? '✕ 留空記號' : '✕ Mark X') +
      '</button>' +
      '</div>' +
      gridTableHtml +
      (solved
        ? '<div class="feedback-banner" id="picrossDoneBanner" style="margin-top:0.85rem;">' +
          '<div style="font-size:1.08rem;font-weight:900;">🎉 ' +
          escHtml(randomPraise(lang)) +
          ' ' +
          escHtml(puz.icon + ' ' + titleText) +
          '</div>' +
          '<div style="margin-top:0.65rem;">' +
          '<button type="button" class="btn btn-jade btn-full" id="picrossNextBtn">' +
          (isLast
            ? t(lang, 'finishDish')
            : zh
            ? '織下一幅茶畫（第 2 / 2 幅）→'
            : 'Next Tea-House Weave (2 of 2) →') +
          '</button>' +
          '</div>' +
          '</div>'
        : '');

    const fillBtn = host.querySelector('#picrossModeFillBtn');
    const markBtn = host.querySelector('#picrossModeMarkBtn');
    const hintBtn = host.querySelector('#picrossCardHintBtn');

    if (fillBtn) {
      fillBtn.addEventListener('click', function () {
        if (toolMode !== 'fill') {
          toolMode = 'fill';
          playSfx('switch', state.sound);
          renderCardBody();
        }
      });
    }
    if (markBtn) {
      markBtn.addEventListener('click', function () {
        if (toolMode !== 'mark') {
          toolMode = 'mark';
          playSfx('switch', state.sound);
          renderCardBody();
        }
      });
    }
    if (hintBtn) {
      hintBtn.addEventListener('click', triggerHint);
    }

    const cellBtns = host.querySelectorAll('.picross-cell-btn');
    for (let i = 0; i < cellBtns.length; i++) {
      cellBtns[i].addEventListener('click', function () {
        const r = Number(this.getAttribute('data-r'));
        const c = Number(this.getAttribute('data-c'));
        handleCellTap(r, c);
      });
    }

    const nextBtn = host.querySelector('#picrossNextBtn');
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        stopSpeaking();
        clearAllTimers();
        if (isLast) {
          const stars =
            mistakes <= 2 && totalHints <= 1
              ? 3
              : mistakes <= 5 && totalHints <= 3
              ? 2
              : 1;
          const score = 95 + level * 15 + stars * 10;
          onComplete({ score: score, stars: stars });
        } else {
          playSfx('switch', state.sound);
          stepIdx += 1;
          initPuzzle();
          renderFullShell();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }
  }

  function renderFullShell() {
    container.innerHTML = '';
    renderStageHeader({
      container: container,
      gameMeta: gameMeta,
      lang: lang,
      level: level,
      onChangeLevel: function (lv) {
        clearAllTimers();
        stopSpeaking();
        onLevelChange(lv);
      },
      onBack: function () {
        clearAllTimers();
        stopSpeaking();
        onBack();
      },
      stepIndex: stepIdx,
      totalSteps: totalSteps,
      extraRightHtml:
        '<button type="button" class="chip-btn" id="picrossTopHintBtn">' +
        t(lang, 'hintBtn') +
        '</button>'
    });

    const topHint = container.querySelector('#picrossTopHintBtn');
    if (topHint) topHint.addEventListener('click', triggerHint);

    const card = document.createElement('div');
    card.className = 'card';
    card.id = 'picrossCardHost';
    container.appendChild(card);

    renderCardBody();
  }

  initPuzzle();
  renderFullShell();
  notifyStageBaoBo(
    'intro',
    lang,
    0,
    zh
      ? '🐾 歡迎嚟到茶畫織錦坊！睇住每行每列嘅數字織出圖案～就算唔小心撳錯空格，阿喵都會溫柔幫你標「✕」喵！'
      : '🐾 Welcome to Tea-House Picross! Use the row & column numbers to weave the picture — wrong taps gently mark "✕"!'
  );
}

/* =========================================================================
   2. CUBE COUNT (🥟 立體蒸籠數積木 · 3D Stacked Cube Count)
   ========================================================================= */

let cachedCubePools = null;

function buildMonotoneCubePools() {
  if (cachedCubePools) return cachedCubePools;
  cachedCubePools = { 0: [], 1: [], 2: [] };

  // Helper to enumerate monotone non-increasing N x N grids (h[r][c] <= h[r-1][c] && h[r][c] <= h[r][c-1])
  // Guarantees 100% mathematical fairness: back columns are >= front columns, every non-zero column's top face is visible, zero hidden holes!
  function enumerateMonotone3x3(maxH, minSum, maxSum, targetArr, limit) {
    const g = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0]
    ];
    function dfs(idx, runningSum) {
      if (targetArr.length >= limit) return;
      if (runningSum > maxSum) return;
      if (idx === 9) {
        if (runningSum >= minSum && runningSum <= maxSum) {
          // Avoid trivial flat 1-layer-only boards if maxH >= 2 so 3D depth shines
          if (g[0][0] >= 2) {
            const copy = [g[0].slice(), g[1].slice(), g[2].slice()];
            const sig = '3:' + copy[0].join('') + copy[1].join('') + copy[2].join('');
            targetArr.push({ size: 3, grid: copy, total: runningSum, sig: sig });
          }
        }
        return;
      }
      const r = Math.floor(idx / 3);
      const c = idx % 3;
      let hi = maxH;
      if (r > 0 && g[r - 1][c] < hi) hi = g[r - 1][c];
      if (c > 0 && g[r][c - 1] < hi) hi = g[r][c - 1];
      for (let v = hi; v >= 0; v--) {
        g[r][c] = v;
        dfs(idx + 1, runningSum + v);
      }
    }
    dfs(0, 0);
  }

  enumerateMonotone3x3(3, 5, 10, cachedCubePools[0], 480);
  enumerateMonotone3x3(4, 8, 15, cachedCubePools[1], 520);

  // Deterministic varied generator for 4x4 monotone heightmaps (heights 0..4, total 11..20)
  const seen4 = {};
  let seed = 824591;
  let guard = 0;
  while (cachedCubePools[2].length < 480 && guard < 9000) {
    guard += 1;
    const g = [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0]
    ];
    let sum = 0;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        let hi = 4;
        if (r > 0 && g[r - 1][c] < hi) hi = g[r - 1][c];
        if (c > 0 && g[r][c - 1] < hi) hi = g[r][c - 1];
        seed = (seed * 1664525 + 1013904223) >>> 0;
        let pick = 0;
        if (r === 0 && c === 0) {
          pick = 3 + (seed % 2); // 3 or 4 at back anchor
        } else if (hi > 0) {
          // Weighted choice in 0..hi
          const roll = (seed >>> 9) % (hi + 2);
          pick = roll > hi ? hi : roll;
        }
        g[r][c] = pick;
        sum += pick;
      }
    }
    if (sum < 11 || sum > 20) continue;
    const sig = '4:' + g[0].join('') + g[1].join('') + g[2].join('') + g[3].join('');
    if (seen4[sig]) continue;
    seen4[sig] = true;
    cachedCubePools[2].push({ size: 4, grid: g, total: sum, sig: sig });
  }

  return cachedCubePools;
}

function renderIsometricCubesSvg(puzzle, xrayMode, zh) {
  const n = puzzle.size;
  const grid = puzzle.grid;

  // Crisp 2.5D proportions inside viewBox="0 0 340 240"
  const halfW = xrayMode ? (n === 4 ? 22 : 26) : n === 4 ? 26 : 31;
  const halfD = xrayMode ? (n === 4 ? 11.5 : 13.5) : n === 4 ? 13.5 : 16;
  const cubeH = xrayMode ? (n === 4 ? 16 : 18) : n === 4 ? 21 : 24;
  const layerGap = xrayMode ? (n === 4 ? 10 : 12) : 0;

  let maxHeight = 1;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r][c] > maxHeight) maxHeight = grid[r][c];
    }
  }

  const originX = 170;
  const topStackAllowance = maxHeight * cubeH + Math.max(0, maxHeight - 1) * layerGap;
  const originY = Math.max(54 + topStackAllowance * 0.52, xrayMode ? 118 : 104);

  const parts = [];
  parts.push(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 240" style="width:100%;max-width:440px;height:auto;display:block;margin:0 auto;border-radius:16px;background:linear-gradient(180deg,#FFFDF7 0%,#F5EAD4 100%);border:2.5px solid #D8C4A0;">'
  );

  // Subtle decorative background bamboo steamer rim arc
  parts.push(
    '<ellipse cx="170" cy="196" rx="142" ry="34" fill="rgba(186,123,36,0.09)" stroke="rgba(186,123,36,0.22)" stroke-width="1.5" stroke-dasharray="5 4" />'
  );

  // Base floor mat grid (back-to-front) so footprint is 100% legible
  for (let diag = 0; diag <= 2 * (n - 1); diag++) {
    for (let r = 0; r < n; r++) {
      const c = diag - r;
      if (c < 0 || c >= n) continue;
      const cx = originX + (c - r) * halfW;
      const cy = originY + (c + r) * halfD;
      const pts =
        cx.toFixed(1) + ',' + (cy - halfD).toFixed(1) + ' ' +
        (cx + halfW).toFixed(1) + ',' + cy.toFixed(1) + ' ' +
        cx.toFixed(1) + ',' + (cy + halfD).toFixed(1) + ' ' +
        (cx - halfW).toFixed(1) + ',' + cy.toFixed(1);
      parts.push(
        '<polygon points="' +
          pts +
          '" fill="' +
          (grid[r][c] > 0 ? '#E8D6B5' : '#F6EEDC') +
          '" stroke="#B89F78" stroke-width="1.4" />'
      );
    }
  }

  // Strictly back-to-front cubes: (r + c) ascending, then z = 0 .. h - 1 ascending
  for (let diag = 0; diag <= 2 * (n - 1); diag++) {
    for (let r = 0; r < n; r++) {
      const c = diag - r;
      if (c < 0 || c >= n) continue;
      const h = grid[r][c];
      for (let z = 0; z < h; z++) {
        const cx = originX + (c - r) * halfW;
        const cy = originY + (c + r) * halfD - z * (cubeH + layerGap);

        // Top diamond face centered around cy - cubeH
        const topPts =
          cx.toFixed(1) + ',' + (cy - halfD - cubeH).toFixed(1) + ' ' +
          (cx + halfW).toFixed(1) + ',' + (cy - cubeH).toFixed(1) + ' ' +
          cx.toFixed(1) + ',' + (cy + halfD - cubeH).toFixed(1) + ' ' +
          (cx - halfW).toFixed(1) + ',' + (cy - cubeH).toFixed(1);

        // Left face
        const leftPts =
          (cx - halfW).toFixed(1) + ',' + (cy - cubeH).toFixed(1) + ' ' +
          cx.toFixed(1) + ',' + (cy + halfD - cubeH).toFixed(1) + ' ' +
          cx.toFixed(1) + ',' + (cy + halfD).toFixed(1) + ' ' +
          (cx - halfW).toFixed(1) + ',' + cy.toFixed(1);

        // Right face
        const rightPts =
          cx.toFixed(1) + ',' + (cy + halfD - cubeH).toFixed(1) + ' ' +
          (cx + halfW).toFixed(1) + ',' + (cy - cubeH).toFixed(1) + ' ' +
          (cx + halfW).toFixed(1) + ',' + cy.toFixed(1) + ' ' +
          cx.toFixed(1) + ',' + (cy + halfD).toFixed(1);

        const opacityAttr = xrayMode ? ' fill-opacity="0.93"' : '';
        parts.push(
          '<g>' +
            '<polygon points="' + leftPts + '" fill="#DFA348" stroke="#2B2118" stroke-width="1.9" stroke-linejoin="round"' + opacityAttr + ' />' +
            '<polygon points="' + rightPts + '" fill="#BA7B24" stroke="#2B2118" stroke-width="1.9" stroke-linejoin="round"' + opacityAttr + ' />' +
            '<polygon points="' + topPts + '" fill="#FFE099" stroke="#2B2118" stroke-width="1.9" stroke-linejoin="round"' + opacityAttr + ' />' +
            '<line x1="' + (cx - halfW * 0.45).toFixed(1) + '" y1="' + (cy - cubeH).toFixed(1) + '" x2="' + (cx + halfW * 0.45).toFixed(1) + '" y2="' + (cy - cubeH).toFixed(1) + '" stroke="rgba(186,123,36,0.32)" stroke-width="1.2" />' +
          '</g>'
        );
      }
    }
  }

  if (xrayMode) {
    parts.push(
      '<rect x="10" y="10" width="142" height="24" rx="12" fill="#16805D" />' +
      '<text x="81" y="26" text-anchor="middle" fill="#FFFFFF" font-size="11.5" font-weight="900">' +
      (zh ? '🐾 阿喵分層透視開啟中' : '🐾 Mochi Layer X-Ray ON') +
      '</text>'
    );
  }

  parts.push('</svg>');
  return parts.join('');
}

function getLayerCounts(puzzle) {
  const counts = [];
  const n = puzzle.size;
  for (let z = 0; z < 4; z++) {
    let cnt = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (puzzle.grid[r][c] > z) cnt += 1;
      }
    }
    if (cnt > 0) counts.push(cnt);
  }
  return counts;
}

function buildCubeChoices(ans) {
  const offsets = shuffleList([-2, -1, 1, 2, 3, -3]);
  const picks = [ans];
  for (let i = 0; i < offsets.length && picks.length < 4; i++) {
    const cand = ans + offsets[i];
    if (cand >= 2 && picks.indexOf(cand) === -1) {
      picks.push(cand);
    }
  }
  let fallback = ans + 1;
  while (picks.length < 4) {
    if (picks.indexOf(fallback) === -1) picks.push(fallback);
    fallback += 1;
  }
  return picks.sort(function (a, b) {
    return a - b;
  });
}

export function mountCubeCountGame(ctx) {
  const container = ctx.container;
  const state = ctx.state;
  const onBack = ctx.onBack;
  const onComplete = ctx.onComplete;
  const onLevelChange = ctx.onLevelChange;

  const lang = state.lang;
  const zh = lang !== 'en';
  const level = getSavedLevel(state, 'cubecount');
  const gameMeta = getGameMeta('cubecount', '🥟', '立體蒸籠數積木', '3D Stacked Cube Count');

  const totalSteps = 3;
  const pools = buildMonotoneCubePools();
  const levelPool = pools[level] || pools[1];

  const unseen = levelPool.filter(function (p) {
    return !hasSeenSignature(state, 'cubecount_sigs', p.sig);
  });
  const activePool = unseen.length >= totalSteps ? unseen : levelPool;
  const sessionPuzzles = drawFreshItems(
    state,
    'cubecount_pool_' + level,
    activePool,
    totalSteps,
    function (p) {
      return p.sig;
    }
  );
  for (let i = 0; i < sessionPuzzles.length; i++) {
    markSeenSignature(state, 'cubecount_sigs', sessionPuzzles[i].sig, 450);
  }

  let stepIdx = 0;
  let totalMisses = 0;
  let totalHints = 0;
  let xrayActive = false;
  let xrayCountedThisRound = false;
  let choices = [];
  let wrongTries = [];
  let answered = false;

  function initRound() {
    const puz = sessionPuzzles[stepIdx];
    xrayActive = false;
    xrayCountedThisRound = false;
    choices = buildCubeChoices(puz.total);
    wrongTries = [];
    answered = false;
  }

  function toggleXray() {
    const puz = sessionPuzzles[stepIdx];
    xrayActive = !xrayActive;
    if (xrayActive && !xrayCountedThisRound && !answered) {
      xrayCountedThisRound = true;
      totalHints += 1;
    }
    playSfx('switch', state.sound);
    const layers = getLayerCounts(puz);
    const bottomCnt = layers[0] || 0;
    if (xrayActive) {
      notifyStageBaoBo(
        'intro',
        lang,
        0,
        zh
          ? '🐾 阿喵分層透視開啟！最底第 1 層一共有 ' + bottomCnt + ' 舊茶木箱，再將上面幾層加埋就得喵～'
          : '🐾 Layer X-Ray activated! The bottom layer (1F) has ' + bottomCnt + ' tea crates — add the upper layers!'
      );
    } else {
      notifyStageBaoBo(
        'intro',
        lang,
        0,
        zh ? '🐾 已收起分層透視，數準總數就揀下面個數字喵！' : '🐾 Back to standard stack view — pick the total below!'
      );
    }
    renderCardBody();
  }

  function handleChoice(val) {
    if (answered || wrongTries.indexOf(val) !== -1) return;
    const puz = sessionPuzzles[stepIdx];
    if (val === puz.total) {
      answered = true;
      playSfx('correct', state.sound);
      const layers = getLayerCounts(puz);
      const breakdown = layers
        .map(function (c, idx) {
          return (zh ? idx + 1 + '層(' + c + ')' : idx + 1 + 'F(' + c + ')');
        })
        .join(' + ');
      notifyStageBaoBo(
        'correct',
        lang,
        0,
        zh
          ? '🎉 眼力超準喵！' + breakdown + ' ＝ 總共 ' + puz.total + ' 舊茶箱！'
          : '🎉 Spot-on spatial vision! ' + breakdown + ' = ' + puz.total + ' crates!'
      );
      renderCardBody();
    } else {
      wrongTries.push(val);
      totalMisses += 1;
      playSfx('gentle', state.sound);
      notifyStageBaoBo(
        'gentle',
        lang,
        0,
        zh
          ? '🐾 差少少呀！記得後排高樓底下仲有墊底嘅木箱支撐住㗎～可以撳「🐾 阿喵分層透視」睇清每層！'
          : '🐾 Close! Remember tall back stacks have supporting crates underneath — try Mochi Layer X-Ray!'
      );
      renderCardBody();
    }
  }

  function renderCardBody() {
    const host = container.querySelector('#cubeCardHost');
    if (!host) return;
    const puz = sessionPuzzles[stepIdx];
    const layers = getLayerCounts(puz);
    const bottomCnt = layers[0] || 0;
    const isLast = stepIdx >= totalSteps - 1;

    let choicesHtml = '<div class="choices-list" style="grid-template-columns:repeat(2,minmax(0,1fr));">';
    for (let i = 0; i < choices.length; i++) {
      const val = choices[i];
      const isWrong = wrongTries.indexOf(val) !== -1;
      const isRight = answered && val === puz.total;
      const cls = isRight ? 'choice-btn correct' : isWrong ? 'choice-btn wrong' : 'choice-btn';
      const dis = answered || isWrong ? ' disabled' : '';
      choicesHtml +=
        '<button type="button" class="' +
        cls +
        ' cube-opt-btn" data-val="' +
        val +
        '"' +
        dis +
        ' style="justify-content:center;font-size:1.22rem;">' +
        '<span>📦 ' +
        val +
        (zh ? ' 舊' : ' Crates') +
        '</span>' +
        '</button>';
    }
    choicesHtml += '</div>';

    host.innerHTML =
      '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.55rem;">' +
      '<div>' +
      '<span class="news-tag">' +
      (zh
        ? '第 ' + (stepIdx + 1) + ' / ' + totalSteps + ' 題・' + puz.size + '×' + puz.size + ' 茶箱台'
        : 'Round ' + (stepIdx + 1) + ' / ' + totalSteps + ' · ' + puz.size + '×' + puz.size + ' Base') +
      '</span>' +
      '<h3 style="margin:0.3rem 0 0;font-size:1.15rem;">' +
      (zh ? '📦 數下茶席上面總共有幾多舊茶葉木箱？' : '📦 How many wooden tea crates are stacked in total?') +
      '</h3>' +
      '</div>' +
      '<button type="button" class="chip-btn" id="cubeXrayBtn" style="' +
      (xrayActive ? 'background:#16805D;color:#FFFFFF;border-color:#0E5940;' : '') +
      '">' +
      (zh ? '🐾 阿喵分層透視' : '🐾 Mochi Layer X-Ray') +
      '</button>' +
      '</div>' +
      '<p style="margin:0 0 0.55rem;font-size:0.94rem;color:#5A4938;">' +
      (zh
        ? '💡 所有木箱都穩陣貼地疊起（冇懸空窿位），記得計埋高柱下面墊底嗰幾舊木箱呀！'
        : '💡 Every stack rests solidly on the floor with zero hidden holes — remember to count supporting blocks underneath!') +
      '</p>' +
      renderIsometricCubesSvg(puz, xrayActive, zh) +
      (xrayActive
        ? '<div style="margin-top:0.55rem;padding:0.55rem 0.85rem;border-radius:12px;background:#E6F7F0;border:1.8px solid #16805D;color:#0F5C41;font-weight:800;font-size:0.95rem;text-align:center;">' +
          (zh
            ? '💡 阿喵貼士：最底第 1 層佔地共有 ' + bottomCnt + ' 舊木箱，再加埋上面浮起嗰幾層就啱數喇！'
            : '💡 Mochi Clue: Bottom layer (1F) has ' + bottomCnt + ' crates — add the elevated upper layers!') +
          '</div>'
        : '') +
      choicesHtml +
      (answered
        ? '<div class="feedback-banner" style="margin-top:0.85rem;">' +
          '<div style="font-size:1.06rem;font-weight:900;">🎉 ' +
          escHtml(randomPraise(lang)) +
          ' ' +
          (zh ? '合共 ' + puz.total + ' 舊茶葉木箱！' : 'Total: ' + puz.total + ' wooden tea crates!') +
          '</div>' +
          '<div style="margin-top:0.65rem;">' +
          '<button type="button" class="btn btn-jade btn-full" id="cubeNextBtn">' +
          (isLast ? t(lang, 'finishDish') : t(lang, 'nextQuestion')) +
          '</button>' +
          '</div>' +
          '</div>'
        : '');

    const xrayBtn = host.querySelector('#cubeXrayBtn');
    if (xrayBtn) xrayBtn.addEventListener('click', toggleXray);

    const optBtns = host.querySelectorAll('.cube-opt-btn');
    for (let i = 0; i < optBtns.length; i++) {
      optBtns[i].addEventListener('click', function () {
        handleChoice(Number(this.getAttribute('data-val')));
      });
    }

    const nextBtn = host.querySelector('#cubeNextBtn');
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        stopSpeaking();
        if (isLast) {
          const stars =
            totalMisses <= 1 && totalHints <= 1
              ? 3
              : totalMisses <= 3 && totalHints <= 2
              ? 2
              : 1;
          const score = 95 + level * 15 + stars * 10;
          onComplete({ score: score, stars: stars });
        } else {
          playSfx('switch', state.sound);
          stepIdx += 1;
          initRound();
          renderFullShell();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }
  }

  function renderFullShell() {
    container.innerHTML = '';
    renderStageHeader({
      container: container,
      gameMeta: gameMeta,
      lang: lang,
      level: level,
      onChangeLevel: function (lv) {
        stopSpeaking();
        onLevelChange(lv);
      },
      onBack: function () {
        stopSpeaking();
        onBack();
      },
      stepIndex: stepIdx,
      totalSteps: totalSteps,
      extraRightHtml:
        '<button type="button" class="chip-btn" id="cubeTopHintBtn">' +
        t(lang, 'hintBtn') +
        '</button>'
    });

    const topHint = container.querySelector('#cubeTopHintBtn');
    if (topHint) topHint.addEventListener('click', toggleXray);

    const card = document.createElement('div');
    card.className = 'card';
    card.id = 'cubeCardHost';
    container.appendChild(card);

    renderCardBody();
  }

  initRound();
  renderFullShell();
  notifyStageBaoBo(
    'intro',
    lang,
    0,
    zh
      ? '🐾 茶倉到咗一批香茗木箱！由後排數到前排（或者由底層數上去），計下總共有幾多舊喵～隨時可開「分層透視」！'
      : '🐾 Fresh tea crates just arrived! Count every column or layer — tap Mochi Layer X-Ray anytime to separate the floors!'
  );
}

/* =========================================================================
   3. CAFE ORDER RECALL (🧾 茶餐廳執單王 · Cha Chaan Teng Order Recall)
   ========================================================================= */

const CAFE_DRINKS = [
  { id: 'milktea', icon: '🧋', zh: '絲襪奶茶', en: 'Milk Tea' },
  { id: 'lemontea', icon: '🍋', zh: '檸茶', en: 'Lemon Tea' },
  { id: 'yuanyang', icon: '☕', zh: '鴛鴦', en: 'Coffee-Tea' },
  { id: 'ovaltine', icon: '🍫', zh: '阿華田', en: 'Ovaltine' },
  { id: 'redbean', icon: '🫘', zh: '紅豆冰', en: 'Red Bean Ice' },
  { id: 'pineappleice', icon: '🍍', zh: '菠蘿冰', en: 'Pineapple Ice' }
];

const CAFE_STYLES = [
  { id: 'iced_less', icon: '🧊', zh: '凍飲少甜', en: 'Iced Less Sweet' },
  { id: 'hot_nosugar', icon: '♨️', zh: '熱飲走糖', en: 'Hot No Sugar' },
  { id: 'iced_noice', icon: '🧊', zh: '凍飲走冰', en: 'Iced No Ice' },
  { id: 'hot_reg', icon: '♨️', zh: '熱飲正常', en: 'Hot Regular' }
];

const CAFE_FOODS = [
  { id: 'pinebun', icon: '🥯', zh: '冰火菠蘿油', en: 'Pineapple Bun' },
  { id: 'eggtart', icon: '🥧', zh: '酥皮蛋撻', en: 'Egg Tart' },
  { id: 'clubsand', icon: '🥪', zh: '公司三文治', en: 'Club Sandwich' },
  { id: 'frenchtoast', icon: '🍞', zh: '西多士', en: 'French Toast' },
  { id: 'sataybeef', icon: '🍜', zh: '沙嗲牛麵', en: 'Satay Beef Noodle' },
  { id: 'swisswings', icon: '🍗', zh: '瑞士雞翼', en: 'Swiss Wings' }
];

const CAFE_REGULARS = [
  { id: 'chan', avatar: '👴', zh: '陳伯', en: 'Uncle Chan' },
  { id: 'may', avatar: '👩', zh: 'May姐', en: 'Sister May' },
  { id: 'mochi', avatar: '🐱', zh: '阿喵店長', en: 'Boss Mochi' },
  { id: 'sam', avatar: '🧔', zh: 'Sam叔', en: 'Uncle Sam' },
  { id: 'fong', avatar: '👵', zh: '芳姨', en: 'Auntie Fong' }
];

function findMenuItem(list, id) {
  for (let i = 0; i < list.length; i++) {
    if (list[i].id === id) return list[i];
  }
  return list[0];
}

function buildCustomerSpeech(custOrder, includeStyle, zh) {
  const reg = custOrder.regular;
  const drk = custOrder.drink;
  const sty = custOrder.style;
  const fd = custOrder.food;
  if (zh) {
    if (includeStyle && sty) {
      return reg.zh + '：「唔該伙記！我要一杯' + drk.zh + '（' + sty.zh + '），再加一份' + fd.zh + '吖！」';
    }
    return reg.zh + '：「唔該晒！我要一杯' + drk.zh + '，配多一份' + fd.zh + '啦！」';
  }
  if (includeStyle && sty) {
    return reg.en + ': "Hi there! One ' + drk.en + ' (' + sty.en + '), plus an order of ' + fd.en + ', please!"';
  }
  return reg.en + ': "Hello! Could I get one ' + drk.en + ' and one ' + fd.en + ', please?"';
}

function generateCafeWave(state, level) {
  const customerCount = level === 0 ? 1 : 2;
  const includeStyle = level === 0 || level === 2;

  let chosenOrders = null;
  let chosenSig = '';

  for (let attempt = 0; attempt < 80; attempt++) {
    const regs = shuffleList(CAFE_REGULARS).slice(0, customerCount);
    const drinks = shuffleList(CAFE_DRINKS).slice(0, customerCount);
    const styles = shuffleList(CAFE_STYLES).slice(0, customerCount);
    const foods = shuffleList(CAFE_FOODS).slice(0, customerCount);

    const orders = [];
    const sigParts = [];
    for (let i = 0; i < customerCount; i++) {
      const stItem = includeStyle ? styles[i] : null;
      orders.push({
        regular: regs[i],
        drink: drinks[i],
        style: stItem,
        food: foods[i]
      });
      sigParts.push(
        regs[i].id + ':' + drinks[i].id + ':' + (stItem ? stItem.id : 'nostyle') + ':' + foods[i].id
      );
    }
    const sig = 'L' + level + '|' + sigParts.join(';');
    chosenOrders = orders;
    chosenSig = sig;
    if (!hasSeenSignature(state, 'cafe_sigs', sig)) {
      break;
    }
  }

  markSeenSignature(state, 'cafe_sigs', chosenSig, 400);
  return {
    customerCount: customerCount,
    includeStyle: includeStyle,
    orders: chosenOrders,
    sig: chosenSig
  };
}

export function mountCafeOrderGame(ctx) {
  const container = ctx.container;
  const state = ctx.state;
  const onBack = ctx.onBack;
  const onComplete = ctx.onComplete;
  const onLevelChange = ctx.onLevelChange;

  const lang = state.lang;
  const zh = lang !== 'en';
  const level = getSavedLevel(state, 'cafeorder');
  const gameMeta = getGameMeta('cafeorder', '🧾', '茶餐廳執單王', 'Cha Chaan Teng Order Recall');

  const totalSteps = 2;
  const waves = [generateCafeWave(state, level), generateCafeWave(state, level)];

  let stepIdx = 0;
  let totalMisses = 0;
  let totalHints = 0;
  let phase = 'order'; // 'order' | 'serve'
  let activeCustIdx = 0;
  let trays = []; // [{ drinkId, styleId, foodId, wrongDrink, wrongStyle, wrongFood }]
  let peekVisible = false;
  let waveSolved = false;
  const timers = [];

  function later(fn, ms) {
    const id = setTimeout(function () {
      if (!container.isConnected) return;
      fn();
    }, ms);
    timers.push(id);
    return id;
  }

  function clearAllTimers() {
    while (timers.length > 0) {
      clearTimeout(timers.pop());
    }
  }

  function initWave() {
    const w = waves[stepIdx];
    phase = 'order';
    activeCustIdx = 0;
    peekVisible = false;
    waveSolved = false;
    trays = [];
    for (let i = 0; i < w.customerCount; i++) {
      trays.push({
        drinkId: null,
        styleId: null,
        foodId: null,
        wrongDrink: false,
        wrongStyle: false,
        wrongFood: false
      });
    }
  }

  function isTrayComplete(tray, includeStyle) {
    if (!tray.drinkId || !tray.foodId) return false;
    if (includeStyle && !tray.styleId) return false;
    return true;
  }

  function triggerPeekPad() {
    if (waveSolved) return;
    if (phase === 'order') {
      notifyStageBaoBo(
        'intro',
        lang,
        0,
        zh
          ? '💡 而家仲喺卡位落緊單㗎～慢慢讀熟或者撳「🔊 聽落單」，記穩先入水吧！'
          : '💡 You are still at the booth! Read or tap 🔊 Listen until you are ready for the counter!'
      );
      return;
    }
    if (peekVisible) return;
    totalHints += 1;
    peekVisible = true;
    playSfx('switch', state.sound);
    notifyStageBaoBo(
      'intro',
      lang,
      0,
      zh
        ? '💡 阿喵幫你揭開落單紙偷望 4 秒鐘～快啲對準餐盤執齊佢喵！'
        : '💡 Mochi flipped open your order pad for 4 seconds — check the items quickly!'
    );
    renderCardBody();
    later(function () {
      peekVisible = false;
      if (!waveSolved) renderCardBody();
    }, 4000);
  }

  function handleMenuPick(kind, itemId) {
    if (waveSolved || phase !== 'serve') return;
    const w = waves[stepIdx];
    const tr = trays[activeCustIdx];
    if (kind === 'drink') {
      tr.drinkId = itemId;
      tr.wrongDrink = false;
    } else if (kind === 'style') {
      tr.styleId = itemId;
      tr.wrongStyle = false;
    } else if (kind === 'food') {
      tr.foodId = itemId;
      tr.wrongFood = false;
    }
    playSfx('tap', state.sound);

    // Helpful auto-focus to second customer if first tray was just filled cleanly
    if (w.customerCount === 2 && isTrayComplete(tr, w.includeStyle)) {
      const otherIdx = activeCustIdx === 0 ? 1 : 0;
      if (!isTrayComplete(trays[otherIdx], w.includeStyle)) {
        activeCustIdx = otherIdx;
        const nextReg = w.orders[otherIdx].regular;
        notifyStageBaoBo(
          'intro',
          lang,
          0,
          zh
            ? '👍 呢個托盤揀齊項目喇！而家幫隔離位「' + nextReg.zh + '」執埋餐啦喵～'
            : '👍 First tray filled! Switched to ' + nextReg.en + '\'s tray next~'
        );
      }
    }
    renderCardBody();
  }

  function handleRingBell() {
    if (waveSolved || phase !== 'serve') return;
    const w = waves[stepIdx];

    // Check if any tray still has empty slots first
    for (let i = 0; i < w.customerCount; i++) {
      if (!isTrayComplete(trays[i], w.includeStyle)) {
        activeCustIdx = i;
        playSfx('gentle', state.sound);
        const regName = pickText(w.orders[i].regular, lang);
        notifyStageBaoBo(
          'gentle',
          lang,
          0,
          zh
            ? '🛎️ 等等先喵！「' + regName + '」個餐盤仲有空位未揀齊呀，揀埋先上菜啦～'
            : '🛎️ Hold on! ' + regName + '\'s tray still has an empty slot — pick every item first!'
        );
        renderCardBody();
        return;
      }
    }

    let firstWrongCust = -1;
    for (let i = 0; i < w.customerCount; i++) {
      const ord = w.orders[i];
      const tr = trays[i];
      tr.wrongDrink = tr.drinkId !== ord.drink.id;
      tr.wrongStyle = w.includeStyle ? tr.styleId !== ord.style.id : false;
      tr.wrongFood = tr.foodId !== ord.food.id;

      // Clear only mismatched slots while keeping all correct picks!
      if (tr.wrongDrink) tr.drinkId = null;
      if (tr.wrongStyle) tr.styleId = null;
      if (tr.wrongFood) tr.foodId = null;

      if ((tr.wrongDrink || tr.wrongStyle || tr.wrongFood) && firstWrongCust === -1) {
        firstWrongCust = i;
      }
    }

    if (firstWrongCust === -1) {
      waveSolved = true;
      peekVisible = false;
      playSfx('stamp', state.sound);
      notifyStageBaoBo(
        'correct',
        lang,
        0,
        zh
          ? '🎉 叮叮上菜！成張單飲品甜度同小食一模一樣，街坊大讚你係茶記執單王喵！'
          : '🎉 Order up! Every drink, style & dish matched to perfection — Cha Chaan Teng MVP!'
      );
      renderCardBody();
    } else {
      totalMisses += 1;
      activeCustIdx = firstWrongCust;
      playSfx('gentle', state.sound);
      const fixReg = pickText(w.orders[firstWrongCust].regular, lang);
      notifyStageBaoBo(
        'gentle',
        lang,
        0,
        zh
          ? '🐾 啱嗰啲已經幫你留住喺托盤喇！「' + fixReg + '」橙色閃燈嗰格唔啱單，再揀過或撳「💡 偷望落單紙」啦～'
          : '🐾 Correct items are locked in! Fix the amber-highlighted slot on ' + fixReg + '\'s tray (or tap Peek Pad)!'
      );
      renderCardBody();
    }
  }

  function renderOrderPhaseHtml(w) {
    let cardsHtml = '<div style="display:grid;gap:0.75rem;margin-top:0.65rem;">';
    for (let i = 0; i < w.customerCount; i++) {
      const ord = w.orders[i];
      const speech = buildCustomerSpeech(ord, w.includeStyle, zh);
      const boothLabel = zh ? '卡位 ' + (i === 0 ? 'A' : 'B') : 'Booth ' + (i === 0 ? 'A' : 'B');

      cardsHtml +=
        '<div style="padding:0.95rem 1rem;border-radius:16px;background:linear-gradient(180deg,#FFFDF9 0%,#F3F9F4 100%);border:2.5px solid #1E7355;box-shadow:0 4px 0 rgba(22,128,93,0.16);">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.5rem;">' +
        '<div style="display:flex;align-items:center;gap:0.5rem;">' +
        '<span style="font-size:1.8rem;">' +
        ord.regular.avatar +
        '</span>' +
        '<div>' +
        '<span style="font-size:0.78rem;font-weight:800;padding:2px 8px;border-radius:999px;background:#16805D;color:#FFFFFF;">' +
        boothLabel +
        '</span>' +
        '<div style="font-weight:900;font-size:1.08rem;color:#1D2E26;margin-top:2px;">' +
        escHtml(pickText(ord.regular, lang)) +
        '</div>' +
        '</div>' +
        '</div>' +
        '<button type="button" class="chip-btn cafe-tts-btn" data-cidx="' +
        i +
        '">🔊 ' +
        (zh ? '聽落單' : 'Listen') +
        '</button>' +
        '</div>' +
        '<div style="font-size:1.02rem;font-weight:800;line-height:1.5;color:#2B2118;background:#FFFFFF;padding:0.65rem 0.8rem;border-radius:12px;border:1.8px solid #CFE3D8;">' +
        escHtml(speech) +
        '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:0.45rem;margin-top:0.6rem;">' +
        '<span style="padding:0.32rem 0.7rem;border-radius:999px;background:#FFF4DE;border:1.5px solid #D99B26;font-weight:800;font-size:0.92rem;">' +
        ord.drink.icon +
        ' ' +
        escHtml(pickText(ord.drink, lang)) +
        '</span>' +
        (w.includeStyle && ord.style
          ? '<span style="padding:0.32rem 0.7rem;border-radius:999px;background:#E8F4FD;border:1.5px solid #4A90C2;font-weight:800;font-size:0.92rem;">' +
            ord.style.icon +
            ' ' +
            escHtml(pickText(ord.style, lang)) +
            '</span>'
          : '') +
        '<span style="padding:0.32rem 0.7rem;border-radius:999px;background:#FCEEE8;border:1.5px solid #D46A4C;font-weight:800;font-size:0.92rem;">' +
        ord.food.icon +
        ' ' +
        escHtml(pickText(ord.food, lang)) +
        '</span>' +
        '</div>' +
        '</div>';
    }
    cardsHtml += '</div>';

    return (
      '<p style="margin:0.35rem 0 0;font-size:0.96rem;color:#5A4938;">' +
      (zh
        ? '📝 請先記實茶客嗌咗咩飲品' + (w.includeStyle ? '、冷熱甜度' : '') + '同埋美食（唔限時間，記穩先撳掣入水吧）：'
        : '📝 Memorize each regular\'s drink' + (w.includeStyle ? ', style' : '') + ' & food order (untimed — head to the counter when ready!):') +
      '</p>' +
      cardsHtml +
      '<div style="margin-top:0.9rem;">' +
      '<button type="button" class="btn btn-jade btn-full" id="cafeGoCounterBtn">' +
      (zh ? '記實落單！入水吧執餐 →' : 'Got Orders! Head to Counter →') +
      '</button>' +
      '</div>'
    );
  }

  function renderServeSlot(label, chosenItem, isWrong, emptyIcon) {
    const bg = isWrong ? '#FFF0D9' : chosenItem ? '#E5F7EE' : '#FAF4E8';
    const border = isWrong ? '2.5px dashed #E67E22' : chosenItem ? '2.5px solid #16805D' : '2px dashed #C2B097';
    const txt = chosenItem
      ? chosenItem.icon + ' ' + escHtml(pickText(chosenItem, lang))
      : emptyIcon + ' ' + escHtml(label);
    return (
      '<div style="flex:1;min-width:96px;padding:0.5rem 0.55rem;border-radius:12px;background:' +
      bg +
      ';border:' +
      border +
      ';text-align:center;font-weight:800;font-size:0.9rem;color:#2B2118;">' +
      txt +
      '</div>'
    );
  }

  function renderMenuSection(title, kind, items, selectedId) {
    let html =
      '<div style="margin-top:0.65rem;">' +
      '<div style="font-weight:900;font-size:0.92rem;color:#4A3B2C;margin-bottom:0.35rem;">' +
      escHtml(title) +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0.45rem;">';

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const active = selectedId === it.id;
      html +=
        '<button type="button" class="cafe-menu-chip" data-kind="' +
        kind +
        '" data-id="' +
        it.id +
        '"' +
        (waveSolved ? ' disabled' : '') +
        ' style="padding:0.55rem 0.65rem;border-radius:12px;border:2.2px solid ' +
        (active ? '#16805D' : '#CDBB9E') +
        ';background:' +
        (active ? '#DFF5EA' : '#FFFDF9') +
        ';color:#2B2118;font-weight:800;font-size:0.93rem;text-align:left;cursor:pointer;display:flex;align-items:center;gap:0.4rem;">' +
        '<span style="font-size:1.18rem;">' +
        it.icon +
        '</span>' +
        '<span>' +
        escHtml(pickText(it, lang)) +
        '</span>' +
        '</button>';
    }
    html += '</div></div>';
    return html;
  }

  function renderServePhaseHtml(w) {
    let tabsHtml = '';
    if (w.customerCount === 2) {
      tabsHtml = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:0.5rem;margin:0.55rem 0;">';
      for (let i = 0; i < 2; i++) {
        const reg = w.orders[i].regular;
        const tr = trays[i];
        const done = isTrayComplete(tr, w.includeStyle);
        const hasErr = tr.wrongDrink || tr.wrongStyle || tr.wrongFood;
        const isSel = activeCustIdx === i;
        tabsHtml +=
          '<button type="button" class="cafe-cust-tab" data-cidx="' +
          i +
          '" style="padding:0.55rem 0.7rem;border-radius:13px;font-weight:900;font-size:0.96rem;cursor:pointer;border:2.5px solid ' +
          (isSel ? '#16805D' : hasErr ? '#E67E22' : '#CBB99D') +
          ';background:' +
          (isSel ? '#16805D' : hasErr ? '#FFF2DE' : '#FAF3E6') +
          ';color:' +
          (isSel ? '#FFFFFF' : '#2B2118') +
          ';display:flex;align-items:center;justify-content:center;gap:0.4rem;">' +
          '<span>' +
          reg.avatar +
          ' ' +
          escHtml(pickText(reg, lang)) +
          '</span>' +
          '<span>' +
          (done ? '✅' : hasErr ? '⚠️' : '🍽️') +
          '</span>' +
          '</button>';
      }
      tabsHtml += '</div>';
    }

    const curOrd = w.orders[activeCustIdx];
    const curTray = trays[activeCustIdx];
    const pickedDrink = curTray.drinkId ? findMenuItem(CAFE_DRINKS, curTray.drinkId) : null;
    const pickedStyle = curTray.styleId ? findMenuItem(CAFE_STYLES, curTray.styleId) : null;
    const pickedFood = curTray.foodId ? findMenuItem(CAFE_FOODS, curTray.foodId) : null;

    let peekHtml = '';
    if (peekVisible) {
      peekHtml =
        '<div style="margin:0.5rem 0;padding:0.65rem 0.85rem;border-radius:12px;background:#FFF8DF;border:2px solid #E5A220;color:#4F3810;font-size:0.92rem;font-weight:800;">' +
        '<div style="margin-bottom:0.25rem;">🗒️ ' +
        (zh ? '落單紙速覽（4秒後收起）：' : 'Order Pad Peek (hides in 4s):') +
        '</div>';
      for (let i = 0; i < w.customerCount; i++) {
        const o = w.orders[i];
        peekHtml +=
          '<div>• ' +
          o.regular.avatar +
          ' ' +
          escHtml(pickText(o.regular, lang)) +
          '：' +
          o.drink.icon +
          escHtml(pickText(o.drink, lang)) +
          (w.includeStyle && o.style ? '（' + escHtml(pickText(o.style, lang)) + '）' : '') +
          ' ＋ ' +
          o.food.icon +
          escHtml(pickText(o.food, lang)) +
          '</div>';
      }
      peekHtml += '</div>';
    }

    const trayBoxHtml =
      '<div style="padding:0.75rem;border-radius:15px;background:#F7EFE2;border:2.2px solid #BFA886;margin-top:0.35rem;">' +
      '<div style="font-weight:900;font-size:0.95rem;margin-bottom:0.45rem;color:#2B2118;">' +
      curOrd.regular.avatar +
      ' ' +
      escHtml(pickText(curOrd.regular, lang)) +
      (zh ? ' 嘅出餐托盤：' : '\'s Serving Tray:') +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:0.45rem;">' +
      renderServeSlot(zh ? '未揀飲品' : 'Pick Drink', pickedDrink, curTray.wrongDrink, '🥤') +
      (w.includeStyle
        ? renderServeSlot(zh ? '未揀甜度冷熱' : 'Pick Style', pickedStyle, curTray.wrongStyle, '🧊')
        : '') +
      renderServeSlot(zh ? '未揀美食' : 'Pick Food', pickedFood, curTray.wrongFood, '🍽️') +
      '</div>' +
      '</div>';

    const isLast = stepIdx >= totalSteps - 1;

    return (
      tabsHtml +
      peekHtml +
      trayBoxHtml +
      renderMenuSection(zh ? '① 水吧靚飲' : '① Cha Chaan Teng Drinks', 'drink', CAFE_DRINKS, curTray.drinkId) +
      (w.includeStyle
        ? renderMenuSection(zh ? '② 冷熱甜度' : '② Temp & Sweetness', 'style', CAFE_STYLES, curTray.styleId)
        : '') +
      renderMenuSection(zh ? (w.includeStyle ? '③ 出爐美食' : '② 出爐美食') : '🍽️ Kitchen Classics', 'food', CAFE_FOODS, curTray.foodId) +
      (!waveSolved
        ? '<div style="margin-top:0.85rem;">' +
          '<button type="button" class="btn btn-jade btn-full" id="cafeServeBellBtn">' +
          (zh ? '🛎️ 撳鐘上菜！' : '🛎️ Ring Bell & Serve!') +
          '</button>' +
          '</div>'
        : '<div class="feedback-banner" style="margin-top:0.85rem;">' +
          '<div style="font-size:1.06rem;font-weight:900;">🎉 ' +
          escHtml(randomPraise(lang)) +
          ' ' +
          (zh ? '執單快靚正，茶客食得超開心！' : 'Served hot & accurate — happy regulars!') +
          '</div>' +
          '<div style="margin-top:0.65rem;">' +
          '<button type="button" class="btn btn-jade btn-full" id="cafeNextWaveBtn">' +
          (isLast
            ? t(lang, 'finishDish')
            : zh
            ? '招呼下一輪茶客（第 2 / 2 輪）→'
            : 'Next Customer Wave (2 of 2) →') +
          '</button>' +
          '</div>' +
          '</div>')
    );
  }

  function renderCardBody() {
    const host = container.querySelector('#cafeCardHost');
    if (!host) return;
    const w = waves[stepIdx];

    host.innerHTML =
      '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;">' +
      '<div>' +
      '<span class="news-tag">' +
      (zh
        ? '第 ' + (stepIdx + 1) + ' / ' + totalSteps + ' 輪・' + (phase === 'order' ? '卡位落單' : '水吧執餐')
        : 'Wave ' + (stepIdx + 1) + ' / ' + totalSteps + ' · ' + (phase === 'order' ? 'Take Orders' : 'Serve Trays')) +
      '</span>' +
      '<h3 style="margin:0.3rem 0 0;font-size:1.15rem;">' +
      (phase === 'order'
        ? zh
          ? '🧾 街坊茶客落緊單喇！'
          : '🧾 Regulars Are Placing Their Orders!'
        : zh
        ? '🧋 水吧執餐台：揀返啱啱落單嘅餐飲！'
        : '🧋 Counter Prep: Assemble Each Regular\'s Tray!') +
      '</h3>' +
      '</div>' +
      (phase === 'serve' && !waveSolved
        ? '<button type="button" class="chip-btn" id="cafePeekBtn">💡 ' +
          (zh ? '偷望落單紙' : 'Peek Pad') +
          '</button>'
        : '') +
      '</div>' +
      (phase === 'order' ? renderOrderPhaseHtml(w) : renderServePhaseHtml(w));

    const ttsBtns = host.querySelectorAll('.cafe-tts-btn');
    for (let i = 0; i < ttsBtns.length; i++) {
      ttsBtns[i].addEventListener('click', function () {
        const idx = Number(this.getAttribute('data-cidx'));
        const ord = w.orders[idx];
        if (ord) {
          speakText(buildCustomerSpeech(ord, w.includeStyle, zh), lang);
        }
      });
    }

    const goBtn = host.querySelector('#cafeGoCounterBtn');
    if (goBtn) {
      goBtn.addEventListener('click', function () {
        stopSpeaking();
        phase = 'serve';
        activeCustIdx = 0;
        playSfx('switch', state.sound);
        notifyStageBaoBo(
          'intro',
          lang,
          0,
          zh
            ? '🐾 入到水吧喇！幫每位街坊揀返啱嘅飲品同美食擺上托盤，齊晒就撳「🛎️ 撳鐘上菜！」喵～'
            : '🐾 At the counter! Tap the matching items onto each tray, then hit "🛎️ Ring Bell & Serve!"~'
        );
        renderCardBody();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    const peekBtn = host.querySelector('#cafePeekBtn');
    if (peekBtn) peekBtn.addEventListener('click', triggerPeekPad);

    const custTabs = host.querySelectorAll('.cafe-cust-tab');
    for (let i = 0; i < custTabs.length; i++) {
      custTabs[i].addEventListener('click', function () {
        const idx = Number(this.getAttribute('data-cidx'));
        if (idx !== activeCustIdx) {
          activeCustIdx = idx;
          playSfx('switch', state.sound);
          renderCardBody();
        }
      });
    }

    const menuChips = host.querySelectorAll('.cafe-menu-chip');
    for (let i = 0; i < menuChips.length; i++) {
      menuChips[i].addEventListener('click', function () {
        handleMenuPick(this.getAttribute('data-kind'), this.getAttribute('data-id'));
      });
    }

    const bellBtn = host.querySelector('#cafeServeBellBtn');
    if (bellBtn) bellBtn.addEventListener('click', handleRingBell);

    const nextBtn = host.querySelector('#cafeNextWaveBtn');
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        stopSpeaking();
        clearAllTimers();
        if (stepIdx >= totalSteps - 1) {
          const stars =
            totalMisses === 0 && totalHints <= 1
              ? 3
              : totalMisses <= 2 && totalHints <= 2
              ? 2
              : 1;
          const score = 95 + level * 15 + stars * 10;
          onComplete({ score: score, stars: stars });
        } else {
          playSfx('switch', state.sound);
          stepIdx += 1;
          initWave();
          renderFullShell();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }
  }

  function renderFullShell() {
    container.innerHTML = '';
    renderStageHeader({
      container: container,
      gameMeta: gameMeta,
      lang: lang,
      level: level,
      onChangeLevel: function (lv) {
        clearAllTimers();
        stopSpeaking();
        onLevelChange(lv);
      },
      onBack: function () {
        clearAllTimers();
        stopSpeaking();
        onBack();
      },
      stepIndex: stepIdx,
      totalSteps: totalSteps,
      extraRightHtml:
        '<button type="button" class="chip-btn" id="cafeTopHintBtn">' +
        t(lang, 'hintBtn') +
        '</button>'
    });

    const topHint = container.querySelector('#cafeTopHintBtn');
    if (topHint) topHint.addEventListener('click', triggerPeekPad);

    const card = document.createElement('div');
    card.className = 'card';
    card.id = 'cafeCardHost';
    container.appendChild(card);

    renderCardBody();
  }

  initWave();
  renderFullShell();
  notifyStageBaoBo(
    'intro',
    lang,
    0,
    zh
      ? '🐾 歡迎光臨港溫冰室！先聽清楚熟客落單（可以撳 🔊 朗讀），記穩就入水吧執餐撳鐘上菜喵～！'
      : '🐾 Welcome to our HK-YVR Cafe! Read or 🔊 listen to each regular\'s order, then assemble their tray at the counter!'
  );
}

/* =========================================================================
   4. STREET MAP & TURN NAVIGATOR (🧭 港溫行街認方向 · Street Navigator)
   ========================================================================= */

const NAV_LANDMARKS = [
  { id: 'pier', icon: '⛴️', zh: '碼頭', en: 'Pier' },
  { id: 'bakery', icon: '🥯', zh: '餅店', en: 'Bakery' },
  { id: 'teahouse', icon: '🫖', zh: '茶居', en: 'Tea House' },
  { id: 'florist', icon: '🌸', zh: '花店', en: 'Florist' },
  { id: 'bookshop', icon: '📚', zh: '書局', en: 'Bookshop' },
  { id: 'clocktower', icon: '🕰️', zh: '鐘樓', en: 'Clock Tower' },
  { id: 'park', icon: '🌲', zh: '公園', en: 'Park' },
  { id: 'tram', icon: '🚋', zh: '電車站', en: 'Tram Stop' },
  { id: 'pharmacy', icon: '💊', zh: '藥房', en: 'Pharmacy' },
  { id: 'cinema', icon: '🎬', zh: '戲院', en: 'Cinema' },
  { id: 'fruit', icon: '🍊', zh: '果欄', en: 'Fruit Stall' },
  { id: 'temple', icon: '🏮', zh: '廟宇', en: 'Temple' },
  { id: 'museum', icon: '🏛️', zh: '博物館', en: 'Museum' },
  { id: 'post', icon: '📮', zh: '郵局', en: 'Post Office' },
  { id: 'noodle', icon: '🍜', zh: '麵家', en: 'Noodle Shop' },
  { id: 'catcafe', icon: '🐾', zh: '貓茶館', en: 'Cat Cafe' }
];

// 0 = North, 1 = East, 2 = South, 3 = West
const DIR_META = [
  { dr: -1, dc: 0, arrow: '⬆️', zh: '北', en: 'North', shortEn: 'N' },
  { dr: 0, dc: 1, arrow: '➡️', zh: '東', en: 'East', shortEn: 'E' },
  { dr: 1, dc: 0, arrow: '⬇️', zh: '南', en: 'South', shortEn: 'S' },
  { dr: 0, dc: -1, arrow: '⬅️', zh: '西', en: 'West', shortEn: 'W' }
];

function formatNavStepText(step, zh) {
  if (step.turn === 'straight') {
    return zh
      ? '向前直行 ' + step.dist + ' 格'
      : 'Walk straight ' + step.dist + (step.dist === 1 ? ' block' : ' blocks');
  }
  if (step.turn === 'left') {
    return zh
      ? '轉左，向前行 ' + step.dist + ' 格'
      : 'Turn Left & walk ' + step.dist + (step.dist === 1 ? ' block' : ' blocks');
  }
  return zh
    ? '轉右，向前行 ' + step.dist + ' 格'
    : 'Turn Right & walk ' + step.dist + (step.dist === 1 ? ' block' : ' blocks');
}

function generateNavigatorRound(state, level) {
  const stepCount = level === 0 ? 2 : level === 1 ? 3 : 4;
  let chosen = null;

  for (let attempt = 0; attempt < 160; attempt++) {
    const sr = Math.floor(Math.random() * 4);
    const sc = Math.floor(Math.random() * 4);
    const startDir = Math.floor(Math.random() * 4);

    let r = sr;
    let c = sc;
    let dir = startDir;
    const steps = [];
    const waypoints = [{ r: sr, c: sc, dir: startDir }];
    let valid = true;

    for (let s = 0; s < stepCount; s++) {
      const turnChoices = s === 0 ? shuffleList(['straight', 'left', 'right']) : shuffleList(['left', 'right']);
      let pickedStep = null;

      for (let tIdx = 0; tIdx < turnChoices.length && !pickedStep; tIdx++) {
        const turn = turnChoices[tIdx];
        const nextDir =
          turn === 'straight' ? dir : turn === 'left' ? (dir + 3) % 4 : (dir + 1) % 4;
        const dm = DIR_META[nextDir];
        const dists = shuffleList([1, 2, 3]);
        for (let dIdx = 0; dIdx < dists.length; dIdx++) {
          const dist = dists[dIdx];
          const nr = r + dm.dr * dist;
          const nc = c + dm.dc * dist;
          if (nr >= 0 && nr <= 3 && nc >= 0 && nc <= 3) {
            pickedStep = { turn: turn, dist: dist, nextDir: nextDir, nr: nr, nc: nc };
            break;
          }
        }
      }

      if (!pickedStep) {
        valid = false;
        break;
      }

      r = pickedStep.nr;
      c = pickedStep.nc;
      dir = pickedStep.nextDir;
      steps.push({ turn: pickedStep.turn, dist: pickedStep.dist });
      waypoints.push({ r: r, c: c, dir: dir });
    }

    if (!valid) continue;
    if (r === sr && c === sc) continue;
    if (waypoints[1] && waypoints[1].r === r && waypoints[1].c === c) continue;

    const mapShops = shuffleList(NAV_LANDMARKS);
    const moveCode = steps
      .map(function (st) {
        return st.turn.charAt(0) + st.dist;
      })
      .join('');
    const destShop = mapShops[r * 4 + c];
    const sig = sr + '' + sc + ':' + startDir + ':' + moveCode + ':' + destShop.id;

    chosen = {
      sr: sr,
      sc: sc,
      startDir: startDir,
      er: r,
      ec: c,
      steps: steps,
      waypoints: waypoints,
      mapShops: mapShops,
      sig: sig
    };

    if (!hasSeenSignature(state, 'nav_sigs', sig)) {
      break;
    }
  }

  markSeenSignature(state, 'nav_sigs', chosen.sig, 400);
  return chosen;
}

export function mountNavigatorGame(ctx) {
  const container = ctx.container;
  const state = ctx.state;
  const onBack = ctx.onBack;
  const onComplete = ctx.onComplete;
  const onLevelChange = ctx.onLevelChange;

  const lang = state.lang;
  const zh = lang !== 'en';
  const level = getSavedLevel(state, 'navigator');
  const gameMeta = getGameMeta('navigator', '🧭', '港溫行街認方向', 'Street Map & Turn Navigator');

  const totalSteps = 3;
  const rounds = [
    generateNavigatorRound(state, level),
    generateNavigatorRound(state, level),
    generateNavigatorRound(state, level)
  ];

  let stepIdx = 0;
  let totalMisses = 0;
  let totalHints = 0;
  let hintShown = false;
  let wrongCells = []; // 'r,c'
  let solved = false;

  function initRound() {
    hintShown = false;
    wrongCells = [];
    solved = false;
  }

  function buildFullSpeech(rd) {
    const startShop = rd.mapShops[rd.sr * 4 + rd.sc];
    const dm = DIR_META[rd.startDir];
    const stepLines = rd.steps.map(function (st, idx) {
      return (zh ? '第' + (idx + 1) + '步：' : 'Step ' + (idx + 1) + ': ') + formatNavStepText(st, zh);
    });
    if (zh) {
      return (
        '阿喵由「' +
        startShop.zh +
        '」出發，開始面向' +
        dm.zh +
        '邊。' +
        stepLines.join('；') +
        '。請問最後行到邊間舖頭呢？'
      );
    }
    return (
      'Mochi starts at the ' +
      startShop.en +
      ', facing ' +
      dm.en +
      '. ' +
      stepLines.join('. ') +
      '. Which shop does Mochi reach at the end?'
    );
  }

  function triggerHint() {
    if (solved) return;
    const rd = rounds[stepIdx];
    const mid = rd.waypoints[1];
    if (!mid) return;
    if (!hintShown) {
      totalHints += 1;
      hintShown = true;
    }
    playSfx('switch', state.sound);
    const midShop = rd.mapShops[mid.r * 4 + mid.c];
    const midDir = DIR_META[mid.dir];
    notifyStageBaoBo(
      'intro',
      lang,
      0,
      zh
        ? '💡 阿喵貼士：行完第 ① 步之後，阿喵企喺「' +
          midShop.icon +
          midShop.zh +
          '」並且面向' +
          midDir.arrow +
          midDir.zh +
          '邊！跟住行埋淨低嗰幾步就到喵～'
        : '💡 Mochi Hint: After Step ①, Mochi stands at ' +
          midShop.icon +
          ' ' +
          midShop.en +
          ' facing ' +
          midDir.arrow +
          ' ' +
          midDir.en +
          '!'
    );
    renderCardBody();
  }

  function handleCellTap(r, c) {
    if (solved) return;
    const rd = rounds[stepIdx];
    const key = r + ',' + c;

    if (r === rd.sr && c === rd.sc) {
      playSfx('switch', state.sound);
      notifyStageBaoBo(
        'intro',
        lang,
        0,
        zh
          ? '🐾 呢格係阿喵嘅出發起點嚟㗎～跟住上面路線行完再撳終點嗰格喵！'
          : '🐾 That cell is Mochi\'s starting spot! Follow the directions and tap the final destination~'
      );
      return;
    }

    if (wrongCells.indexOf(key) !== -1) return;

    if (r === rd.er && c === rd.ec) {
      solved = true;
      playSfx('correct', state.sound);
      const destShop = rd.mapShops[r * 4 + c];
      notifyStageBaoBo(
        'correct',
        lang,
        0,
        zh
          ? '🎉 方向感超強喵！一步唔差行到去終點「' + destShop.icon + ' ' + destShop.zh + '」喇！'
          : '🎉 Superb sense of direction! Mochi arrived right at ' + destShop.icon + ' ' + destShop.en + '!'
      );
      renderCardBody();
    } else {
      wrongCells.push(key);
      totalMisses += 1;
      playSfx('gentle', state.sound);
      notifyStageBaoBo(
        'gentle',
        lang,
        0,
        zh
          ? '🐾 未到呢間舖頭呀～記住「轉左／轉右」係跟阿喵當時面向嘅方向轉㗎！卡關可撳「💡 貼士」睇第1步位置～'
          : '🐾 Not quite there! Remember Left/Right turns are from the way Mochi is currently facing — tap 💡 Hint for Step 1!'
      );
      renderCardBody();
    }
  }

  function isCellOnSolvedTrail(rd, r, c) {
    let currR = rd.sr;
    let currC = rd.sc;
    let dir = rd.startDir;
    for (let s = 0; s < rd.steps.length; s++) {
      const st = rd.steps[s];
      dir = st.turn === 'straight' ? dir : st.turn === 'left' ? (dir + 3) % 4 : (dir + 1) % 4;
      const dm = DIR_META[dir];
      for (let k = 1; k <= st.dist; k++) {
        currR += dm.dr;
        currC += dm.dc;
        if (currR === r && currC === c) return true;
      }
    }
    return false;
  }

  function renderCardBody() {
    const host = container.querySelector('#navCardHost');
    if (!host) return;
    const rd = rounds[stepIdx];
    const startShop = rd.mapShops[rd.sr * 4 + rd.sc];
    const destShop = rd.mapShops[rd.er * 4 + rd.ec];
    const startDm = DIR_META[rd.startDir];
    const midWp = rd.waypoints[1];
    const isLast = stepIdx >= totalSteps - 1;

    const circledNums = ['①', '②', '③', '④', '⑤'];
    let stepsListHtml = '<div style="display:grid;gap:0.38rem;margin-top:0.45rem;">';
    for (let i = 0; i < rd.steps.length; i++) {
      const st = rd.steps[i];
      const badgeIcon = st.turn === 'straight' ? '⬆️' : st.turn === 'left' ? '↰' : '↱';
      stepsListHtml +=
        '<div style="padding:0.42rem 0.7rem;border-radius:10px;background:#FFFFFF;border:1.8px solid #D9C7A7;font-weight:800;font-size:0.96rem;color:#2B2118;display:flex;align-items:center;gap:0.45rem;">' +
        '<span style="color:#16805D;font-weight:900;">' +
        (circledNums[i] || i + 1 + '.') +
        '</span>' +
        '<span>' +
        badgeIcon +
        ' ' +
        escHtml(formatNavStepText(st, zh)) +
        '</span>' +
        '</div>';
    }
    stepsListHtml += '</div>';

    // Mini Compass Rose + Direction Card
    const topRouteCard =
      '<div style="display:grid;grid-template-columns:1fr auto;gap:0.7rem;align-items:center;padding:0.75rem;border-radius:15px;background:#FAF2E1;border:2px solid #CBB693;margin-bottom:0.75rem;">' +
      '<div>' +
      '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.45rem;">' +
      '<span style="padding:0.25rem 0.65rem;border-radius:999px;background:#16805D;color:#FFFFFF;font-weight:900;font-size:0.88rem;">' +
      '🐾 ' +
      (zh
        ? '起點：' + startShop.icon + startShop.zh
        : 'Start: ' + startShop.icon + ' ' + startShop.en) +
      '</span>' +
      '<span style="padding:0.25rem 0.65rem;border-radius:999px;background:#FFF4D6;border:1.8px solid #D99B26;color:#5C3D06;font-weight:900;font-size:0.88rem;">' +
      startDm.arrow +
      ' ' +
      (zh ? '出發面向' + startDm.zh : 'Facing ' + startDm.en) +
      '</span>' +
      '<button type="button" class="chip-btn" id="navSpeakBtn" style="padding:0.25rem 0.6rem;font-size:0.85rem;">🔊 ' +
      (zh ? '朗讀' : 'Voice') +
      '</button>' +
      '</div>' +
      stepsListHtml +
      '</div>' +
      '<div style="width:76px;height:76px;border-radius:50%;background:#FFFDF8;border:2.2px solid #8C7456;display:grid;grid-template-rows:1fr 1fr 1fr;grid-template-columns:1fr 1fr 1fr;align-items:center;justify-items:center;font-size:0.72rem;font-weight:900;color:#3C2E21;padding:3px;box-shadow:0 3px 0 rgba(43,33,24,0.12);" aria-label="Compass">' +
      '<span></span><span style="color:#C93B3B;">' + (zh ? '北N' : 'N⬆️') + '</span><span></span>' +
      '<span>' + (zh ? '西W' : 'W') + '</span><span style="font-size:0.95rem;">🧭</span><span>' + (zh ? '東E' : 'E') + '</span>' +
      '<span></span><span>' + (zh ? '南S' : 'S') + '</span><span></span>' +
      '</div>' +
      '</div>';

    // 4x4 Street Map
    let mapHtml =
      '<div style="padding:0.65rem;border-radius:18px;background:#E5D9C3;border:2.5px solid #9E8A6D;">' +
      '<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0.5rem;">';

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const shop = rd.mapShops[r * 4 + c];
        const isStart = r === rd.sr && c === rd.sc;
        const isDest = r === rd.er && c === rd.ec;
        const isMidHint = hintShown && midWp && midWp.r === r && midWp.c === c;
        const isWrong = wrongCells.indexOf(r + ',' + c) !== -1;
        const onTrail = solved && isCellOnSolvedTrail(rd, r, c);

        let bg = '#FFFDF9';
        let border = '2.2px solid #7D6B52';
        let badgeHtml = '';

        if (solved && isDest) {
          bg = '#D9F5E8';
          border = '3px solid #16805D';
          badgeHtml =
            '<span style="font-size:0.7rem;font-weight:900;padding:1px 6px;border-radius:999px;background:#16805D;color:#FFFFFF;">🚩 ' +
            (zh ? '終點' : 'Goal') +
            '</span>';
        } else if (isStart) {
          bg = '#FFF5D6';
          border = '3px solid #D99216';
          badgeHtml =
            '<span style="font-size:0.7rem;font-weight:900;padding:1px 5px;border-radius:999px;background:#D99216;color:#FFFFFF;">🐾 ' +
            startDm.arrow +
            (zh ? startDm.zh : startDm.shortEn) +
            '</span>';
        } else if (isMidHint) {
          bg = '#E8F4FF';
          border = '2.6px dashed #2573B8';
          const mdm = DIR_META[midWp.dir];
          badgeHtml =
            '<span style="font-size:0.68rem;font-weight:900;padding:1px 5px;border-radius:999px;background:#2573B8;color:#FFFFFF;">①' +
            mdm.arrow +
            '</span>';
        } else if (onTrail) {
          bg = '#EEF9F3';
          border = '2.2px solid #2A9D74';
          badgeHtml = '<span style="font-size:0.72rem;">🐾</span>';
        } else if (isWrong) {
          bg = '#F6ECE4';
          border = '2px solid #D98A5F';
        }

        mapHtml +=
          '<button type="button" class="nav-cell-btn" data-r="' +
          r +
          '" data-c="' +
          c +
          '"' +
          (solved || isWrong ? ' disabled' : '') +
          ' style="min-height:76px;padding:0.35rem 0.25rem;border-radius:13px;background:' +
          bg +
          ';border:' +
          border +
          ';box-shadow:0 3px 0 rgba(43,33,24,0.14);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;cursor:' +
          (solved ? 'default' : 'pointer') +
          ';opacity:' +
          (isWrong && !solved ? '0.62' : '1') +
          ';">' +
          badgeHtml +
          '<span style="font-size:1.45rem;line-height:1.1;">' +
          shop.icon +
          '</span>' +
          '<span style="font-size:0.82rem;font-weight:900;color:#2B2118;line-height:1.15;text-align:center;">' +
          escHtml(pickText(shop, lang)) +
          '</span>' +
          '</button>';
      }
    }
    mapHtml += '</div></div>';

    host.innerHTML =
      '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.55rem;">' +
      '<div>' +
      '<span class="news-tag">' +
      (zh
        ? '第 ' + (stepIdx + 1) + ' / ' + totalSteps + ' 題・共 ' + rd.steps.length + ' 步指令'
        : 'Round ' + (stepIdx + 1) + ' / ' + totalSteps + ' · ' + rd.steps.length + ' Directions') +
      '</span>' +
      '<h3 style="margin:0.3rem 0 0;font-size:1.14rem;">' +
      (zh ? '🗺️ 跟住路線行，直接輕撳地圖上面嘅「終點舖頭」：' : '🗺️ Follow Mochi\'s turns and tap the destination shop on the map:') +
      '</h3>' +
      '</div>' +
      '<button type="button" class="chip-btn" id="navCardHintBtn">' +
      t(lang, 'hintBtn') +
      '</button>' +
      '</div>' +
      topRouteCard +
      mapHtml +
      (solved
        ? '<div class="feedback-banner" style="margin-top:0.85rem;">' +
          '<div style="font-size:1.06rem;font-weight:900;">🎉 ' +
          escHtml(randomPraise(lang)) +
          ' ' +
          (zh
            ? '順利抵達「' + destShop.icon + ' ' + destShop.zh + '」！'
            : 'Arrived right at ' + destShop.icon + ' ' + destShop.en + '!') +
          '</div>' +
          '<div style="margin-top:0.65rem;">' +
          '<button type="button" class="btn btn-jade btn-full" id="navNextBtn">' +
          (isLast ? t(lang, 'finishDish') : t(lang, 'nextQuestion')) +
          '</button>' +
          '</div>' +
          '</div>'
        : '');

    const speakBtn = host.querySelector('#navSpeakBtn');
    if (speakBtn) {
      speakBtn.addEventListener('click', function () {
        speakText(buildFullSpeech(rd), lang);
      });
    }

    const hintBtn = host.querySelector('#navCardHintBtn');
    if (hintBtn) hintBtn.addEventListener('click', triggerHint);

    const cellBtns = host.querySelectorAll('.nav-cell-btn');
    for (let i = 0; i < cellBtns.length; i++) {
      cellBtns[i].addEventListener('click', function () {
        handleCellTap(Number(this.getAttribute('data-r')), Number(this.getAttribute('data-c')));
      });
    }

    const nextBtn = host.querySelector('#navNextBtn');
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        stopSpeaking();
        if (isLast) {
          const stars =
            totalMisses <= 1 && totalHints <= 1
              ? 3
              : totalMisses <= 3 && totalHints <= 2
              ? 2
              : 1;
          const score = 95 + level * 15 + stars * 10;
          onComplete({ score: score, stars: stars });
        } else {
          playSfx('switch', state.sound);
          stepIdx += 1;
          initRound();
          renderFullShell();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }
  }

  function renderFullShell() {
    container.innerHTML = '';
    renderStageHeader({
      container: container,
      gameMeta: gameMeta,
      lang: lang,
      level: level,
      onChangeLevel: function (lv) {
        stopSpeaking();
        onLevelChange(lv);
      },
      onBack: function () {
        stopSpeaking();
        onBack();
      },
      stepIndex: stepIdx,
      totalSteps: totalSteps,
      extraRightHtml:
        '<button type="button" class="chip-btn" id="navTopHintBtn">' +
        t(lang, 'hintBtn') +
        '</button>'
    });

    const topHint = container.querySelector('#navTopHintBtn');
    if (topHint) topHint.addEventListener('click', triggerHint);

    const card = document.createElement('div');
    card.className = 'card';
    card.id = 'navCardHost';
    container.appendChild(card);

    renderCardBody();
  }

  initRound();
  renderFullShell();
  notifyStageBaoBo(
    'intro',
    lang,
    0,
    zh
      ? '🐾 跟阿喵一齊行街認路！睇清楚起點面向邊一邊（北、東、南、西），再跟住左轉右轉搵出終點舖頭喵～'
      : '🐾 Stroll the streets with Mochi! Check Mochi\'s starting compass heading, follow each turn, and tap the final shop!'
  );
}

/* =========================================================================
   5. MOCHI'S PAW-PATH / CORSI BLOCKS (🐾 阿喵腳印跟路走 · Sequential Spatial Memory)
   ========================================================================= */

const CUSHION_MOTIFS = [
  '🪷', '🍵', '🌸', '🏮', '🪭', '🍊',
  '🎋', '🥮', '🌺', '🫖', '🦋', '🍀'
];

function generatePawPathRound(state, level, roundIdx) {
  const cushionCount = level === 2 ? 12 : 9;
  const cols = level === 2 ? 4 : 3;
  const pathLen =
    level === 0
      ? 3 + (roundIdx >= 1 ? 1 : 0)
      : level === 1
      ? 4 + (roundIdx >= 2 ? 1 : 0)
      : 5;
  const isReverse = level === 2 && roundIdx === 2;

  const indices = [];
  for (let i = 0; i < cushionCount; i++) indices.push(i);

  let seq = null;
  let sig = '';
  for (let attempt = 0; attempt < 90; attempt++) {
    const cand = shuffleList(indices).slice(0, pathLen);
    const candSig = cushionCount + ':' + (isReverse ? 'R:' : 'F:') + cand.join('-');
    seq = cand;
    sig = candSig;
    if (!hasSeenSignature(state, 'pawpath_sigs', candSig)) {
      break;
    }
  }
  markSeenSignature(state, 'pawpath_sigs', sig, 400);

  return {
    cushionCount: cushionCount,
    cols: cols,
    pathLen: pathLen,
    isReverse: isReverse,
    seq: seq,
    expected: isReverse ? seq.slice().reverse() : seq.slice()
  };
}

export function mountPawPathGame(ctx) {
  const container = ctx.container;
  const state = ctx.state;
  const onBack = ctx.onBack;
  const onComplete = ctx.onComplete;
  const onLevelChange = ctx.onLevelChange;

  const lang = state.lang;
  const zh = lang !== 'en';
  const level = getSavedLevel(state, 'pawpath');
  const gameMeta = getGameMeta('pawpath', '🐾', '阿喵腳印跟路走', 'Mochi\'s Paw-Path');

  const totalSteps = 3;
  const rounds = [
    generatePawPathRound(state, level, 0),
    generatePawPathRound(state, level, 1),
    generatePawPathRound(state, level, 2)
  ];

  let stepIdx = 0;
  let totalMisses = 0;
  let totalHints = 0;
  let phase = 'watch'; // 'watch' | 'input' | 'done'
  let watchHopIdx = -1; // active step 0..K-1 during animation
  let inputIdx = 0;
  let hintCushion = null;
  let flashWrongCushion = null;
  const timers = [];

  function later(fn, ms) {
    const id = setTimeout(function () {
      if (!container.isConnected) return;
      fn();
    }, ms);
    timers.push(id);
    return id;
  }

  function clearAllTimers() {
    while (timers.length > 0) {
      clearTimeout(timers.pop());
    }
  }

  function playWatchAnimation() {
    clearAllTimers();
    const rd = rounds[stepIdx];
    phase = 'watch';
    watchHopIdx = -1;
    inputIdx = 0;
    hintCushion = null;
    flashWrongCushion = null;
    renderCardBody();

    notifyStageBaoBo(
      'intro',
      lang,
      0,
      rd.isReverse
        ? zh
          ? '🔄 留意喵！呢一局係「倒轉次序」大挑戰～先睇實阿喵跳過邊 5 張茶墊，等陣由最後一步倒轉撳返轉頭！'
          : '🔄 Heads up! This round is REVERSE ORDER — watch Mochi\'s 5 hops, then tap them from LAST back to FIRST!'
        : zh
        ? '👀 望實茶席上面嘅繡花坐墊，記住阿喵肉球跳過嘅先後次序喵～！'
        : '👀 Watch the embroidered cushions closely and remember Mochi\'s exact hop sequence!'
    );

    for (let s = 0; s < rd.pathLen; s++) {
      (function (hopStep) {
        later(function () {
          watchHopIdx = hopStep;
          playSfx('tap', state.sound);
          renderCardBody();
        }, 460 + hopStep * 680);
      })(s);
    }

    later(function () {
      phase = 'input';
      watchHopIdx = -1;
      renderCardBody();
      notifyStageBaoBo(
        'intro',
        lang,
        0,
        rd.isReverse
          ? zh
            ? '🔄 到你出場喇！請由「最後第 ' + rd.pathLen + ' 步」開始倒轉撳返去「第 1 步」喵！隨時可撳重睇～'
            : '🔄 Your turn! Tap in REVERSE order from Hop #' + rd.pathLen + ' back to Hop #1!'
          : zh
          ? '🐾 到你跟住行喇！順序由第 1 步撳到第 ' + rd.pathLen + ' 步啦喵～忘記咗可以撳「🔄 重睇一次」！'
          : '🐾 Your turn! Tap the cushions in exact order from 1 to ' + rd.pathLen + ' (or tap Replay anytime)!'
      );
    }, 460 + rd.pathLen * 680 + 620);
  }

  function triggerHint() {
    if (phase === 'done') return;
    if (phase === 'watch') {
      notifyStageBaoBo(
        'intro',
        lang,
        0,
        zh ? '👀 阿喵仲跳緊示範步法呀，睇埋先再撳貼士喵～' : '👀 Watch Mochi finish hopping first!'
      );
      return;
    }
    const rd = rounds[stepIdx];
    const target = rd.expected[inputIdx];
    if (target === undefined) return;
    if (hintCushion !== target) {
      totalHints += 1;
    }
    hintCushion = target;
    playSfx('switch', state.sound);
    notifyStageBaoBo(
      'intro',
      lang,
      0,
      zh
        ? '💡 阿喵貼士：金色閃圈嗰張茶墊就係下一步要撳嘅位置喇喵！'
        : '💡 Mochi Hint: The golden-ringed cushion is your very next step!'
    );
    renderCardBody();
  }

  function triggerReplay() {
    if (phase === 'watch' || phase === 'done') return;
    playSfx('switch', state.sound);
    playWatchAnimation();
  }

  function handleCushionTap(cIdx) {
    if (phase !== 'input') return;
    const rd = rounds[stepIdx];
    const target = rd.expected[inputIdx];

    if (cIdx === target) {
      inputIdx += 1;
      hintCushion = null;
      flashWrongCushion = null;

      if (inputIdx >= rd.pathLen) {
        phase = 'done';
        playSfx('correct', state.sound);
        notifyStageBaoBo(
          'correct',
          lang,
          0,
          rd.isReverse
            ? zh
              ? '🎉 太犀利喇喵！連「倒轉次序」5 步腳印都一氣呵成行啱晒！'
              : '🎉 Phenomenal memory! You nailed all 5 hops in REVERSE order!'
            : zh
            ? '🎉 好記性喵！阿喵每一步腳印位置都跟得清清楚楚！'
            : '🎉 Purr-fect spatial recall! You retraced every single pawprint!'
        );
        renderCardBody();
      } else {
        playSfx('tap', state.sound);
        renderCardBody();
      }
    } else {
      // Ignore tapping an already-confirmed cushion in this input run
      const alreadyTapped = rd.expected.slice(0, inputIdx).indexOf(cIdx) !== -1;
      if (alreadyTapped) return;

      totalMisses += 1;
      flashWrongCushion = cIdx;
      playSfx('gentle', state.sound);
      notifyStageBaoBo(
        'gentle',
        lang,
        0,
        rd.isReverse
          ? zh
            ? '🐾 唔係呢張茶墊呀～記住呢局係「倒轉次序」（由尾數返轉頭）！可以撳「🔄 重睇一次」或者「💡 貼士」喵～'
            : '🐾 Not that cushion! Remember this round is REVERSE order — try 🔄 Replay or 💡 Hint anytime!'
          : zh
          ? '🐾 差少少呀～前面行啱嘅腳印幫你留住咗，可以撳「🔄 重睇一次」或者「💡 貼士」幫手喵！'
          : '🐾 Close! Your earlier steps are saved — tap 🔄 Replay Hops or 💡 Hint if you like!'
      );
      renderCardBody();
      later(function () {
        if (flashWrongCushion === cIdx) {
          flashWrongCushion = null;
          if (phase === 'input') renderCardBody();
        }
      }, 550);
    }
  }

  function renderCardBody() {
    const host = container.querySelector('#pawCardHost');
    if (!host) return;
    const rd = rounds[stepIdx];
    const isLast = stepIdx >= totalSteps - 1;

    const reverseBannerHtml = rd.isReverse
      ? '<div style="margin-bottom:0.65rem;padding:0.55rem 0.85rem;border-radius:13px;background:linear-gradient(90deg,#FFF0D4 0%,#FFE2DC 100%);border:2.5px solid #C93B2B;color:#7A1C12;font-weight:900;font-size:0.97rem;display:flex;align-items:center;justify-content:center;gap:0.45rem;">' +
        '<span>🔄</span>' +
        '<span>' +
        (zh
          ? '倒轉次序挑戰：請由「最後一步（' + rd.pathLen + '）」倒轉撳返去「第 1 步」！'
          : 'REVERSE ORDER: Tap from the LAST hop (#' + rd.pathLen + ') back to FIRST (#1)!') +
        '</span>' +
        '</div>'
      : '';

    const statusBannerHtml =
      '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.45rem;margin-bottom:0.65rem;padding:0.5rem 0.75rem;border-radius:12px;background:#FAF2E1;border:1.8px solid #D5C1A1;">' +
      '<span style="font-weight:900;font-size:0.95rem;color:#2B2118;">' +
      (phase === 'watch'
        ? zh
          ? '👀 請留心睇阿喵示範跳躍（' + Math.max(0, watchHopIdx + 1) + ' / ' + rd.pathLen + '）…'
          : '👀 Watch Mochi hop (' + Math.max(0, watchHopIdx + 1) + ' / ' + rd.pathLen + ')…'
        : phase === 'input'
        ? zh
          ? '👆 請跟次序輕撳茶墊：已完成 ' + inputIdx + ' / ' + rd.pathLen + ' 步'
          : '👆 Tap cushions in order: ' + inputIdx + ' / ' + rd.pathLen + ' steps'
        : zh
        ? '✅ 全數 ' + rd.pathLen + ' 步腳印完成！'
        : '✅ All ' + rd.pathLen + ' pawprints complete!') +
      '</span>' +
      '<div style="display:flex;gap:0.4rem;">' +
      '<button type="button" class="chip-btn" id="pawReplayBtn"' +
      (phase !== 'input' ? ' disabled' : '') +
      '>🔄 ' +
      (zh ? '重睇一次' : 'Replay Hops') +
      '</button>' +
      '<button type="button" class="chip-btn" id="pawCardHintBtn"' +
      (phase !== 'input' ? ' disabled' : '') +
      '>' +
      t(lang, 'hintBtn') +
      '</button>' +
      '</div>' +
      '</div>';

    let gridHtml =
      '<div style="display:grid;grid-template-columns:repeat(' +
      rd.cols +
      ',minmax(0,1fr));gap:0.65rem;max-width:410px;margin:0 auto;padding:0.75rem;border-radius:18px;background:#EFE4CE;border:2.5px solid #B8A07E;">';

    for (let i = 0; i < rd.cushionCount; i++) {
      const motif = CUSHION_MOTIFS[i % CUSHION_MOTIFS.length];
      let bg = 'linear-gradient(180deg,#FFFDF8 0%,#F5E8D0 100%)';
      let border = '2.5px solid #8A6F4E';
      let shadow = '0 4px 0 #8A6F4E';
      let centerHtml = '<span style="font-size:1.35rem;opacity:0.55;">' + motif + '</span>';
      let badgeHtml = '';

      if (phase === 'watch') {
        const seqPos = rd.seq.indexOf(i);
        const isCurrentHop = seqPos !== -1 && seqPos === watchHopIdx;
        const isPastHop = seqPos !== -1 && seqPos < watchHopIdx;
        if (isCurrentHop) {
          bg = 'linear-gradient(180deg,#FFE89E 0%,#F7C348 100%)';
          border = '3px solid #B86E00';
          shadow = '0 2px 0 #B86E00, 0 0 14px rgba(245,176,0,0.45)';
          centerHtml = '<span style="font-size:1.75rem;">🐾</span>';
          badgeHtml =
            '<span style="position:absolute;top:5px;right:6px;min-width:22px;height:22px;border-radius:999px;background:#2B2118;color:#FFD966;font-size:0.78rem;font-weight:900;display:flex;align-items:center;justify-content:center;">' +
            (seqPos + 1) +
            '</span>';
        } else if (isPastHop) {
          bg = 'linear-gradient(180deg,#FFF7DC 0%,#F3DFB1 100%)';
          border = '2.5px solid #C9922C';
          centerHtml = '<span style="font-size:1.45rem;opacity:0.85;">🐾</span>';
          badgeHtml =
            '<span style="position:absolute;top:5px;right:6px;min-width:20px;height:20px;border-radius:999px;background:#C9922C;color:#FFFFFF;font-size:0.74rem;font-weight:900;display:flex;align-items:center;justify-content:center;">' +
            (seqPos + 1) +
            '</span>';
        }
      } else {
        const confirmedPos = phase === 'done' ? rd.expected.indexOf(i) : rd.expected.slice(0, inputIdx).indexOf(i);
        const isHint = phase === 'input' && hintCushion === i;
        const isWrong = phase === 'input' && flashWrongCushion === i;

        if (confirmedPos !== -1) {
          const origHopNum = rd.isReverse ? rd.pathLen - confirmedPos : confirmedPos + 1;
          bg = 'linear-gradient(180deg,#E2F8ED 0%,#BEEAD4 100%)';
          border = '2.8px solid #16805D';
          shadow = '0 3px 0 #16805D';
          centerHtml = '<span style="font-size:1.6rem;">🐾</span>';
          badgeHtml =
            '<span style="position:absolute;top:5px;right:6px;padding:0 6px;height:21px;border-radius:999px;background:#16805D;color:#FFFFFF;font-size:0.75rem;font-weight:900;display:flex;align-items:center;justify-content:center;">' +
            origHopNum +
            '</span>';
        } else if (isHint) {
          bg = 'linear-gradient(180deg,#FFF8DE 0%,#FFE699 100%)';
          border = '3px dashed #D98A00';
          centerHtml = '<span style="font-size:1.45rem;">💡</span>';
        } else if (isWrong) {
          bg = '#FFEAD9';
          border = '2.8px solid #E67E22';
        }
      }

      gridHtml +=
        '<button type="button" class="paw-cushion-btn" data-idx="' +
        i +
        '"' +
        (phase !== 'input' ? ' disabled' : '') +
        ' style="position:relative;height:82px;border-radius:16px;background:' +
        bg +
        ';border:' +
        border +
        ';box-shadow:' +
        shadow +
        ';display:flex;align-items:center;justify-content:center;cursor:' +
        (phase === 'input' ? 'pointer' : 'default') +
        ';transition:transform 0.08s ease,background 0.15s ease;">' +
        badgeHtml +
        centerHtml +
        '</button>';
    }
    gridHtml += '</div>';

    host.innerHTML =
      '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.55rem;">' +
      '<div>' +
      '<span class="news-tag">' +
      (zh
        ? '第 ' + (stepIdx + 1) + ' / ' + totalSteps + ' 局・共 ' + rd.pathLen + ' 步腳印'
        : 'Round ' + (stepIdx + 1) + ' / ' + totalSteps + ' · ' + rd.pathLen + '-Hop Sequence') +
      '</span>' +
      '<h3 style="margin:0.3rem 0 0;font-size:1.15rem;">' +
      (zh ? '🐾 記住阿喵跳過邊幾張繡花茶墊！' : '🐾 Follow Mochi\'s Golden Pawprints Across the Cushions!') +
      '</h3>' +
      '</div>' +
      '</div>' +
      reverseBannerHtml +
      statusBannerHtml +
      gridHtml +
      (phase === 'done'
        ? '<div class="feedback-banner" style="margin-top:0.85rem;">' +
          '<div style="font-size:1.06rem;font-weight:900;">🎉 ' +
          escHtml(randomPraise(lang)) +
          ' ' +
          (rd.isReverse
            ? zh
              ? '倒轉次序都難唔到你，空間記性超班！'
              : 'Reverse sequence mastered with ease!'
            : zh
            ? '一步唔漏跟齊晒阿喵嘅腳印！'
            : 'Every pawprint tapped in crisp order!') +
          '</div>' +
          '<div style="margin-top:0.65rem;">' +
          '<button type="button" class="btn btn-jade btn-full" id="pawNextBtn">' +
          (isLast ? t(lang, 'finishDish') : t(lang, 'nextQuestion')) +
          '</button>' +
          '</div>' +
          '</div>'
        : '');

    const replayBtn = host.querySelector('#pawReplayBtn');
    if (replayBtn) replayBtn.addEventListener('click', triggerReplay);

    const hintBtn = host.querySelector('#pawCardHintBtn');
    if (hintBtn) hintBtn.addEventListener('click', triggerHint);

    const cushions = host.querySelectorAll('.paw-cushion-btn');
    for (let i = 0; i < cushions.length; i++) {
      cushions[i].addEventListener('click', function () {
        handleCushionTap(Number(this.getAttribute('data-idx')));
      });
    }

    const nextBtn = host.querySelector('#pawNextBtn');
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        stopSpeaking();
        clearAllTimers();
        if (isLast) {
          const stars =
            totalMisses <= 1 && totalHints <= 1
              ? 3
              : totalMisses <= 3 && totalHints <= 2
              ? 2
              : 1;
          const score = 95 + level * 15 + stars * 10;
          onComplete({ score: score, stars: stars });
        } else {
          playSfx('switch', state.sound);
          stepIdx += 1;
          renderFullShell();
          playWatchAnimation();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }
  }

  function renderFullShell() {
    container.innerHTML = '';
    renderStageHeader({
      container: container,
      gameMeta: gameMeta,
      lang: lang,
      level: level,
      onChangeLevel: function (lv) {
        clearAllTimers();
        stopSpeaking();
        onLevelChange(lv);
      },
      onBack: function () {
        clearAllTimers();
        stopSpeaking();
        onBack();
      },
      stepIndex: stepIdx,
      totalSteps: totalSteps,
      extraRightHtml:
        '<button type="button" class="chip-btn" id="pawTopHintBtn">' +
        t(lang, 'hintBtn') +
        '</button>'
    });

    const topHint = container.querySelector('#pawTopHintBtn');
    if (topHint) topHint.addEventListener('click', triggerHint);

    const card = document.createElement('div');
    card.className = 'card';
    card.id = 'pawCardHost';
    container.appendChild(card);

    renderCardBody();
  }

  renderFullShell();
  playWatchAnimation();
}
