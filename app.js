/* ==========================================================================
   心錨 InnerAnchor V2 — Direct Input, Auto-Classification & Action Plan PWA
   Zero external CDN dependencies | Offline-first | LocalStorage persistence
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY = 'inner_anchor_state_v1';
  const INSTALL_DISMISS_KEY = 'inner_anchor_install_dismissed';

  // --------------------------------------------------------------------------
  // Utilities
  // --------------------------------------------------------------------------
  const uid = () => 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}/${m}/${day}`;
  }

  function formatShortDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).slice(5, 10);
    return `${d.getMonth() + 1}/${d.getDate()}`;
  }

  function daysAgoISO(days) {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return d.toISOString();
  }

  function todayInputValue() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function domainLabel(domain) {
    if (domain === 'family') return '家庭';
    if (domain === 'work') return '職場';
    if (domain === 'self') return '自我';
    return '其他';
  }

  function domainBadgeClass(domain) {
    if (domain === 'family') return 'badge-family';
    if (domain === 'work') return 'badge-work';
    if (domain === 'self') return 'badge-self';
    return 'badge-neutral';
  }

  function moodTone(score) {
    const n = Number(score) || 5;
    if (n <= 3) return { label: '平穩回神', cls: 'badge-calm', color: 'var(--calm)' };
    if (n <= 6) return { label: '緊繃消耗', cls: 'badge-warn', color: 'var(--warn)' };
    if (n <= 8) return { label: '高壓內耗', cls: 'badge-danger', color: 'var(--danger)' };
    return { label: '情緒海嘯', cls: 'badge-danger', color: 'var(--danger)' };
  }

  function drainMeta(score) {
    const n = Number(score) || 5;
    if (n <= 3) return { label: '低消耗', cls: 'badge-calm', color: 'var(--calm)' };
    if (n <= 6) return { label: '中度消耗', cls: 'badge-warn', color: 'var(--warn)' };
    return { label: '高耗警訊', cls: 'badge-danger', color: 'var(--danger)' };
  }

  async function copyText(text, successMsg = '已複製到剪貼簿') {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      showToast(successMsg);
      return true;
    } catch (_) {
      showToast('複製失敗，請長按文字手動複製');
      return false;
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  // --------------------------------------------------------------------------
  // Starter Scripts & Demo State
  // --------------------------------------------------------------------------
  function createStarterScripts() {
    return [
      {
        id: 'scr_fam_care',
        domain: 'family',
        scenario: '家人以「我都是為你好」干涉人生決定',
        gentle: '我知道你是擔心我、希望我過得好，謝謝你提醒。這件事我心裡有自己的評估，等我有需要再跟你討論好嗎？',
        firm: '謝謝你的關心，但這個決定影響的是我自己的生活，我會自己承擔結果，這部分就照我的節奏來。',
        decisive: '我聽到你的想法了，不過這件事我已經決定，之後就不再重複討論了，我們換個輕鬆一點的話題吧。',
        favorite: true,
        custom: false
      },
      {
        id: 'scr_fam_compare',
        domain: 'family',
        scenario: '被拿去跟親戚或別人比較工作／薪水／感情',
        gentle: '每個人走的路跟重視的東西都不太一樣，我現在的步調對我來說剛剛好。',
        firm: '我不喜歡被拿來跟別人比較，這會讓我覺得很有壓力。我們聊彼此最近的生活就好。',
        decisive: '如果接下來都要一直比較誰比較好，那我先去忙我的事，等我們能好好說話時再聊。',
        favorite: false,
        custom: false
      },
      {
        id: 'scr_fam_heat',
        domain: 'family',
        scenario: '對話或通話情緒升溫，不想陷入爭吵循環',
        gentle: '我們現在都講得有點急了，我怕說出傷人的話，先各自休息一下，晚點冷靜再聊。',
        firm: '你現在語氣讓我沒辦法冷靜溝通，我先掛電話（先回房間），等彼此平靜一點我們再談。',
        decisive: '我願意溝通，但不接受用指責或吼叫的方式對話。今天先到這裡，明天再聯絡。',
        favorite: true,
        custom: false
      },
      {
        id: 'scr_fam_privacy',
        domain: 'family',
        scenario: '被追問隱私、存款、感情或生活細節',
        gentle: '最近一切都還穩定，不用替我操心，有好消息一定第一時間跟你說。',
        firm: '財務跟感情我想保留一點自己的隱私空間，這部分我都有好好規劃，放心就好。',
        decisive: '這個問題我之前說過不方便回答，請尊重我的界線，我們聊別的吧。',
        favorite: false,
        custom: false
      },
      {
        id: 'scr_work_urgent',
        domain: 'work',
        scenario: '主管臨時插單，卻沒有調整原本排程',
        gentle: '收到，這個新需求我可以接。目前手上還有原訂任務，想跟你確認一下哪一項需要優先往後移，確保兩邊品質都顧到？',
        firm: '可以處理這項臨時需求，但依目前工時，今天完成這件的話，原本的任務需要順延到明天下午，請確認這樣排程是否 OK？',
        decisive: '我目前的排程已經滿載，如果要插入這個項目，請協助明確指派要暫緩的工作，我才能在合理工時內交付。',
        favorite: true,
        custom: false
      },
      {
        id: 'scr_work_blame',
        domain: 'work',
        scenario: '職場被模糊指責或對方想甩鍋推責',
        gentle: '我們先對齊一下客觀時間軸，避免誤會。上次確認的分工是……我們看看接下來怎麼補齊最快。',
        firm: '針對這個環節，我有保留當時的訊息與交付紀錄，我的部分已依約完成。現在要解決的是下個步驟該由誰接手。',
        decisive: '我可以協助盤點問題，但不承擔不屬於我負責範圍的歸責。建議我們直接依書面紀錄釐清權責。',
        favorite: true,
        custom: false
      },
      {
        id: 'scr_work_afterhours',
        domain: 'work',
        scenario: '下班後或週末收到非緊急工作訊息',
        gentle: '（隔日上班回覆）早安！剛看到訊息，這件事我今天早上優先排進度處理，有更新馬上回報。',
        firm: '目前已經下班，手邊沒有電腦資料。除非影響線上緊急維運，我會在明天上午 9:30 前回覆完整進度。',
        decisive: '非上班時段我會關閉工作通知以維持隔天效率，這項需求我已記下，明天上班時間統一處理。',
        favorite: false,
        custom: false
      },
      {
        id: 'scr_work_colleague',
        domain: 'work',
        scenario: '平級同事口頭拜託「順手幫忙」越界推工作',
        gentle: '我這兩天自己的專案也滿趕的，沒辦法直接幫你做完，不過我可以花 10 分鐘跟你說之前的做法參考。',
        firm: '這個部分超出我目前的負責範圍，加上我手邊排程已滿，沒辦法接手。建議你再跟主管確認支援人力。',
        decisive: '不好意思，我這次沒辦法幫忙處理這項任務。如果有跨組分工需求，請直接由主管排程指派。',
        favorite: false,
        custom: false
      }
    ];
  }

  function createDemoState() {
    const pMom = 'p_demo_mom';
    const pBoss = 'p_demo_boss';
    const pPeer = 'p_demo_peer';

    return {
      meta: {
        version: 2,
        isDemoMode: true,
        theme: 'auto',
        updatedAt: new Date().toISOString()
      },
      profile: {
        nickname: '我',
        motto: '情緒是浪，界線是錨；我不需要背負別人的風暴。',
        personalityTraits: ['高敏感覺察', '責任感強', '重視尊重與公平', '容易事後反芻'],
        coreNeeds: '需要被平等溝通、有獨立做決定的空間、下班後能安心抽離恢復能量。',
        familyContext: '愛家人但也容易因期待與擔心語氣產生內疚感，正在練習「關心收下，控制放回」。',
        workContext: '對工作認真，遇到臨時插單或模糊歸責時容易自責過勞，正在練習留文字紀錄與清楚說不。'
      },
      values: [
        { id: 'val_1', title: '心理平靜優先於討好', why: '勉強答應換來的和平只是把消耗轉嫁給自己。' },
        { id: 'val_2', title: '清晰界線與相互尊重', why: '健康的關係建立在彼此承擔各自課題上。' },
        { id: 'val_3', title: '專業價值不由單一情緒定義', why: '別人的焦慮反映的是對方的狀態，不等於我不夠好。' }
      ],
      triggers: [
        {
          id: 'trg_1',
          domain: 'family',
          title: '嘆氣加上「我都是為你好」',
          reaction: '胸口發悶、瞬間湧上內疚感，忍不住想反駁或屈服。',
          anchor: '擔心是她的情緒，選擇是我的人生；我可以聽見愛，但不用照單全收。'
        },
        {
          id: 'trg_2',
          domain: 'work',
          title: '主管沒問排程就臨時塞急件並語氣急躁',
          reaction: '心跳加快、害怕拒絕會被貼上「不配合」標籤。',
          anchor: '說出排程取捨是專業管理，不是不配合。'
        },
        {
          id: 'trg_3',
          domain: 'self',
          title: '訊息被已讀或對方臉色冷淡',
          reaction: '大腦自動腦補是不是自己做錯了什麼。',
          anchor: '沒有證據前不替別人寫劇本，對方可能只是忙或累。'
        }
      ],
      patterns: [
        {
          id: 'pat_1',
          title: '把別人的不開心當成我的責任',
          loop: '對方皺眉或抱怨 → 急著解釋、道歉或答應超額要求 → 事後委屈內耗。',
          breaker: '停 10 秒問自己：「這是他的情緒課題，還是我的過錯？」'
        },
        {
          id: 'pat_2',
          title: '衝突後在腦中反覆重播對話',
          loop: '一直想剛剛怎麼沒回好 → 越想越累 → 影響睡眠。',
          breaker: '寫進傾訴視窗拿到方案後，就對大腦宣告：「今天復盤結束」。'
        }
      ],
      notes: [
        {
          id: 'note_1',
          domain: 'family',
          title: '少分享未定案細節，相處更輕鬆',
          content: '改採「已決定再告知、不展開細節」，家裡給的焦慮式建議明顯變少。',
          createdAt: daysAgoISO(3)
        },
        {
          id: 'note_2',
          domain: 'work',
          title: '用「排序選擇題」代替硬碰硬',
          content: '請主管決定 A 跟 B 哪個優先，對方反而冷靜下來沒有再硬壓時間。',
          createdAt: daysAgoISO(1)
        }
      ],
      people: [
        {
          id: pMom,
          name: '媽媽',
          domain: 'family',
          relation: '母親',
          drain: 8,
          pattern: '習慣用擔心、嘆氣或舉親戚例子表達關心，容易越界干涉工作與生活選擇。',
          boundaries: [
            '不當場爭論是非對錯，減少無效說服',
            '財務、感情與未定案的工作先保留細節',
            '語氣升高或開始指責時，主動先結束通話'
          ],
          notes: '維持固定但有時間上限的聯絡頻率最穩。',
          interactions: [
            {
              id: 'int_mom_1',
              date: daysAgoISO(2),
              type: '界線守住',
              drain: 4,
              summary: '她又提生活安排時，用溫和版回「我有規劃好，放心」並轉移話題。',
              reflection: '沒有接情緒球，通話 15 分鐘和平結束！'
            }
          ]
        },
        {
          id: pBoss,
          name: '主管 Alex',
          domain: 'work',
          relation: '直屬主管',
          drain: 7,
          pattern: '上層給壓力時容易把焦慮往團隊倒，常在傍晚臨時插單。',
          boundaries: [
            '口頭急單一律補文字確認優先順序與原任務順延',
            '下班後非緊急不秒回，隔日上班優先處理'
          ],
          notes: '給他清楚的選項與時間表，他其實接受度比想像高。',
          interactions: []
        },
        {
          id: pPeer,
          name: '同組同事 小陳',
          domain: 'work',
          relation: '平級同事',
          drain: 6,
          pattern: '常在私訊說「順手幫個小忙」，但後續責任邊界模糊。',
          boundaries: [
            '幫忙前先確認交付範圍與時間上限',
            '屬於對方主責的交付物不代為背書'
          ],
          notes: '公事分工盡量留在公開群組或信件裡。',
          interactions: []
        }
      ],
      conflicts: [
        {
          id: 'cnf_demo_1',
          date: daysAgoISO(5),
          domain: 'family',
          scenarioLabel: '被比較／催促人生進度',
          personId: pMom,
          personName: '媽媽',
          emotions: ['內疚', '煩躁'],
          moodBefore: 8,
          moodAfter: 4,
          fact: '週日通話時，媽媽提到表姊剛升職，問我是不是該換更穩定的工作，還嘆氣說怕我以後辛苦。',
          empathy: '聽到嘆氣與比較會瞬間湧上內疚跟窒息感非常正常，這不代表你的人生走錯了。',
          otherTask: '媽媽對未知的焦慮、以及她習慣用比較來衡量安全感，這是她自己的情緒課題。',
          myTask: '按自己的節奏做職涯評估，不陷入辯解，並在感到壓力時適時切換話題。',
          distortions: ['把對方情緒當成我的責任', '把單一批評等同自我價值'],
          reframe: '媽媽的嘆氣反映的是她對安全感的執著，不代表我不夠好。我可以收下關心，但把焦慮放回給她。',
          scripts: {
            gentle: '媽，我知道你是怕我太累才替我擔心。我現在的步調自己有把握，不用拿我跟別人比啦，我們聊你最近煮的菜好不好？',
            firm: '謝謝你的關心，但每個人重視的生活不一樣，我不喜歡被拿來比較。工作的事我自己評估負責，這題先聊到這。',
            decisive: '媽，每次聊到比較工作我壓力都很大。今天我先去忙了，改天我們能輕鬆聊聊生活再打給你。'
          },
          nextSteps: ['不要試圖舉證反駁「其實我過得很好」，越解釋越容易陷入拉鋸。', '選一則上方話術直接收尾，掛完電話做 60 秒穩壓呼吸。']
        },
        {
          id: 'cnf_demo_2',
          date: daysAgoISO(4),
          domain: 'work',
          scenarioLabel: '臨時插單／加班過勞',
          personId: pBoss,
          personName: '主管 Alex',
          emotions: ['焦慮', '緊繃'],
          moodBefore: 7,
          moodAfter: 3,
          fact: '下午五點半 Alex 突然要一份跨季數據摘要，說明天早會前給比較保險。',
          empathy: '臨下班被塞突發任務會讓人瞬間緊繃，害怕拒絕被貼標籤是很多認真工作者的共同反應。',
          otherTask: '主管臨時承受壓力、沒有提前排程的急迫感，以及專案優先順序決策，是他的管理課題。',
          myTask: '盤點合理工時，用文字拋出「優先級選擇題」，不默默硬吞過勞。',
          distortions: ['應該句式（我應該討好/完美）'],
          reframe: '主動溝通工時與優先級是專業與負責的表現；無底線透支反而傷害長期品質。',
          scripts: {
            gentle: '收到 Alex，這份摘要我可以支援。目前手上還有原訂專案在收尾，想確認這兩項哪一個明天早上最優先？',
            firm: '這份數據摘要約需 3 小時。如果今晚先處理摘要，原本的專案進度會順延到明天下午，請確認這樣調整是否 OK？',
            decisive: '今天工時已滿，為確保數據正確，我明天一早優先處理並在中午 12:00 前交付；若早會一定要用，建議先用上週既有數據。'
          },
          nextSteps: ['把回覆改成文字訊息留存紀錄，把「要犧牲哪一項」的決定權交回主管。', '送出後先離開螢幕喝口水，避免盯著對話框焦慮。']
        }
      ],
      moods: [
        { id: 'm_1', date: daysAgoISO(6), domain: 'work', score: 6, tag: '緊繃', note: '同事臨時丟報表，練習守住範圍', source: 'checkin' },
        { id: 'm_2', date: daysAgoISO(5), domain: 'family', score: 8, tag: '內疚煩躁', note: '媽媽通話比較工作（分析前）', source: 'conflict' },
        { id: 'm_3', date: daysAgoISO(5), domain: 'family', score: 4, tag: '慢慢回穩', note: '完成課題分離後降溫', source: 'conflict' },
        { id: 'm_4', date: daysAgoISO(4), domain: 'work', score: 7, tag: '高壓焦慮', note: '傍晚臨時插單（分析前）', source: 'conflict' },
        { id: 'm_5', date: daysAgoISO(4), domain: 'work', score: 3, tag: '冷靜篤定', note: '拋出排序選擇題後順利協調', source: 'conflict' },
        { id: 'm_6', date: daysAgoISO(2), domain: 'family', score: 4, tag: '平穩', note: '通話穩住界線和平結束', source: 'checkin' },
        { id: 'm_7', date: daysAgoISO(1), domain: 'work', score: 3, tag: '踏實', note: '下班準時關工作通知', source: 'checkin' }
      ],
      evidence: [
        {
          id: 'ev_1',
          date: daysAgoISO(4),
          domain: 'work',
          title: '沒焦慮加班，改請主管決定優先順序',
          detail: '面對 5:30 臨時插單，先做 60 秒呼吸再發文字請 Alex 確認排序，對方同意順延原本任務。',
          pinned: true
        },
        {
          id: 'ev_2',
          date: daysAgoISO(2),
          domain: 'family',
          title: '沒被家人的嘆氣拉進內疚感裡',
          detail: '默念「這是她的焦慮，不是我的錯」，溫和收尾後完全沒內耗。',
          pinned: false
        }
      ],
      scripts: createStarterScripts()
    };
  }

  function createEmptyRealState(keepScripts = true, currentTheme = 'auto') {
    return {
      meta: { version: 2, isDemoMode: false, theme: currentTheme, updatedAt: new Date().toISOString() },
      profile: {
        nickname: '我',
        motto: '先穩住呼吸，再守住界線。',
        personalityTraits: [],
        coreNeeds: '',
        familyContext: '',
        workContext: ''
      },
      values: [],
      triggers: [],
      patterns: [],
      notes: [],
      people: [],
      conflicts: [],
      moods: [],
      evidence: [],
      scripts: keepScripts ? createStarterScripts() : []
    };
  }

  // --------------------------------------------------------------------------
  // State & UI
  // --------------------------------------------------------------------------
  let state = loadState();

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDemoState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return createDemoState();
      const base = createEmptyRealState(true, parsed.meta?.theme || 'auto');
      return {
        meta: { ...base.meta, ...(parsed.meta || {}) },
        profile: { ...base.profile, ...(parsed.profile || {}) },
        values: Array.isArray(parsed.values) ? parsed.values : [],
        triggers: Array.isArray(parsed.triggers) ? parsed.triggers : [],
        patterns: Array.isArray(parsed.patterns) ? parsed.patterns : [],
        notes: Array.isArray(parsed.notes) ? parsed.notes : [],
        people: Array.isArray(parsed.people) ? parsed.people : [],
        conflicts: Array.isArray(parsed.conflicts) ? parsed.conflicts : [],
        moods: Array.isArray(parsed.moods) ? parsed.moods : [],
        evidence: Array.isArray(parsed.evidence) ? parsed.evidence : [],
        scripts: Array.isArray(parsed.scripts) ? parsed.scripts : createStarterScripts()
      };
    } catch (_) {
      return createDemoState();
    }
  }

  function saveState() {
    state.meta.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      showToast('本機儲存空間不足，請先匯出 JSON 備份');
    }
    updateChromeStatus();
  }

  const ui = {
    activeTab: 'analyze', // 'analyze' | 'memory' | 'tools'
    composerText: '',
    activeResultId: null, // currently displayed analysis card id
    historyFilter: 'all',
    memorySubTab: 'people', // 'people' | 'me' | 'trend'
    peopleFilter: 'all',
    chartDomain: 'all',
    selectedMoodId: null,
    toolsSubTab: 'breathe', // 'breathe' | 'scripts' | 'data'
    scriptFilter: 'all',
    scriptSearch: '',
    scriptActiveTier: {},
    deferredInstallPrompt: null,
    breatherMode: '4-4-6',
    breatherVibrate: true
  };

  // --------------------------------------------------------------------------
  // Smart Offline Auto-Classification & Action Plan Engine
  // --------------------------------------------------------------------------
  const ROLE_DETECTORS = [
    { regex: /(我媽|老媽|媽媽|母親)/, name: '媽媽', relation: '母親', domain: 'family' },
    { regex: /(我爸|老爸|爸爸|父親)/, name: '爸爸', relation: '父親', domain: 'family' },
    { regex: /(爸媽|父母|家裡人|家人)/, name: '家人', relation: '家人', domain: 'family' },
    { regex: /(婆婆|公公)/, name: '公婆', relation: '姻親長輩', domain: 'family' },
    { regex: /(親戚|長輩|阿姨|姑姑|舅舅|叔叔|阿嬤|阿公)/, name: '親戚長輩', relation: '親戚長輩', domain: 'family' },
    { regex: /(姊姊|姐姐|妹妹|哥哥|弟弟|手足)/, name: '手足', relation: '兄弟姊妹', domain: 'family' },
    { regex: /(老公|老婆|先生|太太|伴侶|男友|女友|另一半)/, name: '伴侶', relation: '伴侶', domain: 'family' },
    { regex: /(直屬主管|主管|老闆|經理|總監|主任|上司)/, name: '主管', relation: '主管', domain: 'work' },
    { regex: /(同事|夥伴|同組|隔壁組)/, name: '同事', relation: '同事', domain: 'work' },
    { regex: /(客戶|業主|廠商)/, name: '客戶', relation: '外部窗口', domain: 'work' },
    { regex: /(前輩|學長|學姊)/, name: '職場前輩', relation: '前輩', domain: 'work' }
  ];

  const LEXICON = {
    family: ['媽', '爸', '父母', '家人', '家裡', '親戚', '長輩', '表姊', '表哥', '姊', '妹', '哥', '弟', '婆', '公公', '老公', '老婆', '回家', '過年', '孝順', '結婚', '催婚', '生小孩', '為你好', '養你', '唸', '碎念', '情勒', '情緒勒索', '搬出去', '住家裡', '相親'],
    work: ['主管', '老闆', '經理', '總監', '同事', '前輩', '客戶', '公司', '職場', '工作', '加班', '下班', '開會', '會議', '簡報', '報表', '專案', '需求', '插單', '急件', '甩鍋', '推責', '黑鍋', '績效', '考績', '離職', '加薪', '請假', '休假', '群組', '訊息', '信件', 'mail', 'deadline', '趕件', 'pua', '專案', '交件', '交付'],
    self: ['睡不著', '失眠', '內耗', '反芻', '自責', '沒用', '好累', '崩潰', '提不起勁', '自我懷疑', '孤單', '空虛', '迷惘', '重播', '已讀', '腦補', '完美主義']
  };

  function detectPerson(text) {
    // 1. Check existing saved people first (prefer longest name match)
    const sorted = [...state.people].sort((a, b) => (b.name || '').length - (a.name || '').length);
    for (const p of sorted) {
      if (p.name && text.includes(p.name)) {
        return { person: p, isNew: false };
      }
    }
    // Check partial English or surname tokens in saved people (e.g. "Alex" in "主管 Alex")
    for (const p of sorted) {
      const tokens = (p.name || '').split(/\s+/).filter((t) => t.length >= 2);
      if (tokens.some((tok) => text.toLowerCase().includes(tok.toLowerCase()))) {
        return { person: p, isNew: false };
      }
    }
    // 2. Check common Taiwanese Mandarin role keywords
    for (const r of ROLE_DETECTORS) {
      if (r.regex.test(text)) {
        // Check if a person with same relation already exists
        const byRel = state.people.find((p) => p.name === r.name || p.relation === r.relation);
        if (byRel) return { person: byRel, isNew: false };
        return {
          person: {
            id: uid(),
            name: r.name,
            domain: r.domain,
            relation: r.relation,
            drain: 6,
            pattern: '由傾訴紀錄自動建立，可在記憶庫補充對方慣性模式。',
            boundaries: [],
            notes: '',
            interactions: []
          },
          isNew: true
        };
      }
    }
    return { person: null, isNew: false };
  }

  function detectDomain(text, matchedPerson) {
    const low = text.toLowerCase();
    let scores = { family: 0, work: 0, self: 0 };

    if (matchedPerson && (matchedPerson.domain === 'family' || matchedPerson.domain === 'work')) {
      scores[matchedPerson.domain] += 3;
    }

    LEXICON.family.forEach((w) => {
      if (low.includes(w)) scores.family += 2;
    });
    LEXICON.work.forEach((w) => {
      if (low.includes(w)) scores.work += 2;
    });
    LEXICON.self.forEach((w) => {
      if (low.includes(w)) scores.self += 1.5;
    });

    if (scores.work > scores.family && scores.work >= scores.self) return 'work';
    if (scores.family >= scores.work && scores.family > 0 && scores.family >= scores.self) return 'family';
    if (scores.self > 0) return 'self';
    return 'self';
  }

  function detectEmotionsAndScore(text) {
    const map = [
      { kw: ['崩潰', '受不了', '喘不過氣', '想哭', '快炸', '窒息', '崩', '氣死', '發抖'], tag: '高壓窒息', weight: 9 },
      { kw: ['內疚', '愧疚', '對不起', '不孝', '自責', '是不是我不好', '我的錯'], tag: '內疚自責', weight: 7 },
      { kw: ['生氣', '火大', '氣', '不爽', '扯', '憑什麼', '怒', '罵'], tag: '憤怒委屈', weight: 8 },
      { kw: ['委屈', '難過', '心寒', '受傷', '不被理解', '孤單'], tag: '委屈難過', weight: 7 },
      { kw: ['焦慮', '緊張', '怕', '擔心', '害怕', '不敢', '壓力'], tag: '焦慮緊繃', weight: 7 },
      { kw: ['煩', '累', '疲憊', '無力', '心累', '不想面對', '耗竭', '倦怠'], tag: '疲憊耗竭', weight: 6 }
    ];

    const found = [];
    let maxW = 5;
    for (const item of map) {
      if (item.kw.some((k) => text.includes(k))) {
        found.push(item.tag);
        if (item.weight > maxW) maxW = item.weight;
      }
    }
    if (!found.length) found.push('緊繃內耗');
    const score = Math.min(10, Math.max(4, maxW + (found.length >= 3 ? 1 : 0)));
    return { emotions: found.slice(0, 3), score };
  }

  function detectDistortions(text) {
    const traps = [];
    if (/(內疚|怕.*生氣|不敢拒絕|怕.*不開心|對不起|不配合|討厭我|不好意思)/.test(text)) {
      traps.push('把對方情緒當成我的責任');
    }
    if (/(一定覺得|是不是覺得|已讀|臉色|冷淡|腦補|針對我)/.test(text)) {
      traps.push('讀心術／預設最壞解讀');
    }
    if (/(應該|不能拒絕|必須|完美|撐住)/.test(text)) {
      traps.push('應該句式（要求自己無條件配合）');
    }
    if (/(完蛋|毀了|永遠|每次都|受不了|沒救)/.test(text)) {
      traps.push('災難化／全盤放大');
    }
    if (/(沒用|不夠好|失敗|很差|不爭氣|否定)/.test(text)) {
      traps.push('把單一事件等同自我價值');
    }
    if (!traps.length) traps.push('過度承擔他人情緒與期待');
    return traps;
  }

  function classifyScenario(text, domain) {
    const has = (re) => re.test(text);
    if (domain === 'family') {
      if (has(/(比較|表姊|表哥|別人|人家|薪水|換工作|結婚|催婚|生小孩|年紀|穩定)/)) return 'fam_compare';
      if (has(/(吵架|大吼|罵|兇|甩門|冷戰|翻舊帳|指責|失控|氣死)/)) return 'fam_conflict_heat';
      if (has(/(隱私|存款|多少錢|花錢|查勤|管太多|房間|私事|干涉生活)/)) return 'fam_privacy_money';
      if (has(/(為你好|嘆氣|情勒|情緒勒索|內疚|養你|失望|不孝|逼我|唸)/)) return 'fam_guilt_control';
      return 'fam_general';
    }
    if (domain === 'work') {
      if (has(/(下班|週末|假日|半夜|晚上.*訊息|休假|群組.*回|秒回)/)) return 'work_afterhours';
      if (has(/(甩鍋|推責|黑鍋|推給我|怪罪|罵我|公開|指責|否定|pua|檢討|不是我的錯)/)) return 'work_blame_pua';
      if (has(/(同事|順手|幫個忙|幫忙|不公平|推工作|分擔)/) && !has(/(主管|老闆|經理)/)) return 'work_colleague_boundary';
      if (has(/(插單|急件|臨時|加班|做不完|爆表|排程|deadline|趕|塞工作|今天要|明天早會)/)) return 'work_urgent_overload';
      return 'work_general';
    }
    if (has(/(睡不著|重播|反芻|已讀|腦補|一直想|後悔|剛剛)/)) return 'self_rumination';
    return 'self_burnout';
  }

  function buildScenarioPlan(scenarioKey, personName) {
    const who = personName || '對方';
    const plans = {
      fam_guilt_control: {
        label: '家庭情緒勒索／「為你好」式干涉',
        empathy: `被${who}用擔心、嘆氣或「為你好」施壓時，胸口發緊、覺得內疚是非常自然的反應——但「愛你」跟「控制你的選擇」是兩件事。`,
        otherTask: `${who}內心的不安全感、對未知的焦慮，以及期待你照他的劇本走，這是他自己要消化的課題。`,
        myTask: '辨認自己真正想要的生活步調，溫和但堅定地守住決定權，不用透過順從來安撫對方。',
        reframe: '收下對方出發點裡的關心，同時把「焦慮與控制」放回給他；堅持自己的人生不是不孝。',
        scripts: {
          gentle: '我知道你是擔心我、希望我好，謝謝你提醒。這件事我心裡有自己的評估，等我有需要再跟你討論好嗎？',
          firm: '謝謝你的關心，但這個決定影響的是我自己的生活，我會自己承擔結果，這部分就照我的節奏來。',
          decisive: '我已經聽到你的想法了，這件事我決定好了就不再重複討論，我們聊點別的吧。'
        },
        nextSteps: [
          '不陷入「舉證說服對方認同我」的迴圈，越解釋只會給對方越多切入點。',
          '複製上方一則最適合今天能量的回覆，說完就主動轉換話題或結束對話。'
        ],
        starterBoundary: '不當場爭辯對錯，人生決定只告知結果、不展開細節'
      },
      fam_compare: {
        label: '被比較／催促人生進度',
        empathy: `被${who}拿去跟別人比較真的很讓人挫敗又煩躁，你的努力與步調本來就不需要用別人的標準來打分數。`,
        otherTask: `${who}習慣用單一標準衡量成功與安全感，那是他的價值觀框架，不是你的成績單。`,
        myTask: '停止試圖向對方證明自己過得夠好，當話題滑向比較時直接把門關上。',
        reframe: '每個人的起點與重視的價值都不同；對方說出比較，反映的是他的眼界，完全不能定義你的價值。',
        scripts: {
          gentle: '每個人走的路跟重視的東西都不太一樣，我現在的步調對我來說剛剛好，放心啦。',
          firm: '我不喜歡被拿來跟別人比較，這會讓我覺得很有壓力。我們聊彼此最近的生活就好。',
          decisive: '如果接下來都要一直比較誰比較好，那我先去忙我的事，等我們能好好說話再聊。'
        },
        nextSteps: [
          '在心裡默念：「別人的進度表不是我的人生考卷。」',
          '挑一則上方話術直接切斷比較話題，結束後去看一則自己的力量證據。'
        ],
        starterBoundary: '話題進入比較或催促時，不辯解直接轉移話題或結束對話'
      },
      fam_conflict_heat: {
        label: '家庭對話升溫／爭執指責',
        empathy: `當${who}語氣升高甚至指責時，大腦會立刻進入戰或逃模式，你不需要在情緒最高點把事情「講贏」。`,
        otherTask: `${who}沒有辦法好好表達需求而情緒失控，那是他需要自己負責的溝通方式。`,
        myTask: '先保護自己的心理安全與神經系統，果斷拉開物理或通話距離，等雙方冷靜再決定要不要談。',
        reframe: '暫時離開現場不是逃避或輸掉，而是拒絕讓關係繼續互相傷害的成熟止損。',
        scripts: {
          gentle: '我們現在都講得有點急了，我怕說出傷人的話，先各自休息一下，晚點冷靜再聊。',
          firm: '你現在這個語氣讓我沒辦法冷靜溝通，我先掛電話（先回房間），等彼此平靜一點我們再談。',
          decisive: '我願意溝通，但不接受用吼叫或指責的方式對話。今天先到這裡，明天再聯絡。'
        },
        nextSteps: [
          '立刻先點上方「60 秒穩壓呼吸」把心跳拉下來，不要在氣頭上繼續傳長文。',
          '如果對方持續傳情緒化訊息，先設為靜音至少 2 小時。'
        ],
        starterBoundary: '對方語氣升高或開始指責時，立刻暫停對話先離場降溫'
      },
      fam_privacy_money: {
        label: '隱私、金錢或生活細節越界',
        empathy: `被${who}不斷追問私事或生活細節會讓人有種喘不過氣的窒息感，成年人保有隱私是天經地義的權利。`,
        otherTask: `${who}想知道所有細節來換取安心感，那是他的掌控習慣，你沒有義務全盤交代。`,
        myTask: '練習「低資訊量回應」，只分享你願意公開的部分，禮貌守住心理與財務空間。',
        reframe: '不交代細節並不是疏遠或不誠實，而是幫彼此保留最舒服的距離。',
        scripts: {
          gentle: '最近一切都還穩定，不用替我操心，有重要消息一定第一時間跟你說。',
          firm: '財務跟私人生活我想保留一點自己的空間，這部分我都有好好規劃，放心就好。',
          decisive: '這個問題我之前說過不方便回答，請尊重我的界線，我們聊別的吧。'
        },
        nextSteps: [
          '採取「報喜不報細節」原則，回答控制在兩句話以內。',
          '對方繼續追問時，用重複唱片法溫和重複同一句即可，不必找新理由。'
        ],
        starterBoundary: '財務、感情與私人安排只給概要，不展開細節'
      },
      fam_general: {
        label: '家庭期待與界線消耗',
        empathy: `面對${who}帶來的壓力，常常夾雜著愛與疲憊，你有權利在意家人，同時也先照顧好自己的能量。`,
        otherTask: `${who}的期待、情緒起伏與想法，終究屬於他自己的人生課題。`,
        myTask: '覺察自己現在的能量水位，只承擔在自己負荷範圍內的付出與回應。',
        reframe: '健康的愛不需要靠自我消耗來證明；先把自己安頓好，關係才有長久的空間。',
        scripts: {
          gentle: '我有聽到你的想法，這件事讓我消化整理一下，晚點再跟你說我的安排。',
          firm: '謝謝你的關心，這部分我會依自己的狀態來安排，請給我一點空間處理。',
          decisive: '我現在真的需要休息與空間，這件事今天就先討論到這裡。'
        },
        nextSteps: [
          '先給自己 15 分鐘緩衝，不需要立刻答應任何會讓事後委屈的要求。',
          '把這件事最讓你卡住的一點留存下來，之後遇到同場景直接套用界線。'
        ],
        starterBoundary: '感到壓力時先延後回應，不在當下勉強答應'
      },
      work_urgent_overload: {
        label: '臨時插單／工時過載壓力',
        empathy: '突然被塞急件卻沒有調整原排程，任誰都會瞬間焦慮。你害怕拒絕被貼標籤，其實只是因為你很負責任。',
        otherTask: '需求臨時變動、排程沒提前規劃，以及「要犧牲哪項任務」的取捨，是決策者與管理層的課題。',
        myTask: '客觀呈現目前手上任務與所需工時，用文字把優先級選擇題交回給對方。',
        reframe: '主動溝通工時上限與排程取捨是高階專業能力，不是不配合；硬吞過勞反而提高出錯風險。',
        scripts: {
          gentle: `收到，這個新需求我可以支援。目前手上還有原訂任務在趕，想跟${who === '對方' ? '你' : who}確認哪一項優先往後移，確保品質都顧到？`,
          firm: '可以處理這項急件，但依目前工時，今天完成這件的話，原訂進度需順延到明天下午，請文字確認這樣調整是否 OK？',
          decisive: '目前工時已滿載，為確保交付正確性，若要插入此項目請明確指定暫緩的工作；否則我將於明天上午優先處理。'
        },
        nextSteps: [
          '立刻改用文字訊息／信件回覆，列出「現有任務 A」與「新急件 B」請對方二選一。',
          '不要幫對方自己吞下加班，等對方確認取捨後再開始動作。'
        ],
        starterBoundary: '口頭急單一律用文字確認優先順序與原任務順延'
      },
      work_blame_pua: {
        label: '職場甩鍋／模糊指責與否定',
        empathy: '被不公平歸責或語氣否定時，第一時間覺得委屈、腦袋空白很正常——但別人的情緒宣洩不等於你的專業有問題。',
        otherTask: `${who}想轉移責任或無法冷靜處理問題的焦慮，是對方自己的專業與情緒課題。`,
        myTask: '抽離情緒字眼，只收集客觀時間軸、對話紀錄與交付證據，就事論事釐清下一步。',
        reframe: '職場上的情緒化指責反映的是對方的失控或推責，絕不代表我能力差；事實與紀錄站在我這邊。',
        scripts: {
          gentle: '我們先對齊一下客觀時間軸避免誤會，上次確認的分工是……我們看看接下來怎麼補齊最快。',
          firm: '針對這個環節，我有保留當時的訊息與交付紀錄，我的部分已依約完成。現在需要確認的是後續由誰接手。',
          decisive: '我可以協助盤點解決方案，但不承擔不屬於我權責範圍的歸責。建議直接依書面紀錄釐清。'
        },
        nextSteps: [
          '先截圖或整理相關信件／對話時間軸，保護自己永遠比當場吵贏更重要。',
          '只針對「事實與下一步」回覆，完全忽略對方帶有貶低意味的形容詞。'
        ],
        starterBoundary: '涉及權責爭議一律回歸書面紀錄與客觀時間軸，不吸收情緒化指責'
      },
      work_afterhours: {
        label: '下班或休假訊息轟炸',
        empathy: '下班後手機還一直跳工作通知，神經根本沒辦法真正關機。你需要休息不是偷懶，是為了明天還能走下去。',
        otherTask: `${who}習慣在非上班時間發訊息或感到焦急，那是他的工作節奏，不代表你必須 24 小時待命。`,
        myTask: '判斷是否真為「系統癱瘓級緊急事件」；若不是，安心延後到上班時間處理並建立預期。',
        reframe: '沒有秒回非緊急訊息並不會讓你失去專業度，反而能讓大家學會尊重你的工作時段。',
        scripts: {
          gentle: '（隔日上班再回）早安！剛看到訊息，這件事我今天早上優先處理，有進度馬上更新給你。',
          firm: '目前已經下班手邊沒有電腦，除非影響線上緊急維運，我會在明天上午 9:30 前回覆完整進度。',
          decisive: '非上班時段我會關閉工作通知以確保隔天效率，這項需求我已記下，明天上班時間統一處理。'
        },
        nextSteps: [
          '如果不是立刻會造成重大損失的緊急事故，現在就先不要點開「已讀」。',
          '把工作群組通知關靜音直到明天上班時間，讓大腦正式下班。'
        ],
        starterBoundary: '非上班時段除非緊急維運不秒回，統一於次日上班優先處理'
      },
      work_colleague_boundary: {
        label: '同事越界推工作／「順手幫忙」',
        empathy: '平級同事說「順手幫一下」最讓人為難，答應了委屈自己，拒絕又怕被說小氣。其實守住職責邊界才不會埋下日後怨氣。',
        otherTask: `${who}自己任務的進度安排與人力協調，是他自己該向主管反應的課題。`,
        myTask: '先看自己手邊排程，若超出負荷就禮貌拒絕，或明確劃出極小的協助邊界（例如只給範本、不代做）。',
        reframe: '拒絕不屬於我的工作，並不是不友善，而是對自己原本專案的負責。',
        scripts: {
          gentle: '我這兩天自己的專案也滿趕的，沒辦法幫你直接做完，不過我可以傳之前的範本給你參考。',
          firm: '這個部分超出我目前的負責範圍，加上我手邊排程已滿，沒辦法接手，建議你再跟主管確認支援人力。',
          decisive: '不好意思，這次真的沒辦法幫忙處理這項任務。如果有跨組分工需求，請直接由主管排程指派。'
        },
        nextSteps: [
          '回覆時不需要編一堆理由道歉，簡短說明「手邊排程已滿」最有力量。',
          '若仍選擇小幅協助，務必先講明「只協助到哪裡」，不代為寄信或背書。'
        ],
        starterBoundary: '幫忙前先界定範圍與時間上限，超出職責請回歸主管排程'
      },
      work_general: {
        label: '職場溝通與消耗壓力',
        empathy: '工作上的摩擦很容易把整天的精力抽乾，先提醒自己：上班只是角色分工，不是整個人生的全部。',
        otherTask: `${who}的溝通風格、焦慮或公司制度的混亂，都不是你一個人能扛起的責任。`,
        myTask: '聚焦在今天做得到的最關鍵一件事，把口頭溝通轉成清楚文字，下班準時切斷。',
        reframe: '把事做好就好，不必同時負責讓所有人都滿意。',
        scripts: {
          gentle: '這部分我先整理一下目前的進度與想法，稍晚用文字發給你對齊，這樣討論會更有效率。',
          firm: '針對這個需求，目前可行的範圍與時間如下……請確認後我們再往下一步推進。',
          decisive: '為避免認知落差，這件事我們先以文字確認明確分工與時程再執行。'
        },
        nextSteps: [
          '先離開座位倒杯水或做 60 秒穩壓呼吸，把情緒與任務分開。',
          '用條列式寫下今天只需要完成的前兩件事，其他放到明天。'
        ],
        starterBoundary: '職場溝通優先用條列文字對齊範圍與時程，不吸收他人情緒'
      },
      self_rumination: {
        label: '事後反芻／已讀腦補與自我懷疑',
        empathy: '大腦在夜深或壓力大時特別容易一直重播對話、猜測別人是不是討厭自己，你不是太脆弱，是神經系統太累了。',
        otherTask: '對方為什麼已讀、心裡怎麼想，在對方說出口之前都屬於對方的黑盒子，猜測並不會得到真相。',
        myTask: '停止幫別人寫劇本，把注意力拉回此刻的呼吸與身體，給大腦一個「今天停機」的指令。',
        reframe: '「沒有證據的負面猜測」只是疲勞大腦的警報誤鳴，對方很可能只是忙、累或還沒想好怎麼回。',
        scripts: {
          gentle: '（對自己說）我已經在當下盡力做到當時最好的判斷了，現在不需要再拿放大鏡審判自己。',
          firm: '（若需向對方確認）剛才那件事確認一下，你這邊還 OK 嗎？有需要調整再跟我說就好。',
          decisive: '（對大腦宣告）今天的復盤到此結束，明天白天精神好時再看，現在先去休息。'
        },
        nextSteps: [
          '立刻點上方「60 秒穩壓呼吸」，用身體降溫打斷大腦反芻。',
          '把手機放遠一點，去「我的記憶 → 力量證據」看一則你曾穩住自己的真實紀錄。'
        ],
        starterBoundary: ''
      },
      self_burnout: {
        label: '心理能量耗竭／過度撐著',
        empathy: '你已經撐了很久、顧及了太多人的感受，現在覺得累或想逃不是軟弱，而是身體在提醒你需要先把自己放回第一位。',
        otherTask: '世界不會因為你今天少配合一次、少回一則訊息就垮掉。',
        myTask: '今天允許自己只做 60 分，把所有「非必要回應」全部延到明天。',
        reframe: '休息不是偷懶的獎賞，而是維持心理健康的基本權利。',
        scripts: {
          gentle: '我今天狀態有點累，晚點充完電再好好回覆你喔，謝謝體諒。',
          firm: '這兩天我需要留一點時間休息整理，非緊急的事我週一再處理。',
          decisive: '我現在能量不夠先不討論這件事，等我休息夠了再聯絡。'
        },
        nextSteps: [
          '現在先做 60 秒穩壓呼吸，喝一杯溫水，把肩膀放下來。',
          '挑一件今天原本勉強自己要做的事，直接取消或延後。'
        ],
        starterBoundary: ''
      }
    };

    return plans[scenarioKey] || plans.self_burnout;
  }

  function findPersonalAlerts(text, domain, person) {
    const alerts = [];
    // Check person's saved boundaries
    if (person && person.boundaries && person.boundaries.length) {
      alerts.push({
        type: 'person',
        text: `你對「${person.name}」設過的界線：${person.boundaries.join('；')}`
      });
    }
    // Check user's saved triggers
    for (const t of state.triggers) {
      const keywords = (t.title || '').match(/[\u4e00-\u9fa5A-Za-z0-9]{2,}/g) || [];
      if (keywords.some((k) => text.includes(k))) {
        alerts.push({
          type: 'trigger',
          text: `踩到你的情緒地雷「${t.title}」→ 記得提醒自己：${t.anchor || '先深呼吸，不急著接招'}`
        });
        break;
      }
    }
    // Check user's saved patterns
    if (!alerts.some((a) => a.type === 'trigger') && state.patterns.length) {
      if (/(內疚|怕.*生氣|不敢|討好|重播|睡不著)/.test(text)) {
        const pt = state.patterns[0];
        alerts.push({
          type: 'pattern',
          text: `留意你的內耗模式「${pt.title}」→ 中斷開關：${pt.breaker || '先停 10 秒再決定'}`
        });
      }
    }
    return alerts;
  }

  function runInstantAnalysis(rawText) {
    const text = rawText.trim();
    if (!text) return null;

    const { person, isNew } = detectPerson(text);
    const domain = detectDomain(text, person);
    const { emotions, score } = detectEmotionsAndScore(text);
    const distortions = detectDistortions(text);
    const scenarioKey = classifyScenario(text, domain);
    const plan = buildScenarioPlan(scenarioKey, person ? person.name : '');
    const nowISO = new Date().toISOString();

    // Auto-create new person if detected and not yet in memory
    let linkedPerson = person;
    let personActionMsg = '';
    if (linkedPerson && isNew) {
      linkedPerson.drain = score;
      if (plan.starterBoundary) linkedPerson.boundaries = [plan.starterBoundary];
      state.people.unshift(linkedPerson);
      personActionMsg = `已自動建立人物「${linkedPerson.name}」`;
    } else if (linkedPerson) {
      // Smoothly update drain score slightly toward recent stress
      linkedPerson.drain = Math.round((Number(linkedPerson.drain) * 2 + score) / 3);
      personActionMsg = `已關聯至人物「${linkedPerson.name}」`;
    }

    const alerts = findPersonalAlerts(text, domain, linkedPerson);

    const record = {
      id: uid(),
      date: nowISO,
      domain,
      scenarioKey,
      scenarioLabel: plan.label,
      personId: linkedPerson ? linkedPerson.id : '',
      personName: linkedPerson ? linkedPerson.name : '',
      emotions,
      moodBefore: score,
      moodAfter: Math.max(2, score - 2),
      fact: text,
      empathy: plan.empathy,
      otherTask: plan.otherTask,
      myTask: plan.myTask,
      distortions,
      reframe: plan.reframe,
      scripts: { ...plan.scripts },
      nextSteps: [...plan.nextSteps],
      alerts,
      syncSummary: `${domainLabel(domain)}・${plan.label}${personActionMsg ? '・' + personActionMsg : ''}`
    };

    state.conflicts.unshift(record);

    // Log mood point automatically to trend chart
    state.moods.push({
      id: uid(),
      date: nowISO,
      domain,
      score,
      tag: emotions[0] || '緊繃',
      note: `${record.personName ? record.personName + '：' : ''}${text.slice(0, 22)}${text.length > 22 ? '…' : ''}`,
      source: 'conflict'
    });

    saveState();
    return record;
  }

  // --------------------------------------------------------------------------
  // Theme Engine
  // --------------------------------------------------------------------------
  const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');

  function applyTheme(mode) {
    const resolved = mode === 'auto' ? (darkMedia.matches ? 'dark' : 'light') : mode;
    document.documentElement.setAttribute('data-theme', resolved);
    const metaTheme = document.getElementById('meta-theme-color');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolved === 'dark' ? '#121816' : '#F5F3EE');
    }
  }

  darkMedia.addEventListener('change', () => {
    if (state.meta.theme === 'auto') applyTheme('auto');
  });

  function setTheme(mode) {
    state.meta.theme = mode;
    saveState();
    applyTheme(mode);
  }

  // --------------------------------------------------------------------------
  // Chrome & Navigation
  // --------------------------------------------------------------------------
  function updateChromeStatus() {
    const demoBanner = document.getElementById('demo-banner');
    const sub = document.getElementById('header-status-sub');
    if (state.meta.isDemoMode) {
      demoBanner.classList.remove('hidden');
      sub.textContent = '範例體驗模式・本機私密儲存';
    } else {
      demoBanner.classList.add('hidden');
      sub.textContent = `${state.profile.nickname || '我'}的真實檔案・離線可用`;
    }
  }

  function switchTab(tab) {
    ui.activeTab = tab;
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${tab}`));
    document.querySelectorAll('.nav-item').forEach((btn) => {
      const isAct = btn.dataset.tab === tab;
      btn.classList.toggle('active', isAct);
      if (isAct) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
    renderActiveTab();
  }

  function renderActiveTab() {
    if (ui.activeTab === 'analyze') renderAnalyzeView();
    else if (ui.activeTab === 'memory') renderMemoryView();
    else if (ui.activeTab === 'tools') renderToolsView();
  }

  // --------------------------------------------------------------------------
  // TAB 1: DIRECT INPUT & INSTANT ANALYSIS
  // --------------------------------------------------------------------------
  const QUICK_EXAMPLES = [
    { label: '家庭：媽媽又嘆氣拿我跟親戚比較', text: '剛才媽媽打電話來又嘆氣說我怎麼不換穩定一點的工作，還拿表姊升職跟我比，說都是為我好，我聽完好內疚又好煩。' },
    { label: '職場：主管臨下班丟急件不敢拒絕', text: '主管下午五點半突然丟一個急件說明天早會要看，我原本的專案根本做不完，又不敢說不，怕被覺得不配合。' },
    { label: '職場：同事常叫我順手幫忙推工作', text: '同事小陳又私訊叫我順手幫他整理報表，我自己的事也很忙但不好意思拒絕，每次幫完出錯又變成我的責任。' },
    { label: '自我：訊息被已讀一直在腦補反芻', text: '剛剛訊息傳出去被已讀兩個小時，我一直腦補是不是自己講錯話惹對方不高興，腦中一直重播對話睡不著。' }
  ];

  function renderAnalyzeView() {
    const root = document.getElementById('analyze-container');
    const activeResult = ui.activeResultId
      ? state.conflicts.find((c) => c.id === ui.activeResultId)
      : null;

    const historyList = state.conflicts.filter(
      (c) => ui.historyFilter === 'all' || c.domain === ui.historyFilter
    );

    root.innerHTML = `
      <div class="stack">
        <!-- SINGLE DIRECT INPUT WINDOW -->
        <div class="composer-card">
          <div>
            <h2 class="composer-title">現在發生什麼事了？</h2>
            <p class="composer-sub">直接像傳訊息一樣打出來，不用自己分類——心錨會幫你分析、記住人物，並直接給你回覆方案。</p>
          </div>

          <textarea
            id="main-composer-input"
            class="composer-textarea"
            placeholder="直接寫下剛發生的事或心情，例如：媽媽又嘆氣拿我跟親戚比，讓我好內疚／主管快下班突然丟急件給我…"
          >${esc(ui.composerText)}</textarea>

          <div class="row" style="gap:8px;">
            <button type="button" class="btn btn-primary" style="flex:1;" id="btn-run-analyze">
              幫我分類與分析 →
            </button>
            <button type="button" class="btn btn-tonal" id="btn-composer-breathe" title="先做 60 秒穩壓呼吸">
              先呼吸 60s
            </button>
          </div>

          <div class="stack-xs">
            <span class="field-hint">想先試試看？點一個常見情境直接體驗：</span>
            <div class="example-prompts">
              ${QUICK_EXAMPLES.map(
                (ex, idx) => `<button type="button" class="example-pill" data-example-idx="${idx}">${esc(ex.label)}</button>`
              ).join('')}
            </div>
          </div>
        </div>

        <!-- INSTANT ANALYSIS & ACTION PLAN CARD -->
        ${activeResult ? renderAnalysisResultCardHTML(activeResult) : ''}

        <!-- RECENT HISTORY -->
        <div class="card stack-sm">
          <div class="row-between">
            <div>
              <h3 class="section-title">過往分析紀錄 (${state.conflicts.length})</h3>
              <p class="section-subtitle">點任一筆即可重新查看當時的方案與話術</p>
            </div>
          </div>

          <div class="chip-row">
            ${['all', 'family', 'work', 'self']
              .map(
                (d) => `<button type="button" class="chip ${ui.historyFilter === d ? 'active' : ''}" data-h-filter="${d}">${
                  d === 'all' ? '全部' : domainLabel(d)
                }</button>`
              )
              .join('')}
          </div>

          ${
            historyList.length
              ? `<div class="stack-xs">
                ${historyList
                  .map((c) => {
                    const isCurrent = c.id === ui.activeResultId;
                    return `
                      <button type="button" class="card-subtle" style="text-align:left;width:100%;${
                        isCurrent ? 'border-color:var(--primary);background:var(--surface-tint);' : ''
                      }" data-open-result="${c.id}">
                        <div class="row-between" style="margin-bottom:4px;">
                          <div class="row-wrap" style="gap:5px;">
                            <span class="badge ${domainBadgeClass(c.domain)}">${domainLabel(c.domain)}</span>
                            ${c.personName ? `<span class="badge badge-neutral">${esc(c.personName)}</span>` : ''}
                            <span class="badge ${moodTone(c.moodBefore).cls} tabular">壓力 ${c.moodBefore}/10</span>
                          </div>
                          <span class="field-hint tabular">${formatShortDate(c.date)}</span>
                        </div>
                        <div style="font-size:13.5px;color:var(--text);font-weight:600;line-height:1.45;">${esc(
                          c.fact.length > 52 ? c.fact.slice(0, 52) + '…' : c.fact
                        )}</div>
                        ${c.scenarioLabel ? `<div class="field-hint" style="margin-top:2px;">分類：${esc(c.scenarioLabel)}</div>` : ''}
                      </button>
                    `;
                  })
                  .join('')}
              </div>`
              : `<div class="card-subtle"><div class="memory-item-body">目前還沒有紀錄。直接在上方輸入框說說最近困擾你的事吧！</div></div>`
          }
        </div>
      </div>
    `;

    // Bind Composer
    const inputEl = root.querySelector('#main-composer-input');
    inputEl.addEventListener('input', (e) => {
      ui.composerText = e.target.value;
    });
    inputEl.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        triggerAnalyze();
      }
    });

    function triggerAnalyze() {
      const txt = inputEl.value.trim();
      if (!txt) {
        inputEl.focus();
        return showToast('先簡單打一句你現在遇到的事情喔');
      }
      const result = runInstantAnalysis(txt);
      if (!result) return;
      ui.composerText = '';
      ui.activeResultId = result.id;
      renderAnalyzeView();
      const card = document.getElementById('active-analysis-card');
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      showToast(`已分類為「${domainLabel(result.domain)}」並整理好方案`);
    }

    root.querySelector('#btn-run-analyze').addEventListener('click', triggerAnalyze);
    root.querySelector('#btn-composer-breathe').addEventListener('click', openBreatherSheet);

    root.querySelectorAll('[data-example-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ex = QUICK_EXAMPLES[Number(btn.dataset.exampleIdx)];
        if (!ex) return;
        ui.composerText = ex.text;
        inputEl.value = ex.text;
        triggerAnalyze();
      });
    });

    // Bind History
    root.querySelectorAll('[data-h-filter]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.historyFilter = b.dataset.hFilter;
        renderAnalyzeView();
      });
    });

    root.querySelectorAll('[data-open-result]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.activeResultId = b.dataset.openResult;
        renderAnalyzeView();
        const card = document.getElementById('active-analysis-card');
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    // Bind Active Result Card Interactions
    if (activeResult) {
      bindResultCardEvents(root, activeResult);
    }
  }

  function renderAnalysisResultCardHTML(r) {
    const toneBefore = moodTone(r.moodBefore);
    const toneAfter = moodTone(r.moodAfter);
    const alerts = r.alerts || [];
    const emotions = r.emotions || [];

    return `
      <article class="analysis-card" id="active-analysis-card">
        <!-- Auto-classification header -->
        <div class="row-between" style="align-items:flex-start;">
          <div class="row-wrap" style="gap:6px;">
            <span class="badge ${domainBadgeClass(r.domain)}">自動分類：${domainLabel(r.domain)}</span>
            ${r.personName ? `<span class="badge badge-neutral">對象：${esc(r.personName)}</span>` : ''}
            <span class="badge ${toneBefore.cls} tabular">預估壓力 ${r.moodBefore}/10</span>
            ${emotions.map((em) => `<span class="badge badge-neutral">${esc(em)}</span>`).join('')}
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="res-edit-class">微調分類</button>
        </div>

        <div class="stack-xs">
          <div style="font-size:16px;font-weight:700;color:var(--text);">${esc(r.scenarioLabel || `${domainLabel(r.domain)}情境分析`)}</div>
          <div class="card-subtle" style="font-size:13px;color:var(--text-secondary);">「${esc(r.fact)}」</div>
        </div>

        <!-- 1. Empathy & Grounding -->
        <div class="empathy-box">
          ${esc(r.empathy || '先深呼吸，你不需要在情緒最高點做出任何決定。')}
          ${
            r.moodBefore >= 7
              ? `<div style="margin-top:9px;"><button type="button" class="btn btn-primary btn-sm" id="res-btn-breathe">壓力偏高，先做 60 秒穩壓呼吸</button></div>`
              : ''
          }
        </div>

        <!-- Personal Memory & Boundary Alerts -->
        ${
          alerts.length
            ? `<div class="alert-strip stack-xs">
                <div style="font-size:12px;font-weight:700;">⚓ 來自你記憶庫的提醒</div>
                ${alerts.map((a) => `<div>• ${esc(a.text)}</div>`).join('')}
              </div>`
            : ''
        }

        <!-- 2. Separation of Tasks -->
        <div class="stack-xs">
          <div class="field-label">幫你切開責任（課題分離）</div>
          <div class="task-split-grid">
            <div class="task-box task-box-other">
              <div class="task-box-title">放回給對方（不是你的責任）</div>
              <div>${esc(r.otherTask || '')}</div>
            </div>
            <div class="task-box task-box-mine">
              <div class="task-box-title">你真正能掌控的（你的課題）</div>
              <div>${esc(r.myTask || '')}</div>
            </div>
          </div>
        </div>

        <!-- 3. Cognitive Reframing -->
        <div class="kv-block stack-xs">
          <div class="kv-label">換個角度看（破解內耗）</div>
          ${
            r.distortions && r.distortions.length
              ? `<div class="row-wrap" style="gap:5px;">${r.distortions
                  .map((d) => `<span class="badge badge-warn">留意：${esc(d)}</span>`)
                  .join('')}</div>`
              : ''
          }
          <div style="color:var(--text);font-size:13.5px;line-height:1.6;">${esc(r.reframe || '')}</div>
        </div>

        <!-- 4. 3-Tier Ready-to-Send Scripts -->
        <div class="stack-xs">
          <div class="field-label">
            <span>直接可用的 3 種回覆方案</span>
            <span class="field-hint">挑最適合的力道一鍵複製</span>
          </div>
          ${[
            ['gentle', '🌿 溫和緩衝版', '不硬碰硬・爭取空間'],
            ['firm', '⚓ 堅定清晰版', '陳述原則・不過度解釋'],
            ['decisive', '🛡️ 果斷止損版', '結束循環・保護能量']
          ]
            .filter(([k]) => r.scripts && r.scripts[k])
            .map(
              ([k, title, sub]) => `
            <div class="script-tier-card">
              <div class="tier-head">
                <span class="tier-label">${title} <span class="field-hint">${sub}</span></span>
                <button type="button" class="btn btn-tonal btn-sm" data-res-copy="${k}">複製這句</button>
              </div>
              <div style="font-size:13.5px;line-height:1.6;color:var(--text);">${esc(r.scripts[k])}</div>
            </div>
          `
            )
            .join('')}
        </div>

        <!-- 5. Immediate Next Steps -->
        ${
          r.nextSteps && r.nextSteps.length
            ? `<div class="kv-block stack-xs">
                <div class="kv-label">現在就能做的下一步</div>
                <ol class="action-steps">
                  ${r.nextSteps.map((st) => `<li>${esc(st)}</li>`).join('')}
                </ol>
              </div>`
            : ''
        }

        <!-- 6. Quick Mood Cool-Down Check -->
        <div class="kv-block stack-xs">
          <div class="row-between">
            <span class="kv-label" style="margin:0;">看完方案後，現在情緒降到幾分？</span>
            <span class="badge ${toneAfter.cls} tabular" id="res-after-badge">${r.moodAfter}/10・${toneAfter.label}</span>
          </div>
          <div class="row">
            <input type="range" id="res-after-slider" class="range-input" min="1" max="10" value="${r.moodAfter}">
            <button type="button" class="btn btn-tonal btn-sm" id="res-save-after">記下回穩</button>
          </div>
        </div>

        <!-- Memory sync bar & Actions -->
        <div class="memory-sync-bar">
          <span>✓ 已自動存入歷史、情緒趨勢圖${r.personName ? `與「${esc(r.personName)}」檔案` : ''}</span>
          ${r.personId ? `<button type="button" class="btn btn-ghost btn-sm" id="res-open-person">查看${esc(r.personName)}檔案 →</button>` : ''}
        </div>

        <div class="row-wrap">
          <button type="button" class="btn btn-primary btn-sm" id="res-copy-for-ai">帶這件事＋記憶複製給 AI 深入聊</button>
          <button type="button" class="btn btn-outline btn-sm" id="res-save-evidence">★ 存進力量證據</button>
          <button type="button" class="btn btn-ghost btn-sm" id="res-delete">刪除此筆</button>
        </div>
      </article>
    `;
  }

  function bindResultCardEvents(root, r) {
    const brBtn = root.querySelector('#res-btn-breathe');
    if (brBtn) brBtn.addEventListener('click', openBreatherSheet);

    root.querySelectorAll('[data-res-copy]').forEach((b) => {
      b.addEventListener('click', () => {
        copyText(r.scripts[b.dataset.resCopy], '已複製回覆話術，可直接貼上微調！');
      });
    });

    const slider = root.querySelector('#res-after-slider');
    const badge = root.querySelector('#res-after-badge');
    slider.addEventListener('input', () => {
      const v = Number(slider.value);
      const t = moodTone(v);
      badge.className = `badge ${t.cls} tabular`;
      badge.textContent = `${v}/10・${t.label}`;
    });

    root.querySelector('#res-save-after').addEventListener('click', () => {
      r.moodAfter = Number(slider.value);
      state.moods.push({
        id: uid(),
        date: new Date().toISOString(),
        domain: r.domain,
        score: r.moodAfter,
        tag: '分析後回穩',
        note: `看完方案後情緒 ${r.moodBefore} → ${r.moodAfter}`,
        source: 'conflict'
      });
      saveState();
      showToast(`已記錄降溫至 ${r.moodAfter}/10，同步更新趨勢圖！`);
    });

    root.querySelector('#res-copy-for-ai').addEventListener('click', () => {
      const brief = generateAIBriefing({
        currentIncident: r
      });
      copyText(brief, '已複製「這件事＋你的長期記憶簡報」，可直接貼給 AI 深入聊！');
    });

    root.querySelector('#res-save-evidence').addEventListener('click', () => {
      state.evidence.unshift({
        id: uid(),
        date: new Date().toISOString(),
        domain: r.domain,
        title: `穩住自己面對：${r.scenarioLabel || r.fact.slice(0, 20)}`,
        detail: `原本壓力 ${r.moodBefore}/10，透過課題分離提醒自己：「${r.reframe}」`,
        pinned: true
      });
      saveState();
      showToast('已存入「我的記憶 → 力量證據庫」！');
    });

    root.querySelector('#res-edit-class').addEventListener('click', () => openReclassifySheet(r));

    const openP = root.querySelector('#res-open-person');
    if (openP) openP.addEventListener('click', () => openPersonDetailSheet(r.personId));

    root.querySelector('#res-delete').addEventListener('click', () => {
      if (!confirm('確定刪除這筆分析紀錄嗎？')) return;
      state.conflicts = state.conflicts.filter((x) => x.id !== r.id);
      ui.activeResultId = null;
      saveState();
      renderAnalyzeView();
      showToast('已刪除紀錄');
    });
  }

  function openReclassifySheet(record) {
    openSheet(
      '微調自動分類與人物',
      `
      <form id="reclass-form" class="stack-sm">
        <div class="field">
          <label class="field-label" for="rc-domain">場域分類</label>
          <select id="rc-domain" class="select">
            <option value="family" ${record.domain === 'family' ? 'selected' : ''}>家庭</option>
            <option value="work" ${record.domain === 'work' ? 'selected' : ''}>職場</option>
            <option value="self" ${record.domain === 'self' ? 'selected' : ''}>自我</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="rc-person">關聯人物</label>
          <select id="rc-person" class="select">
            <option value="">不指定人物</option>
            ${state.people
              .map(
                (p) => `<option value="${p.id}" ${record.personId === p.id ? 'selected' : ''}>${esc(p.name)}（${esc(p.relation || domainLabel(p.domain))}）</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="rc-score">原本壓力強度 (${record.moodBefore}/10)</label>
          <input type="range" id="rc-score" class="range-input" min="1" max="10" value="${record.moodBefore}">
        </div>
        <button type="submit" class="btn btn-primary btn-block">套用修正並更新分析</button>
      </form>
    `
    );

    document.getElementById('reclass-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      const newDomain = f.querySelector('#rc-domain').value;
      const newPid = f.querySelector('#rc-person').value;
      const newScore = Number(f.querySelector('#rc-score').value);
      const p = state.people.find((x) => x.id === newPid);

      record.domain = newDomain;
      record.personId = p ? p.id : '';
      record.personName = p ? p.name : '';
      record.moodBefore = newScore;

      const sk = classifyScenario(record.fact, newDomain);
      const plan = buildScenarioPlan(sk, record.personName);
      record.scenarioKey = sk;
      record.scenarioLabel = plan.label;
      record.empathy = plan.empathy;
      record.otherTask = plan.otherTask;
      record.myTask = plan.myTask;
      record.reframe = plan.reframe;
      record.scripts = { ...plan.scripts };
      record.nextSteps = [...plan.nextSteps];
      record.alerts = findPersonalAlerts(record.fact, newDomain, p);

      saveState();
      closeSheet();
      renderAnalyzeView();
      showToast('已重新分類並更新方案');
    });
  }

  // --------------------------------------------------------------------------
  // TAB 2: MEMORY (PEOPLE / ME / EMOTION TREND)
  // --------------------------------------------------------------------------
  function getPersonCombinedHistory(person) {
    const manual = (person.interactions || []).map((x) => ({ ...x, fromLab: false }));
    const fromConflicts = state.conflicts
      .filter((c) => c.personId === person.id)
      .map((c) => ({
        id: c.id,
        date: c.date,
        type: c.scenarioLabel || '傾訴分析',
        drain: c.moodBefore,
        summary: c.fact,
        reflection: `壓力 ${c.moodBefore}→${c.moodAfter}｜${c.reframe || ''}`,
        fromLab: true
      }));
    return [...manual, ...fromConflicts].sort((a, b) => new Date(b.date) - new Date(a.date));
  }

  function renderMemoryView() {
    const root = document.getElementById('memory-container');
    root.innerHTML = `
      <div class="stack">
        <div class="segmented">
          <button type="button" class="seg-btn ${ui.memorySubTab === 'people' ? 'active' : ''}" data-mem-sub="people">人物檔案 (${state.people.length})</button>
          <button type="button" class="seg-btn ${ui.memorySubTab === 'me' ? 'active' : ''}" data-mem-sub="me">我的檔案</button>
          <button type="button" class="seg-btn ${ui.memorySubTab === 'trend' ? 'active' : ''}" data-mem-sub="trend">趨勢與力量</button>
        </div>
        <div id="memory-sub-content"></div>
      </div>
    `;

    root.querySelectorAll('[data-mem-sub]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.memorySubTab = b.dataset.memSub;
        renderMemoryView();
      });
    });

    const sub = root.querySelector('#memory-sub-content');
    if (ui.memorySubTab === 'people') renderPeopleSection(sub);
    else if (ui.memorySubTab === 'me') renderMeSection(sub);
    else renderTrendAndEvidenceSection(sub);
  }

  function renderPeopleSection(container) {
    const list = state.people
      .filter((p) => ui.peopleFilter === 'all' || p.domain === ui.peopleFilter)
      .sort((a, b) => Number(b.drain) - Number(a.drain));

    container.innerHTML = `
      <div class="stack-sm">
        <div class="row-between">
          <div>
            <h2 class="section-title">記住的人物與界線</h2>
            <p class="section-subtitle">傾訴時提到的人會自動累積到這裡，也可手動補充</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-add-person">+ 新增人物</button>
        </div>

        <div class="chip-row">
          ${['all', 'family', 'work', 'other']
            .map(
              (d) => `<button type="button" class="chip ${ui.peopleFilter === d ? 'active' : ''}" data-p-filter="${d}">${
                d === 'all' ? '全部' : domainLabel(d)
              }</button>`
            )
            .join('')}
        </div>

        ${
          list.length
            ? list
                .map((p) => {
                  const dm = drainMeta(p.drain);
                  const hist = getPersonCombinedHistory(p);
                  const avCls = p.domain === 'family' ? 'avatar-family' : p.domain === 'work' ? 'avatar-work' : 'avatar-other';
                  return `
                    <button type="button" class="person-card" data-person-id="${p.id}">
                      <div class="row-between" style="width:100%;">
                        <div class="row" style="min-width:0;">
                          <div class="person-avatar ${avCls}">${esc((p.name || '?').slice(0, 1))}</div>
                          <div style="min-width:0;">
                            <div class="row" style="gap:6px;">
                              <strong style="font-size:15.5px;">${esc(p.name)}</strong>
                              <span class="badge ${domainBadgeClass(p.domain)}">${esc(p.relation || domainLabel(p.domain))}</span>
                            </div>
                            <div class="field-hint">${hist.length} 筆歷史紀錄・${(p.boundaries || []).length} 條界線原則</div>
                          </div>
                        </div>
                        <span class="badge ${dm.cls} tabular">消耗 ${p.drain}/10</span>
                      </div>
                      <div class="drain-bar-track">
                        <div class="drain-bar-fill" style="width:${Number(p.drain) * 10}%;background:${dm.color};"></div>
                      </div>
                      ${
                        p.boundaries && p.boundaries.length
                          ? `<div class="boundary-preview"><strong>界線原則：</strong>${esc(p.boundaries[0])}</div>`
                          : ''
                      }
                    </button>
                  `;
                })
                .join('')
            : `<div class="empty-state"><div class="empty-title">還沒有人物記憶</div><div class="empty-desc">在首頁傾訴時提到「媽媽」「主管」等對象會自動記下來，也可以直接新增。</div></div>`
        }
      </div>
    `;

    container.querySelector('#btn-add-person').addEventListener('click', () => openPersonEditorSheet(null));
    container.querySelectorAll('[data-p-filter]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.peopleFilter = b.dataset.pFilter;
        renderPeopleSection(container);
      });
    });
    container.querySelectorAll('[data-person-id]').forEach((c) => {
      c.addEventListener('click', () => openPersonDetailSheet(c.dataset.personId));
    });
  }

  function renderMeSection(container) {
    const p = state.profile;
    container.innerHTML = `
      <div class="stack">
        <!-- Profile -->
        <div class="card stack-sm">
          <div class="row-between">
            <div>
              <h2 class="section-title">我的性格與背景</h2>
              <p class="section-subtitle">分析事件與匯出 AI 簡報時會自動帶入</p>
            </div>
            <button type="button" class="btn btn-tonal btn-sm" id="me-edit-profile">編輯</button>
          </div>
          <div class="memory-anchor-line">${esc(p.motto || '先穩住呼吸，再守住界線。')}</div>
          ${
            p.personalityTraits?.length
              ? `<div class="tag-list">${p.personalityTraits.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>`
              : `<div class="field-hint">點「編輯」加上你的性格關鍵字。</div>`
          }
          ${p.coreNeeds ? `<div class="kv-block"><div class="kv-label">核心需求</div><div>${esc(p.coreNeeds)}</div></div>` : ''}
          ${p.familyContext ? `<div class="kv-block"><div class="kv-label">家庭背景</div><div>${esc(p.familyContext)}</div></div>` : ''}
          ${p.workContext ? `<div class="kv-block"><div class="kv-label">職場背景</div><div>${esc(p.workContext)}</div></div>` : ''}
        </div>

        <!-- Core Values -->
        <div class="card stack-sm">
          <div class="row-between">
            <h3 class="section-title">核心價值觀 (${state.values.length})</h3>
            <button type="button" class="btn btn-tonal btn-sm" id="me-add-val">+ 新增</button>
          </div>
          ${
            state.values.length
              ? state.values
                  .map(
                    (v) => `
                  <div class="memory-item">
                    <div class="row-between">
                      <span class="memory-item-title">${esc(v.title)}</span>
                      <button type="button" class="btn btn-ghost btn-sm" data-del-val="${v.id}">刪除</button>
                    </div>
                    ${v.why ? `<div class="memory-item-body">${esc(v.why)}</div>` : ''}
                  </div>
                `
                  )
                  .join('')
              : `<div class="field-hint">尚未新增價值觀。</div>`
          }
        </div>

        <!-- Triggers -->
        <div class="card stack-sm">
          <div class="row-between">
            <h3 class="section-title">情緒地雷 (${state.triggers.length})</h3>
            <button type="button" class="btn btn-tonal btn-sm" id="me-add-trigger">+ 新增</button>
          </div>
          ${
            state.triggers.length
              ? state.triggers
                  .map(
                    (t) => `
                  <div class="memory-item">
                    <div class="row-between">
                      <div class="row">
                        <span class="badge ${domainBadgeClass(t.domain)}">${domainLabel(t.domain)}</span>
                        <span class="memory-item-title">${esc(t.title)}</span>
                      </div>
                      <button type="button" class="btn btn-ghost btn-sm" data-del-trg="${t.id}">刪除</button>
                    </div>
                    ${t.anchor ? `<div class="memory-anchor-line">提醒：${esc(t.anchor)}</div>` : ''}
                  </div>
                `
                  )
                  .join('')
              : `<div class="field-hint">尚未新增情緒地雷。</div>`
          }
        </div>

        <!-- Patterns -->
        <div class="card stack-sm">
          <div class="row-between">
            <h3 class="section-title">內耗模式 (${state.patterns.length})</h3>
            <button type="button" class="btn btn-tonal btn-sm" id="me-add-pattern">+ 新增</button>
          </div>
          ${
            state.patterns.length
              ? state.patterns
                  .map(
                    (pt) => `
                  <div class="memory-item">
                    <div class="row-between">
                      <span class="memory-item-title">${esc(pt.title)}</span>
                      <button type="button" class="btn btn-ghost btn-sm" data-del-pat="${pt.id}">刪除</button>
                    </div>
                    ${pt.breaker ? `<div class="memory-anchor-line">中斷開關：${esc(pt.breaker)}</div>` : ''}
                  </div>
                `
                  )
                  .join('')
              : `<div class="field-hint">尚未新增內耗模式。</div>`
          }
        </div>

        <!-- Thought Notes -->
        <div class="card stack-sm">
          <div class="row-between">
            <h3 class="section-title">想法筆記 (${state.notes.length})</h3>
            <button type="button" class="btn btn-tonal btn-sm" id="me-add-note">+ 寫筆記</button>
          </div>
          ${
            state.notes.length
              ? state.notes
                  .map(
                    (n) => `
                  <div class="memory-item">
                    <div class="row-between">
                      <div class="row">
                        <span class="badge ${domainBadgeClass(n.domain)}">${domainLabel(n.domain)}</span>
                        <span class="memory-item-title">${esc(n.title)}</span>
                      </div>
                      <button type="button" class="btn btn-ghost btn-sm" data-del-note="${n.id}">刪除</button>
                    </div>
                    <div class="memory-item-body">${esc(n.content)}</div>
                  </div>
                `
                  )
                  .join('')
              : `<div class="field-hint">隨時記下零散的覺察與提醒。</div>`
          }
        </div>
      </div>
    `;

    container.querySelector('#me-edit-profile').addEventListener('click', openProfileEditor);
    container.querySelector('#me-add-val').addEventListener('click', openValueEditor);
    container.querySelector('#me-add-trigger').addEventListener('click', openTriggerEditor);
    container.querySelector('#me-add-pattern').addEventListener('click', openPatternEditor);
    container.querySelector('#me-add-note').addEventListener('click', openNoteEditor);

    container.querySelectorAll('[data-del-val]').forEach((b) =>
      b.addEventListener('click', () => {
        state.values = state.values.filter((x) => x.id !== b.dataset.delVal);
        saveState();
        renderMeSection(container);
      })
    );
    container.querySelectorAll('[data-del-trg]').forEach((b) =>
      b.addEventListener('click', () => {
        state.triggers = state.triggers.filter((x) => x.id !== b.dataset.delTrg);
        saveState();
        renderMeSection(container);
      })
    );
    container.querySelectorAll('[data-del-pat]').forEach((b) =>
      b.addEventListener('click', () => {
        state.patterns = state.patterns.filter((x) => x.id !== b.dataset.delPat);
        saveState();
        renderMeSection(container);
      })
    );
    container.querySelectorAll('[data-del-note]').forEach((b) =>
      b.addEventListener('click', () => {
        state.notes = state.notes.filter((x) => x.id !== b.dataset.delNote);
        saveState();
        renderMeSection(container);
      })
    );
  }

  function renderTrendAndEvidenceSection(container) {
    const filteredMoods = state.moods
      .filter((m) => ui.chartDomain === 'all' || m.domain === ui.chartDomain)
      .slice(-12);

    const avgMood = filteredMoods.length
      ? (filteredMoods.reduce((s, m) => s + Number(m.score), 0) / filteredMoods.length).toFixed(1)
      : '—';

    const avgDrop = state.conflicts.length
      ? (
          state.conflicts.reduce((s, c) => s + (Number(c.moodBefore) - Number(c.moodAfter)), 0) /
          state.conflicts.length
        ).toFixed(1)
      : '—';

    container.innerHTML = `
      <div class="stack">
        <div class="card">
          <div class="section-head">
            <div>
              <h2 class="section-title">情緒強度趨勢圖</h2>
              <p class="section-subtitle">每次傾訴分析與回穩都會自動畫在這裡</p>
            </div>
            <button type="button" class="btn btn-tonal btn-sm" id="tr-add-mood">+ 紀錄此刻</button>
          </div>
          <div class="chip-row" style="margin-bottom:8px;">
            ${['all', 'family', 'work', 'self']
              .map(
                (d) => `<button type="button" class="chip ${ui.chartDomain === d ? 'active' : ''}" data-c-dom="${d}">${
                  d === 'all' ? '全部' : domainLabel(d)
                }</button>`
              )
              .join('')}
          </div>
          ${renderMoodChartHTML(filteredMoods)}
          <div class="metrics-grid">
            <div class="metric-tile"><div class="metric-val tabular">${avgMood}</div><div class="metric-label">平均強度</div></div>
            <div class="metric-tile"><div class="metric-val tabular">${avgDrop === '—' ? '—' : `-${avgDrop}`}</div><div class="metric-label">分析平均降溫</div></div>
            <div class="metric-tile"><div class="metric-val tabular">${state.conflicts.length}</div><div class="metric-label">累計分析次數</div></div>
          </div>
        </div>

        <div class="card stack-sm">
          <div class="row-between">
            <div>
              <h3 class="section-title">力量證據庫 (${state.evidence.length})</h3>
              <p class="section-subtitle">自我懷疑時回頭看看你穩住自己的證據</p>
            </div>
            <button type="button" class="btn btn-tonal btn-sm" id="tr-add-ev">+ 新增</button>
          </div>
          ${
            state.evidence.length
              ? state.evidence
                  .map(
                    (ev) => `
                  <div class="memory-item">
                    <div class="row-between">
                      <div class="row">
                        <span class="badge ${domainBadgeClass(ev.domain)}">${domainLabel(ev.domain)}</span>
                        <span class="field-hint tabular">${formatDate(ev.date)}</span>
                      </div>
                      <button type="button" class="btn btn-ghost btn-sm" data-del-ev="${ev.id}">刪除</button>
                    </div>
                    <div class="memory-item-title">${esc(ev.title)}</div>
                    <div class="memory-item-body">${esc(ev.detail)}</div>
                  </div>
                `
                  )
                  .join('')
              : `<div class="field-hint">還沒有力量證據，下次守住界線時記得記下一筆！</div>`
          }
        </div>
      </div>
    `;

    container.querySelector('#tr-add-mood').addEventListener('click', () => openMoodCheckinSheet());
    container.querySelector('#tr-add-ev').addEventListener('click', () => openEvidenceEditor());
    container.querySelectorAll('[data-c-dom]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.chartDomain = b.dataset.cDom;
        ui.selectedMoodId = null;
        renderTrendAndEvidenceSection(container);
      });
    });
    container.querySelectorAll('[data-mood-point]').forEach((pt) => {
      pt.addEventListener('click', () => {
        ui.selectedMoodId = pt.dataset.moodPoint;
        renderTrendAndEvidenceSection(container);
      });
    });
    container.querySelectorAll('[data-del-ev]').forEach((b) => {
      b.addEventListener('click', () => {
        state.evidence = state.evidence.filter((e) => e.id !== b.dataset.delEv);
        saveState();
        renderTrendAndEvidenceSection(container);
      });
    });
  }

  function renderMoodChartHTML(points) {
    if (!points.length) {
      return `<div class="card-subtle" style="text-align:center;padding:20px;"><div class="memory-item-body">尚無情緒紀錄點。</div></div>`;
    }
    const W = 340, H = 158, padL = 26, padR = 14, padT = 14, padB = 26;
    const plotW = W - padL - padR, plotH = H - padT - padB;

    const coords = points.map((m, idx) => {
      const x = points.length === 1 ? padL + plotW / 2 : padL + (plotW * idx) / (points.length - 1);
      const y = padT + plotH - ((Number(m.score) - 1) / 9) * plotH;
      return { ...m, x, y };
    });

    const polyPoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const areaPath =
      coords.length > 1
        ? `M ${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} ` +
          coords.map((c) => `L ${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ') +
          ` L ${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`
        : '';

    const selected = coords.find((c) => c.id === ui.selectedMoodId) || coords[coords.length - 1];
    const tone = moodTone(selected.score);
    const ptColor = (d) => (d === 'family' ? 'var(--family)' : d === 'work' ? 'var(--work)' : 'var(--primary)');

    return `
      <div class="chart-box">
        <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="情緒強度趨勢折線圖">
          <defs>
            <linearGradient id="moodAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="var(--primary)" stop-opacity="0.24"/>
              <stop offset="100%" stop-color="var(--primary)" stop-opacity="0.01"/>
            </linearGradient>
          </defs>
          ${[10, 7, 4, 1]
            .map((v) => {
              const y = padT + plotH - ((v - 1) / 9) * plotH;
              return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="${v === 7 ? '3 3' : '0'}" stroke-width="1"/>
              <text x="${padL - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="var(--text-muted)">${v}</text>`;
            })
            .join('')}
          ${areaPath ? `<path d="${areaPath}" fill="url(#moodAreaGrad)"/>` : ''}
          ${coords.length > 1 ? `<polyline fill="none" stroke="var(--primary)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="${polyPoints}"/>` : ''}
          ${coords
            .map((c, idx) => {
              const isSel = c.id === selected.id;
              const showX = coords.length <= 6 || idx === 0 || idx === coords.length - 1 || idx % 2 === 0;
              return `<g class="chart-point-btn" data-mood-point="${c.id}">
                <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="12" fill="transparent"/>
                ${isSel ? `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="8" fill="${ptColor(c.domain)}" fill-opacity="0.22"/>` : ''}
                <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${isSel ? 5.2 : 4}" fill="${ptColor(c.domain)}" stroke="var(--surface)" stroke-width="2"/>
              </g>
              ${showX ? `<text x="${c.x.toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="9.5" fill="var(--text-muted)">${esc(formatShortDate(c.date))}</text>` : ''}`;
            })
            .join('')}
        </svg>
        <div class="chart-tooltip">
          <div>
            <div class="row" style="gap:6px;margin-bottom:2px;">
              <span class="badge ${domainBadgeClass(selected.domain)}">${domainLabel(selected.domain)}</span>
              <span class="badge ${tone.cls} tabular">強度 ${selected.score}/10</span>
              <span class="field-hint tabular">${formatShortDate(selected.date)}</span>
            </div>
            <div style="color:var(--text);font-size:12.5px;">${esc(selected.note || selected.tag || '')}</div>
          </div>
        </div>
      </div>
    `;
  }

  // --------------------------------------------------------------------------
  // TAB 3: TOOLS & BACKUP (60s Breath / Scripts / AI Brief & Data)
  // --------------------------------------------------------------------------
  function renderToolsView() {
    const root = document.getElementById('tools-container');
    root.innerHTML = `
      <div class="stack">
        <div class="segmented">
          <button type="button" class="seg-btn ${ui.toolsSubTab === 'breathe' ? 'active' : ''}" data-t-sub="breathe">60秒呼吸</button>
          <button type="button" class="seg-btn ${ui.toolsSubTab === 'scripts' ? 'active' : ''}" data-t-sub="scripts">實戰話術庫</button>
          <button type="button" class="seg-btn ${ui.toolsSubTab === 'data' ? 'active' : ''}" data-t-sub="data">備份與設定</button>
        </div>
        <div id="tools-sub-content"></div>
      </div>
    `;

    root.querySelectorAll('[data-t-sub]').forEach((b) => {
      b.addEventListener('click', () => {
        stopBreather();
        ui.toolsSubTab = b.dataset.tSub;
        renderToolsView();
      });
    });

    const sub = root.querySelector('#tools-sub-content');
    if (ui.toolsSubTab === 'breathe') renderBreatherUI(sub);
    else if (ui.toolsSubTab === 'scripts') renderScriptsVault(sub);
    else renderDataAndSettingsSection(sub);
  }

  function renderScriptsVault(container) {
    const q = ui.scriptSearch.trim().toLowerCase();
    const list = state.scripts.filter((s) => {
      if (ui.scriptFilter === 'fav' && !s.favorite) return false;
      if ((ui.scriptFilter === 'family' || ui.scriptFilter === 'work') && s.domain !== ui.scriptFilter) return false;
      if (!q) return true;
      return `${s.scenario} ${s.gentle} ${s.firm} ${s.decisive}`.toLowerCase().includes(q);
    });

    container.innerHTML = `
      <div class="stack-sm">
        <div class="row-between">
          <div>
            <h2 class="section-title">實戰界線話術庫</h2>
            <p class="section-subtitle">每則皆含溫和／堅定／果斷 3 種力道</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-add-script">+ 新增話術</button>
        </div>
        <input type="search" id="script-search" class="input" value="${esc(ui.scriptSearch)}" placeholder="搜尋情境，如：插單、比較、下班、為你好…">
        <div class="chip-row">
          ${[['all', '全部'], ['family', '家庭'], ['work', '職場'], ['fav', '★ 已收藏']]
            .map(([k, lbl]) => `<button type="button" class="chip ${ui.scriptFilter === k ? 'active' : ''}" data-s-filter="${k}">${lbl}</button>`)
            .join('')}
        </div>
        ${
          list.length
            ? list
                .map((s) => {
                  const tier = ui.scriptActiveTier[s.id] || 'firm';
                  const activeText = s[tier] || s.firm || s.gentle || s.decisive || '';
                  return `
                    <article class="script-card">
                      <div class="row-between">
                        <div class="row" style="min-width:0;">
                          <span class="badge ${domainBadgeClass(s.domain)}">${domainLabel(s.domain)}</span>
                          <strong style="font-size:14.5px;">${esc(s.scenario)}</strong>
                        </div>
                        <button type="button" class="icon-btn icon-btn-sm" data-fav-script="${s.id}" aria-label="收藏話術">
                          <span style="font-size:17px;color:${s.favorite ? 'var(--warn)' : 'var(--text-muted)'};">${s.favorite ? '★' : '☆'}</span>
                        </button>
                      </div>
                      <div class="segmented">
                        ${[['gentle', '🌿 溫和'], ['firm', '⚓ 堅定'], ['decisive', '🛡️ 果斷']]
                          .map(([k, lbl]) => `<button type="button" class="seg-btn ${tier === k ? 'active' : ''}" data-script-tier="${s.id}:${k}">${lbl}</button>`)
                          .join('')}
                      </div>
                      <div class="script-quote">${esc(activeText)}</div>
                      <div class="row-between">
                        <button type="button" class="btn btn-ghost btn-sm" data-del-script="${s.id}">刪除</button>
                        <button type="button" class="btn btn-tonal btn-sm" data-copy-script="${s.id}">一鍵複製</button>
                      </div>
                    </article>
                  `;
                })
                .join('')
            : `<div class="empty-state"><div class="empty-title">找不到符合的話術</div></div>`
        }
      </div>
    `;

    container.querySelector('#btn-add-script').addEventListener('click', () => openScriptEditor(null));
    container.querySelector('#script-search').addEventListener('input', (e) => {
      ui.scriptSearch = e.target.value;
      renderScriptsVault(container);
      const inp = container.querySelector('#script-search');
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    });
    container.querySelectorAll('[data-s-filter]').forEach((b) =>
      b.addEventListener('click', () => {
        ui.scriptFilter = b.dataset.sFilter;
        renderScriptsVault(container);
      })
    );
    container.querySelectorAll('[data-script-tier]').forEach((b) =>
      b.addEventListener('click', () => {
        const [sid, t] = b.dataset.scriptTier.split(':');
        ui.scriptActiveTier[sid] = t;
        renderScriptsVault(container);
      })
    );
    container.querySelectorAll('[data-fav-script]').forEach((b) =>
      b.addEventListener('click', () => {
        const sc = state.scripts.find((x) => x.id === b.dataset.favScript);
        if (!sc) return;
        sc.favorite = !sc.favorite;
        saveState();
        renderScriptsVault(container);
      })
    );
    container.querySelectorAll('[data-copy-script]').forEach((b) =>
      b.addEventListener('click', () => {
        const sc = state.scripts.find((x) => x.id === b.dataset.copyScript);
        if (!sc) return;
        const tier = ui.scriptActiveTier[sc.id] || 'firm';
        copyText(sc[tier] || sc.firm || sc.gentle || sc.decisive, '已複製實戰話術！');
      })
    );
    container.querySelectorAll('[data-del-script]').forEach((b) =>
      b.addEventListener('click', () => {
        if (!confirm('確定要刪除這則話術嗎？')) return;
        state.scripts = state.scripts.filter((x) => x.id !== b.dataset.delScript);
        saveState();
        renderScriptsVault(container);
      })
    );
  }

  function renderDataAndSettingsSection(container) {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

    container.innerHTML = `
      <div class="stack">
        <div class="card stack-sm">
          <h2 class="section-title">外觀主題</h2>
          <div class="segmented">
            ${[['light', '淺色'], ['dark', '深色'], ['auto', '自動跟隨系統']]
              .map(([m, lbl]) => `<button type="button" class="seg-btn ${state.meta.theme === m ? 'active' : ''}" data-set-theme="${m}">${lbl}</button>`)
              .join('')}
          </div>
        </div>

        <div class="card-tinted stack-sm">
          <h3 class="section-title">一鍵複製記憶簡報給 AI</h3>
          <p class="section-subtitle">把你的性格、地雷、人物界線與近期分析整理成 Markdown，貼給 Gemini / ChatGPT / Claude 延續對話。</p>
          <div class="row-wrap">
            <button type="button" class="btn btn-primary btn-sm" id="t-copy-brief">一鍵複製完整簡報</button>
            <button type="button" class="btn btn-outline btn-sm" id="t-preview-brief">自訂與預覽</button>
          </div>
        </div>

        <div class="card stack-sm">
          <h3 class="section-title">本機 JSON 備份與還原</h3>
          <p class="section-subtitle">所有資料皆私密儲存在你的手機瀏覽器中，換機前可匯出備份。</p>
          <div class="row">
            <button type="button" class="btn btn-outline" style="flex:1;" id="t-export-json">匯出 JSON 備份</button>
            <button type="button" class="btn btn-outline" style="flex:1;" id="t-import-json">還原 JSON 備份</button>
          </div>
        </div>

        <div class="card stack-sm">
          <h3 class="section-title">範例模式與真實檔案</h3>
          ${
            state.meta.isDemoMode
              ? `<p class="section-subtitle">目前載入了預設範例檔案。準備好就能一鍵清空，開始屬於你的真實紀錄。</p>
                 <button type="button" class="btn btn-primary btn-block" id="t-clear-demo">清空範例資料，切換真實檔案</button>`
              : `<p class="section-subtitle">目前正在使用你的真實檔案。</p>
                 <button type="button" class="btn btn-outline btn-block" id="t-reload-demo">重新載入範例資料（會覆蓋目前資料）</button>`
          }
        </div>

        <div class="card stack-xs">
          <h3 class="section-title">Android PWA 安裝狀態</h3>
          <p class="section-subtitle">${
            isStandalone
              ? '✅ 目前已以獨立 App 模式運行，支援完全離線使用。'
              : ui.deferredInstallPrompt
              ? '📲 已就緒！點擊下方按鈕即可安裝到 Android 主畫面。'
              : '若未看到安裝橫幅，請點 Chrome 右上角「⋮」→「安裝應用程式」或「加到主畫面」。'
          }</p>
          ${!isStandalone && ui.deferredInstallPrompt ? `<button type="button" class="btn btn-primary btn-sm" id="t-install-now">立即安裝到主畫面</button>` : ''}
        </div>
      </div>
    `;

    container.querySelectorAll('[data-set-theme]').forEach((b) =>
      b.addEventListener('click', () => {
        setTheme(b.dataset.setTheme);
        renderDataAndSettingsSection(container);
        showToast('已切換主題');
      })
    );
    container.querySelector('#t-copy-brief').addEventListener('click', () => {
      copyText(generateAIBriefing(), '已複製「個人與人物記憶簡報」！');
    });
    container.querySelector('#t-preview-brief').addEventListener('click', openAIBriefSheet);
    container.querySelector('#t-export-json').addEventListener('click', exportJSONBackup);
    container.querySelector('#t-import-json').addEventListener('click', triggerJSONImport);

    const clr = container.querySelector('#t-clear-demo');
    if (clr) clr.addEventListener('click', openClearDemoSheet);

    const rel = container.querySelector('#t-reload-demo');
    if (rel) {
      rel.addEventListener('click', () => {
        if (!confirm('確定覆蓋目前資料並重新載入範例檔案嗎？建議先匯出 JSON 備份。')) return;
        const t = state.meta.theme;
        state = createDemoState();
        state.meta.theme = t;
        ui.activeResultId = null;
        saveState();
        renderActiveTab();
        showToast('已重新載入範例檔案');
      });
    }

    const inst = container.querySelector('#t-install-now');
    if (inst) inst.addEventListener('click', triggerPWAInstall);
  }

  // --------------------------------------------------------------------------
  // 60-Second Grounding Breather
  // --------------------------------------------------------------------------
  const BREATH_PATTERNS = {
    '4-4-6': [
      { key: 'inhale', label: '緩慢吸氣', sec: 4 },
      { key: 'hold', label: '輕柔停留', sec: 4 },
      { key: 'exhale', label: '長長吐氣', sec: 6 }
    ],
    '4-4-4-4': [
      { key: 'inhale', label: '鼻吸進氣', sec: 4 },
      { key: 'hold', label: '穩定停留', sec: 4 },
      { key: 'exhale', label: '緩緩吐氣', sec: 4 },
      { key: 'hold', label: '靜止歸零', sec: 4 }
    ],
    '4-7-8': [
      { key: 'inhale', label: '輕輕吸氣', sec: 4 },
      { key: 'hold', label: '深度停留', sec: 7 },
      { key: 'exhale', label: '徹底吐氣', sec: 8 }
    ]
  };

  const BREATH_QUOTES = [
    '現在這一刻你是安全的，先不必急著回覆任何人。',
    '吐氣時把肩膀放下來，把不屬於你的緊張吐出去。',
    '情緒只是經過的浪，你的身體是穩穩的岸。',
    '你可以慢半拍回應，不需要在情緒最高點做決定。'
  ];

  let breathTimer = null;
  let breathState = { running: false, totalLeft: 60, phaseIdx: 0, phaseLeft: 4, quoteIdx: 0 };

  function stopBreather() {
    if (breathTimer) {
      clearInterval(breathTimer);
      breathTimer = null;
    }
    breathState.running = false;
  }

  function renderBreatherUI(container) {
    stopBreather();
    const pattern = BREATH_PATTERNS[ui.breatherMode];
    breathState = { running: false, totalLeft: 60, phaseIdx: 0, phaseLeft: pattern[0].sec, quoteIdx: 0 };

    container.innerHTML = `
      <div class="card breather-stage">
        <div class="segmented" style="width:100%;">
          <button type="button" class="seg-btn ${ui.breatherMode === '4-4-6' ? 'active' : ''}" data-bmode="4-4-6">4-4-6 降溫</button>
          <button type="button" class="seg-btn ${ui.breatherMode === '4-4-4-4' ? 'active' : ''}" data-bmode="4-4-4-4">4-4-4-4 箱式</button>
          <button type="button" class="seg-btn ${ui.breatherMode === '4-7-8' ? 'active' : ''}" data-bmode="4-7-8">4-7-8 放鬆</button>
        </div>
        <div class="breather-orb-wrap">
          <div class="breather-ring"></div>
          <div class="breather-orb" id="br-orb">
            <div class="breather-phase-label" id="br-phase-label">準備穩壓</div>
            <div class="breather-phase-sec tabular" id="br-phase-sec">60s</div>
          </div>
        </div>
        <div class="breather-countdown tabular" id="br-total">剩餘 60 秒・拉長吐氣啟動副交感神經</div>
        <div class="breather-anchor-quote" id="br-quote">${BREATH_QUOTES[0]}</div>
        <div class="row" style="width:100%;max-width:320px;">
          <button type="button" class="btn btn-primary" style="flex:1;" id="br-toggle">開始 60 秒穩壓</button>
          <button type="button" class="btn btn-outline" id="br-reset">重設</button>
        </div>
        <label class="check-row" style="font-size:12.5px;color:var(--text-secondary);">
          <input type="checkbox" id="br-vibrate" ${ui.breatherVibrate ? 'checked' : ''}>
          <span>換氣時輕微震動提醒（Android 支援）</span>
        </label>
      </div>
    `;

    const orb = container.querySelector('#br-orb');
    const phaseLabel = container.querySelector('#br-phase-label');
    const phaseSec = container.querySelector('#br-phase-sec');
    const totalEl = container.querySelector('#br-total');
    const quoteEl = container.querySelector('#br-quote');
    const toggleBtn = container.querySelector('#br-toggle');

    function updateVisual(isDone = false) {
      if (isDone) {
        orb.className = 'breather-orb';
        phaseLabel.textContent = '穩壓完成';
        phaseSec.textContent = '✓';
        totalEl.textContent = '已完成 60 秒身體定錨';
        quoteEl.textContent = '做得很好，你已經把自己帶回安全區了。';
        toggleBtn.textContent = '再做一次 60 秒';
        return;
      }
      const p = BREATH_PATTERNS[ui.breatherMode][breathState.phaseIdx];
      orb.className = `breather-orb phase-${p.key}`;
      phaseLabel.textContent = p.label;
      phaseSec.textContent = `${breathState.phaseLeft}`;
      totalEl.textContent = `剩餘 ${breathState.totalLeft} 秒`;
      quoteEl.textContent = BREATH_QUOTES[breathState.quoteIdx % BREATH_QUOTES.length];
    }

    function buzz(ms) {
      if (ui.breatherVibrate && navigator.vibrate) {
        try { navigator.vibrate(ms); } catch (_) {}
      }
    }

    toggleBtn.addEventListener('click', () => {
      if (breathState.running) {
        stopBreather();
        toggleBtn.textContent = '繼續呼吸';
        return;
      }
      const steps = BREATH_PATTERNS[ui.breatherMode];
      if (breathState.totalLeft <= 0) {
        breathState = { running: true, totalLeft: 60, phaseIdx: 0, phaseLeft: steps[0].sec, quoteIdx: 0 };
      } else {
        breathState.running = true;
      }
      toggleBtn.textContent = '暫停';
      buzz(25);
      updateVisual(false);

      breathTimer = setInterval(() => {
        breathState.totalLeft -= 1;
        breathState.phaseLeft -= 1;
        if (breathState.totalLeft <= 0) {
          stopBreather();
          buzz([40, 60, 40]);
          updateVisual(true);
          return;
        }
        if (breathState.phaseLeft <= 0) {
          breathState.phaseIdx = (breathState.phaseIdx + 1) % steps.length;
          breathState.phaseLeft = steps[breathState.phaseIdx].sec;
          if (breathState.phaseIdx === 0) breathState.quoteIdx += 1;
          buzz(20);
        }
        updateVisual(false);
      }, 1000);
    });

    container.querySelector('#br-reset').addEventListener('click', () => renderBreatherUI(container));
    container.querySelector('#br-vibrate').addEventListener('change', (e) => (ui.breatherVibrate = e.target.checked));
    container.querySelectorAll('[data-bmode]').forEach((b) =>
      b.addEventListener('click', () => {
        ui.breatherMode = b.dataset.bmode;
        renderBreatherUI(container);
      })
    );
  }

  function openBreatherSheet() {
    openSheet('60 秒穩壓呼吸', '<div id="sheet-breather-mount"></div>');
    renderBreatherUI(document.getElementById('sheet-breather-mount'));
  }

  // --------------------------------------------------------------------------
  // Person Detail & Editors
  // --------------------------------------------------------------------------
  function openPersonDetailSheet(personId) {
    const person = state.people.find((p) => p.id === personId);
    if (!person) return;
    const dm = drainMeta(person.drain);
    const history = getPersonCombinedHistory(person);

    openSheet(
      `${person.name}（${person.relation || domainLabel(person.domain)}）`,
      `
      <div class="stack">
        <div class="row-between">
          <div class="row">
            <span class="badge ${domainBadgeClass(person.domain)}">${domainLabel(person.domain)}</span>
            <span class="badge ${dm.cls} tabular">消耗度 ${person.drain}/10</span>
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="pd-btn-edit">編輯檔案</button>
        </div>
        <div class="drain-bar-track">
          <div class="drain-bar-fill" style="width:${Number(person.drain) * 10}%;background:${dm.color};"></div>
        </div>
        ${person.pattern ? `<div class="kv-block"><div class="kv-label">常見互動模式</div><div>${esc(person.pattern)}</div></div>` : ''}
        <div class="kv-block">
          <div class="kv-label">我的界線原則</div>
          ${
            person.boundaries?.length
              ? `<ul style="margin:4px 0 0 18px;padding:0;display:flex;flex-direction:column;gap:4px;">${person.boundaries.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`
              : `<div class="field-hint">尚未設定界線原則</div>`
          }
        </div>
        <div class="row">
          <button type="button" class="btn btn-tonal btn-sm" style="flex:1;" id="pd-btn-add-int">+ 新增互動紀錄</button>
          <button type="button" class="btn btn-danger-tonal btn-sm" id="pd-btn-delete">刪除人物</button>
        </div>
        <div class="divider"></div>
        <div>
          <h3 class="section-title" style="margin-bottom:10px;">過往衝突與互動歷史 (${history.length})</h3>
          ${
            history.length
              ? `<div class="timeline">
                ${history
                  .map(
                    (h) => `
                  <div class="timeline-item stack-xs">
                    <div class="row-between">
                      <span class="badge ${h.fromLab ? 'badge-work' : 'badge-calm'}">${esc(h.type)}</span>
                      <span class="field-hint tabular">${formatDate(h.date)}・強度 ${h.drain}/10</span>
                    </div>
                    <div style="color:var(--text);">${esc(h.summary)}</div>
                    ${h.reflection ? `<div class="field-hint" style="color:var(--primary-text);">${esc(h.reflection)}</div>` : ''}
                  </div>
                `
                  )
                  .join('')}
              </div>`
              : `<div class="field-hint">尚無互動歷史。</div>`
          }
        </div>
      </div>
    `
    );

    const body = document.getElementById('sheet-body');
    body.querySelector('#pd-btn-edit').addEventListener('click', () => openPersonEditorSheet(person));
    body.querySelector('#pd-btn-add-int').addEventListener('click', () => openInteractionEditorSheet(person));
    body.querySelector('#pd-btn-delete').addEventListener('click', () => {
      if (!confirm(`確定刪除「${person.name}」的檔案嗎？`)) return;
      state.people = state.people.filter((p) => p.id !== person.id);
      saveState();
      closeSheet();
      renderActiveTab();
      showToast('已刪除人物檔案');
    });
  }

  function openPersonEditorSheet(existing) {
    const isEdit = Boolean(existing);
    const p = existing || { name: '', domain: 'family', relation: '', drain: 6, pattern: '', boundaries: [], notes: '' };
    openSheet(
      isEdit ? `編輯人物：${p.name}` : '新增人物',
      `
      <form id="person-form" class="stack-sm">
        <div class="field">
          <label class="field-label" for="pf-name">稱呼／姓名 *</label>
          <input id="pf-name" class="input" required value="${esc(p.name)}" placeholder="例：媽媽、主管 Alex">
        </div>
        <div class="row">
          <div class="field" style="flex:1;">
            <label class="field-label" for="pf-domain">場域</label>
            <select id="pf-domain" class="select">
              <option value="family" ${p.domain === 'family' ? 'selected' : ''}>家庭</option>
              <option value="work" ${p.domain === 'work' ? 'selected' : ''}>職場</option>
              <option value="other" ${p.domain === 'other' ? 'selected' : ''}>其他</option>
            </select>
          </div>
          <div class="field" style="flex:1;">
            <label class="field-label" for="pf-relation">關係</label>
            <input id="pf-relation" class="input" value="${esc(p.relation)}" placeholder="例：母親、主管">
          </div>
        </div>
        <div class="field">
          <label class="field-label" for="pf-drain"><span>消耗度</span><span class="badge badge-warn tabular" id="pf-drain-val">${p.drain}/10</span></label>
          <input type="range" id="pf-drain" class="range-input" min="1" max="10" value="${p.drain}">
        </div>
        <div class="field">
          <label class="field-label" for="pf-pattern">對方互動模式</label>
          <textarea id="pf-pattern" class="textarea">${esc(p.pattern)}</textarea>
        </div>
        <div class="field">
          <label class="field-label" for="pf-boundaries">我的界線原則（一行一條）</label>
          <textarea id="pf-boundaries" class="textarea">${esc((p.boundaries || []).join('\n'))}</textarea>
        </div>
        <button type="submit" class="btn btn-primary btn-block">${isEdit ? '儲存修改' : '建立人物'}</button>
      </form>
    `
    );

    const form = document.getElementById('person-form');
    const dIn = form.querySelector('#pf-drain');
    const dBadge = form.querySelector('#pf-drain-val');
    dIn.addEventListener('input', () => (dBadge.textContent = `${dIn.value}/10`));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = form.querySelector('#pf-name').value.trim();
      if (!name) return;
      const boundaries = form.querySelector('#pf-boundaries').value.split('\n').map((s) => s.trim()).filter(Boolean);
      if (isEdit) {
        existing.name = name;
        existing.domain = form.querySelector('#pf-domain').value;
        existing.relation = form.querySelector('#pf-relation').value.trim();
        existing.drain = Number(dIn.value);
        existing.pattern = form.querySelector('#pf-pattern').value.trim();
        existing.boundaries = boundaries;
        saveState();
        openPersonDetailSheet(existing.id);
      } else {
        state.people.unshift({
          id: uid(),
          name,
          domain: form.querySelector('#pf-domain').value,
          relation: form.querySelector('#pf-relation').value.trim(),
          drain: Number(dIn.value),
          pattern: form.querySelector('#pf-pattern').value.trim(),
          boundaries,
          notes: '',
          interactions: []
        });
        saveState();
        closeSheet();
      }
      renderActiveTab();
      showToast('已儲存人物檔案');
    });
  }

  function openInteractionEditorSheet(person) {
    openSheet(
      `新增與「${person.name}」的互動`,
      `
      <form id="int-form" class="stack-sm">
        <div class="row">
          <div class="field" style="flex:1;"><label class="field-label" for="if-date">日期</label><input type="date" id="if-date" class="input" value="${todayInputValue()}"></div>
          <div class="field" style="flex:1;"><label class="field-label" for="if-type">性質</label><select id="if-type" class="select"><option value="衝突">衝突</option><option value="消耗事件">消耗事件</option><option value="界線守住">界線守住</option></select></div>
        </div>
        <div class="field"><label class="field-label" for="if-summary">經過 *</label><textarea id="if-summary" class="textarea" required></textarea></div>
        <div class="field"><label class="field-label" for="if-reflection">覺察／策略</label><textarea id="if-reflection" class="textarea" style="min-height:66px;"></textarea></div>
        <button type="submit" class="btn btn-primary btn-block">儲存紀錄</button>
      </form>
    `
    );
    document.getElementById('int-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      person.interactions = person.interactions || [];
      person.interactions.unshift({
        id: uid(),
        date: new Date(f.querySelector('#if-date').value + 'T12:00:00').toISOString(),
        type: f.querySelector('#if-type').value,
        drain: person.drain || 6,
        summary: f.querySelector('#if-summary').value.trim(),
        reflection: f.querySelector('#if-reflection').value.trim()
      });
      saveState();
      openPersonDetailSheet(person.id);
      renderActiveTab();
      showToast('已新增互動歷史');
    });
  }

  function openProfileEditor() {
    const p = state.profile;
    openSheet(
      '編輯我的性格與背景',
      `
      <form id="prof-form" class="stack-sm">
        <div class="field"><label class="field-label" for="pr-nick">稱呼</label><input id="pr-nick" class="input" value="${esc(p.nickname)}"></div>
        <div class="field"><label class="field-label" for="pr-motto">定錨句</label><input id="pr-motto" class="input" value="${esc(p.motto)}"></div>
        <div class="field"><label class="field-label" for="pr-traits">性格特質（頓號分隔）</label><input id="pr-traits" class="input" value="${esc((p.personalityTraits || []).join('、'))}"></div>
        <div class="field"><label class="field-label" for="pr-needs">核心需求</label><textarea id="pr-needs" class="textarea" style="min-height:64px;">${esc(p.coreNeeds)}</textarea></div>
        <div class="field"><label class="field-label" for="pr-fam">家庭背景</label><textarea id="pr-fam" class="textarea" style="min-height:64px;">${esc(p.familyContext)}</textarea></div>
        <div class="field"><label class="field-label" for="pr-work">職場背景</label><textarea id="pr-work" class="textarea" style="min-height:64px;">${esc(p.workContext)}</textarea></div>
        <button type="submit" class="btn btn-primary btn-block">儲存</button>
      </form>
    `
    );
    document.getElementById('prof-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      state.profile.nickname = f.querySelector('#pr-nick').value.trim() || '我';
      state.profile.motto = f.querySelector('#pr-motto').value.trim();
      state.profile.personalityTraits = f.querySelector('#pr-traits').value.split(/[,，、\n]/).map((s) => s.trim()).filter(Boolean);
      state.profile.coreNeeds = f.querySelector('#pr-needs').value.trim();
      state.profile.familyContext = f.querySelector('#pr-fam').value.trim();
      state.profile.workContext = f.querySelector('#pr-work').value.trim();
      saveState();
      closeSheet();
      renderActiveTab();
      showToast('已更新個人檔案');
    });
  }

  function openValueEditor() {
    openSheet(
      '新增核心價值觀',
      `<form id="val-form" class="stack-sm">
        <div class="field"><label class="field-label" for="vf-title">價值觀 *</label><input id="vf-title" class="input" required></div>
        <div class="field"><label class="field-label" for="vf-why">為什麼重要</label><textarea id="vf-why" class="textarea"></textarea></div>
        <button type="submit" class="btn btn-primary btn-block">儲存</button>
      </form>`
    );
    document.getElementById('val-form').addEventListener('submit', (e) => {
      e.preventDefault();
      state.values.unshift({ id: uid(), title: e.target.querySelector('#vf-title').value.trim(), why: e.target.querySelector('#vf-why').value.trim() });
      saveState();
      closeSheet();
      renderActiveTab();
    });
  }

  function openTriggerEditor() {
    openSheet(
      '新增情緒地雷',
      `<form id="trg-form" class="stack-sm">
        <div class="field"><label class="field-label" for="tf-domain">場域</label><select id="tf-domain" class="select"><option value="family">家庭</option><option value="work">職場</option><option value="self">自我</option></select></div>
        <div class="field"><label class="field-label" for="tf-title">觸發情境 *</label><input id="tf-title" class="input" required></div>
        <div class="field"><label class="field-label" for="tf-anchor">踩雷時的提醒</label><textarea id="tf-anchor" class="textarea"></textarea></div>
        <button type="submit" class="btn btn-primary btn-block">儲存</button>
      </form>`
    );
    document.getElementById('trg-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      state.triggers.unshift({ id: uid(), domain: f.querySelector('#tf-domain').value, title: f.querySelector('#tf-title').value.trim(), reaction: '', anchor: f.querySelector('#tf-anchor').value.trim() });
      saveState();
      closeSheet();
      renderActiveTab();
    });
  }

  function openPatternEditor() {
    openSheet(
      '新增內耗模式',
      `<form id="pat-form" class="stack-sm">
        <div class="field"><label class="field-label" for="pt-title">模式名稱 *</label><input id="pt-title" class="input" required></div>
        <div class="field"><label class="field-label" for="pt-breaker">中斷開關</label><textarea id="pt-breaker" class="textarea"></textarea></div>
        <button type="submit" class="btn btn-primary btn-block">儲存</button>
      </form>`
    );
    document.getElementById('pat-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      state.patterns.unshift({ id: uid(), title: f.querySelector('#pt-title').value.trim(), loop: '', breaker: f.querySelector('#pt-breaker').value.trim() });
      saveState();
      closeSheet();
      renderActiveTab();
    });
  }

  function openNoteEditor() {
    openSheet(
      '新增想法筆記',
      `<form id="note-form" class="stack-sm">
        <div class="field"><label class="field-label" for="nf-domain">分類</label><select id="nf-domain" class="select"><option value="self">自我</option><option value="family">家庭</option><option value="work">職場</option></select></div>
        <div class="field"><label class="field-label" for="nf-title">標題 *</label><input id="nf-title" class="input" required></div>
        <div class="field"><label class="field-label" for="nf-content">內容</label><textarea id="nf-content" class="textarea" style="min-height:100px;"></textarea></div>
        <button type="submit" class="btn btn-primary btn-block">儲存</button>
      </form>`
    );
    document.getElementById('note-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      state.notes.unshift({ id: uid(), domain: f.querySelector('#nf-domain').value, title: f.querySelector('#nf-title').value.trim(), content: f.querySelector('#nf-content').value.trim(), createdAt: new Date().toISOString() });
      saveState();
      closeSheet();
      renderActiveTab();
    });
  }

  function openScriptEditor() {
    openSheet(
      '新增實戰話術',
      `<form id="script-form" class="stack-sm">
        <div class="field"><label class="field-label" for="sf-domain">場域</label><select id="sf-domain" class="select"><option value="family">家庭</option><option value="work">職場</option></select></div>
        <div class="field"><label class="field-label" for="sf-scenario">情境標題 *</label><input id="sf-scenario" class="input" required></div>
        <div class="field"><label class="field-label" for="sf-gentle">🌿 溫和版</label><textarea id="sf-gentle" class="textarea" style="min-height:60px;"></textarea></div>
        <div class="field"><label class="field-label" for="sf-firm">⚓ 堅定版</label><textarea id="sf-firm" class="textarea" style="min-height:60px;"></textarea></div>
        <div class="field"><label class="field-label" for="sf-decisive">🛡️ 果斷版</label><textarea id="sf-decisive" class="textarea" style="min-height:60px;"></textarea></div>
        <button type="submit" class="btn btn-primary btn-block">儲存話術</button>
      </form>`
    );
    document.getElementById('script-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      state.scripts.unshift({
        id: uid(),
        domain: f.querySelector('#sf-domain').value,
        scenario: f.querySelector('#sf-scenario').value.trim(),
        gentle: f.querySelector('#sf-gentle').value.trim(),
        firm: f.querySelector('#sf-firm').value.trim(),
        decisive: f.querySelector('#sf-decisive').value.trim(),
        favorite: true,
        custom: true
      });
      saveState();
      closeSheet();
      renderActiveTab();
      showToast('已新增實戰話術');
    });
  }

  function openEvidenceEditor() {
    openSheet(
      '新增力量證據',
      `<form id="ev-form" class="stack-sm">
        <div class="field"><label class="field-label" for="ef-domain">場域</label><select id="ef-domain" class="select"><option value="work">職場</option><option value="family">家庭</option><option value="self">自我</option></select></div>
        <div class="field"><label class="field-label" for="ef-title">我做到的事 *</label><input id="ef-title" class="input" required></div>
        <div class="field"><label class="field-label" for="ef-detail">細節</label><textarea id="ef-detail" class="textarea"></textarea></div>
        <button type="submit" class="btn btn-primary btn-block">儲存力量證據</button>
      </form>`
    );
    document.getElementById('ev-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      state.evidence.unshift({ id: uid(), date: new Date().toISOString(), domain: f.querySelector('#ef-domain').value, title: f.querySelector('#ef-title').value.trim(), detail: f.querySelector('#ef-detail').value.trim(), pinned: true });
      saveState();
      closeSheet();
      renderActiveTab();
      showToast('已存入力量證據庫');
    });
  }

  function openMoodCheckinSheet(defaultScore = 5) {
    const tone = moodTone(defaultScore);
    openSheet(
      '紀錄此刻情緒強度',
      `<form id="mood-form" class="stack-sm">
        <div class="field"><label class="field-label" for="mf-domain">場域</label><select id="mf-domain" class="select"><option value="family">家庭</option><option value="work">職場</option><option value="self">自我</option></select></div>
        <div class="field"><label class="field-label" for="mf-score"><span>強度</span><span class="badge ${tone.cls} tabular" id="mf-sb">${defaultScore}/10</span></label><input type="range" id="mf-score" class="range-input" min="1" max="10" value="${defaultScore}"></div>
        <div class="field"><label class="field-label" for="mf-note">一句話備註</label><input id="mf-note" class="input" placeholder="此刻的感覺…"></div>
        <button type="submit" class="btn btn-primary btn-block">加入趨勢圖</button>
      </form>`
    );
    const f = document.getElementById('mood-form');
    const sc = f.querySelector('#mf-score');
    const sb = f.querySelector('#mf-sb');
    sc.addEventListener('input', () => (sb.textContent = `${sc.value}/10`));
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      state.moods.push({ id: uid(), date: new Date().toISOString(), domain: f.querySelector('#mf-domain').value, score: Number(sc.value), tag: '打卡', note: f.querySelector('#mf-note').value.trim() || '情緒打卡', source: 'checkin' });
      saveState();
      closeSheet();
      renderActiveTab();
      showToast('已更新趨勢圖');
    });
  }

  // --------------------------------------------------------------------------
  // AI Memory Briefing & Backup/Restore
  // --------------------------------------------------------------------------
  function generateAIBriefing(opts = {}) {
    const cfg = { profile: true, triggers: true, people: true, conflicts: true, notes: true, evidence: true, currentIncident: null, ...opts };
    const lines = ['# 心錨 InnerAnchor｜個人與人物記憶簡報'];
    lines.push(`> 匯出日期：${formatDate(new Date().toISOString())}（請依以上長期脈絡協助我梳理家庭與職場心理議題：優先課題分離、保護界線、語氣同理務實。）\n`);

    if (cfg.profile) {
      const p = state.profile;
      lines.push('## 一、我的性格、需求與價值觀');
      lines.push(`- 稱呼：${p.nickname || '我'}`);
      if (p.personalityTraits?.length) lines.push(`- 性格特質：${p.personalityTraits.join('、')}`);
      if (p.coreNeeds) lines.push(`- 核心需求：${p.coreNeeds}`);
      if (p.familyContext) lines.push(`- 家庭背景：${p.familyContext}`);
      if (p.workContext) lines.push(`- 職場背景：${p.workContext}`);
      state.values.forEach((v) => lines.push(`- 價值觀「${v.title}」：${v.why || ''}`));
      lines.push('');
    }
    if (cfg.triggers && (state.triggers.length || state.patterns.length)) {
      lines.push('## 二、情緒地雷與內耗模式');
      state.triggers.forEach((t) => lines.push(`- [地雷・${domainLabel(t.domain)}] ${t.title}${t.anchor ? `（有效提醒：${t.anchor}）` : ''}`));
      state.patterns.forEach((pt) => lines.push(`- [內耗] ${pt.title}${pt.breaker ? `（中斷開關：${pt.breaker}）` : ''}`));
      lines.push('');
    }
    if (cfg.people && state.people.length) {
      lines.push('## 三、人物檔案與界線原則');
      state.people.forEach((p) => {
        lines.push(`- **${p.name}**（${domainLabel(p.domain)}・${p.relation || ''}｜消耗 ${p.drain}/10）`);
        if (p.pattern) lines.push(`  - 模式：${p.pattern}`);
        if (p.boundaries?.length) lines.push(`  - 界線：${p.boundaries.join('；')}`);
      });
      lines.push('');
    }
    if (cfg.conflicts && state.conflicts.length) {
      lines.push('## 四、近期事件紀錄');
      state.conflicts.slice(0, 4).forEach((c) => {
        lines.push(`- ${formatDate(c.date)} [${domainLabel(c.domain)}${c.personName ? '・' + c.personName : ''}] ${c.fact}`);
      });
      lines.push('');
    }
    if (cfg.notes && state.notes.length) {
      lines.push('## 五、想法筆記');
      state.notes.slice(0, 4).forEach((n) => lines.push(`- ${n.title}：${n.content}`));
      lines.push('');
    }
    if (cfg.evidence && state.evidence.length) {
      lines.push('## 六、力量證據');
      state.evidence.slice(0, 3).forEach((e) => lines.push(`- ${e.title}：${e.detail}`));
      lines.push('');
    }
    if (cfg.currentIncident) {
      lines.push('---');
      lines.push('## 我現在剛發生的事（請直接針對這件事幫我深入分析與給回覆建議）：');
      lines.push(cfg.currentIncident.fact);
    } else {
      lines.push('---\n接下來我想跟你討論目前的狀況，請先簡短確認已讀懂脈絡：');
    }
    return lines.join('\n');
  }

  function openAIBriefSheet() {
    const opts = { profile: true, triggers: true, people: true, conflicts: true, notes: true, evidence: true };
    openSheet(
      '複製個人與人物記憶簡報給 AI',
      `
      <div class="stack-sm">
        <div class="row-wrap" style="gap:4px;">
          ${[['profile', '性格價值觀'], ['triggers', '地雷內耗'], ['people', '人物界線'], ['conflicts', '近期事件'], ['notes', '想法筆記'], ['evidence', '力量證據']]
            .map(([k, lbl]) => `<label class="check-row" style="padding:4px 8px;"><input type="checkbox" data-brief-opt="${k}" checked><span>${lbl}</span></label>`)
            .join('')}
        </div>
        <pre class="brief-preview" id="brief-preview-box"></pre>
        <button type="button" class="btn btn-primary btn-block" id="btn-do-copy-brief">一鍵複製記憶簡報</button>
      </div>
    `
    );
    const body = document.getElementById('sheet-body');
    const preview = body.querySelector('#brief-preview-box');
    const refresh = () => (preview.textContent = generateAIBriefing(opts));
    refresh();
    body.querySelectorAll('[data-brief-opt]').forEach((cb) =>
      cb.addEventListener('change', () => {
        opts[cb.dataset.briefOpt] = cb.checked;
        refresh();
      })
    );
    body.querySelector('#btn-do-copy-brief').addEventListener('click', () => copyText(preview.textContent, '已複製記憶簡報！'));
  }

  function exportJSONBackup() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inner-anchor-backup-${todayInputValue()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('已下載 JSON 備份檔');
  }

  function triggerJSONImport() {
    const inp = document.getElementById('json-import-input');
    inp.value = '';
    inp.click();
  }

  function handleJSONFileSelected(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !parsed.profile || !Array.isArray(parsed.people)) {
          return showToast('這不是有效的心錨備份檔');
        }
        if (!confirm('還原備份將覆蓋目前資料，確定繼續嗎？')) return;
        const base = createEmptyRealState(true, parsed.meta?.theme || state.meta.theme);
        state = {
          meta: { ...base.meta, ...(parsed.meta || {}) },
          profile: { ...base.profile, ...(parsed.profile || {}) },
          values: Array.isArray(parsed.values) ? parsed.values : [],
          triggers: Array.isArray(parsed.triggers) ? parsed.triggers : [],
          patterns: Array.isArray(parsed.patterns) ? parsed.patterns : [],
          notes: Array.isArray(parsed.notes) ? parsed.notes : [],
          people: Array.isArray(parsed.people) ? parsed.people : [],
          conflicts: Array.isArray(parsed.conflicts) ? parsed.conflicts : [],
          moods: Array.isArray(parsed.moods) ? parsed.moods : [],
          evidence: Array.isArray(parsed.evidence) ? parsed.evidence : [],
          scripts: Array.isArray(parsed.scripts) ? parsed.scripts : createStarterScripts()
        };
        ui.activeResultId = null;
        saveState();
        applyTheme(state.meta.theme);
        closeSheet();
        renderActiveTab();
        showToast('已成功還原 JSON 備份！');
      } catch (_) {
        showToast('JSON 格式錯誤，無法讀取');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  function openClearDemoSheet() {
    openSheet(
      '清空範例資料，切換真實檔案',
      `
      <div class="stack-sm">
        <p class="memory-item-body">這會清除預設的範例人物、事件紀錄、趨勢點與筆記，讓你可以從乾淨的真實檔案開始使用。</p>
        <label class="check-row" style="background:var(--bg-subtle);border-radius:var(--radius-sm);padding:10px 12px;">
          <input type="checkbox" id="chk-keep-scripts" checked>
          <span><strong>保留「實戰話術庫」內建 8 組範本</strong>（推薦）</span>
        </label>
        <div class="row">
          <button type="button" class="btn btn-outline" style="flex:1;" id="btn-cancel-clr">先不用</button>
          <button type="button" class="btn btn-primary" style="flex:1;" id="btn-confirm-clr">確認清空</button>
        </div>
      </div>
    `
    );
    document.getElementById('btn-cancel-clr').addEventListener('click', closeSheet);
    document.getElementById('btn-confirm-clr').addEventListener('click', () => {
      const keepScripts = document.getElementById('chk-keep-scripts').checked;
      state = createEmptyRealState(keepScripts, state.meta.theme);
      ui.activeResultId = null;
      ui.selectedMoodId = null;
      saveState();
      closeSheet();
      renderActiveTab();
      showToast('已切換為你的真實檔案！');
    });
  }

  // --------------------------------------------------------------------------
  // Sheet & PWA
  // --------------------------------------------------------------------------
  function openSheet(title, html) {
    stopBreather();
    document.getElementById('sheet-title').textContent = title;
    document.getElementById('sheet-body').innerHTML = html;
    document.getElementById('sheet-backdrop').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeSheet() {
    stopBreather();
    document.getElementById('sheet-backdrop').classList.add('hidden');
    document.body.style.overflow = '';
  }

  async function triggerPWAInstall() {
    if (!ui.deferredInstallPrompt) return;
    ui.deferredInstallPrompt.prompt();
    const res = await ui.deferredInstallPrompt.userChoice;
    ui.deferredInstallPrompt = null;
    document.getElementById('install-banner').classList.add('hidden');
    if (res && res.outcome === 'accepted') showToast('正在安裝心錨到主畫面！');
  }

  function initPWA() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      ui.deferredInstallPrompt = e;
      if (sessionStorage.getItem(INSTALL_DISMISS_KEY) !== '1') {
        document.getElementById('install-banner').classList.remove('hidden');
      }
    });
    window.addEventListener('appinstalled', () => {
      ui.deferredInstallPrompt = null;
      document.getElementById('install-banner').classList.add('hidden');
      showToast('已成功安裝「心錨 InnerAnchor」！');
    });
  }

  function handleRouteHash() {
    const h = window.location.hash;
    if (h === '#breathe') {
      openBreatherSheet();
      history.replaceState(null, '', window.location.pathname);
    } else if (h === '#brief') {
      openAIBriefSheet();
      history.replaceState(null, '', window.location.pathname);
    }
  }

  function init() {
    applyTheme(state.meta.theme || 'auto');
    updateChromeStatus();

    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        stopBreather();
        switchTab(btn.dataset.tab);
      });
    });

    document.getElementById('btn-quick-breathe').addEventListener('click', openBreatherSheet);
    document.getElementById('btn-quick-brief').addEventListener('click', openAIBriefSheet);
    document.getElementById('btn-install-pwa').addEventListener('click', triggerPWAInstall);
    document.getElementById('btn-dismiss-install').addEventListener('click', () => {
      sessionStorage.setItem(INSTALL_DISMISS_KEY, '1');
      document.getElementById('install-banner').classList.add('hidden');
    });
    document.getElementById('btn-banner-clear-demo').addEventListener('click', openClearDemoSheet);

    document.getElementById('btn-close-sheet').addEventListener('click', closeSheet);
    document.getElementById('sheet-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'sheet-backdrop') closeSheet();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !document.getElementById('sheet-backdrop').classList.contains('hidden')) closeSheet();
    });
    document.getElementById('json-import-input').addEventListener('change', (e) => handleJSONFileSelected(e.target.files?.[0]));

    initPWA();
    renderActiveTab();
    handleRouteHash();
    window.addEventListener('hashchange', handleRouteHash);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
