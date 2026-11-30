import { GAME_CATALOG } from '../data/content.js';
import { drawFreshItems, hasSeenSignature, markSeenSignature } from '../data/seed-tracker.js';
import { renderStageHeader } from './engine.js';
import { t, pickText, randomPraise, playSfx, speakText, stopSpeaking } from '../i18n.js';
import { notifyStageBaoBo } from '../mascot-3d.js';

/* =========================================================================
   TEA-HOUSE WIT & PUZZLE SUITE (茶樓妙智五品)
   1. mountCoinPurseGame  ('coinpurse') — 🪙 精明湊銀仔 · Exact-Coin-Count Purse
   2. mountProverbsGame   ('proverbs')  — 🗣️ 廣東歇後語與妙語 · Cantonese Pun & Proverb Wit
   3. mountSequencesGame  ('sequences') — 🔢 茶籌數列搵規律 · Bamboo Tally Sequences
   4. mountLanternsGame   ('lanterns')  — 🏮 廟街點燈陣 · Night-Market Lantern Flip
   5. mountSymmetryGame   ('symmetry')  — 🪞 滿洲窗花對稱畫 · Stained-Glass Symmetry
   Strict ES2019 · Strict CSP (zero inline event handlers) · Deep Mochi 3D
   ========================================================================= */

function escHtml(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, function (ch) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
  });
}

function shuffleList(arr) {
  var copy = arr.slice();
  for (var i = copy.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function resolveGameMeta(gameId, fallbackIcon, fallbackZh, fallbackEn) {
  if (Array.isArray(GAME_CATALOG)) {
    for (var i = 0; i < GAME_CATALOG.length; i++) {
      var item = GAME_CATALOG[i];
      if (item && item.id === gameId) {
        return item;
      }
    }
  }
  return {
    id: gameId,
    icon: fallbackIcon,
    title: { zh: fallbackZh, en: fallbackEn }
  };
}

function resolveGameLevel(state, gameId) {
  if (
    state &&
    state.stats &&
    state.stats.perGameLevel &&
    typeof state.stats.perGameLevel[gameId] === 'number'
  ) {
    var lvl = state.stats.perGameLevel[gameId];
    if (lvl >= 0 && lvl <= 2) return lvl;
  }
  return 1;
}

function createTimerBag() {
  var ids = [];
  return {
    add: function (fn, delayMs) {
      var id = setTimeout(fn, delayMs);
      ids.push(id);
      return id;
    },
    clearAll: function () {
      for (var i = 0; i < ids.length; i++) {
        clearTimeout(ids[i]);
      }
      ids.length = 0;
    }
  };
}

/* =========================================================================
   1. 🪙 精明湊銀仔 · Exact-Coin-Count Purse (mountCoinPurseGame)
   ========================================================================= */

var COIN_PURSE_BANK_CACHE = null;

function findExactCoinCombination(targetAmount, exactCoins, sortedDescDenoms) {
  var result = null;
  function dfs(idx, coinsLeft, sumLeft, chosen) {
    if (result) return;
    if (coinsLeft === 0) {
      if (sumLeft === 0) {
        result = chosen.slice();
      }
      return;
    }
    if (idx >= sortedDescDenoms.length) return;
    var maxVal = sortedDescDenoms[idx];
    var minVal = sortedDescDenoms[sortedDescDenoms.length - 1];
    if (sumLeft > maxVal * coinsLeft || sumLeft < minVal * coinsLeft) return;

    var maxTake = Math.min(coinsLeft, Math.floor(sumLeft / maxVal));
    for (var take = maxTake; take >= 0; take--) {
      for (var k = 0; k < take; k++) chosen.push(maxVal);
      dfs(idx + 1, coinsLeft - take, sumLeft - take * maxVal, chosen);
      chosen.length -= take;
      if (result) return;
    }
  }
  dfs(0, exactCoins, targetAmount, []);
  return result;
}

function buildCoinPurseBank() {
  if (COIN_PURSE_BANK_CACHE) return COIN_PURSE_BANK_CACHE;
  var bank = [];
  var seenKey = {};

  var specs = [
    // Level 0: exactCoins 3..4, denoms subset of [1,2,5,10], targetAmount 6..28
    { level: 0, coinsList: [3, 4], minAmt: 6, maxAmt: 28, denoms: [1, 2, 5, 10], primary: true },
    { level: 0, coinsList: [3, 4], minAmt: 6, maxAmt: 19, denoms: [1, 2, 5], primary: false },
    { level: 0, coinsList: [3, 4], minAmt: 7, maxAmt: 28, denoms: [2, 5, 10], primary: false },
    { level: 0, coinsList: [3, 4], minAmt: 7, maxAmt: 28, denoms: [1, 5, 10], primary: false },
    // Level 1: exactCoins 4..5, denoms subset of [1,2,5,10], targetAmount 11..38
    { level: 1, coinsList: [4, 5], minAmt: 11, maxAmt: 38, denoms: [1, 2, 5, 10], primary: true },
    { level: 1, coinsList: [4, 5], minAmt: 11, maxAmt: 38, denoms: [2, 5, 10], primary: false },
    { level: 1, coinsList: [4, 5], minAmt: 11, maxAmt: 38, denoms: [1, 5, 10], primary: false },
    { level: 1, coinsList: [4, 5], minAmt: 11, maxAmt: 24, denoms: [1, 2, 5], primary: false },
    // Level 2: exactCoins 5..6, denoms with 20 available, targetAmount 18..68
    { level: 2, coinsList: [5, 6], minAmt: 18, maxAmt: 68, denoms: [1, 2, 5, 10, 20], primary: true },
    { level: 2, coinsList: [5, 6], minAmt: 18, maxAmt: 68, denoms: [2, 5, 10, 20], primary: false },
    { level: 2, coinsList: [5, 6], minAmt: 18, maxAmt: 68, denoms: [1, 5, 10, 20], primary: false }
  ];

  for (var s = 0; s < specs.length; s++) {
    var sp = specs[s];
    var descDenoms = sp.denoms.slice().sort(function (a, b) {
      return b - a;
    });
    var denomTag = sp.denoms.join('-');

    for (var ci = 0; ci < sp.coinsList.length; ci++) {
      var k = sp.coinsList[ci];
      for (var amt = sp.minAmt; amt <= sp.maxAmt; amt++) {
        // Avoid trivial all-same-coin puzzles when possible unless rich
        var sol = findExactCoinCombination(amt, k, descDenoms);
        if (!sol) continue;

        var tupleSig = 'cp_' + amt + '_' + k + '_' + denomTag;
        if (seenKey[tupleSig]) {
          // Still record level-eligible reference by cloning with level tag if needed,
          // while tupleSig tracks unique (targetAmount, exactCoins, allowedDenoms)
        }
        seenKey[tupleSig] = true;

        bank.push({
          sig: 'L' + sp.level + '_' + tupleSig,
          tupleSig: tupleSig,
          level: sp.level,
          targetAmount: amt,
          exactCoins: k,
          allowedDenoms: sp.denoms.slice(),
          sampleSolution: sol,
          primary: sp.primary
        });
      }
    }
  }

  COIN_PURSE_BANK_CACHE = bank;
  return bank;
}

function selectCoinPurseRoundPuzzles(state, level, count) {
  var bank = buildCoinPurseBank();
  var levelPool = bank.filter(function (p) {
    return p.level === level;
  });
  var unseenPrimary = levelPool.filter(function (p) {
    return p.primary && !hasSeenSignature(state, 'coinpurse_sigs', p.sig);
  });
  var unseenSecondary = levelPool.filter(function (p) {
    return !p.primary && !hasSeenSignature(state, 'coinpurse_sigs', p.sig);
  });

  var candidates = shuffleList(unseenPrimary).concat(shuffleList(unseenSecondary));
  if (candidates.length < count) {
    var fallbackPrimary = shuffleList(
      levelPool.filter(function (p) {
        return p.primary;
      })
    );
    var fallbackSecondary = shuffleList(
      levelPool.filter(function (p) {
        return !p.primary;
      })
    );
    candidates = candidates.concat(fallbackPrimary, fallbackSecondary);
  }

  var picked = [];
  var usedTargets = {};
  var usedSigs = {};
  for (var i = 0; i < candidates.length && picked.length < count; i++) {
    var cand = candidates[i];
    if (usedSigs[cand.sig] || usedTargets[cand.targetAmount]) continue;
    usedSigs[cand.sig] = true;
    usedTargets[cand.targetAmount] = true;
    picked.push(cand);
    markSeenSignature(state, 'coinpurse_sigs', cand.sig, 450);
  }
  return picked;
}

function renderCoinSvg(denom, sizePx) {
  var sz = sizePx || 58;
  if (denom === 1) {
    return (
      '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 64 64" aria-hidden="true">' +
        '<circle cx="32" cy="32" r="29" fill="#CBD5E1" stroke="#64748B" stroke-width="3"/>' +
        '<circle cx="32" cy="32" r="23" fill="#F1F5F9" stroke="#94A3B8" stroke-width="1.8" stroke-dasharray="3 2"/>' +
        '<text x="32" y="38" text-anchor="middle" fill="#1E293B" font-size="20" font-weight="900">$1</text>' +
      '</svg>'
    );
  }
  if (denom === 2) {
    // Iconic HK $2 scalloped wave-edge coin
    return (
      '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 64 64" aria-hidden="true">' +
        '<path d="M32 3 L39 6 L47 6 L51 13 L58 17 L58 25 L61 32 L58 39 L58 47 L51 51 L47 58 L39 58 L32 61 L25 58 L17 58 L13 51 L6 47 L6 39 L3 32 L6 25 L6 17 L13 13 L17 6 L25 6 Z" fill="#E2E8F0" stroke="#475569" stroke-width="2.8" stroke-linejoin="round"/>' +
        '<circle cx="32" cy="32" r="21" fill="#F8FAFC" stroke="#94A3B8" stroke-width="1.6"/>' +
        '<text x="32" y="38" text-anchor="middle" fill="#0F172A" font-size="20" font-weight="900">$2</text>' +
      '</svg>'
    );
  }
  if (denom === 5) {
    return (
      '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 64 64" aria-hidden="true">' +
        '<circle cx="32" cy="32" r="29" fill="#D6D3D1" stroke="#57534E" stroke-width="3.4"/>' +
        '<circle cx="32" cy="32" r="22.5" fill="#F5F5F4" stroke="#78716C" stroke-width="2"/>' +
        '<text x="32" y="38" text-anchor="middle" fill="#292524" font-size="20" font-weight="900">$5</text>' +
      '</svg>'
    );
  }
  if (denom === 10) {
    // Iconic HK $10 bimetallic silver outer ring + brass-gold inner core
    return (
      '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 64 64" aria-hidden="true">' +
        '<circle cx="32" cy="32" r="29" fill="#E2E8F0" stroke="#475569" stroke-width="3"/>' +
        '<circle cx="32" cy="32" r="19.5" fill="#FBBF24" stroke="#B45309" stroke-width="2.4"/>' +
        '<text x="32" y="38" text-anchor="middle" fill="#78350F" font-size="18.5" font-weight="900">$10</text>' +
      '</svg>'
    );
  }
  // $20 radiant gold medallion
  return (
    '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 64 64" aria-hidden="true">' +
      '<circle cx="32" cy="32" r="29.5" fill="#F59E0B" stroke="#92400E" stroke-width="3"/>' +
      '<circle cx="32" cy="32" r="23.5" fill="#FEF3C7" stroke="#D97706" stroke-width="2"/>' +
      '<text x="32" y="38" text-anchor="middle" fill="#78350F" font-size="18.5" font-weight="900">$20</text>' +
    '</svg>'
  );
}

var PURSE_SCENARIOS = [
  { zh: '茶樓外賣叉燒包同蛋撻', en: 'BBQ pork buns & egg tarts takeaway' },
  { zh: '街市買新鮮靚生果', en: 'Fresh sweet fruit at the morning market' },
  { zh: '茶餐廳嘆絲襪奶茶菠蘿油', en: 'Milk tea & pineapple bun at the cafe' },
  { zh: '報紙檔買早報同薄荷糖', en: 'Morning paper & mints at the kiosk' },
  { zh: '老字號餅家買老婆餅', en: 'Sweetheart pastries from the bakery' },
  { zh: '糖水舖嘆芝麻糊合桃露', en: 'Warm black sesame soup dessert' }
];

export function mountCoinPurseGame(ctx) {
  var container = ctx.container;
  var state = ctx.state;
  var onBack = ctx.onBack;
  var onComplete = ctx.onComplete;
  var onLevelChange = ctx.onLevelChange;

  var lang = state.lang;
  var zh = lang !== 'en';
  var level = resolveGameLevel(state, 'coinpurse');
  var gameMeta = resolveGameMeta(
    'coinpurse',
    '🪙',
    '精明湊銀仔',
    'Exact-Coin Purse'
  );

  var totalSteps = 3;
  var puzzles = selectCoinPurseRoundPuzzles(state, level, totalSteps);
  var timers = createTimerBag();

  var stepIdx = 0;
  var purseCoins = [];
  var roundSolved = false;
  var totalHints = 0;
  var wrongFullTries = 0;

  function handleBack() {
    timers.clearAll();
    stopSpeaking();
    onBack();
  }

  function handleLevelChange(nextLvl) {
    timers.clearAll();
    stopSpeaking();
    onLevelChange(nextLvl);
  }

  function sumCoins(list) {
    var total = 0;
    for (var i = 0; i < list.length; i++) total += list[i];
    return total;
  }

  function triggerSmartHint(puzzle) {
    if (roundSolved) return;
    totalHints += 1;
    playSfx('switch', state.sound);

    var descDenoms = puzzle.allowedDenoms.slice().sort(function (a, b) {
      return b - a;
    });
    var curSum = sumCoins(purseCoins);
    var remainSlots = puzzle.exactCoins - purseCoins.length;
    var remainSum = puzzle.targetAmount - curSum;

    var extension = null;
    if (remainSlots > 0 && remainSum > 0) {
      extension = findExactCoinCombination(remainSum, remainSlots, descDenoms);
    }

    if (extension && extension.length > 0) {
      var nextCoin = extension[0];
      purseCoins.push(nextCoin);
      notifyStageBaoBo(
        'gentle',
        lang,
        0,
        zh
          ? '💡 阿喵幫你放入一個 $' + nextCoin + ' 銀仔！睇下仲差幾多個湊夠 $' + puzzle.targetAmount + ' 喵～'
          : '💡 Mochi dropped in a $' + nextCoin + ' coin! See what else makes $' + puzzle.targetAmount + '~'
      );
    } else {
      // Prefix from verified sampleSolution cleanly
      var sol = puzzle.sampleSolution.slice();
      var matchedPrefix = [];
      var poolCopy = sol.slice();
      for (var i = 0; i < purseCoins.length; i++) {
        var cVal = purseCoins[i];
        var foundIdx = poolCopy.indexOf(cVal);
        if (foundIdx !== -1 && matchedPrefix.length < sol.length - 1) {
          matchedPrefix.push(cVal);
          poolCopy.splice(foundIdx, 1);
        }
      }
      if (poolCopy.length > 0) {
        matchedPrefix.push(poolCopy[0]);
      }
      purseCoins = matchedPrefix;
      var addedCoin = purseCoins[purseCoins.length - 1];
      notifyStageBaoBo(
        'gentle',
        lang,
        0,
        zh
          ? '💡 阿喵幫你執好荷包，放入 $' + addedCoin + ' 帶路！而家有 ' + purseCoins.length + ' 個銀仔喵～'
          : '💡 Mochi tidied the purse and placed $' + addedCoin + ' on track (' + purseCoins.length + '/' + puzzle.exactCoins + ' coins)~'
      );
    }

    checkSolvedOrRefresh(puzzle);
  }

  function checkSolvedOrRefresh(puzzle) {
    var curSum = sumCoins(purseCoins);
    if (purseCoins.length === puzzle.exactCoins && curSum === puzzle.targetAmount) {
      roundSolved = true;
      playSfx('correct', state.sound);
      notifyStageBaoBo(
        'correct',
        lang,
        0,
        zh
          ? '🎉 啱啱好 ' + puzzle.exactCoins + ' 個銀仔湊夠 $' + puzzle.targetAmount + '！心算超精明喵！'
          : '🎉 Spot on! Exactly ' + puzzle.exactCoins + ' coins totaling $' + puzzle.targetAmount + '!'
      );
      renderRound(false);
      return;
    }

    if (purseCoins.length === puzzle.exactCoins && curSum !== puzzle.targetAmount) {
      wrongFullTries += 1;
      playSfx('gentle', state.sound);
      var diff = curSum - puzzle.targetAmount;
      notifyStageBaoBo(
        'gentle',
        lang,
        0,
        zh
          ? diff > 0
            ? '😊 夠 ' + puzzle.exactCoins + ' 個銀仔喇，不過總額 $' + curSum + ' 多咗 $' + diff + '，輕撳荷包入面嘅銀仔換細啲啦！'
            : '😊 夠 ' + puzzle.exactCoins + ' 個銀仔喇，不過總額 $' + curSum + ' 仲少 $' + Math.abs(diff) + '，輕撳荷包銀仔換大啲試下！'
          : diff > 0
            ? '😊 You have ' + puzzle.exactCoins + ' coins, but $' + curSum + ' is $' + diff + ' over! Tap a coin in the purse to swap.'
            : '😊 You have ' + puzzle.exactCoins + ' coins, but $' + curSum + ' is $' + Math.abs(diff) + ' short! Tap a coin in the purse to swap.'
      );
    }

    renderRound(false);
  }

  function renderRound(withIntroVoice) {
    container.innerHTML = '';
    var puzzle = puzzles[stepIdx];
    var scenario = PURSE_SCENARIOS[(stepIdx + puzzle.targetAmount) % PURSE_SCENARIOS.length];
    var curSum = sumCoins(purseCoins);

    var extraTools =
      '<button type="button" class="chip-btn" id="cpTopHintBtn">' +
      t(lang, 'hintBtn') +
      '</button>';

    renderStageHeader({
      container: container,
      gameMeta: gameMeta,
      lang: lang,
      level: level,
      onChangeLevel: handleLevelChange,
      onBack: handleBack,
      stepIndex: stepIdx,
      totalSteps: totalSteps,
      extraRightHtml: extraTools
    });

    var topHintBtn = container.querySelector('#cpTopHintBtn');
    if (topHintBtn) {
      topHintBtn.addEventListener('click', function () {
        triggerSmartHint(puzzle);
      });
    }

    if (withIntroVoice) {
      var denomListStr = puzzle.allowedDenoms
        .map(function (d) {
          return '$' + d;
        })
        .join('、');
      notifyStageBaoBo(
        'intro',
        lang,
        0,
        zh
          ? '🪙 第 ' + (stepIdx + 1) + ' 局：請用「啱啱好 ' + puzzle.exactCoins + ' 個銀仔」（可用 ' + denomListStr + '）湊夠 $' + puzzle.targetAmount + ' 喵！'
          : '🪙 Round ' + (stepIdx + 1) + ': Use EXACTLY ' + puzzle.exactCoins + ' coins (' + puzzle.allowedDenoms.map(function (d) { return '$' + d; }).join(', ') + ') to make $' + puzzle.targetAmount + '!'
      );
    }

    // Build Purse Slots HTML
    var slotsHtml = '';
    for (var s = 0; s < puzzle.exactCoins; s++) {
      if (s < purseCoins.length) {
        var val = purseCoins[s];
        slotsHtml +=
          '<button type="button" class="cp-purse-coin-btn" data-slot="' + s + '" ' +
          (roundSolved ? 'disabled ' : '') +
          'style="background:transparent;border:none;cursor:' + (roundSolved ? 'default' : 'pointer') + ';padding:4px;display:flex;flex-direction:column;align-items:center;transition:transform 0.15s;" ' +
          'aria-label="' + (zh ? '拎走 $' + val + ' 銀仔' : 'Remove $' + val + ' coin') + '">' +
            renderCoinSvg(val, 58) +
            (!roundSolved
              ? '<span style="font-size:0.74rem;color:#9A3412;font-weight:800;margin-top:2px;">' + (zh ? '✕ 拎走' : '✕ Remove') + '</span>'
              : '') +
          '</button>';
      } else {
        slotsHtml +=
          '<div style="width:62px;height:62px;border-radius:50%;border:2.5px dashed #D97706;background:rgba(254,243,199,0.55);display:flex;align-items:center;justify-content:center;color:#B45309;font-weight:800;font-size:0.85rem;">' +
            (zh ? '第' + (s + 1) + '枚' : '#' + (s + 1)) +
          '</div>';
      }
    }

    // Build Available Coin Tray HTML
    var trayHtml = '';
    for (var d = 0; d < puzzle.allowedDenoms.length; d++) {
      var denom = puzzle.allowedDenoms[d];
      trayHtml +=
        '<button type="button" class="cp-add-coin-btn" data-denom="' + denom + '" ' +
        (roundSolved ? 'disabled ' : '') +
        'style="background:#FFFBEB;border:2px solid #F59E0B;border-radius:16px;padding:0.55rem 0.75rem;display:flex;flex-direction:column;align-items:center;gap:0.25rem;cursor:' +
        (roundSolved ? 'default' : 'pointer') +
        ';box-shadow:0 3px 0 #D97706;min-width:78px;">' +
          renderCoinSvg(denom, 54) +
          '<span style="font-weight:900;font-size:0.9rem;color:#78350F;">＋ $' + denom + '</span>' +
        '</button>';
    }

    var countStatusColor =
      purseCoins.length === puzzle.exactCoins
        ? curSum === puzzle.targetAmount
          ? '#15803D'
          : '#B45309'
        : '#1E293B';

    var sumStatusColor =
      curSum === puzzle.targetAmount && purseCoins.length === puzzle.exactCoins
        ? '#15803D'
        : curSum > puzzle.targetAmount
          ? '#DC2626'
          : '#1E293B';

    var card = document.createElement('div');
    card.className = 'card';
    card.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.65rem;">' +
        '<span class="news-tag">' +
          (zh
            ? '🪙 第 ' + (stepIdx + 1) + ' / ' + totalSteps + ' 局 · ' + escHtml(scenario.zh)
            : '🪙 Round ' + (stepIdx + 1) + ' / ' + totalSteps + ' · ' + escHtml(scenario.en)) +
        '</span>' +
        '<div style="display:flex;gap:0.45rem;">' +
          '<button type="button" class="chip-btn" id="cpClearBtn" ' + (roundSolved || purseCoins.length === 0 ? 'disabled' : '') + '>' +
            (zh ? '↺ 清空重湊' : '↺ Clear') +
          '</button>' +
          '<button type="button" class="chip-btn" id="cpCardHintBtn" ' + (roundSolved ? 'disabled' : '') + '>' +
            t(lang, 'hintBtn') +
          '</button>' +
        '</div>' +
      '</div>' +

      '<div style="background:linear-gradient(135deg,#FFFBEB,#FEF3C7);border:2px solid #F59E0B;border-radius:16px;padding:0.9rem 1rem;margin-bottom:0.9rem;text-align:center;">' +
        '<div style="font-size:0.95rem;font-weight:800;color:#92400E;">' +
          (zh ? '🎯 目標條件（銀仔數同總額都要啱！）' : '🎯 Goal (Match BOTH coin count & total!)') +
        '</div>' +
        '<div style="display:flex;justify-content:center;gap:1.2rem;flex-wrap:wrap;margin-top:0.45rem;font-size:1.25rem;font-weight:900;color:#78350F;">' +
          '<span>🪙 ' + (zh ? '用足 ' + puzzle.exactCoins + ' 個銀仔' : 'Exactly ' + puzzle.exactCoins + ' Coins') + '</span>' +
          '<span>·</span>' +
          '<span>💰 ' + (zh ? '湊夠 $' + puzzle.targetAmount : 'Total $' + puzzle.targetAmount) + '</span>' +
        '</div>' +
      '</div>' +

      // Silk Purse Box
      '<div style="background:linear-gradient(180deg,#FFF5F5,#FFE4E6);border:2.5px solid #E11D48;border-radius:20px;padding:0.95rem;margin-bottom:0.9rem;position:relative;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.7rem;">' +
          '<span style="font-weight:900;color:#9F1239;font-size:1rem;">👛 ' +
            (zh ? '阿喵錦繡荷包（輕撳銀仔可拎走）' : "Mochi's Silk Purse (Tap coin to remove)") +
          '</span>' +
          '<div style="display:flex;gap:0.65rem;flex-wrap:wrap;">' +
            '<span style="background:#FFFFFF;border:1.5px solid #FECDD3;border-radius:999px;padding:0.22rem 0.7rem;font-weight:900;font-size:0.92rem;color:' + countStatusColor + ';">' +
              (zh
                ? '銀仔數量：' + purseCoins.length + ' / ' + puzzle.exactCoins
                : 'Coins: ' + purseCoins.length + ' / ' + puzzle.exactCoins) +
            '</span>' +
            '<span style="background:#FFFFFF;border:1.5px solid #FECDD3;border-radius:999px;padding:0.22rem 0.7rem;font-weight:900;font-size:0.92rem;color:' + sumStatusColor + ';">' +
              (zh
                ? '目前總額：$' + curSum + ' / $' + puzzle.targetAmount
                : 'Total: $' + curSum + ' / $' + puzzle.targetAmount) +
            '</span>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex;justify-content:center;align-items:center;gap:0.65rem;flex-wrap:wrap;min-height:78px;">' +
          slotsHtml +
        '</div>' +
      '</div>' +

      // Available Coins Tray
      '<div style="margin-bottom:0.6rem;">' +
        '<div style="font-weight:800;font-size:0.94rem;color:#475569;margin-bottom:0.5rem;text-align:center;">' +
          (zh ? '👇 輕撳下面銀仔放入荷包（可重複揀同款銀仔）：' : '👇 Tap coins below to drop into the purse (repeats allowed!):') +
        '</div>' +
        '<div style="display:flex;justify-content:center;gap:0.65rem;flex-wrap:wrap;">' +
          trayHtml +
        '</div>' +
      '</div>' +

      '<div id="cpFeedbackArea"></div>';

    var clearBtn = card.querySelector('#cpClearBtn');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        if (roundSolved) return;
        purseCoins = [];
        playSfx('tap', state.sound);
        notifyStageBaoBo(
          'gentle',
          lang,
          0,
          zh ? '👛 荷包清空咗喇，重新揀 ' + puzzle.exactCoins + ' 個銀仔湊 $' + puzzle.targetAmount + ' 啦！' : '👛 Purse cleared! Pick ' + puzzle.exactCoins + ' coins to reach $' + puzzle.targetAmount + '!'
        );
        renderRound(false);
      });
    }

    var cardHintBtn = card.querySelector('#cpCardHintBtn');
    if (cardHintBtn) {
      cardHintBtn.addEventListener('click', function () {
        triggerSmartHint(puzzle);
      });
    }

    var purseBtns = card.querySelectorAll('.cp-purse-coin-btn');
    for (var p = 0; p < purseBtns.length; p++) {
      (function (btnEl) {
        btnEl.addEventListener('click', function () {
          if (roundSolved) return;
          var idx = Number(btnEl.getAttribute('data-slot'));
          if (idx >= 0 && idx < purseCoins.length) {
            purseCoins.splice(idx, 1);
            playSfx('tap', state.sound);
            renderRound(false);
          }
        });
      })(purseBtns[p]);
    }

    var addBtns = card.querySelectorAll('.cp-add-coin-btn');
    for (var a = 0; a < addBtns.length; a++) {
      (function (btnEl) {
        btnEl.addEventListener('click', function () {
          if (roundSolved) return;
          var denomVal = Number(btnEl.getAttribute('data-denom'));
          if (purseCoins.length >= puzzle.exactCoins) {
            playSfx('gentle', state.sound);
            notifyStageBaoBo(
              'gentle',
              lang,
              0,
              zh
                ? '👛 荷包已經放滿 ' + puzzle.exactCoins + ' 個銀仔喇！先輕撳荷包入面嘅銀仔拎走一枚再換啦～'
                : '👛 Purse already holds ' + puzzle.exactCoins + ' coins! Tap any coin inside the purse to swap it out~'
            );
            return;
          }
          purseCoins.push(denomVal);
          playSfx('flip', state.sound);
          checkSolvedOrRefresh(puzzle);
        });
      })(addBtns[a]);
    }

    var fbArea = card.querySelector('#cpFeedbackArea');
    if (roundSolved && fbArea) {
      var isLast = stepIdx + 1 >= totalSteps;
      var eqText = purseCoins
        .map(function (c) {
          return '$' + c;
        })
        .join(' + ') + ' = $' + puzzle.targetAmount;

      fbArea.innerHTML =
        '<div style="margin-top:0.85rem;background:#ECFDF5;border:2px solid #10B981;border-radius:16px;padding:0.9rem;text-align:center;">' +
          '<div style="font-weight:900;color:#065F46;font-size:1.08rem;margin-bottom:0.35rem;">' +
            escHtml(randomPraise(lang)) + ' (' + escHtml(eqText) + ')' +
          '</div>' +
          '<button type="button" class="btn btn-primary" id="cpNextBtn" style="margin-top:0.4rem;">' +
            (isLast ? t(lang, 'finishDish') : t(lang, 'nextQuestion')) +
          '</button>' +
        '</div>';

      var nextBtn = fbArea.querySelector('#cpNextBtn');
      if (nextBtn) {
        nextBtn.addEventListener('click', function () {
          stopSpeaking();
          if (isLast) {
            var stars =
              wrongFullTries <= 1 && totalHints <= 1
                ? 3
                : wrongFullTries <= 4 && totalHints <= 3
                  ? 2
                  : 1;
            onComplete({ score: 95 + level * 15 + stars * 10, stars: stars });
          } else {
            playSfx('switch', state.sound);
            stepIdx += 1;
            purseCoins = [];
            roundSolved = false;
            renderRound(true);
          }
        });
      }
    }

    container.appendChild(card);
  }

  renderRound(true);
}

/* =========================================================================
   2. 🗣️ 廣東歇後語與妙語 · Cantonese Pun & Proverb Wit (mountProverbsGame)
   96 Authentic Cantonese Xiehouyu + 96 Vivid Everyday English Idioms & Proverbs
   ========================================================================= */

var PROVERBS_ZH_BANK = [
  { id: 'zh_pv_001', lead: '年晚煎堆', ans: '人有我有', decoys: ['越炸越脆', '滿屋油香', '團團圓圓'], note: '過年家家戶戶都會炸煎堆應節，比喻大家都有嘅嘢自己都唔少得！' },
  { id: 'zh_pv_002', lead: '茶瓜送飯', ans: '好人有限', decoys: ['清淡開胃', '簡單好味', '白粥絕配'], note: '茶瓜只係醃瓜小菜，諧音「好極有限」，幽默形容某人好極都有限度！' },
  { id: 'zh_pv_003', lead: '外甥打燈籠', ans: '照舊（舅）', decoys: ['越行越光', '夜路唔驚', '一家團聚'], note: '外甥提燈籠照住舅父，「照舅」諧音「照舊」，指一切依舊唔變！' },
  { id: 'zh_pv_004', lead: '單眼仔睇老婆', ans: '一眼睇晒', decoys: ['越睇越靚', '情深款款', '目不轉睛'], note: '用一隻眼就望晒全貌，形容事情清清楚楚、一目了然！' },
  { id: 'zh_pv_005', lead: '賣魚佬洗身', ans: '冇晒腥（聲）氣', decoys: ['乾乾淨淨', '一身清爽', '水花四濺'], note: '洗走魚腥味，「冇晒腥氣」諧音「冇晒聲氣」，形容毫無音訊或下文！' },
  { id: 'zh_pv_006', lead: '飛機上面彈琵琶', ans: '高調', decoys: ['仙樂飄飄', '響徹雲霄', '一飛沖天'], note: '喺萬尺高空彈奏曲調，雙關形容人處事或者講嘢非常高調！' },
  { id: 'zh_pv_007', lead: '孔夫子搬家', ans: '盡是輸（書）', decoys: ['滿載而歸', '斯文有禮', '大陣仗'], note: '孔子屋企最多書籍，「盡是書」諧音「盡是輸」，風趣自嘲連場敗北！' },
  { id: 'zh_pv_008', lead: '泥菩薩過江', ans: '自身難保', decoys: ['神通廣大', '順水推舟', '普渡眾生'], note: '泥造嘅菩薩落水會溶化，比喻自己都顧唔掂，幫唔到人！' },
  { id: 'zh_pv_009', lead: '薑太公釣魚', ans: '願者上鉤', decoys: ['滿載鮮魚', '穩坐釣船', '耐心等待'], note: '相傳姜子牙用直鉤釣魚，比喻心甘情願嘅人自然會參與！' },
  { id: 'zh_pv_010', lead: '秀才手巾', ans: '包輸（書）', decoys: ['乾乾淨淨', '書香世代', '文質彬彬'], note: '古時讀書人用布巾包書本，「包書」諧音「包輸」，相當抵死！' },
  { id: 'zh_pv_011', lead: '水仙唔開花', ans: '裝蒜', decoys: ['未到春天', '欠缺陽光', '葉綠根深'], note: '水仙未開花嗰陣個樣好似大蒜，比喻明明知情卻扮晒唔知！' },
  { id: 'zh_pv_012', lead: '半夜食黃瓜', ans: '唔知頭定尾', decoys: ['清脆爽口', '摸黑開餐', '消暑解渴'], note: '黑媽媽咬青瓜分唔清頭尾，形容摸唔清事情來龍去脈！' },
  { id: 'zh_pv_013', lead: '十月芥菜', ans: '起晒心', decoys: ['翠綠鮮嫩', '煲湯最甜', '豐收在望'], note: '農曆十月芥菜開始長出菜心，雙關形容人動晒心念或者春心動！' },
  { id: 'zh_pv_014', lead: '壽星公吊頸', ans: '嫌命長', decoys: ['老當益壯', '長命百歲', '鶴髮童顏'], note: '壽星公本身就象徵長壽，幽默形容人冒險做傻事！' },
  { id: 'zh_pv_015', lead: '和尚擔遮', ans: '無法（髮）無天', decoys: ['風雨不改', '清靜修行', '遮風擋雨'], note: '出家人無頭髮（諧音「法」），擔住遮又遮住個天，巧借諧音成四字詞！' },
  { id: 'zh_pv_016', lead: '阿崩叫狗', ans: '越叫越走', decoys: ['汪汪大叫', '乖乖聽話', '搖尾討好'], note: '發音漏風令小狗誤會係趕佢走，比喻越挽留對方越避開！' },
  { id: 'zh_pv_017', lead: '濕水棉花', ans: '冇得彈', decoys: ['重甸甸', '軟綿綿', '晒乾先用'], note: '棉花濕咗水就彈唔鬆，廣東話「冇得彈」雙關讚賞完美無缺、無可挑剔！' },
  { id: 'zh_pv_018', lead: '床下底破柴', ans: '撞晒大板', decoys: ['力大無窮', '木碎紛飛', '小心翼翼'], note: '喺床底揮斧頭一定撞到床板，「撞板」在粵語指碰釘子、出錯！' },
  { id: 'zh_pv_019', lead: '冬前臘鴨', ans: '隻隻有份', decoys: ['油潤甘香', '北風吹乾', '煲仔飯王'], note: '入冬前曬臘鴨隻隻都分到臘味檔位，形容人人有份永不落空！' },
  { id: 'zh_pv_020', lead: '火燒旗杆', ans: '長嘆（炭）', decoys: ['火光熊熊', '濃煙滾滾', '高聳入雲'], note: '長長嘅木旗杆燒完變成長炭，諧音「長嘆」，形容深深嘆息！' },
  { id: 'zh_pv_021', lead: '海底石斑', ans: '好瘀（魚）', decoys: ['清蒸最鮮', '游水生猛', '深海珍寶'], note: '石斑係上等靚「好魚」，粵語諧音「好瘀」，形容場面好尷尬！' },
  { id: 'zh_pv_022', lead: '潮州音樂', ans: '自己顧自己', decoys: ['鑼鼓喧天', '熱鬧非凡', '絲竹悠揚'], note: '潮州弦樂聲調聽落似「自己顧自己」，幽默提醒各自照顧好自己！' },
  { id: 'zh_pv_023', lead: '番薯跌落風爐', ans: '該煨', decoys: ['香氣撲鼻', '外脆內軟', '熱辣辣'], note: '番薯掉進炭爐自然要煨熟，「該煨」在廣東話指「糟糕、大件事喇」！' },
  { id: 'zh_pv_024', lead: '無掩雞籠', ans: '自出自入', decoys: ['雞飛狗走', '熱鬧墟冚', '生生猛猛'], note: '雞籠冇蓋門，雞隻鍾意出就出、入就入，形容地方門戶任人自由出入！' },
  { id: 'zh_pv_025', lead: '單料銅煲', ans: '一滾就熟', decoys: ['光亮如鏡', '煲水超快', '輕巧耐用'], note: '薄身銅煲好快煲滾煲熟，比喻性格爽朗、同人一見面就好快熟絡！' },
  { id: 'zh_pv_026', lead: '雞食放光蟲', ans: '心知肚明', decoys: ['眼仔碌碌', '飽餐一頓', '閃閃發光'], note: '食咗螢火蟲落肚連個肚都發光，比喻心裏面清清楚楚！' },
  { id: 'zh_pv_027', lead: '盲公食湯丸', ans: '心中有數', decoys: ['甜在心頭', '軟糯香滑', '團團圓圓'], note: '雖然睇唔見，但食咗幾多粒湯丸心入面數得一清二楚！' },
  { id: 'zh_pv_028', lead: '紙紮下巴', ans: '口輕輕', decoys: ['巧奪天工', '五顏六色', '栩栩如生'], note: '紙造嘅下巴非常輕，比喻人隨口應承但未必算數！' },
  { id: 'zh_pv_029', lead: '船頭尺', ans: '度水', decoys: ['乘風破浪', '量度深淺', '一帆風順'], note: '船頭水尺用嚟量度水位深淺，粵語「度水」雙關指借錢周轉！' },
  { id: 'zh_pv_030', lead: '貓兒洗面', ans: '係咁意', decoys: ['乾淨企理', '精靈可愛', '伸個懶腰'], note: '貓咪用肉球抹兩下面就算洗咗，形容做事敷衍了事、象徵式做下！' },
  { id: 'zh_pv_031', lead: '老鼠拉龜', ans: '無從入手', decoys: ['慢條斯理', '齊心合力', '團團亂轉'], note: '烏龜縮晒入硬殼裏面，老鼠完全搵唔到地方落口，比喻唔知點樣落手處理！' },
  { id: 'zh_pv_032', lead: '牛皮燈籠', ans: '點極唔明', decoys: ['結實耐用', '古色古香', '防風擋雨'], note: '厚牛皮唔透光，點蠟燭都唔會光亮，比喻點樣解釋都仲未明白！' },
  { id: 'zh_pv_033', lead: '隔夜油炸鬼', ans: '冇晒火氣', decoys: ['軟綿綿', '配白粥食', '金黃香脆'], note: '放過夜嘅油條已經退晒熱氣，比喻人已經消晒怒火、脾氣溫和晒！' },
  { id: 'zh_pv_034', lead: '風吹雞蛋殼', ans: '財散人安樂', decoys: ['輕飄飄', '一吹即破', '乾乾淨淨'], note: '蛋殼入面空空如也，比喻雖然破咗少少財，但換嚟平安自在！' },
  { id: 'zh_pv_035', lead: '密底算盤', ans: '冇漏罅', decoys: ['噼啪作響', '精打細算', '粒粒皆金'], note: '算盤底密實一絲空隙都冇，形容人計數超精明、滴水不漏！' },
  { id: 'zh_pv_036', lead: '開水煲魚', ans: '熟口熟面', decoys: ['鮮甜奶白', '熱氣騰騰', '營養豐富'], note: '滾水煮魚好快成條魚頭魚面都熟晒，雙關形容大家經常碰面好熟絡！' },
  { id: 'zh_pv_037', lead: '矮仔上樓梯', ans: '步步高陞', decoys: ['一步一驚', '慢慢行上', '氣喘如牛'], note: '一級一級往上登高，係好意頭嘅粵語祝賀妙語！' },
  { id: 'zh_pv_038', lead: '雷公劈豆腐', ans: '專揀軟嘅欺', decoys: ['一劈兩開', '白白滑滑', '聲勢浩大'], note: '豆腐最軟熟，比喻專挑軟弱溫順嘅人嚟蝦，唔敢碰硬釘子！' },
  { id: 'zh_pv_039', lead: '賣鯇魚尾', ans: '搭嘴', decoys: ['平靚正', '紅燒最香', '新鮮生猛'], note: '舊時街市買魚尾常搭埋魚嘴賣，粵語「搭嘴」雙關指插嘴多話！' },
  { id: 'zh_pv_040', lead: '生蟲拐杖', ans: '靠唔住', decoys: ['古木雕花', '步履輕盈', '老有所依'], note: '木頭俾蟲蛀空咗一撐就斷，比喻人或事物唔可靠！' },
  { id: 'zh_pv_041', lead: '瓦風領', ans: '包頂頸', decoys: ['遮風保暖', '堅固硬淨', '冬日必備'], note: '硬瓦做嘅衣領頂住條頸，粵語「頂頸」指專門駁嘴抬槓！' },
  { id: 'zh_pv_042', lead: '裁縫尺', ans: '度人唔度己', decoys: ['尺寸精準', '長短適中', '量體裁衣'], note: '裁縫拿軟尺成日量人哋身材，比喻只識挑剔別人卻唔反省自己！' },
  { id: 'zh_pv_043', lead: '灶君上天', ans: '有嗰句講嗰句', decoys: ['步步登雲', '香火鼎盛', '迎春接福'], note: '民間傳說灶君年晚返天庭如實稟報，形容講嘢老實直率！' },
  { id: 'zh_pv_044', lead: '滾水淥豬腸', ans: '兩頭縮', decoys: ['爽脆彈牙', '熱氣騰騰', '白白淨淨'], note: '豬腸遇到滾水兩端都會收縮，比喻人左右退縮、唔敢承擔！' },
  { id: 'zh_pv_045', lead: '倒掛臘鴨', ans: '油嘴滑舌', decoys: ['臘香四溢', '風乾入味', '金黃油亮'], note: '臘鴨倒吊曬太陽時油脂聚喺鴨嘴，比喻人講嘢花言巧語！' },
  { id: 'zh_pv_046', lead: '白鱔上沙灘', ans: '唔死一身潺', decoys: ['游返大海', '滑不溜手', '曬太陽'], note: '白鱔離開水喺沙灘掙扎滿身黏液（潺），比喻就算過到關都損失慘重！' },
  { id: 'zh_pv_047', lead: '閻羅王嫁女', ans: '搵鬼要', decoys: ['風光大葬', '鑼鼓喧天', '十里紅妝'], note: '地府嫁女自然係搵鬼娶，粵語「搵鬼要」幽默指根本冇人肯要！' },
  { id: 'zh_pv_048', lead: '皇帝女', ans: '唔憂嫁', decoys: ['金枝玉葉', '錦衣玉食', '萬千寵愛'], note: '公主身份尊貴自然多人提親，比喻優質好嘢完全唔愁冇出路！' },
  { id: 'zh_pv_049', lead: '大石壓死蟹', ans: '冇得反抗', decoys: ['鮮味十足', '橫行霸道', '硬碰硬'], note: '巨石壓落去螃蟹動彈不得，比喻以勢壓人、完全冇轉彎餘地！' },
  { id: 'zh_pv_050', lead: '六月飛霜', ans: '有冤情', decoys: ['涼風陣陣', '消暑奇景', '天氣反常'], note: '典出《竇娥冤》盛夏降雪，形容受咗莫大委屈！' },
  { id: 'zh_pv_051', lead: '秀才遇著兵', ans: '有理說不清', decoys: ['文武雙全', '禮尚往來', '對答如流'], note: '講道理嘅讀書人撞正只講拳頭嘅兵哥，點解釋都講唔通！' },
  { id: 'zh_pv_052', lead: '豬八戒照鏡', ans: '裏外不是人', decoys: ['越照越靚', '哈哈大笑', '自我陶醉'], note: '鏡入面同鏡出面都唔似人樣，比喻兩邊想討好卻兩邊都唔討好！' },
  { id: 'zh_pv_053', lead: '啞巴食黃連', ans: '有苦自己知', decoys: ['清熱解毒', '苦盡甘來', '眉頭緊皺'], note: '黃連極苦但講唔出聲，比喻心入面嘅苦處只有自己明白！' },
  { id: 'zh_pv_054', lead: '周瑜打黃蓋', ans: '一個願打一個願捱', decoys: ['赤壁火攻', '兵不厭詐', '手下留情'], note: '《三國演義》苦肉計典故，形容雙方你情我願！' },
  { id: 'zh_pv_055', lead: '劉備借荊州', ans: '一借無回頭', decoys: ['有借有還', '三分天下', '禮賢下士'], note: '借咗荊州之後一直冇歸還，幽默形容人借嘢唔記得還！' },
  { id: 'zh_pv_056', lead: '張飛穿針', ans: '大眼瞪小眼', decoys: ['心靈手巧', '粗中有細', '一針見血'], note: '張飛牛眼大大望住細細個針孔，形容面面相覷、唔知點算好！' },
  { id: 'zh_pv_057', lead: '關公面前耍大刀', ans: '自不量力', decoys: ['威風凜凜', '刀法如神', '英雄惜英雄'], note: '關羽使青龍偃月刀天下聞名，喺行家面前班門弄斧自然失禮！' },
  { id: 'zh_pv_058', lead: '肉包子打狗', ans: '有去無回', decoys: ['香氣四溢', '皆大歡喜', '搖尾道謝'], note: '小狗食咗肉包就跑走，比喻借出或投入嘅嘢收唔返！' },
  { id: 'zh_pv_059', lead: '竹籃打水', ans: '一場空', decoys: ['清澈見底', '輕巧方便', '水花四濺'], note: '竹籃滿佈孔洞裝唔住水，比喻白費心機、徒勞無功！' },
  { id: 'zh_pv_060', lead: '芝麻開花', ans: '節節高', decoys: ['香氣撲鼻', '白花朵朵', '粒粒飽滿'], note: '芝麻莖由下而上一節一節開花，祝賀生活或事業步步高升！' },
  { id: 'zh_pv_061', lead: '鐵公雞', ans: '一毛不拔', decoys: ['晨早報曉', '金雞獨立', '堅不可摧'], note: '鐵鑄嘅公雞連一條毛都拔唔出，風趣形容人非常孤寒吝嗇！' },
  { id: 'zh_pv_062', lead: '八仙過海', ans: '各顯神通', decoys: ['乘風破浪', '仙氣飄飄', '同舟共濟'], note: '八位神仙各自施展法寶渡海，形容大家各自發揮本領！' },
  { id: 'zh_pv_063', lead: '丈二金剛', ans: '摸不著頭腦', decoys: ['高大威猛', '金光閃閃', '頂天立地'], note: '神像太高摸唔到個頭，比喻完全搞唔清楚狀況！' },
  { id: 'zh_pv_064', lead: '千里送鵝毛', ans: '物輕情義重', decoys: ['路途遙遠', '潔白如雪', '風塵僕僕'], note: '禮物雖然輕微，但遠道送來嘅心意非常深厚珍貴！' },
  { id: 'zh_pv_065', lead: '小蔥拌豆腐', ans: '一清二白', decoys: ['清淡爽口', '綠白相間', '家常小菜'], note: '青蔥配白豆腐色彩分明，比喻為人處事清白廉潔、帳目分明！' },
  { id: 'zh_pv_066', lead: '十五個吊桶打水', ans: '七上八下', decoys: ['井水滿滿', '忙個不停', '齊心協力'], note: '七個向上拉、八個向下放，生動形容心情忐忑不安！' },
  { id: 'zh_pv_067', lead: '三個臭皮匠', ans: '勝過諸葛亮', decoys: ['補鞋一流', '日夜趕工', '同心創業'], note: '「皮匠」原為「裨將」諧音，比喻集思廣益勝過單靠一個聰明人！' },
  { id: 'zh_pv_068', lead: '木匠戴枷', ans: '自作自受', decoys: ['手藝精湛', '木頭太重', '規規矩矩'], note: '木枷本身係木匠親手造出嚟，比喻自己造成嘅後果自己承受！' },
  { id: 'zh_pv_069', lead: '打破砂鍋', ans: '問到底', decoys: ['碎片滿地', '再買一個', '煲湯漏水'], note: '「問」諧音砂鍋裂紋「璺」直裂到底，形容追根究底問清楚！' },
  { id: 'zh_pv_070', lead: '王婆賣瓜', ans: '自賣自誇', decoys: ['甜過蜜糖', '價錢公道', '街坊捧場'], note: '賣瓜人猛讚自己啲瓜最甜，幽默形容人自己讚自己！' },
  { id: 'zh_pv_071', lead: '快刀斬亂麻', ans: '一了百了', decoys: ['刀鋒銳利', '越理越亂', '手起刀落'], note: '用利刀乾脆解決糾纏不清嘅難題，爽快利落！' },
  { id: 'zh_pv_072', lead: '水中撈月', ans: '白費心機', decoys: ['波光粼粼', '詩情畫意', '月色迷人'], note: '水裏面只係月亮倒影，點撈都撈唔起，比喻徒勞無功！' },
  { id: 'zh_pv_073', lead: '鐵樹開花', ans: '千載難逢', decoys: ['四季常青', '枝葉茂盛', '春暖花開'], note: '鐵樹極少開花，比喻非常罕見、極難遇到嘅好機會！' },
  { id: 'zh_pv_074', lead: '高射炮打蚊', ans: '大材小用', decoys: ['百發百中', '震耳欲聾', '一乾二淨'], note: '用重型大炮對付一隻細蚊，比喻小事卻動用過大嘅人力物力！' },
  { id: 'zh_pv_075', lead: '神仙放屁', ans: '不同凡響', decoys: ['騰雲駕霧', '仙風道骨', '飄渺無蹤'], note: '詼諧民間歇後語，借「非凡人之響」讚嘆表現超乎尋常！' },
  { id: 'zh_pv_076', lead: '剃頭擔子', ans: '一頭熱', decoys: ['走街串巷', '手藝了得', '乾淨利落'], note: '舊時剃頭挑子一頭放熱水爐、一頭放凳，比喻只有單方面熱情！' },
  { id: 'zh_pv_077', lead: '冰糖煮黃連', ans: '同甘共苦', decoys: ['甜中帶甘', '潤喉良方', '冷熱交融'], note: '冰糖極甜、黃連極苦一齊煲，比喻好日子同艱難日子都一齊分擔！' },
  { id: 'zh_pv_078', lead: '茶壺裏煮餃子', ans: '心中有數講唔出', decoys: ['熱氣騰騰', '皮薄餡靚', '茶香四溢'], note: '餃子熟晒喺肚入面但壺嘴太細倒唔出，形容心裏明白卻唔識表達！' },
  { id: 'zh_pv_079', lead: '熱鍋上嘅螞蟻', ans: '團團轉', decoys: ['排隊搵食', '力大無窮', '搬家避暑'], note: '鍋底燒熱令螞蟻四處急跑，形容人焦急萬分、坐立不安！' },
  { id: 'zh_pv_080', lead: '蚊子叮牛角', ans: '冇入肉', decoys: ['牛脾氣發', '嗡嗡作響', '不痛不癢'], note: '牛角堅硬無比蚊針刺唔入，粵語形容說話或花費完全唔傷皮肉！' },
  { id: 'zh_pv_081', lead: '廣東涼茶', ans: '苦口良藥', decoys: ['冰涼透心', '甜絲絲', '四季皆宜'], note: '廿四味雖然入口甘苦但清熱祛濕，比喻忠言逆耳卻對人有益！' },
  { id: 'zh_pv_082', lead: '新官上任', ans: '三把火', decoys: ['威風八面', '步步高陞', '開張大吉'], note: '剛上任充滿幹勁連推幾項新措施，形容初來甫到特別積極！' },
  { id: 'zh_pv_083', lead: '曹操食雞肋', ans: '食之無味棄之可惜', decoys: ['津津有味', '大快朵頤', '讚不絕口'], note: '雞肋肉少但有少少味，比喻事情好處唔多但又唔捨得放手！' },
  { id: 'zh_pv_084', lead: '諸葛亮借東風', ans: '神機妙算', decoys: ['呼風喚雨', '順風順水', '天朗氣清'], note: '孔明通曉天文氣象預知東南風起，讚揚人料事如神！' },
  { id: 'zh_pv_085', lead: '盲人摸象', ans: '以偏概全', decoys: ['小心翼翼', '觸覺敏銳', '恍然大悟'], note: '只摸到大象一隻腳或耳朵就當係全貌，提醒睇事情要全面！' },
  { id: 'zh_pv_086', lead: '順手牽羊', ans: '不費吹灰之力', decoys: ['牧羊歸家', '滿山遍野', '喜氣洋洋'], note: '順路就輕鬆帶走，形容趁便行事毫不費力！' },
  { id: 'zh_pv_087', lead: '井底之蛙', ans: '見識短淺', decoys: ['清涼自在', '呱呱大叫', '獨佔一方'], note: '青蛙坐喺井底只見到井口咁大個天，勸勉人要擴闊眼界！' },
  { id: 'zh_pv_088', lead: '畫蛇添足', ans: '多此一舉', decoys: ['栩栩如生', '妙筆生花', '錦上添花'], note: '蛇本來冇腳，畫多咗反而輸咗比賽，比喻做多餘嘅事反而弄巧反拙！' },
  { id: 'zh_pv_089', lead: '對牛彈琴', ans: '白費唇舌', decoys: ['琴音悠揚', '田園風光', '悠然自得'], note: '牛聽唔明高雅古琴曲，比喻對唔明道理嘅人講道理徒勞無功！' },
  { id: 'zh_pv_090', lead: '守株待兔', ans: '坐享其成', decoys: ['勤勞耕作', '眼明手快', '豐衣足食'], note: '成日坐喺樹頭等兔子自己撞埋嚟，提醒要靠努力而唔好單靠僥倖！' },
  { id: 'zh_pv_091', lead: '過街老鼠', ans: '人人喊打', decoys: ['東奔西跑', '身手敏捷', '夜行覓食'], note: '老鼠橫過大街惹人討厭，比喻做壞事嘅人到處不受歡迎！' },
  { id: 'zh_pv_092', lead: '食碗面反碗底', ans: '忘恩負義', decoys: ['食得乾脆', '大碗夾抵', '添多一碗'], note: '地道粵語俗諺：食完碗入面嘅嘢掉轉碗底，指受人恩惠卻反轉豬肚！' },
  { id: 'zh_pv_093', lead: '無耳茶壺', ans: '得把嘴', decoys: ['古董名瓷', '茶香撲鼻', '小心燙手'], note: '茶壺斷咗手柄只剩返個壺嘴，粵語幽默形容人只識講唔識做！' },
  { id: 'zh_pv_094', lead: '老婆擔遮', ans: '陰功（公）', decoys: ['夫唱婦隨', '細心體貼', '漫步雨中'], note: '太太撐傘遮蔭住老公，「蔭公」諧音「陰功」，係經典粵語雙關！' },
  { id: 'zh_pv_095', lead: '老公撥扇', ans: '淒涼（妻涼）', decoys: ['清風送爽', '恩愛非常', '夏日消暑'], note: '丈夫幫太太撥扇納涼，「妻涼」諧音「淒涼」，同「老婆擔遮」堪稱一對絕妙諧音！' },
  { id: 'zh_pv_096', lead: '麻布做龍袍', ans: '唔係嗰種料', decoys: ['金碧輝煌', '樸素大方', '威風凜凜'], note: '粗麻布做唔出錦繡皇袍，比喻資質或材料唔適合擔當某個重任！' }
];

var PROVERBS_EN_BANK = [
  { id: 'en_pv_001', lead: 'Once in a blue moon', ans: 'Very rarely', decoys: ['Every single night', 'Right at midnight', 'Under bright skies'], note: 'A "blue moon" is an extra full moon in a season — something that happens only once every couple of years!' },
  { id: 'en_pv_002', lead: 'A stitch in time...', ans: 'saves nine', decoys: ['mends the coat', 'takes fine thread', 'wins the prize'], note: 'Fixing a tiny tear early prevents it from unravelling into a nine-stitch repair later!' },
  { id: 'en_pv_003', lead: 'Spill the beans', ans: 'Reveal a secret', decoys: ['Ruin dinner', 'Waste good luck', 'Count your coins'], note: 'Likely inspired by ancient Greek voting jars where colored beans revealed the secret tally early!' },
  { id: 'en_pv_004', lead: 'Break the ice', ans: 'Ease social tension', decoys: ['Cancel a meeting', 'Cool down soup', 'Start an argument'], note: 'Icebreaker ships carved channels for trading vessels — just like a warm smile opens conversation!' },
  { id: 'en_pv_005', lead: 'Hit the nail on the head', ans: 'Be exactly right', decoys: ['Work in carpentry', 'Make a loud noise', 'Try way too hard'], note: 'Striking squarely on the nail head drives it cleanly home — spot-on accuracy!' },
  { id: 'en_pv_006', lead: 'Bite off more than you can chew', ans: 'Take on too much at once', decoys: ['Enjoy a hearty feast', 'Speak with mouth full', 'Save food for winter'], note: '19th-century frontier expression reminding us to pace our commitments sensibly!' },
  { id: 'en_pv_007', lead: 'A blessing in disguise', ans: 'Good luck hidden in a setback', decoys: ['A costume party', 'A polite compliment', 'An expected gift'], note: 'Sometimes a missed ferry or rainy day leads to a wonderful unexpected discovery!' },
  { id: 'en_pv_008', lead: 'Let the cat out of the bag', ans: 'Give away a surprise', decoys: ['Adopt a new kitten', 'Pack light luggage', 'Feed a stray pet'], note: 'In medieval markets, merchants sometimes hid a cat in a sack instead of a piglet — opening it exposed the trick!' },
  { id: 'en_pv_009', lead: 'Under the weather', ans: 'Feeling slightly unwell', decoys: ['Walking in sunshine', 'Watching forecasts', 'Dressed for snow'], note: 'Sailors went below deck ("under the weather rail") to rest when seasick in rough storms!' },
  { id: 'en_pv_010', lead: 'A penny for your thoughts', ans: 'What is on your mind', decoys: ['Save your small change', 'Buy a morning paper', 'Pay attention closely'], note: 'Coined in the 1500s when a Tudor penny was a cheerful sum to offer a quiet friend!' },
  { id: 'en_pv_011', lead: 'Actions speak louder than...', ans: 'words', decoys: ['drums', 'promises', 'thunder'], note: 'What we genuinely do carries far more weight than grand speeches!' },
  { id: 'en_pv_012', lead: 'The early bird catches...', ans: 'the worm', decoys: ['the breeze', 'the sunrise', 'the train'], note: 'First recorded in a 1605 proverb book — getting an early start brings fresh opportunities!' },
  { id: 'en_pv_013', lead: 'Every cloud has...', ans: 'a silver lining', decoys: ['gentle rain', 'cool shade', 'a soft breeze'], note: 'Inspired by John Milton in 1634: bright sunlight always rims the edge of a dark cloud!' },
  { id: 'en_pv_014', lead: 'Do not count your chickens before...', ans: 'they hatch', decoys: ['sunrise comes', 'closing the gate', 'winter arrives'], note: 'Wait until good results actually arrive before spending or celebrating them!' },
  { id: 'en_pv_015', lead: 'Birds of a feather...', ans: 'flock together', decoys: ['sing at dawn', 'fly south fast', 'build high nests'], note: 'People who share warm interests and values naturally enjoy gathering together!' },
  { id: 'en_pv_016', lead: 'Too many cooks spoil...', ans: 'the broth', decoys: ['the pastry', 'the banquet', 'the kitchen'], note: 'When ten people season the same soup pot without coordinating, it gets way too salty!' },
  { id: 'en_pv_017', lead: 'Look before you...', ans: 'leap', decoys: ['speak', 'knock', 'turn'], note: 'Checking where you will land saves many a bruised knee and hasty mistake!' },
  { id: 'en_pv_018', lead: 'Where there is smoke, there is...', ans: 'fire', decoys: ['tea', 'fog', 'wind'], note: 'Visible signs or persistent clues usually point to a real cause underneath!' },
  { id: 'en_pv_019', lead: 'Better late than...', ans: 'never', decoys: ['hurried', 'early', 'forgotten'], note: 'Geoffrey Chaucer wrote this in 1386 — arriving eventually still beats giving up!' },
  { id: 'en_pv_020', lead: 'All that glitters is not...', ans: 'gold', decoys: ['silver', 'diamond', 'treasure'], note: 'Made famous by Shakespeare — flashy appearances do not always mean lasting value!' },
  { id: 'en_pv_021', lead: 'Burn the midnight oil', ans: 'Work or study late into the night', decoys: ['Cook a spicy supper', 'Waste heating fuel', 'Light birthday candles'], note: 'Before electric lamps, scholars stayed up reading beside a flickering oil lamp!' },
  { id: 'en_pv_022', lead: 'Piece of cake', ans: 'Something very easy to do', decoys: ['A wedding dessert', 'A tiny portion', 'A sweet reward'], note: 'Originated from 1870s "cakewalk" contests where graceful walkers won a festive cake!' },
  { id: 'en_pv_023', lead: 'Barking up the wrong tree', ans: 'Pursuing a mistaken lead', decoys: ['Training a loud puppy', 'Climbing too high', 'Shouting in a park'], note: 'Hunting hounds sometimes barked at the base of an empty tree after a raccoon leapt to the next branch!' },
  { id: 'en_pv_024', lead: 'Cost an arm and a leg', ans: 'Be extremely expensive', decoys: ['Require heavy lifting', 'Need hospital care', 'Take years to build'], note: 'A colorful exaggeration meaning the price tag feels astonishingly steep!' },
  { id: 'en_pv_025', lead: 'Beat around the bush', ans: 'Avoid getting to the main point', decoys: ['Trim garden hedges', 'Search for lost keys', 'Walk a scenic trail'], note: 'Game beaters tapped bushes gently before approaching the center — stalling around the real topic!' },
  { id: 'en_pv_026', lead: 'Cry over spilt milk', ans: 'Fret over something already past', decoys: ['Clean the kitchen floor', 'Skip morning coffee', 'Buy fresh groceries'], note: 'Once milk splashes out of the jug, cheerful cleanup works much better than regret!' },
  { id: 'en_pv_027', lead: 'Cut corners', ans: 'Do something hastily or cheaply', decoys: ['Fold paper neatly', 'Turn down a side street', 'Slice warm toast'], note: 'Racing carriages that clipped sharp street corners risked tipping over to save seconds!' },
  { id: 'en_pv_028', lead: 'Add fuel to the fire', ans: 'Make a tense situation worse', decoys: ['Warm up the cabin', 'Cook over charcoal', 'Solve a dispute fast'], note: 'Pouring oil onto embers makes flames roar higher instead of calming things down!' },
  { id: 'en_pv_029', lead: 'Get cold feet', ans: 'Suddenly feel too nervous to proceed', decoys: ['Forget wool socks', 'Walk on winter snow', 'Catch a mild chill'], note: 'Popularized by novelists in the 1890s for last-minute jitters before a big step!' },
  { id: 'en_pv_030', lead: 'See eye to eye', ans: 'Agree completely with someone', decoys: ['Stand same height', 'Wear reading glasses', 'Stare in a contest'], note: 'When two people see things from the exact same angle, harmony follows!' },
  { id: 'en_pv_031', lead: 'Take it with a grain of salt', ans: 'View a claim with healthy skepticism', decoys: ['Season soup lightly', 'Follow recipes strictly', 'Believe every word'], note: 'Pliny the Elder wrote in 77 AD that a tiny grain of salt helped digest tall tales!' },
  { id: 'en_pv_032', lead: 'Miss the boat', ans: 'Lose out on an opportunity by being slow', decoys: ['Prefer taking trains', 'Get seasick easily', 'Arrive way too early'], note: 'Standing on the harbour pier watching the ferry pull away captures the feeling vividly!' },
  { id: 'en_pv_033', lead: 'Hit the sack', ans: 'Go to bed to sleep', decoys: ['Carry flour bags', 'Practice boxing', 'Clean out closets'], note: 'Old homesteaders stuffed cloth sacks with fresh hay to make cozy mattresses!' },
  { id: 'en_pv_034', lead: 'On thin ice', ans: 'In a risky or delicate position', decoys: ['Skating gracefully', 'Chilling iced tea', 'Enjoying winter sports'], note: 'Ralph Waldo Emerson noted that when skating on thin ice, safety lies in swift care!' },
  { id: 'en_pv_035', lead: 'Pull someone’s leg', ans: 'Joke or tease playfully', decoys: ['Help someone climb', 'Trip a runner', 'Stretch before walking'], note: 'Friendly harmless banter meant purely to make someone smile once they catch on!' },
  { id: 'en_pv_036', lead: 'Sit on the fence', ans: 'Stay undecided between two sides', decoys: ['Watch a baseball game', 'Paint wooden rails', 'Rest in the garden'], note: 'Perched right atop the boundary fence without stepping into either yard!' },
  { id: 'en_pv_037', lead: 'Steal someone’s thunder', ans: 'Upstage or take credit for their idea', decoys: ['Predict a rainstorm', 'Play loud drums', 'Borrow an umbrella'], note: 'Playwright John Dennis invented a stage thunder machine in 1709 — and a rival show used his trick!' },
  { id: 'en_pv_038', lead: 'Through thick and thin', ans: 'Loyal in both good times and hard times', decoys: ['Slicing homemade bread', 'Walking through fog', 'Reading long novels'], note: 'Originally "through thicket and thin wood" — sticking together on every trail!' },
  { id: 'en_pv_039', lead: 'Turn a blind eye', ans: 'Pretend not to notice something', decoys: ['Rest tired eyes', 'Look into bright sun', 'Misplace spectacles'], note: 'Admiral Nelson famously held a telescope to his sightless eye so he could ignore a retreat signal!' },
  { id: 'en_pv_040', lead: 'Weather the storm', ans: 'Endure hardship and come out safe', decoys: ['Check the barometer', 'Close window shutters', 'Sail only in summer'], note: 'Seafaring phrase for steering a vessel steadily until rough gales pass!' },
  { id: 'en_pv_041', lead: 'Wrap your head around it', ans: 'Understand something complicated', decoys: ['Wear a warm scarf', 'Take a quick nap', 'Memorize phone numbers'], note: 'Turning a tricky puzzle over in your mind until all the pieces click!' },
  { id: 'en_pv_042', lead: 'Back to the drawing board', ans: 'Start a fresh plan after one fails', decoys: ['Frame a painting', 'Sharpen pencils', 'Visit an art museum'], note: 'Coined in a 1941 magazine cartoon showing an engineer carrying rolled blueprints!' },
  { id: 'en_pv_043', lead: 'Ball is in your court', ans: 'It is your turn to decide or act', decoys: ['Game has ended', 'Score is tied', 'Serve hit the net'], note: 'From tennis: once the ball crosses the net, the next shot belongs to you!' },
  { id: 'en_pv_044', lead: 'Best of both worlds', ans: 'Benefits of two different choices at once', decoys: ['Travelling the globe', 'Winning second prize', 'Choosing neither option'], note: 'Like enjoying peaceful mountain views just minutes from lively dim sum spots!' },
  { id: 'en_pv_045', lead: 'Bite the bullet', ans: 'Face an unavoidable task bravely', decoys: ['Eat crunchy nuts', 'Speak way too fast', 'Argue stubbornly'], note: 'Summoning calm courage to get a tough chore over and done with!' },
  { id: 'en_pv_046', lead: 'By the skin of your teeth', ans: 'Barely succeeding by a tiny margin', decoys: ['Brushing after meals', 'Smiling for photos', 'Speaking very softly'], note: 'Since teeth have no skin at all, it humorously means the narrowest possible margin!' },
  { id: 'en_pv_047', lead: 'Call it a day', ans: 'Wrap up work for now', decoys: ['Check the calendar', 'Wake up at dawn', 'Celebrate a holiday'], note: 'A warm satisfied phrase when a good day’s effort is ready for rest and tea!' },
  { id: 'en_pv_048', lead: 'Cross that bridge when we come to it', ans: 'Deal with a problem when it actually arrives', decoys: ['Pay highway tolls', 'Take a scenic detour', 'Map every river first'], note: 'No need to borrow tomorrow’s worries while enjoying today’s walk!' },
  { id: 'en_pv_049', lead: 'Cut to the chase', ans: 'Skip filler and get to the exciting part', decoys: ['Run a morning sprint', 'Edit a photo album', 'Leave the theatre'], note: 'Silent-film directors wrote "cut to the chase" in scripts to jump straight to the action!' },
  { id: 'en_pv_050', lead: 'Don’t judge a book by...', ans: 'its cover', decoys: ['its length', 'its title', 'its shelf'], note: 'Plain bindings often hold the wisest stories — true for people and teahouses alike!' },
  { id: 'en_pv_051', lead: 'Practice makes...', ans: 'perfect', decoys: ['fortune', 'patience', 'champions'], note: 'Gentle daily brain exercises keep skills nimble and confidence high!' },
  { id: 'en_pv_052', lead: 'Two heads are better than...', ans: 'one', decoys: ['four', 'none', 'hats'], note: 'Sharing ideas over a pot of tea solves puzzles twice as fast!' },
  { id: 'en_pv_053', lead: 'When in Rome, do as...', ans: 'the Romans do', decoys: ['tourists wish', 'maps suggest', 'history says'], note: 'St. Ambrose gave this friendly advice in 387 AD about respecting local customs!' },
  { id: 'en_pv_054', lead: 'Honesty is the best...', ans: 'policy', decoys: ['treasure', 'promise', 'answer'], note: 'Sincerity builds lasting trust without needing complicated excuses!' },
  { id: 'en_pv_055', lead: 'Laughter is the best...', ans: 'medicine', decoys: ['music', 'sunshine', 'welcome'], note: 'A hearty chuckle lifts spirits, relaxes shoulders, and brightens the whole room!' },
  { id: 'en_pv_056', lead: 'Absence makes the heart grow...', ans: 'fonder', decoys: ['quieter', 'wiser', 'calmer'], note: 'Being apart for a little while reminds us how much we cherish family and friends!' },
  { id: 'en_pv_057', lead: 'A picture is worth a thousand...', ans: 'words', decoys: ['memories', 'coins', 'smiles'], note: 'One clear visual diagram or family photo tells an entire story at a glance!' },
  { id: 'en_pv_058', lead: 'Rome was not built in...', ans: 'a day', decoys: ['a week', 'marble', 'winter'], note: 'Great achievements take steady, patient brick-by-brick care!' },
  { id: 'en_pv_059', lead: 'Still waters run...', ans: 'deep', decoys: ['clear', 'cold', 'east'], note: 'Quiet, thoughtful people often carry deep wisdom and kindness!' },
  { id: 'en_pv_060', lead: 'Strike while the iron is...', ans: 'hot', decoys: ['heavy', 'bright', 'flat'], note: 'Blacksmiths shape horseshoes cleanly while the metal glows warm from the forge!' },
  { id: 'en_pv_061', lead: 'The pen is mightier than...', ans: 'the sword', decoys: ['the shield', 'the crown', 'the hammer'], note: 'Coined by Edward Bulwer-Lytton in 1839 to celebrate the lasting power of ideas!' },
  { id: 'en_pv_062', lead: 'There is no place like...', ans: 'home', decoys: ['spring', 'nature', 'harbour'], note: 'After the grandest travels, nothing beats your own cozy kettle and armchair!' },
  { id: 'en_pv_063', lead: 'Time flies when you are...', ans: 'having fun', decoys: ['very busy', 'on holiday', 'drinking tea'], note: 'Absorbing conversations and games make hours feel like minutes!' },
  { id: 'en_pv_064', lead: 'You cannot have your cake and...', ans: 'eat it too', decoys: ['share a slice', 'bake bread', 'save frosting'], note: 'Once you eat the cake, you no longer have it sitting whole on the plate!' },
  { id: 'en_pv_065', lead: 'A leopard cannot change its...', ans: 'spots', decoys: ['stripes', 'paws', 'stride'], note: 'Deeply ingrained habits rarely vanish overnight without real effort!' },
  { id: 'en_pv_066', lead: 'A rolling stone gathers no...', ans: 'moss', decoys: ['dust', 'pebbles', 'sand'], note: 'Someone always on the move stays brisk and unburdened by routine!' },
  { id: 'en_pv_067', lead: 'Curiosity thrilled the explorer, while caution kept...', ans: 'things safe', decoys: ['doors locked', 'maps dry', 'clocks slow'], note: 'Balancing lively curiosity with sensible care makes every adventure rewarding!' },
  { id: 'en_pv_068', lead: 'Drop in the bucket', ans: 'A tiny fraction of what is needed', decoys: ['Fresh well water', 'A sudden rainstorm', 'A lucky coin toss'], note: 'One single drop barely ripples a full wooden water bucket!' },
  { id: 'en_pv_069', lead: 'Elephant in the room', ans: 'An obvious issue everyone avoids mentioning', decoys: ['A huge sofa', 'A museum exhibit', 'A loud celebration'], note: 'Imagine everyone sipping tea politely while pretending not to see an elephant beside the table!' },
  { id: 'en_pv_070', lead: 'Fit as a fiddle', ans: 'In wonderful lively health', decoys: ['Tuned for concerts', 'Ready for dancing', 'Dressed up smartly'], note: '17th-century luthiers crafted violins with sleek precision — a cheerful compliment for vitality!' },
  { id: 'en_pv_071', lead: 'Go the extra mile', ans: 'Make a generous effort beyond expectations', decoys: ['Miss your bus stop', 'Jog every morning', 'Take the highway'], note: 'Doing that thoughtful extra touch that makes someone’s day brighter!' },
  { id: 'en_pv_072', lead: 'Hold your horses', ans: 'Wait a moment and be patient', decoys: ['Ride across fields', 'Close the barn door', 'Check the saddle'], note: '19th-century carriage drivers steadied eager horses before passengers stepped aboard!' },
  { id: 'en_pv_073', lead: 'In the same boat', ans: 'Facing the same situation together', decoys: ['Rowing a race', 'Going fishing', 'Booking a cruise'], note: 'When everyone shares one vessel, teamwork helps everyone reach shore!' },
  { id: 'en_pv_074', lead: 'Jump on the bandwagon', ans: 'Join a popular trend', decoys: ['Play brass music', 'Watch a parade', 'Catch a tram'], note: 'Circus parade wagons carried lively bands that crowds eagerly followed down Main Street!' },
  { id: 'en_pv_075', lead: 'Keep your chin up', ans: 'Stay cheerful and hopeful', decoys: ['Fix your posture', 'Look at the stars', 'Button your collar'], note: 'Warm encouragement reminding a friend that sunny days are right ahead!' },
  { id: 'en_pv_076', lead: 'Leave no stone unturned', ans: 'Search thoroughly everywhere possible', decoys: ['Build a rock garden', 'Walk along beaches', 'Tidy the patio'], note: 'From an ancient Greek legend about checking beneath every boulder for hidden treasure!' },
  { id: 'en_pv_077', lead: 'Make a long story short', ans: 'Summarize the key point briefly', decoys: ['Read a short poem', 'Skip the ending', 'Write big letters'], note: 'Henry David Thoreau joked that people say this right before telling a very cosy tale!' },
  { id: 'en_pv_078', lead: 'Method to my madness', ans: 'A smart plan behind seemingly odd steps', decoys: ['A tidy notebook', 'A random guess', 'A strict schedule'], note: 'Echoing Polonius in Hamlet: "Though this be madness, yet there is method in it!"' },
  { id: 'en_pv_079', lead: 'No pain, no...', ans: 'gain', decoys: ['fame', 'rain', 'prize'], note: 'Popularized by Benjamin Franklin in Poor Richard’s Almanack ("There are no gains without pains")!' },
  { id: 'en_pv_080', lead: 'Off the top of my head', ans: 'Recalled spontaneously without checking notes', decoys: ['Losing my sunhat', 'Getting a haircut', 'Thinking all week'], note: 'Quick everyday memory recall right on the spot!' },
  { id: 'en_pv_081', lead: 'On cloud nine', ans: 'Delighted and blissfully happy', decoys: ['Flying overseas', 'Watching cumulus clouds', 'Daydreaming at noon'], note: 'In the 1896 International Cloud Atlas, Cloud #9 was towering cumulonimbus — top of the sky!' },
  { id: 'en_pv_082', lead: 'Out of the blue', ans: 'Completely unexpected', decoys: ['Painted ocean blue', 'Sailing far offshore', 'Clear afternoon sky'], note: 'Short for "a bolt out of the blue sky" — lightning arriving without a single storm cloud!' },
  { id: 'en_pv_083', lead: 'Play it by ear', ans: 'Improvise naturally as things unfold', decoys: ['Listen to radio', 'Tune a grand piano', 'Whisper a secret'], note: 'Musicians who play a melody without sheet music adjust harmoniously moment by moment!' },
  { id: 'en_pv_084', lead: 'Rain cats and dogs', ans: 'Pour down with heavy rain', decoys: ['Pets playing outside', 'Thunder without rain', 'Light misty drizzle'], note: 'First printed in the 1650s as a playful exaggeration for a drenching downpour!' },
  { id: 'en_pv_085', lead: 'Right as rain', ans: 'Back in completely sound condition', decoys: ['Damp and chilly', 'Carrying galoshes', 'Predicting showers'], note: 'In cozy British countryside weather, steady rain is the most natural, expected thing in the world!' },
  { id: 'en_pv_086', lead: 'Saved by the bell', ans: 'Rescued just in the nick of time', decoys: ['Woken for school', 'Called to dinner', 'Hearing church chimes'], note: 'From boxing rings where the round-ending bell spares a cornered contender!' },
  { id: 'en_pv_087', lead: 'Second wind', ans: 'A fresh burst of energy after feeling tired', decoys: ['An autumn breeze', 'Opening two windows', 'Running backwards'], note: 'Runners and hikers feel this uplifting wave once breathing settles into steady rhythm!' },
  { id: 'en_pv_088', lead: 'Sleep on it', ans: 'Wait until tomorrow before deciding', decoys: ['Buy softer pillows', 'Take an afternoon nap', 'Forget the question'], note: 'Overnight rest helps the brain sort details calmly so morning choices feel clear!' },
  { id: 'en_pv_089', lead: 'Slow and steady wins...', ans: 'the race', decoys: ['the medal', 'the applause', 'the hill'], note: 'Aesop’s timeless Tortoise and the Hare lesson — calm consistency beats frantic rushing!' },
  { id: 'en_pv_090', lead: 'Speak of the devil', ans: 'The person just mentioned walks right in', decoys: ['Tell spooky stories', 'Speak way too loudly', 'Change the subject'], note: 'Everyone laughs when a friend phones or arrives the exact second their name comes up!' },
  { id: 'en_pv_091', lead: 'The ball is rolling', ans: 'Good momentum has started', decoys: ['Game is paused', 'Hill is steep', 'Toys are scattered'], note: 'Once a heavy ball starts rolling smoothly, keeping it moving takes gentle nudges!' },
  { id: 'en_pv_092', lead: 'The icing on the cake', ans: 'An extra bonus on top of something already great', decoys: ['Too much sugar', 'Baking from scratch', 'Cutting even slices'], note: 'When a sunny outing ends with free fresh egg tarts — pure bonus joy!' },
  { id: 'en_pv_093', lead: 'Throw in the towel', ans: 'Concede and stop trying', decoys: ['Finish laundry', 'Dry washed dishes', 'Head to the beach'], note: 'Corner trainers tossed a white sponge or towel into the ring to end a match safely!' },
  { id: 'en_pv_094', lead: 'Turn over a new leaf', ans: 'Make a fresh positive start', decoys: ['Rake autumn yards', 'Press dried flowers', 'Brew herbal tea'], note: 'In the 1500s, book pages were called "leaves" — turning to a clean blank page!' },
  { id: 'en_pv_095', lead: 'Under wraps', ans: 'Kept confidential until ready to reveal', decoys: ['Bundled in blankets', 'Packed for moving', 'Wrapped in ribbon'], note: 'Like a sculptor keeping damp cloth over a statue until unveiling day!' },
  { id: 'en_pv_096', lead: 'You hit the jackpot', ans: 'Found tremendous luck or success', decoys: ['Dropped the teapot', 'Counted spare coins', 'Played card games'], note: 'A celebratory expression for finding the exact treasure or answer you hoped for!' }
];

export function mountProverbsGame(ctx) {
  var container = ctx.container;
  var state = ctx.state;
  var onBack = ctx.onBack;
  var onComplete = ctx.onComplete;
  var onLevelChange = ctx.onLevelChange;

  var lang = state.lang;
  var zh = lang !== 'en';
  var level = resolveGameLevel(state, 'proverbs');
  var gameMeta = resolveGameMeta(
    'proverbs',
    '🗣️',
    '廣東歇後語與妙語',
    'Proverb & Pun Wit'
  );

  var totalSteps = 3;
  var bank = zh ? PROVERBS_ZH_BANK : PROVERBS_EN_BANK;
  var poolKey = zh ? 'proverbs_zh' : 'proverbs_en';
  var sessionItems = drawFreshItems(state, poolKey, bank, totalSteps, function (x) {
    return x.id;
  });
  var timers = createTimerBag();

  var stepIdx = 0;
  var mistakes = 0;
  var hintsUsed = 0;
  var roundAnswered = false;
  var hintShown = false;
  var crossedDecoy = null;
  var wrongPicked = {};
  var currentOptions = [];

  function prepareRoundOptions() {
    var item = sessionItems[stepIdx];
    var decoysCount = level === 0 ? 2 : 3;
    var chosenDecoys = shuffleList(item.decoys).slice(0, decoysCount);
    currentOptions = shuffleList([item.ans].concat(chosenDecoys));
    roundAnswered = false;
    hintShown = false;
    crossedDecoy = null;
    wrongPicked = {};
  }

  function handleBack() {
    timers.clearAll();
    stopSpeaking();
    onBack();
  }

  function handleLevelChange(nextLvl) {
    timers.clearAll();
    stopSpeaking();
    onLevelChange(nextLvl);
  }

  function triggerHint() {
    if (roundAnswered) return;
    var item = sessionItems[stepIdx];
    hintsUsed += 1;
    hintShown = true;
    playSfx('switch', state.sound);

    if (!crossedDecoy) {
      for (var i = 0; i < currentOptions.length; i++) {
        var opt = currentOptions[i];
        if (opt !== item.ans && !wrongPicked[opt]) {
          crossedDecoy = opt;
          wrongPicked[opt] = true;
          break;
        }
      }
    }

    notifyStageBaoBo(
      'gentle',
      lang,
      0,
      zh
        ? '💡 阿喵貼士：幫你刪走一個干擾項，再望下典故提示：「' + item.note + '」'
        : '💡 Mochi Hint: Crossed out 1 decoy! Clue: ' + item.note
    );
    renderRound(false);
  }

  function renderRound(withIntro) {
    container.innerHTML = '';
    var item = sessionItems[stepIdx];

    var extraTools =
      '<button type="button" class="chip-btn" id="pvTopHintBtn">' +
      t(lang, 'hintBtn') +
      '</button>';

    renderStageHeader({
      container: container,
      gameMeta: gameMeta,
      lang: lang,
      level: level,
      onChangeLevel: handleLevelChange,
      onBack: handleBack,
      stepIndex: stepIdx,
      totalSteps: totalSteps,
      extraRightHtml: extraTools
    });

    var topHintBtn = container.querySelector('#pvTopHintBtn');
    if (topHintBtn) {
      topHintBtn.addEventListener('click', triggerHint);
    }

    if (withIntro) {
      notifyStageBaoBo(
        'intro',
        lang,
        0,
        zh
          ? '🗣️ 第 ' + (stepIdx + 1) + ' 題：「' + item.lead + '」下一句係咩呢？隨時撳 🔊 聽我朗讀喵～'
          : '🗣️ Round ' + (stepIdx + 1) + ': What completes or matches "' + item.lead + '"~'
      );
    }

    var isSentenceCompletion = !zh && item.lead.indexOf('...') !== -1;
    var promptSubtitle = zh
      ? '請揀出最貼切、最抵死嘅歇後語下句：'
      : isSentenceCompletion
        ? 'Pick the classic ending that completes this proverb:'
        : 'Pick the true meaning of this everyday idiom:';

    var card = document.createElement('div');
    card.className = 'card';
    card.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.7rem;">' +
        '<span class="news-tag">' +
          (zh
            ? '🗣️ 第 ' + (stepIdx + 1) + ' / ' + totalSteps + ' 題 · 茶樓妙語'
            : '🗣️ Round ' + (stepIdx + 1) + ' / ' + totalSteps + ' · Idiom & Proverb Wit') +
        '</span>' +
        '<div style="display:flex;gap:0.45rem;">' +
          '<button type="button" class="chip-btn" id="pvSpeakBtn">' +
            (zh ? '🔊 廣東話朗讀' : '🔊 Read Aloud') +
          '</button>' +
          '<button type="button" class="chip-btn" id="pvCardHintBtn" ' + (roundAnswered ? 'disabled' : '') + '>' +
            t(lang, 'hintBtn') +
          '</button>' +
        '</div>' +
      '</div>' +

      '<div style="background:linear-gradient(135deg,#FFFBEB,#FEF3C7);border:2px solid #D97706;border-radius:18px;padding:1.15rem 1rem;text-align:center;margin-bottom:0.95rem;">' +
        '<div style="font-size:0.92rem;color:#92400E;font-weight:800;margin-bottom:0.35rem;">' +
          escHtml(promptSubtitle) +
        '</div>' +
        '<div style="font-size:1.45rem;font-weight:900;color:#451A03;line-height:1.35;">' +
          '「' + escHtml(item.lead) + '」' +
          (roundAnswered
            ? '<span style="color:#15803D;"> — ' + escHtml(item.ans) + '</span>'
            : '<span style="color:#B45309;"> — ＿＿＿</span>') +
        '</div>' +
      '</div>' +

      (hintShown && !roundAnswered
        ? '<div style="background:#EFF6FF;border:1.5px solid #60A5FA;border-radius:12px;padding:0.65rem 0.85rem;margin-bottom:0.85rem;color:#1E3A8A;font-weight:700;font-size:0.93rem;">' +
            '💡 ' + escHtml(item.note) +
          '</div>'
        : '') +

      '<div class="choices-list" id="pvChoicesList"></div>' +
      '<div id="pvWitNoteArea"></div>';

    var speakBtn = card.querySelector('#pvSpeakBtn');
    if (speakBtn) {
      speakBtn.addEventListener('click', function () {
        var spoken = roundAnswered
          ? zh
            ? item.lead + '，' + item.ans + '。' + item.note
            : item.lead + ' — ' + item.ans + '. ' + item.note
          : item.lead;
        speakText(spoken, zh ? 'zh' : 'en');
      });
    }

    var cardHintBtn = card.querySelector('#pvCardHintBtn');
    if (cardHintBtn) {
      cardHintBtn.addEventListener('click', triggerHint);
    }

    var listEl = card.querySelector('#pvChoicesList');
    for (var i = 0; i < currentOptions.length; i++) {
      (function (optText) {
        var btn = document.createElement('button');
        btn.type = 'button';
        var isRight = optText === item.ans;
        var wasWrong = Boolean(wrongPicked[optText]);
        btn.className =
          'choice-btn' +
          (roundAnswered && isRight ? ' correct' : '') +
          (wasWrong ? ' wrong' : '');

        if (roundAnswered || wasWrong) {
          btn.disabled = true;
        }
        if (wasWrong && optText === crossedDecoy) {
          btn.style.opacity = '0.48';
          btn.style.textDecoration = 'line-through';
        }

        var badge =
          roundAnswered && isRight
            ? '✓'
            : wasWrong
              ? '✕'
              : '○';
        btn.innerHTML = '<span>' + escHtml(optText) + '</span><span>' + badge + '</span>';

        btn.addEventListener('click', function () {
          if (roundAnswered) return;
          if (isRight) {
            roundAnswered = true;
            playSfx('correct', state.sound);
            notifyStageBaoBo(
              'correct',
              lang,
              0,
              zh
                ? '👏 答中喇！「' + item.lead + ' — ' + item.ans + '」！' + item.note
                : '👏 Spot on! "' + item.lead + ' — ' + item.ans + '"! ' + item.note
            );
            renderRound(false);
          } else {
            mistakes += 1;
            wrongPicked[optText] = true;
            playSfx('gentle', state.sound);
            notifyStageBaoBo(
              'gentle',
              lang,
              0,
              zh
                ? '😊 唔係「' + optText + '」喎～諗下字音雙關或者畫面意境，隨時可撳「💡 貼士」喵！'
                : '😊 Not quite "' + optText + '"! Think of the imagery — or tap 💡 Hint anytime~'
            );
            renderRound(false);
          }
        });

        listEl.appendChild(btn);
      })(currentOptions[i]);
    }

    var noteArea = card.querySelector('#pvWitNoteArea');
    if (roundAnswered && noteArea) {
      var isLast = stepIdx + 1 >= totalSteps;
      noteArea.innerHTML =
        '<div style="margin-top:0.9rem;background:#ECFDF5;border:2px solid #10B981;border-radius:16px;padding:0.95rem;">' +
          '<div style="font-weight:900;color:#065F46;font-size:1.05rem;margin-bottom:0.35rem;">' +
            '🍵 ' + (zh ? '阿喵妙語解畫：' : "Mochi's Cultural Note:") +
          '</div>' +
          '<p style="margin:0 0 0.75rem 0;color:#064E3B;font-weight:700;line-height:1.5;">' +
            escHtml(item.note) +
          '</p>' +
          '<div style="display:flex;justify-content:center;gap:0.6rem;flex-wrap:wrap;">' +
            '<button type="button" class="chip-btn" id="pvHearFullBtn">' +
              (zh ? '🔊 聽全句解說' : '🔊 Hear Explanation') +
            '</button>' +
            '<button type="button" class="btn btn-primary" id="pvNextRoundBtn">' +
              (isLast ? t(lang, 'finishDish') : t(lang, 'nextQuestion')) +
            '</button>' +
          '</div>' +
        '</div>';

      var hearBtn = noteArea.querySelector('#pvHearFullBtn');
      if (hearBtn) {
        hearBtn.addEventListener('click', function () {
          var fullLine = zh
            ? item.lead + '，' + item.ans + '。' + item.note
            : item.lead + ' — ' + item.ans + '. ' + item.note;
          speakText(fullLine, zh ? 'zh' : 'en');
        });
      }

      var nextBtn = noteArea.querySelector('#pvNextRoundBtn');
      if (nextBtn) {
        nextBtn.addEventListener('click', function () {
          stopSpeaking();
          if (isLast) {
            var stars =
              mistakes === 0 && hintsUsed <= 1
                ? 3
                : mistakes <= 2 && hintsUsed <= 3
                  ? 2
                  : 1;
            onComplete({ score: 95 + level * 15 + stars * 10, stars: stars });
          } else {
            playSfx('switch', state.sound);
            stepIdx += 1;
            prepareRoundOptions();
            renderRound(true);
          }
        });
      }
    }

    container.appendChild(card);
  }

  prepareRoundOptions();
  renderRound(true);
}

/* =========================================================================
   3. 🔢 茶籌數列搵規律 · Bamboo Tally Sequences (mountSequencesGame)
   Programmatically generates 420+ unique verified non-repeating sequences
   ========================================================================= */

var SEQUENCE_BANK_CACHE = null;

function makeSequenceOptions(ans, approxStep) {
  var stepMag = Math.max(2, Math.min(12, Math.abs(approxStep || 3)));
  var candidates = [
    ans + stepMag,
    ans - stepMag,
    ans + 2,
    ans - 2,
    ans + 1,
    ans - 1,
    ans + 3,
    ans - 3,
    ans + 4,
    ans + 6,
    ans + 5
  ];
  var opts = [ans];
  for (var i = 0; i < candidates.length && opts.length < 4; i++) {
    var c = Math.round(candidates[i]);
    if (c > 0 && opts.indexOf(c) === -1) {
      opts.push(c);
    }
  }
  var bump = 1;
  while (opts.length < 4) {
    var extra = ans + bump;
    if (extra > 0 && opts.indexOf(extra) === -1) opts.push(extra);
    bump += 1;
  }
  return opts;
}

function buildSequenceBank() {
  if (SEQUENCE_BANK_CACHE) return SEQUENCE_BANK_CACHE;
  var bank = [];
  var seenSeqSig = {};

  function addPuzzle(level, terms, missingIdx, ruleZh, ruleEn, hintDelta) {
    if (missingIdx < 0 || missingIdx >= terms.length) return;
    for (var i = 0; i < terms.length; i++) {
      if (terms[i] <= 0 || terms[i] > 999) return;
    }
    var displayKey = terms
      .map(function (v, idx) {
        return idx === missingIdx ? 'X' : String(v);
      })
      .join('-');
    var sig = 'seq_L' + level + '_' + displayKey;
    if (seenSeqSig[displayKey]) return;
    seenSeqSig[displayKey] = true;

    var ans = terms[missingIdx];
    bank.push({
      sig: sig,
      level: level,
      terms: terms.slice(),
      missingIdx: missingIdx,
      answer: ans,
      options: makeSequenceOptions(ans, hintDelta),
      ruleZh: ruleZh,
      ruleEn: ruleEn
    });
  }

  // ---- LEVEL 0 (Constant +d, Constant -d, Simple x2) ----
  for (var d = 2; d <= 9; d++) {
    for (var s0 = 1; s0 <= 18; s0 += 2) {
      var len0 = (s0 + d) % 2 === 0 ? 5 : 6;
      var tPlus = [];
      for (var k = 0; k < len0; k++) tPlus.push(s0 + k * d);
      var miss0 = (s0 + d) % 3 === 0 ? 3 : len0 - 1;
      addPuzzle(
        0,
        tPlus,
        miss0,
        '每次穩定加 ' + d + '（+' + d + '）',
        'Add ' + d + ' each step (+' + d + ')',
        d
      );
    }
  }
  for (var dm = 2; dm <= 8; dm++) {
    for (var endVal = 2; endVal <= 16; endVal += 2) {
      var lenM = (endVal + dm) % 2 === 0 ? 5 : 6;
      var tMinus = [];
      var topStart = endVal + (lenM - 1) * dm;
      for (var km = 0; km < lenM; km++) tMinus.push(topStart - km * dm);
      var missM = endVal % 4 === 0 ? 3 : lenM - 1;
      addPuzzle(
        0,
        tMinus,
        missM,
        '每次穩定減 ' + dm + '（−' + dm + '）',
        'Subtract ' + dm + ' each step (−' + dm + ')',
        dm
      );
    }
  }
  for (var gStart = 1; gStart <= 11; gStart++) {
    var tDoub = [gStart, gStart * 2, gStart * 4, gStart * 8, gStart * 16];
    addPuzzle(
      0,
      tDoub,
      4,
      '每次乘以 2（×2 倍增）',
      'Multiply by 2 each step (×2)',
      gStart * 4
    );
    if (gStart <= 9) {
      addPuzzle(
        0,
        tDoub,
        3,
        '每次乘以 2（×2 倍增）',
        'Multiply by 2 each step (×2)',
        gStart * 2
      );
    }
  }

  // ---- LEVEL 1 (Growing differences, Alternating dual sequences, x2+1 / x2-1) ----
  for (var baseInc = 1; baseInc <= 3; baseInc++) {
    for (var st1 = 1; st1 <= 20; st1++) {
      var len1 = st1 % 2 === 0 ? 6 : 5;
      var tGrow = [st1];
      var stepSeq = [];
      for (var kg = 1; kg < len1; kg++) {
        var delta = kg * baseInc;
        stepSeq.push('+' + delta);
        tGrow.push(tGrow[kg - 1] + delta);
      }
      var missG = st1 % 4 === 0 ? 3 : len1 - 1;
      addPuzzle(
        1,
        tGrow,
        missG,
        '差額每次遞增 ' + baseInc + '（' + stepSeq.join(', ') + '）',
        'Step increases by ' + baseInc + ' each time (' + stepSeq.join(', ') + ')',
        len1 * baseInc
      );
    }
  }

  // Alternating +u, -v (6 tallies)
  var altPairs = [
    [5, 2], [6, 3], [7, 4], [8, 3], [9, 5], [4, 1], [6, 2], [7, 3], [8, 5], [10, 4]
  ];
  for (var ap = 0; ap < altPairs.length; ap++) {
    var up = altPairs[ap][0];
    var dn = altPairs[ap][1];
    for (var sa = 3; sa <= 17; sa += 2) {
      var tAlt = [sa];
      for (var ka = 1; ka < 6; ka++) {
        tAlt.push(ka % 2 === 1 ? tAlt[ka - 1] + up : tAlt[ka - 1] - dn);
      }
      var missAlt = sa % 3 === 0 ? 4 : 5;
      addPuzzle(
        1,
        tAlt,
        missAlt,
        '交替規律：先 +' + up + '，再 −' + dn + '，重複循環',
        'Alternating pattern: +' + up + ', then −' + dn + ' repeating',
        up
      );
    }
  }

  // x2 + 1 and x2 - 1 (5 tallies)
  for (var mStart = 1; mStart <= 10; mStart++) {
    var tP1 = [mStart];
    for (var kp = 1; kp < 5; kp++) tP1.push(tP1[kp - 1] * 2 + 1);
    addPuzzle(
      1,
      tP1,
      4,
      '每次「乘 2 再加 1」（×2 + 1）',
      'Multiply by 2 then add 1 each step (×2 + 1)',
      tP1[3] - tP1[2]
    );
    if (mStart >= 2) {
      var tM1 = [mStart];
      for (var km1 = 1; km1 < 5; km1++) tM1.push(tM1[km1 - 1] * 2 - 1);
      addPuzzle(
        1,
        tM1,
        mStart % 2 === 0 ? 4 : 3,
        '每次「乘 2 再減 1」（×2 − 1）',
        'Multiply by 2 then subtract 1 each step (×2 − 1)',
        tM1[2] - tM1[1]
      );
    }
  }

  // ---- LEVEL 2 (Fibonacci-style, Squares + offset, Alternating +a & x2, Interior missing) ----
  for (var fa = 1; fa <= 9; fa++) {
    for (var fb = fa; fb <= 11; fb++) {
      var tFib = [fa, fb];
      for (var kf = 2; kf < 6; kf++) tFib.push(tFib[kf - 2] + tFib[kf - 1]);
      var missFib = (fa + fb) % 3 === 0 ? 3 : (fa + fb) % 2 === 0 ? 4 : 5;
      addPuzzle(
        2,
        tFib,
        missFib,
        '前兩支茶籌相加等於下一支（例：' + tFib[0] + ' + ' + tFib[1] + ' = ' + tFib[2] + '）',
        'Each tally is the sum of the previous two (' + tFib[0] + ' + ' + tFib[1] + ' = ' + tFib[2] + ')',
        tFib[3]
      );
    }
  }

  // Squares + offset: (n)^2 + offset
  for (var baseN = 1; baseN <= 4; baseN++) {
    for (var offset = 0; offset <= 15; offset++) {
      var tSq = [];
      for (var ks = 0; ks < 6; ks++) {
        var nVal = baseN + ks;
        tSq.push(nVal * nVal + offset);
      }
      var missSq = (baseN + offset) % 3 === 0 ? 3 : (baseN + offset) % 2 === 0 ? 4 : 5;
      var sqDescZh =
        offset === 0
          ? '平方數列（n × n）'
          : '平方數加 ' + offset + '（n² + ' + offset + '，差額每次加 2）';
      var sqDescEn =
        offset === 0
          ? 'Perfect squares (n × n)'
          : 'Squares plus ' + offset + ' (n² + ' + offset + '; odd step growth)';
      addPuzzle(2, tSq, missSq, sqDescZh, sqDescEn, 9);
    }
  }

  // Alternating +a, x2 (6 tallies)
  for (var addA = 1; addA <= 7; addA++) {
    for (var stA = 1; stA <= 8; stA++) {
      var tAx = [stA];
      for (var kax = 1; kax < 6; kax++) {
        tAx.push(kax % 2 === 1 ? tAx[kax - 1] + addA : tAx[kax - 1] * 2);
      }
      var missAx = (addA + stA) % 3 === 0 ? 3 : (addA + stA) % 2 === 0 ? 4 : 5;
      addPuzzle(
        2,
        tAx,
        missAx,
        '交替規律：先加 ' + addA + '（+' + addA + '），再乘以 2（×2）',
        'Alternating steps: first +' + addA + ', then ×2',
        addA + 4
      );
    }
  }

  SEQUENCE_BANK_CACHE = bank;
  return bank;
}

function selectSequenceRoundPuzzles(state, level, count) {
  var bank = buildSequenceBank();
  var pool = bank.filter(function (p) {
    return p.level === level;
  });
  var unseen = pool.filter(function (p) {
    return !hasSeenSignature(state, 'sequences_sigs', p.sig);
  });
  var source = unseen.length >= count ? shuffleList(unseen) : shuffleList(unseen).concat(shuffleList(pool));

  var picked = [];
  var usedSigs = {};
  for (var i = 0; i < source.length && picked.length < count; i++) {
    var p = source[i];
    if (usedSigs[p.sig]) continue;
    usedSigs[p.sig] = true;
    picked.push(p);
    markSeenSignature(state, 'sequences_sigs', p.sig, 450);
  }
  return picked;
}

export function mountSequencesGame(ctx) {
  var container = ctx.container;
  var state = ctx.state;
  var onBack = ctx.onBack;
  var onComplete = ctx.onComplete;
  var onLevelChange = ctx.onLevelChange;

  var lang = state.lang;
  var zh = lang !== 'en';
  var level = resolveGameLevel(state, 'sequences');
  var gameMeta = resolveGameMeta(
    'sequences',
    '🔢',
    '茶籌數列搵規律',
    'Bamboo Tally Sequences'
  );

  var totalSteps = 3;
  var sessionPuzzles = selectSequenceRoundPuzzles(state, level, totalSteps);
  var timers = createTimerBag();

  var stepIdx = 0;
  var mistakes = 0;
  var hintsUsed = 0;
  var roundSolved = false;
  var ruleRevealed = false;
  var wrongChoices = {};
  var shuffledOpts = [];

  function prepareRound() {
    var pz = sessionPuzzles[stepIdx];
    shuffledOpts = shuffleList(pz.options);
    roundSolved = false;
    ruleRevealed = false;
    wrongChoices = {};
  }

  function handleBack() {
    timers.clearAll();
    stopSpeaking();
    onBack();
  }

  function handleLevelChange(nextLvl) {
    timers.clearAll();
    stopSpeaking();
    onLevelChange(nextLvl);
  }

  function triggerHint() {
    if (roundSolved) return;
    var pz = sessionPuzzles[stepIdx];
    hintsUsed += 1;
    ruleRevealed = true;
    playSfx('switch', state.sound);

    var ruleLine = zh ? pz.ruleZh : pz.ruleEn;
    notifyStageBaoBo(
      'gentle',
      lang,
      0,
      zh
        ? '💡 阿喵睇穿茶籌規律喇：「' + ruleLine + '」！計下 [ ？ ] 係幾多喵～'
        : '💡 Mochi spotted the tally rule: "' + ruleLine + '"! Calculate [ ？ ]~'
    );
    renderRound(false);
  }

  function renderBambooTallyHtml(valText, isMissing, isSolvedReveal, idxNum) {
    var bgGrad = isMissing && !isSolvedReveal
      ? 'linear-gradient(180deg,#FEF3C7,#FDE68A)'
      : isSolvedReveal
        ? 'linear-gradient(180deg,#D1FAE5,#A7F3D0)'
        : 'linear-gradient(180deg,#F5E6C8,#E7CFA2)';
    var borderCol = isMissing && !isSolvedReveal
      ? '#D97706'
      : isSolvedReveal
        ? '#059669'
        : '#8B5A2B';
    var textCol = isMissing && !isSolvedReveal
      ? '#B45309'
      : isSolvedReveal
        ? '#065F46'
        : '#3E2723';

    return (
      '<div style="display:flex;flex-direction:column;align-items:center;gap:3px;">' +
        // Red silk cord & brass ring top
        '<div style="width:8px;height:12px;background:#DC2626;border-radius:4px;"></div>' +
        '<div style="width:54px;min-height:118px;background:' + bgGrad + ';border:2.5px solid ' + borderCol + ';border-radius:12px;box-shadow:0 4px 0 rgba(62,39,35,0.28), inset 0 2px 0 rgba(255,255,255,0.65);display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:8px 4px;position:relative;">' +
          '<div style="width:10px;height:10px;border-radius:50%;background:#78350F;border:1.5px solid #FDE68A;"></div>' +
          '<div style="font-size:' + (String(valText).length >= 3 ? '1.18rem' : '1.35rem') + ';font-weight:900;color:' + textCol + ';letter-spacing:-0.02em;">' +
            escHtml(valText) +
          '</div>' +
          '<div style="font-size:0.68rem;font-weight:800;color:#78350F;opacity:0.82;">' +
            (zh ? '籌' + (idxNum + 1) : '#' + (idxNum + 1)) +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function renderRound(withIntro) {
    container.innerHTML = '';
    var pz = sessionPuzzles[stepIdx];
    var ruleText = zh ? pz.ruleZh : pz.ruleEn;

    var extraTools =
      '<button type="button" class="chip-btn" id="seqTopHintBtn">' +
      t(lang, 'hintBtn') +
      '</button>';

    renderStageHeader({
      container: container,
      gameMeta: gameMeta,
      lang: lang,
      level: level,
      onChangeLevel: handleLevelChange,
      onBack: handleBack,
      stepIndex: stepIdx,
      totalSteps: totalSteps,
      extraRightHtml: extraTools
    });

    var topHintBtn = container.querySelector('#seqTopHintBtn');
    if (topHintBtn) {
      topHintBtn.addEventListener('click', triggerHint);
    }

    if (withIntro) {
      notifyStageBaoBo(
        'intro',
        lang,
        0,
        zh
          ? '🔢 第 ' + (stepIdx + 1) + ' 局：觀察木架上面 ' + pz.terms.length + ' 支茶籌嘅變化規律，搵出 [ ？ ] 嘅數字喵！'
          : '🔢 Round ' + (stepIdx + 1) + ': Study the ' + pz.terms.length + ' carved bamboo tallies and find the number for [ ？ ]!'
      );
    }

    var talliesHtml = '';
    for (var i = 0; i < pz.terms.length; i++) {
      var isMiss = i === pz.missingIdx;
      var label = isMiss && !roundSolved ? '[ ？ ]' : String(pz.terms[i]);
      talliesHtml += renderBambooTallyHtml(label, isMiss, isMiss && roundSolved, i);
    }

    var card = document.createElement('div');
    card.className = 'card';
    card.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.7rem;">' +
        '<span class="news-tag">' +
          (zh
            ? '🔢 第 ' + (stepIdx + 1) + ' / ' + totalSteps + ' 局 · 茶籌推算'
            : '🔢 Round ' + (stepIdx + 1) + ' / ' + totalSteps + ' · Bamboo Tallies') +
        '</span>' +
        '<button type="button" class="chip-btn" id="seqCardHintBtn" ' + (roundSolved ? 'disabled' : '') + '>' +
          t(lang, 'hintBtn') +
        '</button>' +
      '</div>' +

      '<p style="margin:0 0 0.65rem 0;font-weight:800;color:#475569;text-align:center;">' +
        (zh
          ? '請推理出茶籌木架上 [ ？ ] 空缺應刻上邊個數字：'
          : 'Find the missing number carved on the [ ？ ] bamboo tea-tally:') +
      '</p>' +

      // Warm Rosewood Rack
      '<div style="background:linear-gradient(180deg,#5D3A1A,#3E240E);border:3px solid #291606;border-radius:20px;padding:1rem 0.65rem 1.15rem;margin-bottom:0.9rem;box-shadow:inset 0 2px 8px rgba(0,0,0,0.35);">' +
        '<div style="height:8px;background:linear-gradient(90deg,#78350F,#B45309,#78350F);border-radius:999px;margin:0 0.5rem 0.45rem;"></div>' +
        '<div style="display:flex;justify-content:center;align-items:flex-start;gap:0.5rem;flex-wrap:wrap;">' +
          talliesHtml +
        '</div>' +
      '</div>' +

      (ruleRevealed || roundSolved
        ? '<div style="background:#FFFBEB;border:2px solid #F59E0B;border-radius:12px;padding:0.65rem 0.9rem;margin-bottom:0.85rem;text-align:center;font-weight:800;color:#92400E;">' +
            '📐 ' + (zh ? '茶籌規律：' : 'Sequence Rule: ') + escHtml(ruleText) +
          '</div>'
        : '') +

      '<div class="choices-list" id="seqOptionsList"></div>' +
      '<div id="seqDoneArea"></div>';

    var cardHintBtn = card.querySelector('#seqCardHintBtn');
    if (cardHintBtn) {
      cardHintBtn.addEventListener('click', triggerHint);
    }

    var optsContainer = card.querySelector('#seqOptionsList');
    for (var o = 0; o < shuffledOpts.length; o++) {
      (function (val) {
        var btn = document.createElement('button');
        btn.type = 'button';
        var isRight = val === pz.answer;
        var isWrong = Boolean(wrongChoices[val]);
        btn.className =
          'choice-btn' +
          (roundSolved && isRight ? ' correct' : '') +
          (isWrong ? ' wrong' : '');

        if (roundSolved || isWrong) {
          btn.disabled = true;
        }
        var sym = roundSolved && isRight ? '✓' : isWrong ? '✕' : '○';
        btn.innerHTML =
          '<span style="font-size:1.15rem;font-weight:900;">' + val + '</span>' +
          '<span>' + sym + '</span>';

        btn.addEventListener('click', function () {
          if (roundSolved) return;
          if (isRight) {
            roundSolved = true;
            playSfx('correct', state.sound);
            notifyStageBaoBo(
              'correct',
              lang,
              0,
              zh
                ? '🎉 推理超準！答案就係 ' + pz.answer + '（' + pz.ruleZh + '）喵！'
                : '🎉 Brilliant deduction! The missing tally is ' + pz.answer + ' (' + pz.ruleEn + ')!'
            );
            renderRound(false);
          } else {
            mistakes += 1;
            wrongChoices[val] = true;
            playSfx('gentle', state.sound);
            notifyStageBaoBo(
              'gentle',
              lang,
              0,
              zh
                ? '😊 唔係 ' + val + ' 喎～計下相鄰兩支茶籌相差幾多，或者撳「💡 貼士」睇規律喵！'
                : '😊 Not ' + val + '! Compare neighboring tallies — or tap 💡 Hint to reveal the rule!'
            );
            renderRound(false);
          }
        });

        optsContainer.appendChild(btn);
      })(shuffledOpts[o]);
    }

    var doneArea = card.querySelector('#seqDoneArea');
    if (roundSolved && doneArea) {
      var isLast = stepIdx + 1 >= totalSteps;
      doneArea.innerHTML =
        '<div style="margin-top:0.85rem;background:#ECFDF5;border:2px solid #10B981;border-radius:16px;padding:0.9rem;text-align:center;">' +
          '<div style="font-weight:900;color:#065F46;font-size:1.05rem;margin-bottom:0.4rem;">' +
            escHtml(randomPraise(lang)) +
          '</div>' +
          '<button type="button" class="btn btn-primary" id="seqNextBtn">' +
            (isLast ? t(lang, 'finishDish') : t(lang, 'nextQuestion')) +
          '</button>' +
        '</div>';

      var nextBtn = doneArea.querySelector('#seqNextBtn');
      if (nextBtn) {
        nextBtn.addEventListener('click', function () {
          stopSpeaking();
          if (isLast) {
            var stars =
              mistakes === 0 && hintsUsed <= 1
                ? 3
                : mistakes <= 2 && hintsUsed <= 3
                  ? 2
                  : 1;
            onComplete({ score: 95 + level * 15 + stars * 10, stars: stars });
          } else {
            playSfx('switch', state.sound);
            stepIdx += 1;
            prepareRound();
            renderRound(true);
          }
        });
      }
    }

    container.appendChild(card);
  }

  prepareRound();
  renderRound(true);
}

/* =========================================================================
   4. 🏮 廟街點燈陣 · Night-Market Lantern Flip (mountLanternsGame)
   Lights-Out Variant with Exact GF(2) Linear-Algebra Hint Solver
   ========================================================================= */

function applyLanternToggle(grid, size, r, c) {
  var dirs = [
    [0, 0],
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1]
  ];
  for (var i = 0; i < dirs.length; i++) {
    var nr = r + dirs[i][0];
    var nc = c + dirs[i][1];
    if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
      grid[nr][nc] = !grid[nr][nc];
    }
  }
}

function cloneBoolGrid(grid) {
  return grid.map(function (row) {
    return row.slice();
  });
}

function countLitCells(grid) {
  var lit = 0;
  for (var r = 0; r < grid.length; r++) {
    for (var c = 0; c < grid[r].length; c++) {
      if (grid[r][c]) lit += 1;
    }
  }
  return lit;
}

function generateFreshLanternBoard(state, level) {
  var size = level === 2 ? 4 : 3;
  var moveCount = level === 0 ? 2 : level === 1 ? 3 : 4;
  var allCoords = [];
  for (var r = 0; r < size; r++) {
    for (var c = 0; c < size; c++) {
      allCoords.push(r + ',' + c);
    }
  }

  var bestBoard = null;
  for (var attempt = 0; attempt < 220; attempt++) {
    var pickedMoves = shuffleList(allCoords).slice(0, moveCount).sort();
    var grid = [];
    for (var gr = 0; gr < size; gr++) {
      var row = [];
      for (var gc = 0; gc < size; gc++) row.push(true);
      grid.push(row);
    }
    for (var m = 0; m < pickedMoves.length; m++) {
      var parts = pickedMoves[m].split(',');
      applyLanternToggle(grid, size, Number(parts[0]), Number(parts[1]));
    }

    var totalCells = size * size;
    var litNow = countLitCells(grid);
    if (litNow >= totalCells) continue;

    var bits = '';
    for (var br = 0; br < size; br++) {
      for (var bc = 0; bc < size; bc++) {
        bits += grid[br][bc] ? '1' : '0';
      }
    }
    var sig = 'lan_' + size + 'x' + size + '_m' + moveCount + '_' + bits;
    var candidate = {
      sig: sig,
      size: size,
      moveCount: moveCount,
      initialGrid: grid,
      generatorMoves: pickedMoves
    };

    if (!hasSeenSignature(state, 'lantern_sigs', sig)) {
      markSeenSignature(state, 'lantern_sigs', sig, 400);
      return candidate;
    }
    if (!bestBoard) bestBoard = candidate;
  }

  if (bestBoard) {
    markSeenSignature(state, 'lantern_sigs', bestBoard.sig, 400);
  }
  return bestBoard;
}

export function mountLanternsGame(ctx) {
  var container = ctx.container;
  var state = ctx.state;
  var onBack = ctx.onBack;
  var onComplete = ctx.onComplete;
  var onLevelChange = ctx.onLevelChange;

  var lang = state.lang;
  var zh = lang !== 'en';
  var level = resolveGameLevel(state, 'lanterns');
  var gameMeta = resolveGameMeta(
    'lanterns',
    '🏮',
    '廟街點燈陣',
    'Night-Market Lanterns'
  );

  var totalSteps = 2;
  var boards = [
    generateFreshLanternBoard(state, level),
    generateFreshLanternBoard(state, level)
  ];
  var timers = createTimerBag();

  var stepIdx = 0;
  var grid = [];
  var remainingMovesSet = new Set();
  var activeHintCell = null;
  var moveCounter = 0;
  var totalHints = 0;
  var totalExtraMoves = 0;
  var boardSolved = false;

  function loadCurrentBoard() {
    var b = boards[stepIdx];
    grid = cloneBoolGrid(b.initialGrid);
    remainingMovesSet = new Set(b.generatorMoves);
    activeHintCell = null;
    moveCounter = 0;
    boardSolved = false;
  }

  function handleBack() {
    timers.clearAll();
    stopSpeaking();
    onBack();
  }

  function handleLevelChange(nextLvl) {
    timers.clearAll();
    stopSpeaking();
    onLevelChange(nextLvl);
  }

  function triggerHint() {
    if (boardSolved) return;
    var arr = Array.from(remainingMovesSet);
    if (arr.length === 0) return;

    if (!activeHintCell || !remainingMovesSet.has(activeHintCell)) {
      activeHintCell = arr[0];
      totalHints += 1;
    }
    var coords = activeHintCell.split(',');
    var hr = Number(coords[0]) + 1;
    var hc = Number(coords[1]) + 1;
    playSfx('switch', state.sound);
    notifyStageBaoBo(
      'gentle',
      lang,
      0,
      zh
        ? '💡 阿喵指路：輕撳金色光圈嗰盞燈籠（第 ' + hr + ' 行、第 ' + hc + ' 列），就離全亮近一步喵！（仲差 ' + remainingMovesSet.size + ' 步）'
        : '💡 Mochi Guide: Tap the glowing ring at Row ' + hr + ', Col ' + hc + ' — ' + remainingMovesSet.size + ' optimal step(s) left!'
    );
    renderBoard(false);
  }

  function handleCellTap(r, c) {
    if (boardSolved) return;
    var b = boards[stepIdx];
    var key = r + ',' + c;
    applyLanternToggle(grid, b.size, r, c);
    moveCounter += 1;

    // Exact GF(2) commutative toggle tracking
    if (remainingMovesSet.has(key)) {
      remainingMovesSet.delete(key);
    } else {
      remainingMovesSet.add(key);
      totalExtraMoves += 1;
    }

    if (activeHintCell === key) {
      activeHintCell = null;
    }

    var totalCells = b.size * b.size;
    var litNow = countLitCells(grid);

    if (litNow === totalCells) {
      boardSolved = true;
      playSfx('correct', state.sound);
      notifyStageBaoBo(
        'correct',
        lang,
        0,
        zh
          ? '🏮 廟街 ' + totalCells + ' 盞大紅燈籠全部點亮晒！星光熠熠超靚喵！'
          : '🏮 All ' + totalCells + ' night-market lanterns are glowing bright! Spectacular!'
      );
    } else {
      playSfx('flip', state.sound);
      var leftCells = totalCells - litNow;
      notifyStageBaoBo(
        'intro',
        lang,
        0,
        zh
          ? '✨ 已點亮 ' + litNow + ' / ' + totalCells + ' 盞燈籠（仲有 ' + leftCells + ' 盞未亮），卡關隨時撳「💡 阿喵指路」喵～'
          : '✨ ' + litNow + ' / ' + totalCells + ' lanterns lit (' + leftCells + ' still dim) — tap 💡 Hint anytime!'
      );
    }

    renderBoard(false);
  }

  function renderLanternCellContent(isLit, isHinted, cellSizePx) {
    if (isLit) {
      return (
        '<svg width="' + cellSizePx + '" height="' + cellSizePx + '" viewBox="0 0 64 64" aria-hidden="true">' +
          '<circle cx="32" cy="32" r="28" fill="rgba(251,191,36,0.28)"/>' +
          '<rect x="24" y="8" width="16" height="5" rx="2" fill="#F59E0B"/>' +
          '<ellipse cx="32" cy="32" rx="20" ry="18" fill="#EF4444" stroke="#FBBF24" stroke-width="2.6"/>' +
          '<ellipse cx="32" cy="32" rx="11" ry="17" fill="none" stroke="#FDE68A" stroke-width="1.6"/>' +
          '<circle cx="32" cy="32" r="6" fill="#FEF08A"/>' +
          '<rect x="25" y="49" width="14" height="4" rx="1.5" fill="#F59E0B"/>' +
          '<line x1="29" y1="53" x2="29" y2="60" stroke="#FBBF24" stroke-width="2"/>' +
          '<line x1="35" y1="53" x2="35" y2="60" stroke="#FBBF24" stroke-width="2"/>' +
        '</svg>' +
        '<span style="font-size:0.74rem;font-weight:900;color:#FEF3C7;">' +
          (isHinted ? (zh ? '🐾 撳呢盞' : '🐾 Tap!') : (zh ? '亮 ON' : 'LIT')) +
        '</span>'
      );
    }
    return (
      '<svg width="' + cellSizePx + '" height="' + cellSizePx + '" viewBox="0 0 64 64" aria-hidden="true">' +
        '<rect x="24" y="9" width="16" height="5" rx="2" fill="#64748B"/>' +
        '<ellipse cx="32" cy="32" rx="19" ry="17" fill="#334155" stroke="#64748B" stroke-width="2.2"/>' +
        '<ellipse cx="32" cy="32" rx="10" ry="16" fill="none" stroke="#475569" stroke-width="1.4"/>' +
        '<rect x="25" y="48" width="14" height="4" rx="1.5" fill="#64748B"/>' +
      '</svg>' +
      '<span style="font-size:0.74rem;font-weight:800;color:#94A3B8;">' +
        (isHinted ? (zh ? '🐾 撳呢盞' : '🐾 Tap!') : (zh ? '暗 OFF' : 'DIM')) +
      '</span>'
    );
  }

  function renderBoard(withIntro) {
    container.innerHTML = '';
    var b = boards[stepIdx];
    var totalCells = b.size * b.size;
    var litNow = countLitCells(grid);

    var extraTools =
      '<button type="button" class="chip-btn" id="lanTopHintBtn">' +
      (zh ? '💡 阿喵指路' : '💡 Hint') +
      '</button>';

    renderStageHeader({
      container: container,
      gameMeta: gameMeta,
      lang: lang,
      level: level,
      onChangeLevel: handleLevelChange,
      onBack: handleBack,
      stepIndex: stepIdx,
      totalSteps: totalSteps,
      extraRightHtml: extraTools
    });

    var topHintBtn = container.querySelector('#lanTopHintBtn');
    if (topHintBtn) {
      topHintBtn.addEventListener('click', triggerHint);
    }

    if (withIntro) {
      notifyStageBaoBo(
        'intro',
        lang,
        0,
        zh
          ? '🏮 第 ' + (stepIdx + 1) + ' 陣（最少 ' + b.moveCount + ' 步可破）：輕撳一盞燈籠會同時切換「佢同上下左右鄰居」，令全場點亮就贏喵！'
          : '🏮 Board ' + (stepIdx + 1) + ' (solvable in ' + b.moveCount + ' taps): Tapping a lantern flips IT + up/down/left/right neighbors. Light ALL lanterns!'
      );
    }

    var cellIconSize = b.size === 4 ? 44 : 52;
    var gridCellsHtml = '';
    for (var r = 0; r < b.size; r++) {
      for (var c = 0; c < b.size; c++) {
        var key = r + ',' + c;
        var isLit = grid[r][c];
        var isHinted = activeHintCell === key && !boardSolved;
        var bgStyle = isLit
          ? 'linear-gradient(145deg,#7C2D12,#B45309)'
          : 'linear-gradient(145deg,#1E293B,#0F172A)';
        var borderStyle = isHinted
          ? '3.5px solid #FACC15'
          : isLit
            ? '2.5px solid #FBBF24'
            : '2px solid #475569';
        var shadowStyle = isHinted
          ? '0 0 0 4px rgba(250,204,21,0.45), 0 6px 14px rgba(0,0,0,0.35)'
          : isLit
            ? '0 0 14px rgba(251,191,36,0.42)'
            : 'inset 0 2px 6px rgba(0,0,0,0.45)';

        gridCellsHtml +=
          '<button type="button" class="lan-cell-btn" data-r="' + r + '" data-c="' + c + '" ' +
          (boardSolved ? 'disabled ' : '') +
          'style="background:' + bgStyle + ';border:' + borderStyle + ';box-shadow:' + shadowStyle + ';border-radius:16px;padding:0.45rem 0.3rem;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;cursor:' +
          (boardSolved ? 'default' : 'pointer') +
          ';min-height:' + (b.size === 4 ? '78px' : '92px') + ';" ' +
          'aria-label="' + (zh ? '第' + (r + 1) + '行第' + (c + 1) + '列燈籠' : 'Row ' + (r + 1) + ' Col ' + (c + 1) + ' lantern') + '">' +
            renderLanternCellContent(isLit, isHinted, cellIconSize) +
          '</button>';
      }
    }

    var card = document.createElement('div');
    card.className = 'card';
    card.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.65rem;">' +
        '<span class="news-tag">' +
          (zh
            ? '🏮 第 ' + (stepIdx + 1) + ' / ' + totalSteps + ' 陣 · ' + b.size + '×' + b.size + ' 廟街燈棚'
            : '🏮 Board ' + (stepIdx + 1) + ' / ' + totalSteps + ' · ' + b.size + '×' + b.size + ' Night Market') +
        '</span>' +
        '<div style="display:flex;gap:0.45rem;flex-wrap:wrap;">' +
          '<button type="button" class="chip-btn" id="lanResetBtn" ' + (boardSolved || moveCounter === 0 ? 'disabled' : '') + '>' +
            (zh ? '↺ 重設此局' : '↺ Reset') +
          '</button>' +
          '<button type="button" class="chip-btn" id="lanCardHintBtn" ' + (boardSolved ? 'disabled' : '') + '>' +
            (zh ? '💡 阿喵指路' : '💡 Hint') +
          '</button>' +
        '</div>' +
      '</div>' +

      '<p style="margin:0 0 0.65rem 0;font-size:0.93rem;font-weight:800;color:#475569;text-align:center;">' +
        (zh
          ? '👆 輕撳任何燈籠會切換「自己＋上下左右」明暗，目標係點亮全部 ' + totalCells + ' 盞燈籠！'
          : '👆 Tap any lantern to flip IT + its 4 up/down/left/right neighbors — light up ALL ' + totalCells + ' lanterns!') +
      '</p>' +

      // Starry Temple Street Night Market Canopy
      '<div style="background:radial-gradient(circle at 50% 15%,#283566,#111827);border:3px solid #D97706;border-radius:22px;padding:1rem;margin-bottom:0.8rem;box-shadow:0 8px 20px rgba(15,23,42,0.28);">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.45rem;margin-bottom:0.8rem;color:#FEF3C7;font-weight:900;font-size:0.92rem;">' +
          '<span>🌟 ' + (zh ? '已點亮：' + litNow + ' / ' + totalCells + ' 盞' : 'Lit: ' + litNow + ' / ' + totalCells) + '</span>' +
          '<span style="color:#FDE68A;">' +
            (zh ? '步數：' + moveCounter + '（參考 ' + b.moveCount + ' 步）' : 'Moves: ' + moveCounter + ' (Par ' + b.moveCount + ')') +
          '</span>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(' + b.size + ',1fr);gap:' + (b.size === 4 ? '0.5rem' : '0.65rem') + ';max-width:340px;margin:0 auto;">' +
          gridCellsHtml +
        '</div>' +
      '</div>' +

      '<div id="lanDoneArea"></div>';

    var resetBtn = card.querySelector('#lanResetBtn');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        if (boardSolved) return;
        loadCurrentBoard();
        playSfx('tap', state.sound);
        notifyStageBaoBo(
          'gentle',
          lang,
          0,
          zh ? '↺ 已還原呢一陣初始燈籠，慢慢睇準位置再點燈喵！' : '↺ Board reset to its starting state — take your time!'
        );
        renderBoard(false);
      });
    }

    var cardHintBtn = card.querySelector('#lanCardHintBtn');
    if (cardHintBtn) {
      cardHintBtn.addEventListener('click', triggerHint);
    }

    var cellBtns = card.querySelectorAll('.lan-cell-btn');
    for (var i = 0; i < cellBtns.length; i++) {
      (function (btnEl) {
        btnEl.addEventListener('click', function () {
          var rr = Number(btnEl.getAttribute('data-r'));
          var cc = Number(btnEl.getAttribute('data-c'));
          handleCellTap(rr, cc);
        });
      })(cellBtns[i]);
    }

    var doneArea = card.querySelector('#lanDoneArea');
    if (boardSolved && doneArea) {
      var isLast = stepIdx + 1 >= totalSteps;
      doneArea.innerHTML =
        '<div style="margin-top:0.75rem;background:#ECFDF5;border:2px solid #10B981;border-radius:16px;padding:0.9rem;text-align:center;">' +
          '<div style="font-weight:900;color:#065F46;font-size:1.05rem;margin-bottom:0.4rem;">' +
            '🏮 ' + escHtml(randomPraise(lang)) +
          '</div>' +
          '<button type="button" class="btn btn-primary" id="lanNextBtn">' +
            (isLast ? t(lang, 'finishDish') : t(lang, 'nextQuestion')) +
          '</button>' +
        '</div>';

      var nextBtn = doneArea.querySelector('#lanNextBtn');
      if (nextBtn) {
        nextBtn.addEventListener('click', function () {
          stopSpeaking();
          if (isLast) {
            var stars =
              totalHints <= 1 && totalExtraMoves <= 2
                ? 3
                : totalHints <= 3 && totalExtraMoves <= 6
                  ? 2
                  : 1;
            onComplete({ score: 100 + level * 15 + stars * 10, stars: stars });
          } else {
            playSfx('switch', state.sound);
            stepIdx += 1;
            loadCurrentBoard();
            renderBoard(true);
          }
        });
      }
    }

    container.appendChild(card);
  }

  loadCurrentBoard();
  renderBoard(true);
}

/* =========================================================================
   5. 🪞 滿洲窗花對稱畫 · Stained-Glass Symmetry (mountSymmetryGame)
   Cantonese Manchurian Stained-Glass Windows across a Golden Mirror Axis
   ========================================================================= */

var STAINED_GLASS_PALETTE = [
  {
    code: 0,
    zh: '🧽 抹走',
    en: '🧽 Erase',
    bg: 'linear-gradient(135deg,#F8FAFC,#E2E8F0)',
    border: '#CBD5E1',
    glyph: '·',
    glyphColor: '#94A3B8'
  },
  {
    code: 1,
    zh: '🔴 胭脂紅',
    en: '🔴 Crimson',
    bg: 'linear-gradient(135deg,#FB7185,#BE123C)',
    border: '#881337',
    glyph: '❖',
    glyphColor: '#FFE4E6'
  },
  {
    code: 2,
    zh: '🟡 琥珀金',
    en: '🟡 Amber',
    bg: 'linear-gradient(135deg,#FDE047,#D97706)',
    border: '#92400E',
    glyph: '✦',
    glyphColor: '#FEFCE8'
  },
  {
    code: 3,
    zh: '🟢 翡翠綠',
    en: '🟢 Jade',
    bg: 'linear-gradient(135deg,#34D399,#047857)',
    border: '#064E3B',
    glyph: '✿',
    glyphColor: '#ECFDF5'
  }
];

function getSymmetrySpec(level) {
  if (level === 0) {
    return { halfCols: 3, rows: 5, colorCount: 1, minColored: 6, maxColored: 9 };
  }
  if (level === 1) {
    return { halfCols: 3, rows: 6, colorCount: 2, minColored: 7, maxColored: 10 };
  }
  return { halfCols: 4, rows: 6, colorCount: 3, minColored: 9, maxColored: 12 };
}

function generateFreshSymmetryWindow(state, level) {
  var spec = getSymmetrySpec(level);
  var allSlots = [];
  for (var r = 0; r < spec.rows; r++) {
    for (var c = 0; c < spec.halfCols; c++) {
      allSlots.push([r, c]);
    }
  }

  var bestWin = null;
  for (var attempt = 0; attempt < 220; attempt++) {
    var coloredTarget =
      spec.minColored + Math.floor(Math.random() * (spec.maxColored - spec.minColored + 1));

    var leftGrid = [];
    for (var rr = 0; rr < spec.rows; rr++) {
      var row = [];
      for (var cc = 0; cc < spec.halfCols; cc++) row.push(0);
      leftGrid.push(row);
    }

    // Ensure at least 2 panes touch the central mirror axis (col = halfCols - 1) for authentic window anchor!
    var axisRows = shuffleList(
      allSlots.filter(function (rc) {
        return rc[1] === spec.halfCols - 1;
      })
    );
    var otherSlots = shuffleList(
      allSlots.filter(function (rc) {
        return rc[1] !== spec.halfCols - 1;
      })
    );
    var chosenCoords = axisRows.slice(0, 2).concat(
      shuffleList(axisRows.slice(2).concat(otherSlots)).slice(0, coloredTarget - 2)
    );

    for (var i = 0; i < chosenCoords.length; i++) {
      var pr = chosenCoords[i][0];
      var pc = chosenCoords[i][1];
      // Guarantee every available stained-glass color appears on multi-color levels
      var colCode =
        i < spec.colorCount
          ? i + 1
          : 1 + Math.floor(Math.random() * spec.colorCount);
      leftGrid[pr][pc] = colCode;
    }

    var sigParts = [];
    for (var sr = 0; sr < spec.rows; sr++) {
      sigParts.push(leftGrid[sr].join(''));
    }
    var sig = 'sym_L' + level + '_' + sigParts.join('-');
    var candidate = {
      sig: sig,
      halfCols: spec.halfCols,
      rows: spec.rows,
      colorCount: spec.colorCount,
      coloredTarget: chosenCoords.length,
      leftGrid: leftGrid
    };

    if (!hasSeenSignature(state, 'symmetry_sigs', sig)) {
      markSeenSignature(state, 'symmetry_sigs', sig, 400);
      return candidate;
    }
    if (!bestWin) bestWin = candidate;
  }

  if (bestWin) {
    markSeenSignature(state, 'symmetry_sigs', bestWin.sig, 400);
  }
  return bestWin;
}

export function mountSymmetryGame(ctx) {
  var container = ctx.container;
  var state = ctx.state;
  var onBack = ctx.onBack;
  var onComplete = ctx.onComplete;
  var onLevelChange = ctx.onLevelChange;

  var lang = state.lang;
  var zh = lang !== 'en';
  var level = resolveGameLevel(state, 'symmetry');
  var gameMeta = resolveGameMeta(
    'symmetry',
    '🪞',
    '滿洲窗花對稱畫',
    'Stained-Glass Symmetry'
  );

  var totalSteps = 2;
  var windows = [
    generateFreshSymmetryWindow(state, level),
    generateFreshSymmetryWindow(state, level)
  ];
  var timers = createTimerBag();

  var stepIdx = 0;
  var rightGrid = [];
  var activeBrush = 1;
  var lastHintedCoord = null;
  var totalHints = 0;
  var windowSolved = false;

  function expectedRightColor(win, r, rc) {
    // rc = 0 is adjacent to central mirror axis, mirroring leftGrid[r][halfCols - 1]
    return win.leftGrid[r][win.halfCols - 1 - rc];
  }

  function initWindowState() {
    var win = windows[stepIdx];
    rightGrid = [];
    for (var r = 0; r < win.rows; r++) {
      var row = [];
      for (var c = 0; c < win.halfCols; c++) row.push(0);
      rightGrid.push(row);
    }
    activeBrush = 1;
    lastHintedCoord = null;
    windowSolved = false;
  }

  function computeSymmetryStatus(win) {
    var matchedColored = 0;
    var wrongExtra = 0;
    for (var r = 0; r < win.rows; r++) {
      for (var rc = 0; rc < win.halfCols; rc++) {
        var exp = expectedRightColor(win, r, rc);
        var cur = rightGrid[r][rc];
        if (exp > 0) {
          if (cur === exp) matchedColored += 1;
        } else if (cur !== 0) {
          wrongExtra += 1;
        }
      }
    }
    return {
      matchedColored: matchedColored,
      totalColored: win.coloredTarget,
      wrongExtra: wrongExtra,
      complete: matchedColored === win.coloredTarget && wrongExtra === 0
    };
  }

  function handleBack() {
    timers.clearAll();
    stopSpeaking();
    onBack();
  }

  function handleLevelChange(nextLvl) {
    timers.clearAll();
    stopSpeaking();
    onLevelChange(nextLvl);
  }

  function triggerHint() {
    if (windowSolved) return;
    var win = windows[stepIdx];
    var targetCell = null;

    // First look for an unpainted or wrong-colored target stained-glass cell
    for (var r = 0; r < win.rows && !targetCell; r++) {
      for (var rc = 0; rc < win.halfCols; rc++) {
        var exp = expectedRightColor(win, r, rc);
        if (exp > 0 && rightGrid[r][rc] !== exp) {
          targetCell = { r: r, rc: rc, exp: exp };
          break;
        }
      }
    }
    // Otherwise fix any stray painted blank cell
    if (!targetCell) {
      for (var r2 = 0; r2 < win.rows && !targetCell; r2++) {
        for (var rc2 = 0; rc2 < win.halfCols; rc2++) {
          var exp2 = expectedRightColor(win, r2, rc2);
          if (exp2 === 0 && rightGrid[r2][rc2] !== 0) {
            targetCell = { r: r2, rc: rc2, exp: 0 };
            break;
          }
        }
      }
    }
    if (!targetCell) return;

    totalHints += 1;
    rightGrid[targetCell.r][targetCell.rc] = targetCell.exp;
    lastHintedCoord = targetCell.r + ',' + targetCell.rc;
    if (targetCell.exp > 0) {
      activeBrush = targetCell.exp;
    }

    var st = computeSymmetryStatus(win);
    if (st.complete) {
      windowSolved = true;
      playSfx('correct', state.sound);
      notifyStageBaoBo(
        'correct',
        lang,
        0,
        zh
          ? '🪞 左右滿洲窗花完全對稱，陽光透入嚟五彩繽紛超靚喵！'
          : '🪞 Perfect symmetry! Sunlight shines brilliantly through your Manchurian window!'
      );
    } else {
      playSfx('switch', state.sound);
      var colMeta = STAINED_GLASS_PALETTE[targetCell.exp];
      notifyStageBaoBo(
        'gentle',
        lang,
        0,
        zh
          ? '💡 阿喵幫你鑲好咗第 ' + (targetCell.r + 1) + ' 行一格（' + colMeta.zh + '）！記住越近中軸嘅格對返越近中軸喵～'
          : '💡 Mochi painted 1 pane on Row ' + (targetCell.r + 1) + ' (' + colMeta.en + ')! Panes near the gold axis mirror right across it~'
      );
    }
    renderWindow(false);
  }

  function handleRightPaneTap(r, rc) {
    if (windowSolved) return;
    var win = windows[stepIdx];
    var curVal = rightGrid[r][rc];
    if (activeBrush === 0) {
      rightGrid[r][rc] = 0;
    } else if (curVal === activeBrush) {
      rightGrid[r][rc] = 0;
    } else {
      rightGrid[r][rc] = activeBrush;
    }
    lastHintedCoord = null;

    var st = computeSymmetryStatus(win);
    if (st.complete) {
      windowSolved = true;
      playSfx('correct', state.sound);
      notifyStageBaoBo(
        'correct',
        lang,
        0,
        zh
          ? '🎉 太精緻喇！整扇嶺南滿洲窗花左右完美對稱喵！'
          : '🎉 Exquisite! Every stained-glass pane mirrors the left side!'
      );
    } else if (st.matchedColored === st.totalColored && st.wrongExtra > 0) {
      playSfx('gentle', state.sound);
      notifyStageBaoBo(
        'gentle',
        lang,
        0,
        zh
          ? '😊 彩色格鑲齊晒喇，不過仲有 ' + st.wrongExtra + ' 格多塗咗顏色，輕撳抹走佢就完工喵！'
          : '😊 All colored panes match, just erase ' + st.wrongExtra + ' extra painted pane(s) to finish!'
      );
    } else {
      playSfx('tap', state.sound);
    }

    renderWindow(false);
  }

  function renderPaneCellHtml(colorCode, isEditable, r, rc, isHinted, paneHeightPx) {
    var pal = STAINED_GLASS_PALETTE[colorCode] || STAINED_GLASS_PALETTE[0];
    var borderSpec = isHinted
      ? '3px solid #FACC15'
      : '2px solid ' + (isEditable ? '#78350F' : '#57361A');
    var extraShadow = isHinted
      ? 'box-shadow:0 0 0 3px rgba(250,204,21,0.55);'
      : colorCode > 0
        ? 'box-shadow:inset 0 2px 4px rgba(255,255,255,0.45);'
        : '';

    if (!isEditable) {
      return (
        '<div style="height:' + paneHeightPx + 'px;background:' + pal.bg + ';border:' + borderSpec + ';border-radius:8px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:1.05rem;color:' + pal.glyphColor + ';' + extraShadow + '">' +
          pal.glyph +
        '</div>'
      );
    }
    return (
      '<button type="button" class="sym-right-pane" data-r="' + r + '" data-rc="' + rc + '" ' +
      (windowSolved ? 'disabled ' : '') +
      'style="height:' + paneHeightPx + 'px;width:100%;background:' + pal.bg + ';border:' + borderSpec + ';border-radius:8px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:1.05rem;color:' + pal.glyphColor + ';cursor:' + (windowSolved ? 'default' : 'pointer') + ';padding:0;' + extraShadow + '" ' +
      'aria-label="' + (zh ? '右窗第' + (r + 1) + '行第' + (rc + 1) + '格' : 'Right pane Row ' + (r + 1) + ' Col ' + (rc + 1)) + '">' +
        pal.glyph +
      '</button>'
    );
  }

  function renderWindow(withIntro) {
    container.innerHTML = '';
    var win = windows[stepIdx];
    var st = computeSymmetryStatus(win);
    var paneH = win.halfCols === 4 ? 42 : 46;

    var extraTools =
      '<button type="button" class="chip-btn" id="symTopHintBtn">' +
      t(lang, 'hintBtn') +
      '</button>';

    renderStageHeader({
      container: container,
      gameMeta: gameMeta,
      lang: lang,
      level: level,
      onChangeLevel: handleLevelChange,
      onBack: handleBack,
      stepIndex: stepIdx,
      totalSteps: totalSteps,
      extraRightHtml: extraTools
    });

    var topHintBtn = container.querySelector('#symTopHintBtn');
    if (topHintBtn) {
      topHintBtn.addEventListener('click', triggerHint);
    }

    if (withIntro) {
      notifyStageBaoBo(
        'intro',
        lang,
        0,
        zh
          ? '🪞 第 ' + (stepIdx + 1) + ' 扇滿洲窗：以中間金線為鏡面，喺右邊鑲返對稱嘅彩色玻璃（共 ' + win.coloredTarget + ' 格）喵！'
          : '🪞 Window ' + (stepIdx + 1) + ': Mirror all ' + win.coloredTarget + ' stained-glass panes across the central gold axis onto the right side!'
      );
    }

    // Build Palette Brush Selector
    var brushButtonsHtml = '';
    var brushOrder = [];
    for (var cIdx = 1; cIdx <= win.colorCount; cIdx++) brushOrder.push(cIdx);
    brushOrder.push(0); // Erase

    for (var bi = 0; bi < brushOrder.length; bi++) {
      var bCode = brushOrder[bi];
      var bMeta = STAINED_GLASS_PALETTE[bCode];
      var isSelected = activeBrush === bCode;
      brushButtonsHtml +=
        '<button type="button" class="sym-brush-btn" data-brush="' + bCode + '" ' +
        (windowSolved ? 'disabled ' : '') +
        'style="background:' + (isSelected ? '#FEF3C7' : '#FFFFFF') + ';border:' + (isSelected ? '2.5px solid #D97706' : '1.5px solid #CBD5E1') + ';border-radius:999px;padding:0.36rem 0.8rem;font-weight:900;font-size:0.88rem;color:#1E293B;cursor:' + (windowSolved ? 'default' : 'pointer') + ';box-shadow:' + (isSelected ? '0 2px 0 #B45309' : 'none') + ';">' +
          (zh ? bMeta.zh : bMeta.en) +
          (isSelected ? (zh ? ' ✓' : ' ✓') : '') +
        '</button>';
    }

    // Build Left & Right Window Grids
    var leftCellsHtml = '';
    var rightCellsHtml = '';
    for (var r = 0; r < win.rows; r++) {
      for (var lc = 0; lc < win.halfCols; lc++) {
        leftCellsHtml += renderPaneCellHtml(win.leftGrid[r][lc], false, r, lc, false, paneH);
      }
      for (var rc = 0; rc < win.halfCols; rc++) {
        var isHinted = lastHintedCoord === r + ',' + rc && !windowSolved;
        rightCellsHtml += renderPaneCellHtml(rightGrid[r][rc], true, r, rc, isHinted, paneH);
      }
    }

    var pillText = zh
      ? '已對稱 ' + st.matchedColored + ' / ' + st.totalColored + ' 格' + (st.wrongExtra > 0 ? '（多塗 ' + st.wrongExtra + ' 格）' : '')
      : 'Mirrored ' + st.matchedColored + ' / ' + st.totalColored + (st.wrongExtra > 0 ? ' (+' + st.wrongExtra + ' extra)' : '');

    var card = document.createElement('div');
    card.className = 'card';
    card.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.65rem;">' +
        '<span class="news-tag">' +
          (zh
            ? '🪞 第 ' + (stepIdx + 1) + ' / ' + totalSteps + ' 扇 · ' + (win.halfCols * 2) + '×' + win.rows + ' 滿洲窗'
            : '🪞 Window ' + (stepIdx + 1) + ' / ' + totalSteps + ' · ' + (win.halfCols * 2) + '×' + win.rows + ' Frame') +
        '</span>' +
        '<div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">' +
          '<span style="background:#FFFBEB;border:1.5px solid #F59E0B;border-radius:999px;padding:0.2rem 0.7rem;font-weight:900;font-size:0.86rem;color:#92400E;">' +
            escHtml(pillText) +
          '</span>' +
          '<button type="button" class="chip-btn" id="symClearBtn" ' + (windowSolved ? 'disabled' : '') + '>' +
            (zh ? '↺ 清空右窗' : '↺ Clear') +
          '</button>' +
          '<button type="button" class="chip-btn" id="symCardHintBtn" ' + (windowSolved ? 'disabled' : '') + '>' +
            t(lang, 'hintBtn') +
          '</button>' +
        '</div>' +
      '</div>' +

      // Color Brush Bar
      '<div style="display:flex;justify-content:center;align-items:center;gap:0.45rem;flex-wrap:wrap;margin-bottom:0.75rem;">' +
        '<span style="font-size:0.86rem;font-weight:800;color:#475569;">' +
          (zh ? '🎨 玻璃畫筆：' : '🎨 Glass Brush:') +
        '</span>' +
        brushButtonsHtml +
      '</div>' +

      // Carved Cantonese Teakwood Window Frame
      '<div style="background:linear-gradient(180deg,#4A2C11,#361E09);border:4px solid #241304;border-radius:20px;padding:0.85rem 0.7rem;margin-bottom:0.75rem;box-shadow:0 6px 16px rgba(36,19,4,0.28);">' +
        '<div style="display:flex;justify-content:space-between;padding:0 0.35rem 0.45rem;color:#FDE68A;font-size:0.8rem;font-weight:900;">' +
          '<span>◀ ' + (zh ? '左窗參考花樣' : 'Left Reference') + '</span>' +
          '<span style="color:#FBBF24;">✨ ' + (zh ? '對稱鏡軸' : 'Mirror Axis') + ' ✨</span>' +
          '<span>' + (zh ? '右窗輕撳鑲色' : 'Tap Right to Mirror') + ' ▶</span>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 10px 1fr;gap:0.45rem;align-items:stretch;">' +
          '<div style="display:grid;grid-template-columns:repeat(' + win.halfCols + ',1fr);gap:5px;">' +
            leftCellsHtml +
          '</div>' +
          // Golden Vertical Mirror Axis
          '<div style="background:linear-gradient(180deg,#FDE047,#F59E0B,#FDE047);border-radius:999px;box-shadow:0 0 10px rgba(251,191,36,0.75);"></div>' +
          '<div style="display:grid;grid-template-columns:repeat(' + win.halfCols + ',1fr);gap:5px;">' +
            rightCellsHtml +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div id="symDoneArea"></div>';

    var clearBtn = card.querySelector('#symClearBtn');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        if (windowSolved) return;
        for (var r = 0; r < win.rows; r++) {
          for (var rc = 0; rc < win.halfCols; rc++) rightGrid[r][rc] = 0;
        }
        lastHintedCoord = null;
        playSfx('tap', state.sound);
        renderWindow(false);
      });
    }

    var cardHintBtn = card.querySelector('#symCardHintBtn');
    if (cardHintBtn) {
      cardHintBtn.addEventListener('click', triggerHint);
    }

    var brushBtns = card.querySelectorAll('.sym-brush-btn');
    for (var b = 0; b < brushBtns.length; b++) {
      (function (btnEl) {
        btnEl.addEventListener('click', function () {
          if (windowSolved) return;
          activeBrush = Number(btnEl.getAttribute('data-brush'));
          playSfx('tap', state.sound);
          renderWindow(false);
        });
      })(brushBtns[b]);
    }

    var rightPaneBtns = card.querySelectorAll('.sym-right-pane');
    for (var p = 0; p < rightPaneBtns.length; p++) {
      (function (btnEl) {
        btnEl.addEventListener('click', function () {
          var r = Number(btnEl.getAttribute('data-r'));
          var rc = Number(btnEl.getAttribute('data-rc'));
          handleRightPaneTap(r, rc);
        });
      })(rightPaneBtns[p]);
    }

    var doneArea = card.querySelector('#symDoneArea');
    if (windowSolved && doneArea) {
      var isLast = stepIdx + 1 >= totalSteps;
      doneArea.innerHTML =
        '<div style="margin-top:0.65rem;background:#ECFDF5;border:2px solid #10B981;border-radius:16px;padding:0.9rem;text-align:center;">' +
          '<div style="font-weight:900;color:#065F46;font-size:1.05rem;margin-bottom:0.4rem;">' +
            '🪞 ' + escHtml(randomPraise(lang)) +
          '</div>' +
          '<button type="button" class="btn btn-primary" id="symNextBtn">' +
            (isLast ? t(lang, 'finishDish') : t(lang, 'nextQuestion')) +
          '</button>' +
        '</div>';

      var nextBtn = doneArea.querySelector('#symNextBtn');
      if (nextBtn) {
        nextBtn.addEventListener('click', function () {
          stopSpeaking();
          if (isLast) {
            var stars =
              totalHints <= 1
                ? 3
                : totalHints <= 3
                  ? 2
                  : 1;
            onComplete({ score: 100 + level * 15 + stars * 10, stars: stars });
          } else {
            playSfx('switch', state.sound);
            stepIdx += 1;
            initWindowState();
            renderWindow(true);
          }
        });
      }
    }

    container.appendChild(card);
  }

  initWindowState();
  renderWindow(true);
}
