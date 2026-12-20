/* ==========================================================================
   心錨 InnerAnchor V3 — Real Psychotherapist AI Mode + Offline-First PWA
   Zero external CDN dependencies | Direct Gemini / OpenAI API | LocalStorage
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY = 'inner_anchor_state_v1';
  const AI_CONFIG_KEY = 'inner_anchor_ai_config_v1';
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
    return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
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
    toastTimer = setTimeout(() => el.classList.add('hidden'), 3000);
  }

  // --------------------------------------------------------------------------
  // Local AI Config (Stored ONLY on this device, never exported in JSON backup)
  // --------------------------------------------------------------------------
  function loadAIConfig() {
    try {
      const raw = localStorage.getItem(AI_CONFIG_KEY);
      if (!raw) {
        return {
          provider: 'gemini',
          apiKey: '',
          model: 'gemini-3.5-flash-lite',
          baseUrl: 'https://api.openai.com/v1',
          geminiHost: 'studio'
        };
      }
      const parsed = JSON.parse(raw);
      const rawModel = String(parsed.model || '').trim();
      const defaultModel = parsed.provider === 'openai' ? 'gpt-4o-mini' : 'gemini-3.5-flash-lite';
      return {
        provider: parsed.provider === 'openai' ? 'openai' : 'gemini',
        apiKey: String(parsed.apiKey || '').trim(),
        model: !rawModel || (!parsed.apiKey && rawModel === 'gemini-2.5-flash') ? defaultModel : rawModel,
        baseUrl: String(parsed.baseUrl || 'https://api.openai.com/v1').trim().replace(/\/+$/, ''),
        geminiHost: parsed.geminiHost === 'vertex' ? 'vertex' : 'studio'
      };
    } catch (_) {
      return { provider: 'gemini', apiKey: '', model: 'gemini-3.5-flash-lite', baseUrl: 'https://api.openai.com/v1', geminiHost: 'studio' };
    }
  }

  let aiConfig = loadAIConfig();

  function saveAIConfig(next) {
    aiConfig = {
      provider: next.provider === 'openai' ? 'openai' : 'gemini',
      apiKey: String(next.apiKey || '').trim(),
      model: String(next.model || '').trim() || (next.provider === 'openai' ? 'gpt-4o-mini' : 'gemini-3.5-flash-lite'),
      baseUrl: String(next.baseUrl || 'https://api.openai.com/v1').trim().replace(/\/+$/, ''),
      geminiHost: next.geminiHost === 'vertex' ? 'vertex' : 'studio'
    };
    try {
      localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(aiConfig));
    } catch (_) {}
  }

  function isAIConnected() {
    return Boolean(aiConfig.apiKey && aiConfig.apiKey.trim().length > 6);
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
      meta: { version: 3, isDemoMode: true, theme: 'auto', updatedAt: new Date().toISOString() },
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
          aiGenerated: false,
          scenarioLabel: '被比較／催促人生進度',
          personId: pMom,
          personName: '媽媽',
          emotions: ['內疚', '煩躁'],
          moodBefore: 8,
          moodAfter: 4,
          fact: '週日通話時，媽媽提到表姊剛升職，問我是不是該換更穩定的工作，還嘆氣說怕我以後辛苦。',
          empathy: '聽到電話那頭的嘆氣和「表姊剛升職」，心裡同時湧起一股「我是不是讓你失望了」的內疚，還有「為什麼我的努力你都看不見」的委屈，這兩種情緒拉扯在一起其實非常消耗人。',
          otherTask: '媽媽對未知的焦慮、以及她習慣透過跟親友比較來確認安全感，這是她自己的情緒課題。',
          myTask: '按自己的節奏評估職涯，不必急著在電話裡證明自己過得夠好，覺得胸口發悶時就溫和切開話題。',
          distortions: ['把對方情緒當成我的責任'],
          reframe: '媽媽的嘆氣反映的是她對安全感的執著，不是對你人生的判決。',
          scripts: {
            gentle: '媽，我知道你是怕我太累才替我擔心。我現在的工作節奏自己有把握，不用拿我跟表姊比啦，你最近去公園散步還好嗎？',
            firm: '謝謝你的關心，但每個人重視的生活不一樣，我不喜歡被拿來跟親戚比較。工作的事我自己評估負責，這題先聊到這。',
            decisive: '媽，每次聊到比較工作我壓力都很大。今天我先去忙了，改天我們能輕鬆聊聊生活再打給你。'
          },
          nextSteps: ['不要在當下舉證反駁「其實我工作很好」，越辯解越容易拉長消耗。', '選一則話術收尾，掛完電話做 60 秒穩壓呼吸。'],
          followUpQuestion: '你掛完這通電話之後，腦海裡反覆浮現最讓你不舒服的是她說的哪一句話？',
          chat: []
        }
      ],
      moods: [
        { id: 'm_1', date: daysAgoISO(6), domain: 'work', score: 6, tag: '緊繃', note: '同事臨時丟報表，練習守住範圍', source: 'checkin' },
        { id: 'm_2', date: daysAgoISO(5), domain: 'family', score: 8, tag: '內疚煩躁', note: '媽媽通話比較工作（分析前）', source: 'conflict' },
        { id: 'm_3', date: daysAgoISO(5), domain: 'family', score: 4, tag: '慢慢回穩', note: '完成課題分離後降溫', source: 'conflict' },
        { id: 'm_4', date: daysAgoISO(4), domain: 'work', score: 7, tag: '高壓焦慮', note: '傍晚臨時插單', source: 'checkin' },
        { id: 'm_5', date: daysAgoISO(2), domain: 'family', score: 4, tag: '平穩', note: '通話穩住界線和平結束', source: 'checkin' },
        { id: 'm_6', date: daysAgoISO(1), domain: 'work', score: 3, tag: '踏實', note: '下班準時關工作通知', source: 'checkin' }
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
      meta: { version: 3, isDemoMode: false, theme: currentTheme, updatedAt: new Date().toISOString() },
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
  // State & Ephemeral UI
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
      // Quota guard: gently prune oldest saved screenshot thumbnails while preserving all text records
      for (let i = state.conflicts.length - 1; i >= 0; i--) {
        const c = state.conflicts[i];
        let trimmed = false;
        if (c.images?.length) {
          c.images = [];
          trimmed = true;
        }
        if (c.chat?.length) {
          c.chat.forEach((m) => {
            if (m.images?.length) {
              m.images = [];
              trimmed = true;
            }
          });
        }
        if (trimmed) {
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
            showToast('儲存空間已自動清理最舊截圖縮圖，文字紀錄皆完整保留');
            updateChromeStatus();
            return;
          } catch (_) {}
        }
      }
      showToast('本機儲存空間不足，請先匯出 JSON 備份');
    }
    updateChromeStatus();
  }

  const MAX_ATTACH_IMAGES = 4;

  function resizeDataUrl(imgEl, maxEdge, quality) {
    let w = imgEl.naturalWidth || imgEl.width;
    let h = imgEl.naturalHeight || imgEl.height;
    if (Math.max(w, h) > maxEdge) {
      const ratio = maxEdge / Math.max(w, h);
      w = Math.max(1, Math.round(w * ratio));
      h = Math.max(1, Math.round(h * ratio));
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(imgEl, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', quality);
  }

  function isLikelyImageFile(file) {
    if (!file) return false;
    if (file.type && file.type.startsWith('image/')) return true;
    // Android DocumentProvider / Screenshots folder sometimes returns empty file.type
    if (!file.type && (!file.name || /\.(png|jpe?g|webp|gif|bmp|heic|heif|avif)$/i.test(file.name))) return true;
    return /\.(png|jpe?g|webp|gif|bmp|heic|heif|avif)$/i.test(file.name || '');
  }

  function processImageFile(file) {
    return new Promise((resolve, reject) => {
      if (!isLikelyImageFile(file)) {
        return reject(new Error('請選擇圖片或截圖檔案'));
      }
      const handleImgLoaded = (img, revokeUrl) => {
        try {
          const apiDataUrl = resizeDataUrl(img, 1440, 0.85);
          const thumbDataUrl = resizeDataUrl(img, 480, 0.7);
          if (revokeUrl) URL.revokeObjectURL(revokeUrl);
          resolve({
            id: uid(),
            mimeType: 'image/jpeg',
            apiDataUrl,
            thumbDataUrl,
            name: file.name || 'screenshot.jpg'
          });
        } catch (err) {
          if (revokeUrl) URL.revokeObjectURL(revokeUrl);
          reject(err);
        }
      };

      const loadViaReader = () => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('讀取截圖失敗'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('無法解析圖片格式，請改選 PNG 或 JPG 截圖'));
          img.onload = () => handleImgLoaded(img, null);
          img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
      };

      if (window.URL && URL.createObjectURL) {
        const objUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => handleImgLoaded(img, objUrl);
        img.onerror = () => {
          URL.revokeObjectURL(objUrl);
          loadViaReader();
        };
        img.src = objUrl;
      } else {
        loadViaReader();
      }
    });
  }

  async function addFilesToAttachmentList(fileList, listKey) {
    const files = Array.from(fileList || []).filter(isLikelyImageFile);
    if (!files.length) {
      showToast('未讀取到圖片檔，請重新從相簿選擇截圖');
      return;
    }
    const current = ui[listKey] || [];
    const remain = MAX_ATTACH_IMAGES - current.length;
    if (remain <= 0) {
      showToast(`單次最多可附 ${MAX_ATTACH_IMAGES} 張截圖`);
      return;
    }
    const toProcess = files.slice(0, remain);
    if (files.length > remain) {
      showToast(`單次最多 ${MAX_ATTACH_IMAGES} 張，已選取前 ${remain} 張`);
    }
    let added = 0;
    for (const f of toProcess) {
      try {
        const item = await processImageFile(f);
        current.push(item);
        added++;
      } catch (err) {
        showToast(err.message || '截圖處理失敗');
      }
    }
    if (added > 0) {
      ui[listKey] = current;
      renderAnalyzeView();
      showToast(`已附上 ${added} 張截圖`);
    }
  }

  function openImageLightbox(src) {
    if (!src) return;
    const existing = document.getElementById('image-lightbox');
    if (existing) existing.remove();
    const wrap = document.createElement('div');
    wrap.id = 'image-lightbox';
    wrap.className = 'lightbox-backdrop';
    wrap.innerHTML = `
      <img class="lightbox-img" src="${esc(src)}" alt="截圖預覽">
      <button type="button" class="btn btn-tonal btn-sm" id="btn-close-lightbox">關閉預覽</button>
    `;
    const close = () => wrap.remove();
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap || e.target.id === 'btn-close-lightbox') close();
    });
    document.body.appendChild(wrap);
  }

  const ui = {
    activeTab: 'analyze',
    composerText: '',
    composerImages: [],
    followupDraft: '',
    followupImages: [],
    pendingUserMsg: '',
    pendingUserImages: [],
    isAnalyzing: false,
    isChatReplying: false,
    activeResultId: null,
    historyFilter: 'all',
    memorySubTab: 'people',
    peopleFilter: 'all',
    chartDomain: 'all',
    selectedMoodId: null,
    toolsSubTab: 'breathe',
    scriptFilter: 'all',
    scriptSearch: '',
    scriptActiveTier: {},
    deferredInstallPrompt: null,
    breatherMode: '4-4-6',
    breatherVibrate: true
  };

  // --------------------------------------------------------------------------
  // Real Psychotherapist AI Engine (Gemini API + OpenAI-Compatible API)
  // --------------------------------------------------------------------------
  function buildMemoryContextForAI() {
    const p = state.profile;
    const parts = [];
    parts.push('【當事人長期記憶檔案】');
    parts.push(`- 稱呼：${p.nickname || '我'}`);
    if (p.personalityTraits?.length) parts.push(`- 性格特質：${p.personalityTraits.join('、')}`);
    if (p.coreNeeds) parts.push(`- 核心心理需求：${p.coreNeeds}`);
    if (p.familyContext) parts.push(`- 家庭脈絡：${p.familyContext}`);
    if (p.workContext) parts.push(`- 職場脈絡：${p.workContext}`);
    if (state.values.length) {
      parts.push('- 核心價值觀：' + state.values.map((v) => `${v.title}${v.why ? `(${v.why})` : ''}`).join('；'));
    }
    if (state.triggers.length) {
      parts.push('- 已知情緒地雷：' + state.triggers.map((t) => `[${domainLabel(t.domain)}]${t.title}`).join('；'));
    }
    if (state.patterns.length) {
      parts.push('- 常見內耗模式：' + state.patterns.map((pt) => `${pt.title}${pt.breaker ? `(有效中斷:${pt.breaker})` : ''}`).join('；'));
    }
    if (state.people.length) {
      parts.push('\n【當事人重要人物記憶庫】');
      state.people.slice(0, 10).forEach((person) => {
        const hist = getPersonCombinedHistory(person).slice(0, 2);
        parts.push(
          `- ${person.name}（${domainLabel(person.domain)}・${person.relation || '關係'}，消耗度 ${person.drain}/10）` +
            `${person.pattern ? `｜模式：${person.pattern}` : ''}` +
            `${person.boundaries?.length ? `｜既有界線：${person.boundaries.join('；')}` : ''}` +
            `${hist.length ? `｜最近紀錄：${hist.map((h) => h.summary.slice(0, 36)).join(' / ')}` : ''}`
        );
      });
    }
    if (state.notes.length) {
      parts.push('\n【近期想法筆記】');
      state.notes.slice(0, 3).forEach((n) => parts.push(`- ${n.title}：${n.content.slice(0, 60)}`));
    }
    return parts.join('\n');
  }

  function buildTherapistSystemPrompt(expectJson = false) {
    const memory = buildMemoryContextForAI();
    const base = `你是一位在台灣執業超過十年的資深諮商心理師，專長於原生家庭關係、職場心理壓力、阿德勒課題分離、認知行為治療（CBT）與溫和堅定的界線溝通。

你的回覆原則（非常重要）：
1. 絕對禁止官腔、禁止空泛雞湯、禁止罐頭標準化回覆、禁止高姿態說教。
2. 你必須真正「聽見」當事人剛才輸入的具體事件細節、字裡行間的委屈、兩難與沒說出口的害怕，直接針對這一件具體的事回應，就像一對一坐在諮商室裡真誠對話一樣。
3. 若當事人附上了對話截圖（例如 LINE、Teams、Slack、Email 或簡訊截圖），請仔細閱讀截圖中雙方的每一句原話、語氣、標點、時間點與互動權力動態，直接引用截圖中的關鍵語句來拆解與回應，並針對「對方最後說的那句話」給出最自然貼合的實際回覆台詞。
4. 善用下方的「當事人長期記憶檔案」與「重要人物記憶庫」：如果這件事跟過去某位人物、地雷或內耗模式呼應，請自然溫柔地點出來。
5. 給出的 3 種力道回覆話術（溫和緩衝／堅定清晰／果斷止損）必須完全為「這件具體的事、這個人」量身撰寫，使用台灣人真實會在 LINE、Teams 或當面講出口的自然口語，不要像翻譯書或公關稿。
6. 使用自然溫暖的繁體中文（台灣用語）。
7. 安全倫理：若當事人流露明確的自傷、輕生或立即危險意圖，請先以最溫柔穩定的語氣陪伴，並提供台灣 24 小時免費 1925 安心專線、張老師 1980 或生命線 1995。

${memory}`;

    if (!expectJson) {
      return `${base}

現在你正在與當事人針對剛才的事件進行延續對話。請直接用自然、有溫度、具體且深入的心理師口吻回覆（約 150～320 字），不需要再輸出 JSON；若當事人附上了新的對話截圖，請仔細讀完截圖裡對方最新說的話再回應，必要時直接幫忙寫出最適合回傳的一句話。`;
    }

    return `${base}

請針對當事人剛輸入的事件（包含附上的任何對話截圖），回傳「嚴格合法的 JSON 物件」（不要任何多餘說明文字），欄位格式如下：
{
  "domain": "family 或 work 或 self",
  "personName": "事件中的主要對象稱呼（若已存在於人物記憶庫請沿用同名；若無特定對象請留空字串）",
  "personRelation": "對象關係（如母親、父親、主管、同事、伴侶；無則空字串）",
  "scenarioTitle": "為這次具體事件下一個精準貼切的小標題（14字內，反映具體細節而非籠統分類）",
  "emotions": ["具體情緒1", "具體情緒2"],
  "stressScore": 1到10的整數,
  "therapistResponse": "以真人資深心理師口吻寫給當事人的深度回覆（200～360字，可分 2～3 段）：先精準承接他敘述或截圖裡的具體細節與背後沒說出口的感受，再溫柔拆解這段互動裡真正的心理拉扯或權力動態，讓他覺得『你真的看懂我發生什麼事了』。",
  "otherTask": "針對這件具體事件，屬於對方自己該負責的部分（具體寫出細節）",
  "myTask": "針對這件具體事件，當事人此刻真正要照顧好自己的部分（具體寫出細節）",
  "distortions": ["偵測到的思維陷阱或內耗點（1～2個，若無可為空陣列）"],
  "reframe": "一句切中這件事核心、能真正鬆開內疚或焦慮的新視角",
  "scripts": {
    "gentle": "針對這件具體事件的溫和緩衝實際台詞（台灣自然口語，可直接傳出去）",
    "firm": "針對這件具體事件的堅定清晰實際台詞",
    "decisive": "針對這件具體事件的果斷止損實際台詞"
  },
  "nextSteps": ["現在當下就能做的具體行動1", "具體行動2"],
  "memoryUpdate": {
    "newBoundary": "若從這次事件看出值得記進此人物檔案的一條具體界線請填寫，否則空字串",
    "newTrigger": "若從這次事件發現當事人一個尚未記錄的情緒地雷請填寫，否則空字串"
  },
  "followUpQuestion": "最後以心理師身份溫柔拋出一個具體的延伸問題，邀請當事人繼續往下聊"
}`;
  }

  function extractJSON(raw) {
    const cleaned = String(raw || '')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    try {
      return JSON.parse(cleaned);
    } catch (_) {
      const start = cleaned.indexOf('{');
      const end = cleaned.lastIndexOf('}');
      if (start !== -1 && end > start) {
        return JSON.parse(cleaned.slice(start, end + 1));
      }
      throw new Error('AI 回覆格式無法解析，請重試一次');
    }
  }

  function dataUrlToBase64(dataUrl) {
    const idx = String(dataUrl || '').indexOf(',');
    return idx >= 0 ? dataUrl.slice(idx + 1) : String(dataUrl || '');
  }

  async function callLLM({ systemPrompt, messages, expectJson = false }) {
    if (!isAIConnected()) throw new Error('尚未設定 AI API Key');

    if (aiConfig.provider === 'gemini') {
      const contents = messages.map((m) => {
        const parts = [];
        if (m.content) parts.push({ text: m.content });
        if (Array.isArray(m.images)) {
          m.images.forEach((img) => {
            const src = img.apiDataUrl || img.dataUrl || img.thumbDataUrl;
            if (!src) return;
            parts.push({
              inlineData: {
                mimeType: img.mimeType || 'image/jpeg',
                data: dataUrlToBase64(src)
              }
            });
          });
        }
        return {
          role: m.role === 'assistant' ? 'model' : 'user',
          parts
        };
      });

      const body = {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: {
          temperature: expectJson ? 0.72 : 0.78,
          ...(expectJson ? { responseMimeType: 'application/json' } : {})
        }
      };

      const postGemini = async (hostMode) => {
        const modelEnc = encodeURIComponent(aiConfig.model);
        const url =
          hostMode === 'vertex'
            ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${modelEnc}:generateContent`
            : `https://generativelanguage.googleapis.com/v1beta/models/${modelEnc}:generateContent`;

        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': aiConfig.apiKey
          },
          body: JSON.stringify(body)
        });
        const data = await res.json().catch(() => ({}));
        return { res, data };
      };

      const primaryHost = aiConfig.geminiHost === 'vertex' ? 'vertex' : 'studio';
      let attempt = await postGemini(primaryHost);

      // Google AQ. keys may be bound to either AI Studio or Vertex AI Express; auto-fallback on 401/403
      if (!attempt.res.ok && (attempt.res.status === 401 || attempt.res.status === 403) && aiConfig.apiKey.startsWith('AQ.')) {
        const altHost = primaryHost === 'studio' ? 'vertex' : 'studio';
        const fallback = await postGemini(altHost);
        if (fallback.res.ok) {
          saveAIConfig({ ...aiConfig, geminiHost: altHost });
          attempt = fallback;
        }
      }

      // If Google deprecates a model and recommends a replacement (e.g. models/gemini-3.5-flash-lite), auto-switch and retry once
      if (!attempt.res.ok) {
        const rawErr = String(attempt.data?.error?.message || '');
        const suggestedMatch = rawErr.match(/use\s+models\/([a-zA-Z0-9._-]+)/i);
        if (suggestedMatch && suggestedMatch[1] && suggestedMatch[1] !== aiConfig.model) {
          saveAIConfig({ ...aiConfig, model: suggestedMatch[1] });
          attempt = await postGemini(aiConfig.geminiHost === 'vertex' ? 'vertex' : 'studio');
        }
      }

      if (!attempt.res.ok) {
        const errMsg = attempt.data?.error?.message || `HTTP ${attempt.res.status}`;
        throw new Error(`Gemini 連線錯誤：${errMsg}`);
      }

      const text = attempt.data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
      if (!text.trim()) throw new Error('Gemini 回傳內容為空，請稍後再試');
      return text;
    }

    // OpenAI-compatible API (multimodal vision supported)
    const url = `${aiConfig.baseUrl}/chat/completions`;
    const formattedMsgs = messages.map((m) => {
      if (Array.isArray(m.images) && m.images.length) {
        const contentArr = [];
        if (m.content) contentArr.push({ type: 'text', text: m.content });
        m.images.forEach((img) => {
          const src = img.apiDataUrl || img.dataUrl || img.thumbDataUrl;
          if (src) contentArr.push({ type: 'image_url', image_url: { url: src } });
        });
        return { role: m.role, content: contentArr };
      }
      return { role: m.role, content: m.content };
    });

    const body = {
      model: aiConfig.model,
      temperature: expectJson ? 0.72 : 0.78,
      messages: [{ role: 'system', content: systemPrompt }, ...formattedMsgs],
      ...(expectJson ? { response_format: { type: 'json_object' } } : {})
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${aiConfig.apiKey}`
      },
      body: JSON.stringify(body)
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errMsg = data?.error?.message || `HTTP ${res.status}`;
      throw new Error(`API 連線錯誤：${errMsg}`);
    }
    const text = data?.choices?.[0]?.message?.content || '';
    if (!text.trim()) throw new Error('AI 回傳內容為空，請稍後再試');
    return text;
  }

  async function runAIAnalysis(rawText, images = []) {
    const systemPrompt = buildTherapistSystemPrompt(true);
    const hasImgs = images.length > 0;
    const promptText = rawText
      ? `以下是我剛剛發生的事${hasImgs ? `（並附上了 ${images.length} 張對話截圖，請務必仔細閱讀截圖裡的每一句話）` : ''}，請以心理師視角完整回覆我：\n\n${rawText}`
      : `我附上了 ${images.length} 張對話截圖，請仔細閱讀截圖中雙方的對話內容與語氣，以心理師視角幫我分類、拆解並給回覆建議。`;

    const rawResp = await callLLM({
      systemPrompt,
      messages: [{ role: 'user', content: promptText, images }],
      expectJson: true
    });

    const parsed = extractJSON(rawResp);
    const domain = ['family', 'work', 'self'].includes(parsed.domain) ? parsed.domain : 'self';
    const score = Math.min(10, Math.max(1, Math.round(Number(parsed.stressScore) || 6)));
    const pName = String(parsed.personName || '').trim();
    const pRel = String(parsed.personRelation || '').trim();
    const nowISO = new Date().toISOString();

    // Link or create person automatically
    let linkedPerson = null;
    if (pName) {
      linkedPerson = state.people.find(
        (p) => p.name === pName || p.name.includes(pName) || pName.includes(p.name)
      );
      if (!linkedPerson) {
        linkedPerson = {
          id: uid(),
          name: pName,
          domain: domain === 'self' ? 'other' : domain,
          relation: pRel || domainLabel(domain),
          drain: score,
          pattern: '由心理師對話自動建立，會隨互動紀錄累積。',
          boundaries: parsed.memoryUpdate?.newBoundary ? [parsed.memoryUpdate.newBoundary] : [],
          notes: '',
          interactions: []
        };
        state.people.unshift(linkedPerson);
      } else {
        linkedPerson.drain = Math.round((Number(linkedPerson.drain) * 2 + score) / 3);
      }
    }

    const factText = rawText || `（附上 ${images.length} 張對話截圖）`;
    const alerts = findPersonalAlerts(factText, domain, linkedPerson);

    const record = {
      id: uid(),
      date: nowISO,
      domain,
      aiGenerated: true,
      aiModel: aiConfig.model,
      scenarioLabel: String(parsed.scenarioTitle || `${domainLabel(domain)}事件梳理`),
      personId: linkedPerson ? linkedPerson.id : '',
      personName: linkedPerson ? linkedPerson.name : pName,
      emotions: Array.isArray(parsed.emotions) && parsed.emotions.length ? parsed.emotions.slice(0, 3) : ['緊繃'],
      moodBefore: score,
      moodAfter: Math.max(2, score - 2),
      fact: factText,
      images: images.map((im) => ({ id: im.id, mimeType: im.mimeType, thumbDataUrl: im.thumbDataUrl })),
      empathy: String(parsed.therapistResponse || ''),
      otherTask: String(parsed.otherTask || ''),
      myTask: String(parsed.myTask || ''),
      distortions: Array.isArray(parsed.distortions) ? parsed.distortions.filter(Boolean) : [],
      reframe: String(parsed.reframe || ''),
      scripts: {
        gentle: String(parsed.scripts?.gentle || ''),
        firm: String(parsed.scripts?.firm || ''),
        decisive: String(parsed.scripts?.decisive || '')
      },
      nextSteps: Array.isArray(parsed.nextSteps) ? parsed.nextSteps.filter(Boolean) : [],
      followUpQuestion: String(parsed.followUpQuestion || '關於這件事，你現在心裡最卡、最放不下的點是什麼？可以繼續跟我說。'),
      memorySuggest: {
        newBoundary: String(parsed.memoryUpdate?.newBoundary || '').trim(),
        newTrigger: String(parsed.memoryUpdate?.newTrigger || '').trim(),
        savedBoundary: false,
        savedTrigger: false
      },
      alerts,
      chat: []
    };

    state.conflicts.unshift(record);
    state.moods.push({
      id: uid(),
      date: nowISO,
      domain,
      score,
      tag: record.emotions[0] || '緊繃',
      note: `${record.personName ? record.personName + '：' : ''}${record.scenarioLabel}`,
      source: 'conflict'
    });

    saveState();
    return record;
  }

  async function sendFollowUpToAI(record, userReply, images = []) {
    record.chat = record.chat || [];
    const displayText = userReply || `（附上 ${images.length} 張新截圖）`;
    const aiText = userReply
      ? `${userReply}${images.length ? `\n（附上 ${images.length} 張新對話截圖，請仔細閱讀截圖內容後回覆）` : ''}`
      : `我附上了 ${images.length} 張新的對話截圖，請幫我看看對方最新的回覆並告訴我怎麼應對比較好。`;

    const messages = [
      { role: 'user', content: `我原本遇到的事件是：\n${record.fact}`, images: record.images || [] },
      {
        role: 'assistant',
        content: `${record.empathy}\n\n（課題分離：對方=${record.otherTask}；我=${record.myTask}）\n${record.followUpQuestion || ''}`
      },
      ...record.chat.map((m) => ({ role: m.role, content: m.content, images: m.images || [] })),
      { role: 'user', content: aiText, images }
    ];

    const reply = await callLLM({
      systemPrompt: buildTherapistSystemPrompt(false),
      messages,
      expectJson: false
    });

    record.chat.push({
      role: 'user',
      content: displayText,
      images: images.map((im) => ({ id: im.id, mimeType: im.mimeType, thumbDataUrl: im.thumbDataUrl })),
      date: new Date().toISOString()
    });
    record.chat.push({ role: 'assistant', content: reply.trim(), date: new Date().toISOString() });
    saveState();
    return reply;
  }

  // --------------------------------------------------------------------------
  // Offline Fallback Analyzer (Honest, clearly labeled when no API key is set)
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
    work: ['主管', '老闆', '經理', '總監', '同事', '前輩', '客戶', '公司', '職場', '工作', '加班', '下班', '開會', '會議', '簡報', '報表', '專案', '需求', '插單', '急件', '甩鍋', '推責', '黑鍋', '績效', '考績', '離職', '加薪', '請假', '休假', '群組', '訊息', '信件', 'mail', 'deadline', '趕件', 'pua', '交件', '交付'],
    self: ['睡不著', '失眠', '內耗', '反芻', '自責', '沒用', '好累', '崩潰', '提不起勁', '自我懷疑', '孤單', '空虛', '迷惘', '重播', '已讀', '腦補', '完美主義']
  };

  function detectPersonOffline(text) {
    const sorted = [...state.people].sort((a, b) => (b.name || '').length - (a.name || '').length);
    for (const p of sorted) {
      if (p.name && text.includes(p.name)) return { person: p, isNew: false };
    }
    for (const p of sorted) {
      const tokens = (p.name || '').split(/\s+/).filter((t) => t.length >= 2);
      if (tokens.some((tok) => text.toLowerCase().includes(tok.toLowerCase()))) return { person: p, isNew: false };
    }
    for (const r of ROLE_DETECTORS) {
      if (r.regex.test(text)) {
        const byRel = state.people.find((p) => p.name === r.name || p.relation === r.relation);
        if (byRel) return { person: byRel, isNew: false };
        return {
          person: {
            id: uid(),
            name: r.name,
            domain: r.domain,
            relation: r.relation,
            drain: 6,
            pattern: '由傾訴紀錄自動建立。',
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

  function detectDomainOffline(text, matchedPerson) {
    const low = text.toLowerCase();
    let scores = { family: 0, work: 0, self: 0 };
    if (matchedPerson && (matchedPerson.domain === 'family' || matchedPerson.domain === 'work')) scores[matchedPerson.domain] += 3;
    LEXICON.family.forEach((w) => { if (low.includes(w)) scores.family += 2; });
    LEXICON.work.forEach((w) => { if (low.includes(w)) scores.work += 2; });
    LEXICON.self.forEach((w) => { if (low.includes(w)) scores.self += 1.5; });
    if (scores.work > scores.family && scores.work >= scores.self) return 'work';
    if (scores.family >= scores.work && scores.family > 0 && scores.family >= scores.self) return 'family';
    return 'self';
  }

  function detectEmotionsOffline(text) {
    const map = [
      { kw: ['崩潰', '受不了', '喘不過氣', '想哭', '快炸', '窒息', '氣死'], tag: '高壓窒息', weight: 9 },
      { kw: ['內疚', '愧疚', '對不起', '不孝', '自責', '我的錯'], tag: '內疚自責', weight: 7 },
      { kw: ['生氣', '火大', '氣', '不爽', '憑什麼', '怒', '罵'], tag: '憤怒委屈', weight: 8 },
      { kw: ['委屈', '難過', '心寒', '受傷', '不被理解', '孤單'], tag: '委屈難過', weight: 7 },
      { kw: ['焦慮', '緊張', '怕', '擔心', '害怕', '不敢', '壓力'], tag: '焦慮緊繃', weight: 7 },
      { kw: ['煩', '累', '疲憊', '無力', '心累', '耗竭'], tag: '疲憊耗竭', weight: 6 }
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
    return { emotions: found.slice(0, 3), score: Math.min(10, Math.max(4, maxW + (found.length >= 3 ? 1 : 0))) };
  }

  function findPersonalAlerts(text, domain, person) {
    const alerts = [];
    if (person && person.boundaries && person.boundaries.length) {
      alerts.push({ type: 'person', text: `你對「${person.name}」設過的界線：${person.boundaries.join('；')}` });
    }
    for (const t of state.triggers) {
      const keywords = (t.title || '').match(/[\u4e00-\u9fa5A-Za-z0-9]{2,}/g) || [];
      if (keywords.some((k) => text.includes(k))) {
        alerts.push({ type: 'trigger', text: `踩到你的情緒地雷「${t.title}」→ 提醒：${t.anchor || '先深呼吸，不急著接招'}` });
        break;
      }
    }
    return alerts;
  }

  function runOfflineFallbackAnalysis(rawText, images = []) {
    const text = rawText.trim() || (images.length ? `（附上 ${images.length} 張對話截圖）` : '');
    const { person, isNew } = detectPersonOffline(text);
    const domain = detectDomainOffline(text, person);
    const { emotions, score } = detectEmotionsOffline(text);
    const nowISO = new Date().toISOString();

    let linkedPerson = person;
    if (linkedPerson && isNew) {
      linkedPerson.drain = score;
      state.people.unshift(linkedPerson);
    } else if (linkedPerson) {
      linkedPerson.drain = Math.round((Number(linkedPerson.drain) * 2 + score) / 3);
    }

    const who = linkedPerson ? linkedPerson.name : '對方';
    const isFam = domain === 'family';
    const isWork = domain === 'work';

    const record = {
      id: uid(),
      date: nowISO,
      domain,
      aiGenerated: false,
      scenarioLabel: isFam ? `與${who}的家庭壓力事件` : isWork ? `與${who}的職場壓力事件` : '情緒內耗整理',
      personId: linkedPerson ? linkedPerson.id : '',
      personName: linkedPerson ? linkedPerson.name : '',
      emotions,
      moodBefore: score,
      moodAfter: Math.max(2, score - 2),
      fact: text,
      images: images.map((im) => ({ id: im.id, mimeType: im.mimeType, thumbDataUrl: im.thumbDataUrl })),
      empathy: `先停下來深呼吸。面對「${text.slice(0, 26)}${text.length > 26 ? '…' : ''}」這件事，會覺得${emotions.join('、')}完全合理。\n\n（目前為離線模式，無法自動辨識圖片文字；接入上方免費 Gemini AI 後，心理師就會直接讀懂你附上的對話截圖並針對細節深度回應。）`,
      otherTask: `${who}的情緒反應、期待方式或溝通態度，屬於對方自己要負責的課題。`,
      myTask: '先穩定自己的身體狀態，決定這次要投入多少能量回應，不勉強委屈自己。',
      distortions: ['留意是否把對方的情緒當成自己的責任'],
      reframe: '你不需要在情緒最高點做出讓事後後悔的決定，慢半拍回應完全沒關係。',
      scripts: isFam
        ? {
            gentle: '我知道你有你的想法跟擔心，這件事讓我先消化一下，之後再跟你聊好嗎？',
            firm: '我聽到你的意見了，但這件事影響的是我自己的生活，我希望照我的步調決定。',
            decisive: '這個話題讓我現在壓力很大，今天就先聊到這裡，改天彼此平靜一點再談。'
          }
        : {
            gentle: '收到，這件事我先盤點一下手邊的進度與優先順序，稍晚用文字跟你對齊。',
            firm: '針對這個需求，依我目前排程需要明確取捨，請協助確認原訂任務是否順延。',
            decisive: '為避免分工模糊或超載，建議我們先以書面確認明確權責與合理時程再推進。'
          },
      nextSteps: [
        '先點「60 秒穩壓呼吸」讓緊繃感降下來，避免在情緒高點直接傳訊息。',
        '若想獲得針對這件事細節的真實心理師深度回覆，點上方「接入免費 Gemini AI」或下方「複製給 AI 深入聊」。'
      ],
      followUpQuestion: '',
      alerts: findPersonalAlerts(text, domain, linkedPerson),
      chat: []
    };

    state.conflicts.unshift(record);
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
  // Theme Engine & Chrome
  // --------------------------------------------------------------------------
  const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');

  function applyTheme(mode) {
    const resolved = mode === 'auto' ? (darkMedia.matches ? 'dark' : 'light') : mode;
    document.documentElement.setAttribute('data-theme', resolved);
    const metaTheme = document.getElementById('meta-theme-color');
    if (metaTheme) metaTheme.setAttribute('content', resolved === 'dark' ? '#121816' : '#F5F3EE');
  }

  darkMedia.addEventListener('change', () => {
    if (state.meta.theme === 'auto') applyTheme('auto');
  });

  function setTheme(mode) {
    state.meta.theme = mode;
    saveState();
    applyTheme(mode);
  }

  function updateChromeStatus() {
    const demoBanner = document.getElementById('demo-banner');
    const sub = document.getElementById('header-status-sub');
    if (state.meta.isDemoMode) {
      demoBanner.classList.remove('hidden');
    } else {
      demoBanner.classList.add('hidden');
    }
    sub.textContent = isAIConnected()
      ? `心理師 AI 已連線・${aiConfig.model}`
      : '本機私密儲存・可接入免費心理師 AI';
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
  // TAB 1: DIRECT INPUT & PSYCHOTHERAPIST ANALYSIS
  // --------------------------------------------------------------------------
  const QUICK_EXAMPLES = [
    { label: '家庭：媽媽嘆氣比較讓我好內疚', text: '剛才媽媽打電話來又嘆氣說我怎麼不換穩定一點的工作，還拿表姊升職跟我比，說都是為我好，我聽完好內疚又好煩。' },
    { label: '職場：主管臨下班丟急件不敢說不', text: '主管下午五點半突然丟一個急件說明天早會要看，我原本的專案根本做不完，又不敢拒絕怕被覺得不配合。' },
    { label: '職場：同事常叫我順手幫忙推工作', text: '同事小陳又私訊叫我順手幫他整理報表，我自己的事也很忙但不好意思拒絕，每次幫完出錯又變成我的責任。' }
  ];

  function renderAnalyzeView() {
    const root = document.getElementById('analyze-container');
    const activeResult = ui.activeResultId ? state.conflicts.find((c) => c.id === ui.activeResultId) : null;
    const historyList = state.conflicts.filter((c) => ui.historyFilter === 'all' || c.domain === ui.historyFilter);
    const connected = isAIConnected();
    const inSession = !ui.isAnalyzing && Boolean(activeResult);

    root.innerHTML = `
      <div class="stack">
        ${
          inSession
            ? `
          <!-- FOCUSED SESSION TOP BAR -->
          <div class="session-top-bar">
            <button type="button" class="btn btn-tonal btn-sm" id="btn-new-incident">← 傾訴一件新事件</button>
            <button type="button" class="btn ${connected ? 'btn-ghost' : 'btn-outline'} btn-sm" id="btn-open-ai-setup">
              <span class="ai-status-dot ${connected ? 'online' : 'offline'}" style="margin-right:4px;"></span>
              ${connected ? esc(aiConfig.model) : '接入免費 AI'}
            </button>
          </div>
        `
            : `
          <!-- SINGLE DIRECT INPUT WINDOW -->
          <div class="composer-card">
            <div class="ai-status-bar">
              <div class="row" style="min-width:0;">
                <span class="ai-status-dot ${connected ? 'online' : 'offline'}"></span>
                <span style="font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  ${connected ? `真實心理師 AI 已連線（${esc(aiConfig.model)}）` : '尚未連線 AI（目前僅離線範本）'}
                </span>
              </div>
              <button type="button" class="btn ${connected ? 'btn-ghost' : 'btn-tonal'} btn-sm" id="btn-open-ai-setup">
                ${connected ? '更換設定' : '接入免費 AI'}
              </button>
            </div>

            <div>
              <h2 class="composer-title">現在發生什麼事了？</h2>
              <p class="composer-sub">${
                connected
                  ? '直接把事情經過跟你的感覺打出來——心理師會細讀你的細節、結合你的記憶，親自思考回覆並陪你繼續聊。'
                  : '直接輸入你遇到的家庭或職場事件；建議先點上方「接入免費 AI」，即可獲得像真人心理師一樣的逐字深度回覆。'
              }</p>
            </div>

            <textarea
              id="main-composer-input"
              class="composer-textarea"
              placeholder="直接寫下剛發生的事或心情，也可以直接點下方「附上對話截圖」（只附截圖不打字也可以）…"
              ${ui.isAnalyzing ? 'disabled' : ''}
            >${esc(ui.composerText)}</textarea>

            <!-- Prominent Native Screenshot Upload Button (works natively on all Android browsers/PWAs) -->
            <label class="upload-drop-btn" id="btn-attach-main-img">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>
              <span>📷 傳對話截圖／從相簿選取${ui.composerImages.length ? `（已選 ${ui.composerImages.length}/${MAX_ATTACH_IMAGES} 張）` : '（最多 4 張）'}</span>
              <input type="file" id="input-main-img" accept="image/*" multiple ${ui.isAnalyzing ? 'disabled' : ''}>
            </label>

            ${
              ui.composerImages.length
                ? `<div class="thumb-strip">
                    ${ui.composerImages
                      .map(
                        (im) => `
                      <div class="thumb-item">
                        <img src="${esc(im.thumbDataUrl)}" alt="已附截圖" data-zoom-img="${esc(im.apiDataUrl || im.thumbDataUrl)}">
                        <button type="button" class="thumb-remove" data-rm-main-img="${im.id}" aria-label="移除這張截圖">×</button>
                      </div>
                    `
                      )
                      .join('')}
                  </div>`
                : ''
            }

            <div class="row" style="gap:8px;">
              <button type="button" class="btn btn-primary" style="flex:1;" id="btn-run-analyze" ${ui.isAnalyzing ? 'disabled' : ''}>
                ${ui.isAnalyzing ? '心理師正在讀圖與思考中…' : connected ? '請心理師分析並回覆 →' : '先分類與分析 →'}
              </button>
              <button type="button" class="btn btn-tonal" id="btn-composer-breathe">先呼吸 60s</button>
            </div>

            <div class="stack-xs">
              <span class="field-hint">或點一個情境試試：</span>
              <div class="example-prompts">
                ${QUICK_EXAMPLES.map(
                  (ex, idx) => `<button type="button" class="example-pill" data-example-idx="${idx}" ${ui.isAnalyzing ? 'disabled' : ''}>${esc(ex.label)}</button>`
                ).join('')}
              </div>
            </div>
          </div>
        `
        }

        <!-- THINKING INDICATOR -->
        ${
          ui.isAnalyzing
            ? `
          <div class="thinking-card">
            <div class="thinking-pulse"></div>
            <div class="stack-xs">
              <strong style="font-size:15px;">心理師正在細讀你的${ui.composerImages.length ? '截圖與' : ''}經歷…</strong>
              <span class="field-hint">正在結合你的性格、情緒地雷與人物記憶思考最適合這件事的回應，約需 3～8 秒</span>
            </div>
          </div>
        `
            : ''
        }

        <!-- ACTIVE ANALYSIS & THERAPIST DIALOGUE -->
        ${inSession ? renderAnalysisResultCardHTML(activeResult) : ''}

        <!-- RECENT HISTORY -->
        <div class="card stack-sm">
          <div>
            <h3 class="section-title">過往事件與會談紀錄 (${state.conflicts.length})</h3>
            <p class="section-subtitle">點任一筆即可回看當時的回覆並繼續跟心理師聊</p>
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
                    const turns = (c.chat || []).length;
                    const imgCount = (c.images || []).length;
                    return `
                      <button type="button" class="card-subtle" style="text-align:left;width:100%;${
                        isCurrent ? 'border-color:var(--primary);background:var(--surface-tint);' : ''
                      }" data-open-result="${c.id}">
                        <div class="row-between" style="margin-bottom:4px;">
                          <div class="row-wrap" style="gap:5px;">
                            <span class="badge ${domainBadgeClass(c.domain)}">${domainLabel(c.domain)}</span>
                            ${c.personName ? `<span class="badge badge-neutral">${esc(c.personName)}</span>` : ''}
                            ${c.aiGenerated ? `<span class="badge badge-calm">心理師 AI</span>` : ''}
                            ${imgCount ? `<span class="badge badge-neutral">📷 ${imgCount}張截圖</span>` : ''}
                            ${turns ? `<span class="badge badge-neutral">${Math.ceil(turns / 2)} 輪續聊</span>` : ''}
                            <span class="badge ${moodTone(c.moodBefore).cls} tabular">壓力 ${c.moodBefore}/10</span>
                          </div>
                          <span class="field-hint tabular">${formatShortDate(c.date)}</span>
                        </div>
                        <div style="font-size:13.5px;color:var(--text);font-weight:600;line-height:1.45;">${esc(
                          c.scenarioLabel || c.fact.slice(0, 40)
                        )}</div>
                        <div class="field-hint" style="margin-top:2px;">${esc(c.fact.length > 48 ? c.fact.slice(0, 48) + '…' : c.fact)}</div>
                      </button>
                    `;
                  })
                  .join('')}
              </div>`
              : `<div class="card-subtle"><div class="memory-item-body">目前還沒有紀錄。直接在上方視窗說說最近發生什麼事，或直接附上截圖吧！</div></div>`
          }
        </div>
      </div>
    `;

    root.querySelector('#btn-open-ai-setup').addEventListener('click', openAISettingsSheet);

    if (inSession) {
      root.querySelector('#btn-new-incident').addEventListener('click', () => {
        ui.activeResultId = null;
        ui.followupDraft = '';
        ui.followupImages = [];
        renderAnalyzeView();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    } else {
      root.querySelector('#btn-composer-breathe').addEventListener('click', openBreatherSheet);
      const inputEl = root.querySelector('#main-composer-input');
      const mainImgInput = root.querySelector('#input-main-img');

      mainImgInput.addEventListener('change', (e) => {
        const picked = e.target.files;
        if (picked && picked.length) addFilesToAttachmentList(picked, 'composerImages');
        e.target.value = '';
      });

      root.querySelectorAll('[data-rm-main-img]').forEach((b) => {
        b.addEventListener('click', () => {
          ui.composerImages = ui.composerImages.filter((x) => x.id !== b.dataset.rmMainImg);
          renderAnalyzeView();
        });
      });

      root.querySelectorAll('[data-zoom-img]').forEach((img) => {
        img.addEventListener('click', () => openImageLightbox(img.dataset.zoomImg));
      });

      inputEl.addEventListener('input', (e) => (ui.composerText = e.target.value));
      inputEl.addEventListener('paste', (e) => {
        const items = Array.from(e.clipboardData?.items || []);
        const imgFiles = items.filter((it) => it.type.startsWith('image/')).map((it) => it.getAsFile()).filter(Boolean);
        if (imgFiles.length) {
          e.preventDefault();
          addFilesToAttachmentList(imgFiles, 'composerImages');
        }
      });
      inputEl.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !ui.isAnalyzing) {
          e.preventDefault();
          triggerAnalyze();
        }
      });

      async function triggerAnalyze() {
        const txt = inputEl.value.trim();
        const imgs = [...ui.composerImages];
        if (!txt && !imgs.length) {
          inputEl.focus();
          return showToast('先寫下發生的事情，或點下方附上對話截圖喔');
        }

        if (isAIConnected()) {
          ui.isAnalyzing = true;
          ui.composerText = txt;
          renderAnalyzeView();
          try {
            const result = await runAIAnalysis(txt, imgs);
            ui.composerText = '';
            ui.composerImages = [];
            ui.followupDraft = '';
            ui.followupImages = [];
            ui.activeResultId = result.id;
            ui.isAnalyzing = false;
            renderAnalyzeView();
            window.scrollTo({ top: 0, behavior: 'smooth' });
            showToast('心理師已回覆，可在下方直接繼續聊！');
          } catch (err) {
            ui.isAnalyzing = false;
            renderAnalyzeView();
            showToast(err.message || 'AI 連線失敗，請檢查 API Key 或網路');
          }
        } else {
          const result = runOfflineFallbackAnalysis(txt, imgs);
          ui.composerText = '';
          ui.composerImages = [];
          ui.followupDraft = '';
          ui.followupImages = [];
          ui.activeResultId = result.id;
          renderAnalyzeView();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }

      root.querySelector('#btn-run-analyze').addEventListener('click', triggerAnalyze);
      root.querySelectorAll('[data-example-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const ex = QUICK_EXAMPLES[Number(btn.dataset.exampleIdx)];
          if (!ex) return;
          ui.composerText = ex.text;
          inputEl.value = ex.text;
          triggerAnalyze();
        });
      });
    }

    root.querySelectorAll('[data-h-filter]').forEach((b) =>
      b.addEventListener('click', () => {
        ui.historyFilter = b.dataset.hFilter;
        renderAnalyzeView();
      })
    );
    root.querySelectorAll('[data-open-result]').forEach((b) =>
      b.addEventListener('click', () => {
        ui.activeResultId = b.dataset.openResult;
        ui.followupDraft = '';
        ui.followupImages = [];
        renderAnalyzeView();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      })
    );

    if (inSession) {
      bindResultCardEvents(root, activeResult);
    }
  }

  function renderAnalysisResultCardHTML(r) {
    const toneBefore = moodTone(r.moodBefore);
    const toneAfter = moodTone(r.moodAfter);
    const alerts = r.alerts || [];
    const emotions = r.emotions || [];
    const ms = r.memorySuggest || {};
    const hasSuggest = (ms.newBoundary && !ms.savedBoundary) || (ms.newTrigger && !ms.savedTrigger);
    const chat = r.chat || [];

    return `
      <article class="analysis-card" id="active-analysis-card">
        ${
          !r.aiGenerated
            ? `
          <div class="offline-notice">
            <div style="flex:1;min-width:200px;">
              <strong>目前為離線基礎範本</strong>：接入免費 Gemini API 後，就能針對你的細節逐字深度回覆與一來一往對話。
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="res-setup-ai">立即接入免費 AI</button>
          </div>
        `
            : ''
        }

        <div class="row-between" style="align-items:flex-start;">
          <div class="row-wrap" style="gap:6px;">
            ${r.aiGenerated ? `<span class="badge badge-calm">心理師 AI 深度回覆</span>` : `<span class="badge badge-warn">離線快速參考</span>`}
            <span class="badge ${domainBadgeClass(r.domain)}">${domainLabel(r.domain)}</span>
            ${r.personName ? `<span class="badge badge-neutral">對象：${esc(r.personName)}</span>` : ''}
            <span class="badge ${toneBefore.cls} tabular">壓力 ${r.moodBefore}/10</span>
            ${emotions.map((em) => `<span class="badge badge-neutral">${esc(em)}</span>`).join('')}
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="res-edit-class">微調</button>
        </div>

        <div class="stack-xs">
          <div style="font-size:16.5px;font-weight:700;color:var(--text);">${esc(r.scenarioLabel || '事件整理')}</div>
          <div class="card-subtle" style="font-size:13px;color:var(--text-secondary);">
            <div>「${esc(r.fact)}」</div>
            ${
              r.images?.length
                ? `<div class="msg-images">
                    ${r.images
                      .map(
                        (im) =>
                          `<img class="msg-img-thumb" src="${esc(im.thumbDataUrl)}" alt="附上的截圖" data-zoom-img="${esc(im.thumbDataUrl)}">`
                      )
                      .join('')}
                  </div>`
                : ''
            }
          </div>
        </div>

        <!-- 1. Psychotherapist Deep Response -->
        <div class="therapist-letter">
          <div class="therapist-letter-head">
            <span>心理師想對你說</span>
            ${r.moodBefore >= 7 ? `<button type="button" class="btn btn-primary btn-sm" id="res-btn-breathe">60 秒穩壓呼吸</button>` : ''}
          </div>
          <div>${esc(r.empathy)}</div>
        </div>

        <!-- 2. PROMINENT CONTINUOUS FOLLOW-UP INPUT RIGHT BELOW REPLY -->
        <div class="followup-card" id="followup-section">
          <div class="row-between">
            <strong style="font-size:14.5px;color:var(--primary-text);">💬 繼續跟心理師聊／補充更多細節</strong>
            <span class="field-hint">${isAIConnected() ? '支援文字與續傳截圖' : '需先接入 AI'}</span>
          </div>

          <div class="chat-thread" id="chat-thread-list">
            ${r.followUpQuestion ? `<div class="chat-bubble chat-bubble-ai">${esc(r.followUpQuestion)}</div>` : ''}
            ${chat
              .map(
                (m) =>
                  `<div class="chat-bubble ${m.role === 'user' ? 'chat-bubble-user' : 'chat-bubble-ai'}">
                    <div>${esc(m.content)}</div>
                    ${
                      m.images?.length
                        ? `<div class="msg-images">
                            ${m.images
                              .map(
                                (im) =>
                                  `<img class="msg-img-thumb" src="${esc(im.thumbDataUrl)}" alt="對話截圖" data-zoom-img="${esc(im.thumbDataUrl)}">`
                              )
                              .join('')}
                          </div>`
                        : ''
                    }
                  </div>`
              )
              .join('')}
            ${
              ui.isChatReplying && (ui.pendingUserMsg || ui.pendingUserImages.length)
                ? `<div class="chat-bubble chat-bubble-user">
                     <div>${esc(ui.pendingUserMsg || `（附上 ${ui.pendingUserImages.length} 張新截圖）`)}</div>
                     ${
                       ui.pendingUserImages.length
                         ? `<div class="msg-images">${ui.pendingUserImages
                             .map((im) => `<img class="msg-img-thumb" src="${esc(im.thumbDataUrl)}" alt="截圖">`)
                             .join('')}</div>`
                         : ''
                     }
                   </div>
                   <div class="chat-bubble chat-bubble-ai" style="opacity:0.78;">心理師正在仔細閱讀並思考回覆…</div>`
                : ''
            }
          </div>

          <div class="chat-quick-chips">
            <button type="button" class="chat-quick-chip" data-quick-reply="我想補充一個細節：">＋ 補充細節</button>
            <button type="button" class="chat-quick-chip" data-quick-reply="可是我怕這樣回他會生氣或冷戰，該怎麼辦？">怕這樣回會起衝突</button>
            <button type="button" class="chat-quick-chip" data-quick-reply="可以幫我把回覆的話術改得更溫和自然一點嗎？">幫我微調話術</button>
          </div>

          <div class="followup-composer">
            <textarea
              id="res-chat-input"
              class="followup-textarea"
              placeholder="${
                isAIConnected()
                  ? '直接接著回心理師，或點下方附上對方最新傳來的對話截圖…'
                  : '接入免費 Gemini AI 後，就能在這裡無限輪跟心理師繼續聊…'
              }"
              ${ui.isChatReplying ? 'disabled' : ''}
            >${esc(ui.followupDraft || '')}</textarea>

            <label class="upload-drop-btn" id="btn-attach-chat-img">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>
              <span>📷 傳新截圖／從相簿選取${ui.followupImages.length ? `（已選 ${ui.followupImages.length}/${MAX_ATTACH_IMAGES} 張）` : ''}</span>
              <input type="file" id="input-chat-img" accept="image/*" multiple ${ui.isChatReplying ? 'disabled' : ''}>
            </label>

            ${
              ui.followupImages.length
                ? `<div class="thumb-strip">
                    ${ui.followupImages
                      .map(
                        (im) => `
                      <div class="thumb-item">
                        <img src="${esc(im.thumbDataUrl)}" alt="待傳截圖" data-zoom-img="${esc(im.apiDataUrl || im.thumbDataUrl)}">
                        <button type="button" class="thumb-remove" data-rm-chat-img="${im.id}" aria-label="移除這張截圖">×</button>
                      </div>
                    `
                      )
                      .join('')}
                  </div>`
                : ''
            }

            <button type="button" class="btn btn-primary btn-block" id="res-chat-send" ${ui.isChatReplying ? 'disabled' : ''}>
              ${ui.isChatReplying ? '心理師正在思考中…' : '送出給心理師繼續聊 ↑'}
            </button>
          </div>
        </div>

        <!-- Personal Memory Alerts -->
        ${
          alerts.length
            ? `<div class="alert-strip stack-xs">
                <div style="font-size:12px;font-weight:700;">⚓ 記憶庫對照提醒</div>
                ${alerts.map((a) => `<div>• ${esc(a.text)}</div>`).join('')}
              </div>`
            : ''
        }

        <!-- AI Discovered New Memory Insight -->
        ${
          hasSuggest
            ? `
          <div class="memory-suggest-box">
            <strong style="color:var(--primary-text);font-size:12.5px;">✨ 心理師從這次事件幫你抓到的新記憶，要存下來嗎？</strong>
            ${
              ms.newBoundary && !ms.savedBoundary && r.personId
                ? `<div class="row-between"><span>給「${esc(r.personName)}」的新界線：${esc(ms.newBoundary)}</span><button type="button" class="btn btn-tonal btn-sm" id="btn-accept-boundary">+ 存入</button></div>`
                : ''
            }
            ${
              ms.newTrigger && !ms.savedTrigger
                ? `<div class="row-between"><span>新發現的情緒地雷：${esc(ms.newTrigger)}</span><button type="button" class="btn btn-tonal btn-sm" id="btn-accept-trigger">+ 存入</button></div>`
                : ''
            }
          </div>
        `
            : ''
        }

        <!-- 3. Tailored 3-Tier Scripts -->
        <div class="stack-xs">
          <div class="field-label">
            <span>為這件事準備的 3 種回覆方案</span>
            <span class="field-hint">點一下直接複製</span>
          </div>
          ${[
            ['gentle', '🌿 溫和緩衝版', '不硬碰硬・保留空間'],
            ['firm', '⚓ 堅定清晰版', '守住原則・不過度解釋'],
            ['decisive', '🛡️ 果斷止損版', '停止內耗・設下停損']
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

        <!-- 4. Separation of Tasks -->
        <div class="stack-xs">
          <div class="field-label">這件事的課題分離</div>
          <div class="task-split-grid">
            <div class="task-box task-box-other">
              <div class="task-box-title">對方的責任（不用你背）</div>
              <div>${esc(r.otherTask || '')}</div>
            </div>
            <div class="task-box task-box-mine">
              <div class="task-box-title">你真正能照顧自己的部分</div>
              <div>${esc(r.myTask || '')}</div>
            </div>
          </div>
        </div>

        <!-- 5. Reframe & Next Steps -->
        ${
          r.reframe
            ? `<div class="kv-block stack-xs">
                <div class="kv-label">換個角度看</div>
                ${
                  r.distortions?.length
                    ? `<div class="row-wrap" style="gap:5px;">${r.distortions.map((d) => `<span class="badge badge-warn">${esc(d)}</span>`).join('')}</div>`
                    : ''
                }
                <div style="color:var(--text);font-size:13.5px;line-height:1.6;">${esc(r.reframe)}</div>
              </div>`
            : ''
        }

        ${
          r.nextSteps?.length
            ? `<div class="kv-block stack-xs">
                <div class="kv-label">當下可以先做的事</div>
                <ol class="action-steps">${r.nextSteps.map((st) => `<li>${esc(st)}</li>`).join('')}</ol>
              </div>`
            : ''
        }

        <!-- 6. Mood Cool Down Slider -->
        <div class="kv-block stack-xs">
          <div class="row-between">
            <span class="kv-label" style="margin:0;">聊完後，現在心裡壓力降到幾分？</span>
            <span class="badge ${toneAfter.cls} tabular" id="res-after-badge">${r.moodAfter}/10・${toneAfter.label}</span>
          </div>
          <div class="row">
            <input type="range" id="res-after-slider" class="range-input" min="1" max="10" value="${r.moodAfter}">
            <button type="button" class="btn btn-tonal btn-sm" id="res-save-after">記下回穩</button>
          </div>
        </div>

        <div class="memory-sync-bar">
          <span>✓ 已自動存入事件歷史、情緒趨勢圖${r.personName ? `與「${esc(r.personName)}」檔案` : ''}</span>
          ${r.personId ? `<button type="button" class="btn btn-ghost btn-sm" id="res-open-person">查看${esc(r.personName)} →</button>` : ''}
        </div>

        <div class="row-wrap">
          <button type="button" class="btn btn-outline btn-sm" id="res-copy-for-ai">複製這件事＋記憶給外部 AI</button>
          <button type="button" class="btn btn-outline btn-sm" id="res-save-evidence">★ 存進力量證據</button>
          <button type="button" class="btn btn-ghost btn-sm" id="res-delete">刪除</button>
        </div>
      </article>
    `;
  }

  function bindResultCardEvents(root, r) {
    const setupBtn = root.querySelector('#res-setup-ai');
    if (setupBtn) setupBtn.addEventListener('click', openAISettingsSheet);

    const brBtn = root.querySelector('#res-btn-breathe');
    if (brBtn) brBtn.addEventListener('click', openBreatherSheet);

    root.querySelectorAll('[data-zoom-img]').forEach((img) => {
      img.addEventListener('click', () => openImageLightbox(img.dataset.zoomImg));
    });

    root.querySelectorAll('[data-res-copy]').forEach((b) =>
      b.addEventListener('click', () => copyText(r.scripts[b.dataset.resCopy], '已複製回覆話術！'))
    );

    const accB = root.querySelector('#btn-accept-boundary');
    if (accB) {
      accB.addEventListener('click', () => {
        const p = state.people.find((x) => x.id === r.personId);
        if (p && r.memorySuggest?.newBoundary) {
          p.boundaries = p.boundaries || [];
          if (!p.boundaries.includes(r.memorySuggest.newBoundary)) p.boundaries.push(r.memorySuggest.newBoundary);
          r.memorySuggest.savedBoundary = true;
          saveState();
          renderAnalyzeView();
          showToast(`已將新界線記進「${p.name}」的檔案！`);
        }
      });
    }

    const accT = root.querySelector('#btn-accept-trigger');
    if (accT) {
      accT.addEventListener('click', () => {
        if (r.memorySuggest?.newTrigger) {
          state.triggers.unshift({
            id: uid(),
            domain: r.domain,
            title: r.memorySuggest.newTrigger,
            reaction: (r.emotions || []).join('、'),
            anchor: r.reframe || ''
          });
          r.memorySuggest.savedTrigger = true;
          saveState();
          renderAnalyzeView();
          showToast('已存入你的情緒地雷清單！');
        }
      });
    }

    // Multi-turn follow-up chat + screenshot attachment
    const chatInput = root.querySelector('#res-chat-input');
    const chatSend = root.querySelector('#res-chat-send');
    const chatImgInput = root.querySelector('#input-chat-img');

    chatImgInput.addEventListener('change', (e) => {
      const picked = e.target.files;
      if (picked && picked.length) addFilesToAttachmentList(picked, 'followupImages');
      e.target.value = '';
    });
    root.querySelectorAll('[data-rm-chat-img]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.followupImages = ui.followupImages.filter((x) => x.id !== b.dataset.rmChatImg);
        renderAnalyzeView();
      });
    });

    chatInput.addEventListener('input', (e) => {
      ui.followupDraft = e.target.value;
    });
    chatInput.addEventListener('paste', (e) => {
      const items = Array.from(e.clipboardData?.items || []);
      const imgFiles = items.filter((it) => it.type.startsWith('image/')).map((it) => it.getAsFile()).filter(Boolean);
      if (imgFiles.length) {
        e.preventDefault();
        addFilesToAttachmentList(imgFiles, 'followupImages');
      }
    });

    root.querySelectorAll('[data-quick-reply]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const text = chip.dataset.quickReply;
        chatInput.value = text;
        ui.followupDraft = text;
        chatInput.focus();
      });
    });

    async function handleChatSend() {
      const msg = chatInput.value.trim();
      const imgs = [...ui.followupImages];
      if (!msg && !imgs.length) {
        chatInput.focus();
        return showToast('先輸入想跟心理師說的話，或附上新截圖喔');
      }
      if (!isAIConnected()) {
        openAISettingsSheet();
        return showToast('請先填入免費 Gemini API Key 即可直接讀圖對話');
      }
      ui.isChatReplying = true;
      ui.pendingUserMsg = msg;
      ui.pendingUserImages = imgs;
      ui.followupDraft = '';
      ui.followupImages = [];
      renderAnalyzeView();
      const sec = document.getElementById('followup-section');
      if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'end' });

      try {
        await sendFollowUpToAI(r, msg, imgs);
      } catch (err) {
        ui.followupDraft = msg;
        ui.followupImages = imgs;
        showToast(err.message || '回覆失敗，文字與截圖已保留，請重試');
      } finally {
        ui.isChatReplying = false;
        ui.pendingUserMsg = '';
        ui.pendingUserImages = [];
        renderAnalyzeView();
        const inp = document.getElementById('res-chat-input');
        if (inp) inp.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
    chatSend.addEventListener('click', handleChatSend);
    chatInput.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !ui.isChatReplying) {
        e.preventDefault();
        handleChatSend();
      }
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
        tag: '會談後回穩',
        note: `梳理後壓力 ${r.moodBefore} → ${r.moodAfter}`,
        source: 'conflict'
      });
      saveState();
      showToast(`已記錄降溫至 ${r.moodAfter}/10！`);
    });

    root.querySelector('#res-copy-for-ai').addEventListener('click', () => {
      copyText(generateAIBriefing({ currentIncident: r }), '已複製「這件事＋長期記憶」給外部 AI！');
    });

    root.querySelector('#res-save-evidence').addEventListener('click', () => {
      state.evidence.unshift({
        id: uid(),
        date: new Date().toISOString(),
        domain: r.domain,
        title: `穩住自己面對：${r.scenarioLabel || r.fact.slice(0, 20)}`,
        detail: `原本壓力 ${r.moodBefore}/10，記得自己看到的觀點：「${r.reframe}」`,
        pinned: true
      });
      saveState();
      showToast('已存入力量證據庫！');
    });

    root.querySelector('#res-edit-class').addEventListener('click', () => openReclassifySheet(r));

    const openP = root.querySelector('#res-open-person');
    if (openP) openP.addEventListener('click', () => openPersonDetailSheet(r.personId));

    root.querySelector('#res-delete').addEventListener('click', () => {
      if (!confirm('確定刪除這筆紀錄嗎？')) return;
      state.conflicts = state.conflicts.filter((x) => x.id !== r.id);
      ui.activeResultId = null;
      saveState();
      renderAnalyzeView();
      showToast('已刪除紀錄');
    });
  }

  // --------------------------------------------------------------------------
  // AI Settings Sheet (Gemini Free Tier / OpenAI-Compatible)
  // --------------------------------------------------------------------------
  function openAISettingsSheet() {
    openSheet(
      '連線真實心理師 AI',
      `
      <form id="ai-cfg-form" class="stack-sm">
        <div class="kv-block" style="line-height:1.6;">
          <strong>為什麼需要這個步驟？</strong><br>
          心錨是純本機靜態 App（沒有中繼伺服器偷看你的隱私），填入你自己的免費 Google Gemini API Key 後，手機會直接連線 AI，每次輸入事件都能由「心理師視角」針對你的細節深度思考，並支援連續對話。<br>
          <span class="field-hint">🔒 API Key 只儲存在這支手機的 localStorage，不會上傳到 GitHub，也不會出現在匯出的備份檔裡。</span>
        </div>

        <div class="field">
          <label class="field-label" for="ai-provider">AI 服務來源</label>
          <select id="ai-provider" class="select">
            <option value="gemini" ${aiConfig.provider === 'gemini' ? 'selected' : ''}>Google Gemini（推薦・個人免費額度）</option>
            <option value="openai" ${aiConfig.provider === 'openai' ? 'selected' : ''}>OpenAI 相容 API（ChatGPT / OpenRouter / 自訂）</option>
          </select>
        </div>

        <div id="gemini-guide" class="card-subtle stack-xs ${aiConfig.provider === 'gemini' ? '' : 'hidden'}">
          <div style="font-size:12.5px;font-weight:700;">30 秒免費取得 Gemini API Key：</div>
          <div style="font-size:12.5px;color:var(--text-secondary);line-height:1.55;">
            1. 打開 <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" style="color:var(--primary);font-weight:700;">Google AI Studio (aistudio.google.com/apikey)</a><br>
            2. 用 Google 帳號登入，點「Create API key」<br>
            3. 複製貼到下方欄位按「測試並儲存連線」即可！
          </div>
        </div>

        <div id="openai-baseurl-wrap" class="field ${aiConfig.provider === 'openai' ? '' : 'hidden'}">
          <label class="field-label" for="ai-baseurl">API Base URL</label>
          <input id="ai-baseurl" class="input" value="${esc(aiConfig.baseUrl)}" placeholder="https://api.openai.com/v1">
        </div>

        <div class="field">
          <label class="field-label" for="ai-model">模型名稱</label>
          <input id="ai-model" class="input" value="${esc(aiConfig.model)}" placeholder="gemini-3.5-flash-lite">
          <div class="template-pills" id="model-presets">
            <button type="button" class="template-pill" data-pick-model="gemini-3.5-flash-lite">gemini-3.5-flash-lite（推薦免費）</button>
            <button type="button" class="template-pill" data-pick-model="gemini-3.5-flash">gemini-3.5-flash</button>
          </div>
        </div>

        <div class="field">
          <label class="field-label" for="ai-key">API Key *</label>
          <input type="password" id="ai-key" class="input" value="${esc(aiConfig.apiKey)}" placeholder="貼上你的金鑰（AQ.... / AIza... 或 sk-...）" autocomplete="off">
        </div>

        <div id="ai-test-status" class="field-hint"></div>

        <div class="row">
          <button type="submit" class="btn btn-primary" style="flex:1;" id="btn-test-save-ai">測試並儲存連線</button>
          ${isAIConnected() ? `<button type="button" class="btn btn-danger-tonal" id="btn-clear-ai-key">清除 Key</button>` : ''}
        </div>
      </form>
    `
    );

    const form = document.getElementById('ai-cfg-form');
    const provSel = form.querySelector('#ai-provider');
    const modelIn = form.querySelector('#ai-model');
    const keyIn = form.querySelector('#ai-key');
    const baseWrap = form.querySelector('#openai-baseurl-wrap');
    const gemGuide = form.querySelector('#gemini-guide');
    const statusEl = form.querySelector('#ai-test-status');
    const submitBtn = form.querySelector('#btn-test-save-ai');

    const syncProviderUI = (prov) => {
      const isGem = prov === 'gemini';
      provSel.value = prov;
      gemGuide.classList.toggle('hidden', !isGem);
      baseWrap.classList.toggle('hidden', isGem);
      if (isGem && !modelIn.value.toLowerCase().includes('gemini')) modelIn.value = 'gemini-3.5-flash-lite';
      if (!isGem && modelIn.value.toLowerCase().includes('gemini')) modelIn.value = 'gpt-4o-mini';
    };

    const autoDetectKeyProvider = (rawKey) => {
      const k = rawKey.trim();
      if (k.startsWith('AQ.') || k.startsWith('AIza')) {
        if (provSel.value !== 'gemini') {
          syncProviderUI('gemini');
          statusEl.style.color = 'var(--calm)';
          statusEl.textContent = '✓ 已自動辨識為 Google Gemini 金鑰（AQ. / AIza），已為你切換為 Google Gemini！';
        }
      } else if (k.startsWith('sk-')) {
        if (provSel.value !== 'openai') {
          syncProviderUI('openai');
          statusEl.style.color = 'var(--calm)';
          statusEl.textContent = '✓ 已自動辨識為 OpenAI 金鑰（sk-），已切換為 OpenAI 相容模式。';
        }
      }
    };

    provSel.addEventListener('change', () => syncProviderUI(provSel.value));
    keyIn.addEventListener('input', () => autoDetectKeyProvider(keyIn.value));

    form.querySelectorAll('[data-pick-model]').forEach((b) => {
      b.addEventListener('click', () => {
        const m = b.dataset.pickModel;
        modelIn.value = m;
        syncProviderUI(m.startsWith('gemini') ? 'gemini' : 'openai');
      });
    });

    const clrBtn = form.querySelector('#btn-clear-ai-key');
    if (clrBtn) {
      clrBtn.addEventListener('click', () => {
        saveAIConfig({ ...aiConfig, apiKey: '' });
        updateChromeStatus();
        closeSheet();
        renderActiveTab();
        showToast('已清除 API Key，切回離線模式');
      });
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const key = keyIn.value.trim();
      if (!key) return showToast('請先貼上 API Key');

      // Guard against Google key accidentally sent to OpenAI
      autoDetectKeyProvider(key);

      const prevCfg = { ...aiConfig };
      saveAIConfig({
        provider: provSel.value,
        apiKey: key,
        model: modelIn.value.trim(),
        baseUrl: form.querySelector('#ai-baseurl').value.trim(),
        geminiHost: 'studio'
      });

      submitBtn.disabled = true;
      submitBtn.textContent = '測試連線中…';
      statusEl.style.color = 'var(--text-secondary)';
      statusEl.textContent = '正在向 AI 傳送測試訊號…';

      try {
        await callLLM({
          systemPrompt: '你是一位簡潔的連線測試助手。',
          messages: [{ role: 'user', content: '請只回覆「OK」兩個字。' }],
          expectJson: false
        });
        updateChromeStatus();
        closeSheet();
        renderActiveTab();
        showToast('🎉 心理師 AI 連線成功！現在可以直接傾訴了');
      } catch (err) {
        saveAIConfig(prevCfg);
        statusEl.style.color = 'var(--danger)';
        statusEl.textContent = `連線失敗：${err.message}`;
        submitBtn.disabled = false;
        submitBtn.textContent = '重試連線並儲存';
      }
    });
  }

  function openReclassifySheet(record) {
    openSheet(
      '微調分類與對象',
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
        <button type="submit" class="btn btn-primary btn-block">儲存修改</button>
      </form>
    `
    );
    document.getElementById('reclass-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      const p = state.people.find((x) => x.id === f.querySelector('#rc-person').value);
      record.domain = f.querySelector('#rc-domain').value;
      record.personId = p ? p.id : '';
      record.personName = p ? p.name : '';
      record.moodBefore = Number(f.querySelector('#rc-score').value);
      saveState();
      closeSheet();
      renderAnalyzeView();
      showToast('已更新分類與對象');
    });
  }

  // --------------------------------------------------------------------------
  // TAB 2: MEMORY (PEOPLE / ME / TREND & EVIDENCE)
  // --------------------------------------------------------------------------
  function getPersonCombinedHistory(person) {
    const manual = (person.interactions || []).map((x) => ({ ...x, fromLab: false }));
    const fromConflicts = state.conflicts
      .filter((c) => c.personId === person.id)
      .map((c) => ({
        id: c.id,
        date: c.date,
        type: c.scenarioLabel || '事件紀錄',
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
    root.querySelectorAll('[data-mem-sub]').forEach((b) =>
      b.addEventListener('click', () => {
        ui.memorySubTab = b.dataset.memSub;
        renderMemoryView();
      })
    );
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
            <p class="section-subtitle">心理師每次回覆都會參考這些人物的消耗度與界線</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-add-person">+ 新增人物</button>
        </div>
        <div class="chip-row">
          ${['all', 'family', 'work', 'other']
            .map((d) => `<button type="button" class="chip ${ui.peopleFilter === d ? 'active' : ''}" data-p-filter="${d}">${d === 'all' ? '全部' : domainLabel(d)}</button>`)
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
                            <div class="field-hint">${hist.length} 筆歷史・${(p.boundaries || []).length} 條界線原則</div>
                          </div>
                        </div>
                        <span class="badge ${dm.cls} tabular">消耗 ${p.drain}/10</span>
                      </div>
                      <div class="drain-bar-track"><div class="drain-bar-fill" style="width:${Number(p.drain) * 10}%;background:${dm.color};"></div></div>
                      ${p.boundaries?.length ? `<div class="boundary-preview"><strong>界線原則：</strong>${esc(p.boundaries[0])}</div>` : ''}
                    </button>
                  `;
                })
                .join('')
            : `<div class="empty-state"><div class="empty-title">還沒有人物記憶</div><div class="empty-desc">傾訴時提到的對象會自動建檔，也可手動新增。</div></div>`
        }
      </div>
    `;
    container.querySelector('#btn-add-person').addEventListener('click', () => openPersonEditorSheet(null));
    container.querySelectorAll('[data-p-filter]').forEach((b) =>
      b.addEventListener('click', () => {
        ui.peopleFilter = b.dataset.pFilter;
        renderPeopleSection(container);
      })
    );
    container.querySelectorAll('[data-person-id]').forEach((c) =>
      c.addEventListener('click', () => openPersonDetailSheet(c.dataset.personId))
    );
  }

  function renderMeSection(container) {
    const p = state.profile;
    container.innerHTML = `
      <div class="stack">
        <div class="card stack-sm">
          <div class="row-between">
            <div>
              <h2 class="section-title">我的性格與背景</h2>
              <p class="section-subtitle">心理師 AI 每次思考都會帶著這份長期脈絡</p>
            </div>
            <button type="button" class="btn btn-tonal btn-sm" id="me-edit-profile">編輯</button>
          </div>
          <div class="memory-anchor-line">${esc(p.motto || '先穩住呼吸，再守住界線。')}</div>
          ${p.personalityTraits?.length ? `<div class="tag-list">${p.personalityTraits.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
          ${p.coreNeeds ? `<div class="kv-block"><div class="kv-label">核心需求</div><div>${esc(p.coreNeeds)}</div></div>` : ''}
          ${p.familyContext ? `<div class="kv-block"><div class="kv-label">家庭背景</div><div>${esc(p.familyContext)}</div></div>` : ''}
          ${p.workContext ? `<div class="kv-block"><div class="kv-label">職場背景</div><div>${esc(p.workContext)}</div></div>` : ''}
        </div>

        <div class="card stack-sm">
          <div class="row-between"><h3 class="section-title">核心價值觀 (${state.values.length})</h3><button type="button" class="btn btn-tonal btn-sm" id="me-add-val">+ 新增</button></div>
          ${state.values.length ? state.values.map((v) => `<div class="memory-item"><div class="row-between"><span class="memory-item-title">${esc(v.title)}</span><button type="button" class="btn btn-ghost btn-sm" data-del-val="${v.id}">刪除</button></div>${v.why ? `<div class="memory-item-body">${esc(v.why)}</div>` : ''}</div>`).join('') : `<div class="field-hint">尚未新增價值觀。</div>`}
        </div>

        <div class="card stack-sm">
          <div class="row-between"><h3 class="section-title">情緒地雷 (${state.triggers.length})</h3><button type="button" class="btn btn-tonal btn-sm" id="me-add-trigger">+ 新增</button></div>
          ${state.triggers.length ? state.triggers.map((t) => `<div class="memory-item"><div class="row-between"><div class="row"><span class="badge ${domainBadgeClass(t.domain)}">${domainLabel(t.domain)}</span><span class="memory-item-title">${esc(t.title)}</span></div><button type="button" class="btn btn-ghost btn-sm" data-del-trg="${t.id}">刪除</button></div>${t.anchor ? `<div class="memory-anchor-line">提醒：${esc(t.anchor)}</div>` : ''}</div>`).join('') : `<div class="field-hint">尚未新增情緒地雷。</div>`}
        </div>

        <div class="card stack-sm">
          <div class="row-between"><h3 class="section-title">內耗模式 (${state.patterns.length})</h3><button type="button" class="btn btn-tonal btn-sm" id="me-add-pattern">+ 新增</button></div>
          ${state.patterns.length ? state.patterns.map((pt) => `<div class="memory-item"><div class="row-between"><span class="memory-item-title">${esc(pt.title)}</span><button type="button" class="btn btn-ghost btn-sm" data-del-pat="${pt.id}">刪除</button></div>${pt.breaker ? `<div class="memory-anchor-line">中斷開關：${esc(pt.breaker)}</div>` : ''}</div>`).join('') : `<div class="field-hint">尚未新增內耗模式。</div>`}
        </div>

        <div class="card stack-sm">
          <div class="row-between"><h3 class="section-title">想法筆記 (${state.notes.length})</h3><button type="button" class="btn btn-tonal btn-sm" id="me-add-note">+ 寫筆記</button></div>
          ${state.notes.length ? state.notes.map((n) => `<div class="memory-item"><div class="row-between"><div class="row"><span class="badge ${domainBadgeClass(n.domain)}">${domainLabel(n.domain)}</span><span class="memory-item-title">${esc(n.title)}</span></div><button type="button" class="btn btn-ghost btn-sm" data-del-note="${n.id}">刪除</button></div><div class="memory-item-body">${esc(n.content)}</div></div>`).join('') : `<div class="field-hint">隨時記下零散的覺察與提醒。</div>`}
        </div>
      </div>
    `;
    container.querySelector('#me-edit-profile').addEventListener('click', openProfileEditor);
    container.querySelector('#me-add-val').addEventListener('click', openValueEditor);
    container.querySelector('#me-add-trigger').addEventListener('click', openTriggerEditor);
    container.querySelector('#me-add-pattern').addEventListener('click', openPatternEditor);
    container.querySelector('#me-add-note').addEventListener('click', openNoteEditor);
    container.querySelectorAll('[data-del-val]').forEach((b) => b.addEventListener('click', () => { state.values = state.values.filter((x) => x.id !== b.dataset.delVal); saveState(); renderMeSection(container); }));
    container.querySelectorAll('[data-del-trg]').forEach((b) => b.addEventListener('click', () => { state.triggers = state.triggers.filter((x) => x.id !== b.dataset.delTrg); saveState(); renderMeSection(container); }));
    container.querySelectorAll('[data-del-pat]').forEach((b) => b.addEventListener('click', () => { state.patterns = state.patterns.filter((x) => x.id !== b.dataset.delPat); saveState(); renderMeSection(container); }));
    container.querySelectorAll('[data-del-note]').forEach((b) => b.addEventListener('click', () => { state.notes = state.notes.filter((x) => x.id !== b.dataset.delNote); saveState(); renderMeSection(container); }));
  }

  function renderTrendAndEvidenceSection(container) {
    const filteredMoods = state.moods.filter((m) => ui.chartDomain === 'all' || m.domain === ui.chartDomain).slice(-12);
    const avgMood = filteredMoods.length ? (filteredMoods.reduce((s, m) => s + Number(m.score), 0) / filteredMoods.length).toFixed(1) : '—';
    const avgDrop = state.conflicts.length ? (state.conflicts.reduce((s, c) => s + (Number(c.moodBefore) - Number(c.moodAfter)), 0) / state.conflicts.length).toFixed(1) : '—';

    container.innerHTML = `
      <div class="stack">
        <div class="card">
          <div class="section-head">
            <div><h2 class="section-title">情緒強度趨勢圖</h2><p class="section-subtitle">每次傾訴分析與回穩都會自動記錄</p></div>
            <button type="button" class="btn btn-tonal btn-sm" id="tr-add-mood">+ 紀錄此刻</button>
          </div>
          <div class="chip-row" style="margin-bottom:8px;">
            ${['all', 'family', 'work', 'self'].map((d) => `<button type="button" class="chip ${ui.chartDomain === d ? 'active' : ''}" data-c-dom="${d}">${d === 'all' ? '全部' : domainLabel(d)}</button>`).join('')}
          </div>
          ${renderMoodChartHTML(filteredMoods)}
          <div class="metrics-grid">
            <div class="metric-tile"><div class="metric-val tabular">${avgMood}</div><div class="metric-label">平均強度</div></div>
            <div class="metric-tile"><div class="metric-val tabular">${avgDrop === '—' ? '—' : `-${avgDrop}`}</div><div class="metric-label">平均降溫</div></div>
            <div class="metric-tile"><div class="metric-val tabular">${state.conflicts.length}</div><div class="metric-label">累計會談</div></div>
          </div>
        </div>
        <div class="card stack-sm">
          <div class="row-between"><div><h3 class="section-title">力量證據庫 (${state.evidence.length})</h3><p class="section-subtitle">自我懷疑時回頭看看你穩住自己的真實證據</p></div><button type="button" class="btn btn-tonal btn-sm" id="tr-add-ev">+ 新增</button></div>
          ${state.evidence.length ? state.evidence.map((ev) => `<div class="memory-item"><div class="row-between"><div class="row"><span class="badge ${domainBadgeClass(ev.domain)}">${domainLabel(ev.domain)}</span><span class="field-hint tabular">${formatDate(ev.date)}</span></div><button type="button" class="btn btn-ghost btn-sm" data-del-ev="${ev.id}">刪除</button></div><div class="memory-item-title">${esc(ev.title)}</div><div class="memory-item-body">${esc(ev.detail)}</div></div>`).join('') : `<div class="field-hint">還沒有力量證據。</div>`}
        </div>
      </div>
    `;
    container.querySelector('#tr-add-mood').addEventListener('click', () => openMoodCheckinSheet());
    container.querySelector('#tr-add-ev').addEventListener('click', () => openEvidenceEditor());
    container.querySelectorAll('[data-c-dom]').forEach((b) => b.addEventListener('click', () => { ui.chartDomain = b.dataset.cDom; ui.selectedMoodId = null; renderTrendAndEvidenceSection(container); }));
    container.querySelectorAll('[data-mood-point]').forEach((pt) => pt.addEventListener('click', () => { ui.selectedMoodId = pt.dataset.moodPoint; renderTrendAndEvidenceSection(container); }));
    container.querySelectorAll('[data-del-ev]').forEach((b) => b.addEventListener('click', () => { state.evidence = state.evidence.filter((e) => e.id !== b.dataset.delEv); saveState(); renderTrendAndEvidenceSection(container); }));
  }

  function renderMoodChartHTML(points) {
    if (!points.length) return `<div class="card-subtle" style="text-align:center;padding:20px;"><div class="memory-item-body">尚無情緒紀錄點。</div></div>`;
    const W = 340, H = 158, padL = 26, padR = 14, padT = 14, padB = 26, plotW = W - padL - padR, plotH = H - padT - padB;
    const coords = points.map((m, idx) => ({
      ...m,
      x: points.length === 1 ? padL + plotW / 2 : padL + (plotW * idx) / (points.length - 1),
      y: padT + plotH - ((Number(m.score) - 1) / 9) * plotH
    }));
    const polyPoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const areaPath = coords.length > 1 ? `M ${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} ${coords.map((c) => `L ${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')} L ${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z` : '';
    const selected = coords.find((c) => c.id === ui.selectedMoodId) || coords[coords.length - 1];
    const tone = moodTone(selected.score);
    const ptColor = (d) => (d === 'family' ? 'var(--family)' : d === 'work' ? 'var(--work)' : 'var(--primary)');

    return `
      <div class="chart-box">
        <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="情緒強度趨勢圖">
          <defs><linearGradient id="moodAreaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--primary)" stop-opacity="0.24"/><stop offset="100%" stop-color="var(--primary)" stop-opacity="0.01"/></linearGradient></defs>
          ${[10, 7, 4, 1].map((v) => { const y = padT + plotH - ((v - 1) / 9) * plotH; return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="${v === 7 ? '3 3' : '0'}" stroke-width="1"/><text x="${padL - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="var(--text-muted)">${v}</text>`; }).join('')}
          ${areaPath ? `<path d="${areaPath}" fill="url(#moodAreaGrad)"/>` : ''}
          ${coords.length > 1 ? `<polyline fill="none" stroke="var(--primary)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="${polyPoints}"/>` : ''}
          ${coords.map((c, idx) => { const isSel = c.id === selected.id; const showX = coords.length <= 6 || idx === 0 || idx === coords.length - 1 || idx % 2 === 0; return `<g class="chart-point-btn" data-mood-point="${c.id}"><circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="12" fill="transparent"/>${isSel ? `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="8" fill="${ptColor(c.domain)}" fill-opacity="0.22"/>` : ''}<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${isSel ? 5.2 : 4}" fill="${ptColor(c.domain)}" stroke="var(--surface)" stroke-width="2"/></g>${showX ? `<text x="${c.x.toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="9.5" fill="var(--text-muted)">${esc(formatShortDate(c.date))}</text>` : ''}`; }).join('')}
        </svg>
        <div class="chart-tooltip">
          <div>
            <div class="row" style="gap:6px;margin-bottom:2px;"><span class="badge ${domainBadgeClass(selected.domain)}">${domainLabel(selected.domain)}</span><span class="badge ${tone.cls} tabular">強度 ${selected.score}/10</span><span class="field-hint tabular">${formatShortDate(selected.date)}</span></div>
            <div style="color:var(--text);font-size:12.5px;">${esc(selected.note || selected.tag || '')}</div>
          </div>
        </div>
      </div>
    `;
  }

  // --------------------------------------------------------------------------
  // TAB 3: TOOLS, AI CONNECTION & BACKUP
  // --------------------------------------------------------------------------
  function renderToolsView() {
    const root = document.getElementById('tools-container');
    root.innerHTML = `
      <div class="stack">
        <div class="segmented">
          <button type="button" class="seg-btn ${ui.toolsSubTab === 'breathe' ? 'active' : ''}" data-t-sub="breathe">60秒呼吸</button>
          <button type="button" class="seg-btn ${ui.toolsSubTab === 'scripts' ? 'active' : ''}" data-t-sub="scripts">實戰話術庫</button>
          <button type="button" class="seg-btn ${ui.toolsSubTab === 'data' ? 'active' : ''}" data-t-sub="data">AI與備份</button>
        </div>
        <div id="tools-sub-content"></div>
      </div>
    `;
    root.querySelectorAll('[data-t-sub]').forEach((b) =>
      b.addEventListener('click', () => {
        stopBreather();
        ui.toolsSubTab = b.dataset.tSub;
        renderToolsView();
      })
    );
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
        <div class="row-between"><div><h2 class="section-title">實戰界線話術庫</h2><p class="section-subtitle">溫和／堅定／果斷 3 力道一鍵複製</p></div><button type="button" class="btn btn-primary btn-sm" id="btn-add-script">+ 新增</button></div>
        <input type="search" id="script-search" class="input" value="${esc(ui.scriptSearch)}" placeholder="搜尋情境…">
        <div class="chip-row">${[['all', '全部'], ['family', '家庭'], ['work', '職場'], ['fav', '★ 已收藏']].map(([k, lbl]) => `<button type="button" class="chip ${ui.scriptFilter === k ? 'active' : ''}" data-s-filter="${k}">${lbl}</button>`).join('')}</div>
        ${list.map((s) => {
          const tier = ui.scriptActiveTier[s.id] || 'firm';
          return `<article class="script-card">
            <div class="row-between"><div class="row" style="min-width:0;"><span class="badge ${domainBadgeClass(s.domain)}">${domainLabel(s.domain)}</span><strong style="font-size:14.5px;">${esc(s.scenario)}</strong></div><button type="button" class="icon-btn icon-btn-sm" data-fav-script="${s.id}"><span style="font-size:17px;color:${s.favorite ? 'var(--warn)' : 'var(--text-muted)'};">${s.favorite ? '★' : '☆'}</span></button></div>
            <div class="segmented">${[['gentle', '🌿 溫和'], ['firm', '⚓ 堅定'], ['decisive', '🛡️ 果斷']].map(([k, lbl]) => `<button type="button" class="seg-btn ${tier === k ? 'active' : ''}" data-script-tier="${s.id}:${k}">${lbl}</button>`).join('')}</div>
            <div class="script-quote">${esc(s[tier] || s.firm || s.gentle || '')}</div>
            <div class="row-between"><button type="button" class="btn btn-ghost btn-sm" data-del-script="${s.id}">刪除</button><button type="button" class="btn btn-tonal btn-sm" data-copy-script="${s.id}">一鍵複製</button></div>
          </article>`;
        }).join('')}
      </div>
    `;
    container.querySelector('#btn-add-script').addEventListener('click', openScriptEditor);
    container.querySelector('#script-search').addEventListener('input', (e) => { ui.scriptSearch = e.target.value; renderScriptsVault(container); const inp = container.querySelector('#script-search'); inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); });
    container.querySelectorAll('[data-s-filter]').forEach((b) => b.addEventListener('click', () => { ui.scriptFilter = b.dataset.sFilter; renderScriptsVault(container); }));
    container.querySelectorAll('[data-script-tier]').forEach((b) => b.addEventListener('click', () => { const [sid, t] = b.dataset.scriptTier.split(':'); ui.scriptActiveTier[sid] = t; renderScriptsVault(container); }));
    container.querySelectorAll('[data-fav-script]').forEach((b) => b.addEventListener('click', () => { const sc = state.scripts.find((x) => x.id === b.dataset.favScript); if (sc) { sc.favorite = !sc.favorite; saveState(); renderScriptsVault(container); } }));
    container.querySelectorAll('[data-copy-script]').forEach((b) => b.addEventListener('click', () => { const sc = state.scripts.find((x) => x.id === b.dataset.copyScript); if (sc) copyText(sc[ui.scriptActiveTier[sc.id] || 'firm'] || sc.firm, '已複製話術！'); }));
    container.querySelectorAll('[data-del-script]').forEach((b) => b.addEventListener('click', () => { if (confirm('確定刪除這則話術？')) { state.scripts = state.scripts.filter((x) => x.id !== b.dataset.delScript); saveState(); renderScriptsVault(container); } }));
  }

  function renderDataAndSettingsSection(container) {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    container.innerHTML = `
      <div class="stack">
        <div class="card-tinted stack-sm">
          <div class="row-between">
            <div>
              <h2 class="section-title">真實心理師 AI 連線</h2>
              <p class="section-subtitle">${isAIConnected() ? `✅ 已連線 ${esc(aiConfig.provider === 'gemini' ? 'Google Gemini' : 'OpenAI 相容')}（${esc(aiConfig.model)}）` : '接入免費 Google Gemini API，讓每次傾訴都能獲得逐字深度思考與連續對話'}</p>
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="t-open-ai">${isAIConnected() ? '管理 AI 模型與金鑰' : '立即設定免費 Gemini AI'}</button>
        </div>

        <div class="card stack-sm">
          <h3 class="section-title">外觀主題</h3>
          <div class="segmented">${[['light', '淺色'], ['dark', '深色'], ['auto', '自動跟隨系統']].map(([m, lbl]) => `<button type="button" class="seg-btn ${state.meta.theme === m ? 'active' : ''}" data-set-theme="${m}">${lbl}</button>`).join('')}</div>
        </div>

        <div class="card stack-sm">
          <h3 class="section-title">複製記憶簡報給外部 AI</h3>
          <div class="row-wrap">
            <button type="button" class="btn btn-tonal btn-sm" id="t-copy-brief">一鍵複製完整簡報</button>
            <button type="button" class="btn btn-outline btn-sm" id="t-preview-brief">自訂與預覽</button>
          </div>
        </div>

        <div class="card stack-sm">
          <h3 class="section-title">本機 JSON 備份與還原</h3>
          <div class="row">
            <button type="button" class="btn btn-outline" style="flex:1;" id="t-export-json">匯出 JSON 備份</button>
            <button type="button" class="btn btn-outline" style="flex:1;" id="t-import-json">還原 JSON 備份</button>
          </div>
        </div>

        <div class="card stack-sm">
          <h3 class="section-title">範例模式與真實檔案</h3>
          ${state.meta.isDemoMode
            ? `<button type="button" class="btn btn-primary btn-block" id="t-clear-demo">清空範例資料，切換真實檔案</button>`
            : `<button type="button" class="btn btn-outline btn-block" id="t-reload-demo">重新載入範例資料（會覆蓋目前資料）</button>`}
        </div>

        <div class="card stack-xs">
          <h3 class="section-title">Android PWA 安裝與版本（v3.5・支援傳截圖）</h3>
          <p class="section-subtitle">${isStandalone ? '✅ 已以獨立 App 模式運行。' : ui.deferredInstallPrompt ? '📲 可立即安裝到主畫面。' : '點 Chrome 右上角「⋮」→「安裝應用程式」即可加到主畫面。'}</p>
          <div class="row-wrap" style="margin-top:4px;">
            ${!isStandalone && ui.deferredInstallPrompt ? `<button type="button" class="btn btn-primary btn-sm" id="t-install-now">立即安裝到主畫面</button>` : ''}
            <button type="button" class="btn btn-outline btn-sm" id="t-force-refresh">檢查並更新至最新版（不影響記憶）</button>
          </div>
        </div>
      </div>
    `;
    container.querySelector('#t-open-ai').addEventListener('click', openAISettingsSheet);
    container.querySelectorAll('[data-set-theme]').forEach((b) => b.addEventListener('click', () => { setTheme(b.dataset.setTheme); renderDataAndSettingsSection(container); showToast('已切換主題'); }));
    container.querySelector('#t-copy-brief').addEventListener('click', () => copyText(generateAIBriefing(), '已複製記憶簡報！'));
    container.querySelector('#t-preview-brief').addEventListener('click', openAIBriefSheet);
    container.querySelector('#t-export-json').addEventListener('click', exportJSONBackup);
    container.querySelector('#t-import-json').addEventListener('click', triggerJSONImport);
    const clr = container.querySelector('#t-clear-demo');
    if (clr) clr.addEventListener('click', openClearDemoSheet);
    const rel = container.querySelector('#t-reload-demo');
    if (rel) rel.addEventListener('click', () => { if (confirm('確定覆蓋目前資料並重新載入範例嗎？')) { const t = state.meta.theme; state = createDemoState(); state.meta.theme = t; ui.activeResultId = null; saveState(); renderActiveTab(); showToast('已載入範例資料'); } });
    const inst = container.querySelector('#t-install-now');
    if (inst) inst.addEventListener('click', triggerPWAInstall);
    container.querySelector('#t-force-refresh').addEventListener('click', async () => {
      showToast('正在清除舊快取並重新載入最新版…');
      try {
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        if ('serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.update()));
        }
      } catch (_) {}
      window.location.reload();
    });
  }

  // --------------------------------------------------------------------------
  // 60s Breather
  // --------------------------------------------------------------------------
  const BREATH_PATTERNS = {
    '4-4-6': [{ key: 'inhale', label: '緩慢吸氣', sec: 4 }, { key: 'hold', label: '輕柔停留', sec: 4 }, { key: 'exhale', label: '長長吐氣', sec: 6 }],
    '4-4-4-4': [{ key: 'inhale', label: '鼻吸進氣', sec: 4 }, { key: 'hold', label: '穩定停留', sec: 4 }, { key: 'exhale', label: '緩緩吐氣', sec: 4 }, { key: 'hold', label: '靜止歸零', sec: 4 }],
    '4-7-8': [{ key: 'inhale', label: '輕輕吸氣', sec: 4 }, { key: 'hold', label: '深度停留', sec: 7 }, { key: 'exhale', label: '徹底吐氣', sec: 8 }]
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
    if (breathTimer) { clearInterval(breathTimer); breathTimer = null; }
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
        <div class="breather-orb-wrap"><div class="breather-ring"></div><div class="breather-orb" id="br-orb"><div class="breather-phase-label" id="br-phase-label">準備穩壓</div><div class="breather-phase-sec tabular" id="br-phase-sec">60s</div></div></div>
        <div class="breather-countdown tabular" id="br-total">剩餘 60 秒・拉長吐氣啟動副交感神經</div>
        <div class="breather-anchor-quote" id="br-quote">${BREATH_QUOTES[0]}</div>
        <div class="row" style="width:100%;max-width:320px;"><button type="button" class="btn btn-primary" style="flex:1;" id="br-toggle">開始 60 秒穩壓</button><button type="button" class="btn btn-outline" id="br-reset">重設</button></div>
        <label class="check-row" style="font-size:12.5px;color:var(--text-secondary);"><input type="checkbox" id="br-vibrate" ${ui.breatherVibrate ? 'checked' : ''}><span>換氣時輕微震動提醒</span></label>
      </div>
    `;
    const orb = container.querySelector('#br-orb'), phaseLabel = container.querySelector('#br-phase-label'), phaseSec = container.querySelector('#br-phase-sec'), totalEl = container.querySelector('#br-total'), quoteEl = container.querySelector('#br-quote'), toggleBtn = container.querySelector('#br-toggle');
    const buzz = (ms) => { if (ui.breatherVibrate && navigator.vibrate) try { navigator.vibrate(ms); } catch (_) {} };
    const updateVisual = (done = false) => {
      if (done) { orb.className = 'breather-orb'; phaseLabel.textContent = '穩壓完成'; phaseSec.textContent = '✓'; totalEl.textContent = '已完成 60 秒身體定錨'; quoteEl.textContent = '做得很好，你已經把自己帶回安全區了。'; toggleBtn.textContent = '再做一次 60 秒'; return; }
      const p = BREATH_PATTERNS[ui.breatherMode][breathState.phaseIdx];
      orb.className = `breather-orb phase-${p.key}`; phaseLabel.textContent = p.label; phaseSec.textContent = `${breathState.phaseLeft}`; totalEl.textContent = `剩餘 ${breathState.totalLeft} 秒`; quoteEl.textContent = BREATH_QUOTES[breathState.quoteIdx % BREATH_QUOTES.length];
    };
    toggleBtn.addEventListener('click', () => {
      if (breathState.running) { stopBreather(); toggleBtn.textContent = '繼續呼吸'; return; }
      const steps = BREATH_PATTERNS[ui.breatherMode];
      if (breathState.totalLeft <= 0) breathState = { running: true, totalLeft: 60, phaseIdx: 0, phaseLeft: steps[0].sec, quoteIdx: 0 };
      else breathState.running = true;
      toggleBtn.textContent = '暫停'; buzz(25); updateVisual(false);
      breathTimer = setInterval(() => {
        breathState.totalLeft -= 1; breathState.phaseLeft -= 1;
        if (breathState.totalLeft <= 0) { stopBreather(); buzz([40, 60, 40]); updateVisual(true); return; }
        if (breathState.phaseLeft <= 0) { breathState.phaseIdx = (breathState.phaseIdx + 1) % steps.length; breathState.phaseLeft = steps[breathState.phaseIdx].sec; if (breathState.phaseIdx === 0) breathState.quoteIdx += 1; buzz(20); }
        updateVisual(false);
      }, 1000);
    });
    container.querySelector('#br-reset').addEventListener('click', () => renderBreatherUI(container));
    container.querySelector('#br-vibrate').addEventListener('change', (e) => (ui.breatherVibrate = e.target.checked));
    container.querySelectorAll('[data-bmode]').forEach((b) => b.addEventListener('click', () => { ui.breatherMode = b.dataset.bmode; renderBreatherUI(container); }));
  }

  function openBreatherSheet() {
    openSheet('60 秒穩壓呼吸', '<div id="sheet-breather-mount"></div>');
    renderBreatherUI(document.getElementById('sheet-breather-mount'));
  }

  // --------------------------------------------------------------------------
  // Person, Profile & Item Editors + AI Brief + Backup
  // --------------------------------------------------------------------------
  function openPersonDetailSheet(personId) {
    const person = state.people.find((p) => p.id === personId);
    if (!person) return;
    const dm = drainMeta(person.drain);
    const history = getPersonCombinedHistory(person);
    openSheet(`${person.name}（${person.relation || domainLabel(person.domain)}）`, `
      <div class="stack">
        <div class="row-between"><div class="row"><span class="badge ${domainBadgeClass(person.domain)}">${domainLabel(person.domain)}</span><span class="badge ${dm.cls} tabular">消耗 ${person.drain}/10</span></div><button type="button" class="btn btn-outline btn-sm" id="pd-btn-edit">編輯</button></div>
        <div class="drain-bar-track"><div class="drain-bar-fill" style="width:${Number(person.drain) * 10}%;background:${dm.color};"></div></div>
        ${person.pattern ? `<div class="kv-block"><div class="kv-label">互動模式</div><div>${esc(person.pattern)}</div></div>` : ''}
        <div class="kv-block"><div class="kv-label">我的界線原則</div>${person.boundaries?.length ? `<ul style="margin:4px 0 0 18px;padding:0;display:flex;flex-direction:column;gap:4px;">${person.boundaries.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : `<div class="field-hint">尚未設定</div>`}</div>
        <div class="row"><button type="button" class="btn btn-tonal btn-sm" style="flex:1;" id="pd-btn-add-int">+ 新增互動紀錄</button><button type="button" class="btn btn-danger-tonal btn-sm" id="pd-btn-delete">刪除</button></div>
        <div class="divider"></div>
        <div><h3 class="section-title" style="margin-bottom:10px;">過往歷史 (${history.length})</h3>${history.length ? `<div class="timeline">${history.map((h) => `<div class="timeline-item stack-xs"><div class="row-between"><span class="badge ${h.fromLab ? 'badge-work' : 'badge-calm'}">${esc(h.type)}</span><span class="field-hint tabular">${formatDate(h.date)}</span></div><div>${esc(h.summary)}</div></div>`).join('')}</div>` : `<div class="field-hint">尚無紀錄。</div>`}</div>
      </div>
    `);
    const body = document.getElementById('sheet-body');
    body.querySelector('#pd-btn-edit').addEventListener('click', () => openPersonEditorSheet(person));
    body.querySelector('#pd-btn-add-int').addEventListener('click', () => openInteractionEditorSheet(person));
    body.querySelector('#pd-btn-delete').addEventListener('click', () => { if (confirm(`確定刪除「${person.name}」？`)) { state.people = state.people.filter((p) => p.id !== person.id); saveState(); closeSheet(); renderActiveTab(); } });
  }

  function openPersonEditorSheet(existing) {
    const isEdit = Boolean(existing);
    const p = existing || { name: '', domain: 'family', relation: '', drain: 6, pattern: '', boundaries: [] };
    openSheet(isEdit ? `編輯人物：${p.name}` : '新增人物', `
      <form id="person-form" class="stack-sm">
        <div class="field"><label class="field-label" for="pf-name">稱呼 *</label><input id="pf-name" class="input" required value="${esc(p.name)}"></div>
        <div class="row"><div class="field" style="flex:1;"><label class="field-label" for="pf-domain">場域</label><select id="pf-domain" class="select"><option value="family" ${p.domain === 'family' ? 'selected' : ''}>家庭</option><option value="work" ${p.domain === 'work' ? 'selected' : ''}>職場</option><option value="other" ${p.domain === 'other' ? 'selected' : ''}>其他</option></select></div><div class="field" style="flex:1;"><label class="field-label" for="pf-relation">關係</label><input id="pf-relation" class="input" value="${esc(p.relation)}"></div></div>
        <div class="field"><label class="field-label" for="pf-drain"><span>消耗度</span><span class="badge badge-warn tabular" id="pf-dv">${p.drain}/10</span></label><input type="range" id="pf-drain" class="range-input" min="1" max="10" value="${p.drain}"></div>
        <div class="field"><label class="field-label" for="pf-pattern">互動模式</label><textarea id="pf-pattern" class="textarea">${esc(p.pattern)}</textarea></div>
        <div class="field"><label class="field-label" for="pf-boundaries">界線原則（一行一條）</label><textarea id="pf-boundaries" class="textarea">${esc((p.boundaries || []).join('\n'))}</textarea></div>
        <button type="submit" class="btn btn-primary btn-block">儲存</button>
      </form>
    `);
    const f = document.getElementById('person-form'), dIn = f.querySelector('#pf-drain'), dv = f.querySelector('#pf-dv');
    dIn.addEventListener('input', () => (dv.textContent = `${dIn.value}/10`));
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = f.querySelector('#pf-name').value.trim();
      const boundaries = f.querySelector('#pf-boundaries').value.split('\n').map((s) => s.trim()).filter(Boolean);
      if (isEdit) { existing.name = name; existing.domain = f.querySelector('#pf-domain').value; existing.relation = f.querySelector('#pf-relation').value.trim(); existing.drain = Number(dIn.value); existing.pattern = f.querySelector('#pf-pattern').value.trim(); existing.boundaries = boundaries; saveState(); openPersonDetailSheet(existing.id); }
      else { state.people.unshift({ id: uid(), name, domain: f.querySelector('#pf-domain').value, relation: f.querySelector('#pf-relation').value.trim(), drain: Number(dIn.value), pattern: f.querySelector('#pf-pattern').value.trim(), boundaries, notes: '', interactions: [] }); saveState(); closeSheet(); }
      renderActiveTab();
    });
  }

  function openInteractionEditorSheet(person) {
    openSheet(`新增與「${person.name}」的互動`, `<form id="int-form" class="stack-sm"><div class="field"><label class="field-label" for="if-summary">發生經過 *</label><textarea id="if-summary" class="textarea" required></textarea></div><div class="field"><label class="field-label" for="if-reflection">覺察</label><textarea id="if-reflection" class="textarea" style="min-height:60px;"></textarea></div><button type="submit" class="btn btn-primary btn-block">儲存</button></form>`);
    document.getElementById('int-form').addEventListener('submit', (e) => {
      e.preventDefault();
      person.interactions = person.interactions || [];
      person.interactions.unshift({ id: uid(), date: new Date().toISOString(), type: '互動紀錄', drain: person.drain || 6, summary: e.target.querySelector('#if-summary').value.trim(), reflection: e.target.querySelector('#if-reflection').value.trim() });
      saveState(); openPersonDetailSheet(person.id); renderActiveTab();
    });
  }

  function openProfileEditor() {
    const p = state.profile;
    openSheet('編輯我的性格與背景', `<form id="prof-form" class="stack-sm"><div class="field"><label class="field-label" for="pr-nick">稱呼</label><input id="pr-nick" class="input" value="${esc(p.nickname)}"></div><div class="field"><label class="field-label" for="pr-motto">定錨句</label><input id="pr-motto" class="input" value="${esc(p.motto)}"></div><div class="field"><label class="field-label" for="pr-traits">性格特質（頓號分隔）</label><input id="pr-traits" class="input" value="${esc((p.personalityTraits || []).join('、'))}"></div><div class="field"><label class="field-label" for="pr-needs">核心需求</label><textarea id="pr-needs" class="textarea" style="min-height:60px;">${esc(p.coreNeeds)}</textarea></div><div class="field"><label class="field-label" for="pr-fam">家庭背景</label><textarea id="pr-fam" class="textarea" style="min-height:60px;">${esc(p.familyContext)}</textarea></div><div class="field"><label class="field-label" for="pr-work">職場背景</label><textarea id="pr-work" class="textarea" style="min-height:60px;">${esc(p.workContext)}</textarea></div><button type="submit" class="btn btn-primary btn-block">儲存</button></form>`);
    document.getElementById('prof-form').addEventListener('submit', (e) => {
      e.preventDefault(); const f = e.target;
      state.profile.nickname = f.querySelector('#pr-nick').value.trim() || '我';
      state.profile.motto = f.querySelector('#pr-motto').value.trim();
      state.profile.personalityTraits = f.querySelector('#pr-traits').value.split(/[,，、\n]/).map((s) => s.trim()).filter(Boolean);
      state.profile.coreNeeds = f.querySelector('#pr-needs').value.trim();
      state.profile.familyContext = f.querySelector('#pr-fam').value.trim();
      state.profile.workContext = f.querySelector('#pr-work').value.trim();
      saveState(); closeSheet(); renderActiveTab();
    });
  }

  function openValueEditor() { openSheet('新增核心價值觀', `<form id="vf" class="stack-sm"><div class="field"><label class="field-label">價值觀 *</label><input id="v1" class="input" required></div><div class="field"><label class="field-label">為什麼重要</label><textarea id="v2" class="textarea"></textarea></div><button type="submit" class="btn btn-primary btn-block">儲存</button></form>`); document.getElementById('vf').addEventListener('submit', (e) => { e.preventDefault(); state.values.unshift({ id: uid(), title: document.getElementById('v1').value.trim(), why: document.getElementById('v2').value.trim() }); saveState(); closeSheet(); renderActiveTab(); }); }
  function openTriggerEditor() { openSheet('新增情緒地雷', `<form id="tf" class="stack-sm"><div class="field"><label class="field-label">場域</label><select id="t0" class="select"><option value="family">家庭</option><option value="work">職場</option><option value="self">自我</option></select></div><div class="field"><label class="field-label">觸發情境 *</label><input id="t1" class="input" required></div><div class="field"><label class="field-label">提醒</label><textarea id="t2" class="textarea"></textarea></div><button type="submit" class="btn btn-primary btn-block">儲存</button></form>`); document.getElementById('tf').addEventListener('submit', (e) => { e.preventDefault(); state.triggers.unshift({ id: uid(), domain: document.getElementById('t0').value, title: document.getElementById('t1').value.trim(), reaction: '', anchor: document.getElementById('t2').value.trim() }); saveState(); closeSheet(); renderActiveTab(); }); }
  function openPatternEditor() { openSheet('新增內耗模式', `<form id="pf" class="stack-sm"><div class="field"><label class="field-label">模式名稱 *</label><input id="p1" class="input" required></div><div class="field"><label class="field-label">中斷開關</label><textarea id="p2" class="textarea"></textarea></div><button type="submit" class="btn btn-primary btn-block">儲存</button></form>`); document.getElementById('pf').addEventListener('submit', (e) => { e.preventDefault(); state.patterns.unshift({ id: uid(), title: document.getElementById('p1').value.trim(), loop: '', breaker: document.getElementById('p2').value.trim() }); saveState(); closeSheet(); renderActiveTab(); }); }
  function openNoteEditor() { openSheet('新增想法筆記', `<form id="nf" class="stack-sm"><div class="field"><label class="field-label">分類</label><select id="n0" class="select"><option value="self">自我</option><option value="family">家庭</option><option value="work">職場</option></select></div><div class="field"><label class="field-label">標題 *</label><input id="n1" class="input" required></div><div class="field"><label class="field-label">內容</label><textarea id="n2" class="textarea"></textarea></div><button type="submit" class="btn btn-primary btn-block">儲存</button></form>`); document.getElementById('nf').addEventListener('submit', (e) => { e.preventDefault(); state.notes.unshift({ id: uid(), domain: document.getElementById('n0').value, title: document.getElementById('n1').value.trim(), content: document.getElementById('n2').value.trim(), createdAt: new Date().toISOString() }); saveState(); closeSheet(); renderActiveTab(); }); }
  function openScriptEditor() { openSheet('新增實戰話術', `<form id="sf" class="stack-sm"><div class="field"><label class="field-label">場域</label><select id="s0" class="select"><option value="family">家庭</option><option value="work">職場</option></select></div><div class="field"><label class="field-label">情境 *</label><input id="s1" class="input" required></div><div class="field"><label class="field-label">🌿 溫和版</label><textarea id="s2" class="textarea" style="min-height:58px;"></textarea></div><div class="field"><label class="field-label">⚓ 堅定版</label><textarea id="s3" class="textarea" style="min-height:58px;"></textarea></div><div class="field"><label class="field-label">🛡️ 果斷版</label><textarea id="s4" class="textarea" style="min-height:58px;"></textarea></div><button type="submit" class="btn btn-primary btn-block">儲存</button></form>`); document.getElementById('sf').addEventListener('submit', (e) => { e.preventDefault(); state.scripts.unshift({ id: uid(), domain: document.getElementById('s0').value, scenario: document.getElementById('s1').value.trim(), gentle: document.getElementById('s2').value.trim(), firm: document.getElementById('s3').value.trim(), decisive: document.getElementById('s4').value.trim(), favorite: true, custom: true }); saveState(); closeSheet(); renderActiveTab(); }); }
  function openEvidenceEditor() { openSheet('新增力量證據', `<form id="ef" class="stack-sm"><div class="field"><label class="field-label">場域</label><select id="e0" class="select"><option value="work">職場</option><option value="family">家庭</option><option value="self">自我</option></select></div><div class="field"><label class="field-label">我做到的事 *</label><input id="e1" class="input" required></div><div class="field"><label class="field-label">細節</label><textarea id="e2" class="textarea"></textarea></div><button type="submit" class="btn btn-primary btn-block">儲存</button></form>`); document.getElementById('ef').addEventListener('submit', (e) => { e.preventDefault(); state.evidence.unshift({ id: uid(), date: new Date().toISOString(), domain: document.getElementById('e0').value, title: document.getElementById('e1').value.trim(), detail: document.getElementById('e2').value.trim(), pinned: true }); saveState(); closeSheet(); renderActiveTab(); }); }
  function openMoodCheckinSheet(defaultScore = 5) { openSheet('紀錄此刻情緒強度', `<form id="mf" class="stack-sm"><div class="field"><label class="field-label">場域</label><select id="m0" class="select"><option value="family">家庭</option><option value="work">職場</option><option value="self">自我</option></select></div><div class="field"><label class="field-label"><span>強度</span><span class="badge badge-warn tabular" id="m1v">${defaultScore}/10</span></label><input type="range" id="m1" class="range-input" min="1" max="10" value="${defaultScore}"></div><div class="field"><label class="field-label">備註</label><input id="m2" class="input"></div><button type="submit" class="btn btn-primary btn-block">加入趨勢圖</button></form>`); const r = document.getElementById('m1'), rv = document.getElementById('m1v'); r.addEventListener('input', () => (rv.textContent = `${r.value}/10`)); document.getElementById('mf').addEventListener('submit', (e) => { e.preventDefault(); state.moods.push({ id: uid(), date: new Date().toISOString(), domain: document.getElementById('m0').value, score: Number(r.value), tag: '打卡', note: document.getElementById('m2').value.trim() || '情緒打卡', source: 'checkin' }); saveState(); closeSheet(); renderActiveTab(); }); }

  function generateAIBriefing(opts = {}) {
    const cfg = { profile: true, triggers: true, people: true, conflicts: true, notes: true, evidence: true, currentIncident: null, ...opts };
    const lines = ['# 心錨 InnerAnchor｜個人與人物記憶簡報'];
    lines.push(`> 匯出日期：${formatDate(new Date().toISOString())}（請以資深心理師視角，針對我的具體事件深度思考回覆，不給官方套話。）\n`);
    if (cfg.profile) {
      const p = state.profile;
      lines.push('## 一、我的性格、需求與價值觀');
      lines.push(`- 稱呼：${p.nickname || '我'}`);
      if (p.personalityTraits?.length) lines.push(`- 性格：${p.personalityTraits.join('、')}`);
      if (p.coreNeeds) lines.push(`- 核心需求：${p.coreNeeds}`);
      if (p.familyContext) lines.push(`- 家庭背景：${p.familyContext}`);
      if (p.workContext) lines.push(`- 職場背景：${p.workContext}`);
      state.values.forEach((v) => lines.push(`- 價值觀「${v.title}」：${v.why || ''}`));
      lines.push('');
    }
    if (cfg.triggers && (state.triggers.length || state.patterns.length)) {
      lines.push('## 二、情緒地雷與內耗模式');
      state.triggers.forEach((t) => lines.push(`- [地雷] ${t.title}${t.anchor ? `（提醒：${t.anchor}）` : ''}`));
      state.patterns.forEach((pt) => lines.push(`- [內耗] ${pt.title}${pt.breaker ? `（中斷：${pt.breaker}）` : ''}`));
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
      lines.push('## 四、近期事件');
      state.conflicts.slice(0, 4).forEach((c) => lines.push(`- ${formatDate(c.date)} [${domainLabel(c.domain)}] ${c.fact}`));
      lines.push('');
    }
    if (cfg.currentIncident) {
      lines.push('---\n## 我剛剛發生的事（請以心理師視角針對這件事細節深度回應我）：');
      lines.push(cfg.currentIncident.fact);
    } else {
      lines.push('---\n請先簡短確認已讀懂我的脈絡，我想跟你聊聊現在的狀況：');
    }
    return lines.join('\n');
  }

  function openAIBriefSheet() {
    openSheet('複製記憶簡報給外部 AI', `<div class="stack-sm"><pre class="brief-preview" id="bp"></pre><button type="button" class="btn btn-primary btn-block" id="bpc">一鍵複製記憶簡報</button></div>`);
    const text = generateAIBriefing();
    document.getElementById('bp').textContent = text;
    document.getElementById('bpc').addEventListener('click', () => copyText(text, '已複製記憶簡報！'));
  }

  function exportJSONBackup() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `inner-anchor-backup-${todayInputValue()}.json`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('已下載 JSON 備份（不含 API Key）');
  }

  function triggerJSONImport() { const inp = document.getElementById('json-import-input'); inp.value = ''; inp.click(); }
  function handleJSONFileSelected(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed?.profile || !Array.isArray(parsed.people)) return showToast('無效的心錨備份檔');
        if (!confirm('還原將會覆蓋目前資料，確定繼續嗎？')) return;
        const base = createEmptyRealState(true, parsed.meta?.theme || state.meta.theme);
        state = { meta: { ...base.meta, ...(parsed.meta || {}) }, profile: { ...base.profile, ...(parsed.profile || {}) }, values: parsed.values || [], triggers: parsed.triggers || [], patterns: parsed.patterns || [], notes: parsed.notes || [], people: parsed.people || [], conflicts: parsed.conflicts || [], moods: parsed.moods || [], evidence: parsed.evidence || [], scripts: parsed.scripts || createStarterScripts() };
        ui.activeResultId = null; saveState(); applyTheme(state.meta.theme); closeSheet(); renderActiveTab(); showToast('已還原 JSON 備份');
      } catch (_) { showToast('檔案格式錯誤'); }
    };
    reader.readAsText(file, 'utf-8');
  }

  function openClearDemoSheet() {
    openSheet('清空範例資料，切換真實檔案', `<div class="stack-sm"><p class="memory-item-body">這會清除預設範例資料，讓你從乾淨的真實檔案開始（你的 AI API Key 會保留）。</p><label class="check-row" style="background:var(--bg-subtle);border-radius:var(--radius-sm);padding:10px 12px;"><input type="checkbox" id="chk-ks" checked><span>保留「實戰話術庫」8 組範本</span></label><div class="row"><button type="button" class="btn btn-outline" style="flex:1;" id="c-no">取消</button><button type="button" class="btn btn-primary" style="flex:1;" id="c-yes">確認清空</button></div></div>`);
    document.getElementById('c-no').addEventListener('click', closeSheet);
    document.getElementById('c-yes').addEventListener('click', () => {
      state = createEmptyRealState(document.getElementById('chk-ks').checked, state.meta.theme);
      ui.activeResultId = null; ui.selectedMoodId = null; saveState(); closeSheet(); renderActiveTab(); showToast('已切換為你的真實檔案！');
    });
  }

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
    if (res?.outcome === 'accepted') showToast('正在安裝心錨到主畫面！');
  }

  function initPWA() {
    if ('serviceWorker' in navigator) {
      let swReloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (swReloading) return;
        swReloading = true;
        window.location.reload();
      });
      window.addEventListener('load', () => {
        navigator.serviceWorker
          .register('./sw.js', { updateViaCache: 'none' })
          .then((reg) => {
            reg.update().catch(() => {});
          })
          .catch(() => {});
      });
    }
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault(); ui.deferredInstallPrompt = e;
      if (sessionStorage.getItem(INSTALL_DISMISS_KEY) !== '1') document.getElementById('install-banner').classList.remove('hidden');
    });
    window.addEventListener('appinstalled', () => { ui.deferredInstallPrompt = null; document.getElementById('install-banner').classList.add('hidden'); showToast('已安裝「心錨 InnerAnchor」！'); });
  }

  function init() {
    applyTheme(state.meta.theme || 'auto');
    updateChromeStatus();
    document.querySelectorAll('.nav-item').forEach((btn) => btn.addEventListener('click', () => { stopBreather(); switchTab(btn.dataset.tab); }));
    document.getElementById('btn-quick-breathe').addEventListener('click', openBreatherSheet);
    document.getElementById('btn-quick-brief').addEventListener('click', openAIBriefSheet);
    document.getElementById('btn-install-pwa').addEventListener('click', triggerPWAInstall);
    document.getElementById('btn-dismiss-install').addEventListener('click', () => { sessionStorage.setItem(INSTALL_DISMISS_KEY, '1'); document.getElementById('install-banner').classList.add('hidden'); });
    document.getElementById('btn-banner-clear-demo').addEventListener('click', openClearDemoSheet);
    document.getElementById('btn-close-sheet').addEventListener('click', closeSheet);
    document.getElementById('sheet-backdrop').addEventListener('click', (e) => { if (e.target.id === 'sheet-backdrop') closeSheet(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.getElementById('sheet-backdrop').classList.contains('hidden')) closeSheet(); });
    document.getElementById('json-import-input').addEventListener('change', (e) => handleJSONFileSelected(e.target.files?.[0]));
    initPWA();
    renderActiveTab();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
