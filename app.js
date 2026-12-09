/* ==========================================================================
   心錨 InnerAnchor — Offline-First Android PWA Core Logic
   Zero external dependencies | LocalStorage persistence | Material 3 UX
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
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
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
    toastTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, 2600);
  }

  // --------------------------------------------------------------------------
  // Starter Scripts & Demo Data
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
        gentle: '收到，這個新需求我可以接。目前手上還有 A 和 B，想跟你確認一下哪一項需要優先往後移，確保兩邊品質都顧到？',
        firm: '可以處理這項臨時需求，但依目前工時，今天完成這件的話，原本的 A 需要順延到明天下午，請確認這樣排程是否 OK？',
        decisive: '我目前的排程已經滿載，如果要插入這個項目，請協助明確指派要暫緩的工作，我才能在合理工時內交付。',
        favorite: true,
        custom: false
      },
      {
        id: 'scr_work_blame',
        domain: 'work',
        scenario: '職場被模糊指責或對方想甩鍋推責',
        gentle: '我們先對齊一下客觀時間軸，避免誤會。上次會議紀錄確認的分工是……我們看看接下來怎麼補齊最快。',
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
        version: 1,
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
        workContext: '對工作認真，但遇到臨時插單或模糊歸責時容易自責與過勞，正在練習留文字紀錄與清楚說不。'
      },
      values: [
        {
          id: 'val_1',
          title: '心理平靜優先於討好',
          why: '勉強答應換來的和平只是把消耗轉嫁給自己，長期反而破壞關係。'
        },
        {
          id: 'val_2',
          title: '清晰界線與相互尊重',
          why: '無論家人或職場，真正健康的連結都建立在彼此承擔各自課題上。'
        },
        {
          id: 'val_3',
          title: '專業價值不由單一情緒定義',
          why: '別人的焦慮與急躁反映的是對方的狀態，不等於我不夠好。'
        }
      ],
      triggers: [
        {
          id: 'trg_1',
          domain: 'family',
          title: '嘆氣加上「我都是為你好」',
          reaction: '胸口發悶、瞬間湧上內疚感，忍不住想反駁或直接屈服。',
          anchor: '擔心是她的情緒，選擇是我的人生；我可以聽見愛，但不用照單全收。'
        },
        {
          id: 'trg_2',
          domain: 'work',
          title: '主管沒問排程就臨時塞急件並語氣急躁',
          reaction: '心跳加快、害怕拒絕會被貼上「不配合」標籤，開始焦慮加班。',
          anchor: '說出排程取捨是專業管理，不是不配合。先深呼吸再回覆文字。'
        },
        {
          id: 'trg_3',
          domain: 'self',
          title: '訊息被已讀或對方臉色冷淡',
          reaction: '大腦自動腦補「我是不是哪裡惹到對方了」。',
          anchor: '沒有證據前不替別人寫劇本，對方可能只是忙或累。'
        }
      ],
      patterns: [
        {
          id: 'pat_1',
          title: '把別人的不開心當成我的責任',
          loop: '對方皺眉或抱怨 → 內心警報響起 → 急著解釋、道歉或答應超額要求 → 事後委屈內耗。',
          breaker: '停 10 秒問自己：「如果對方不開心，這是他的課題還是我的過錯？」'
        },
        {
          id: 'pat_2',
          title: '下班／衝突後在腦中反覆重播對話',
          loop: '一直想「剛才如果那樣回就好了」→ 情緒越想越高 → 影響睡眠與隔天精神。',
          breaker: '打開心錨花 3 分鐘寫進拆解室，寫完就對大腦宣告：「今天復盤結束」。'
        }
      ],
      notes: [
        {
          id: 'note_1',
          domain: 'family',
          title: '少分享細節，反而相處更輕鬆',
          content: '發現每次把還沒確定的工作計畫跟家裡講太細，就會引來一堆焦慮式建議。之後改採「報喜不報細節、已決定再告知」，雙方壓力都小很多。',
          createdAt: daysAgoISO(3)
        },
        {
          id: 'note_2',
          domain: 'work',
          title: '用「排序選擇題」代替直接硬拒',
          content: '今天跟 Alex 溝通臨時需求時，直接列出 A 與 B 請他選先後順序，對方反而冷靜下來沒有再催。原來把取捨交回給決策者這麼有效。',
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
          pattern: '習慣用擔心、嘆氣或舉親戚例子來表達關心，對我的職涯與生活選擇容易焦慮式干涉。',
          boundaries: [
            '不當場爭論是非對錯，減少無效說服',
            '財務、感情與未定案的工作先保留細節',
            '對話語氣升高或開始指責時，主動先結束通話'
          ],
          notes: '她內心其實是怕我吃苦，只是表達方式帶有控制感。維持固定但有時間上限的聯絡頻率最穩。',
          interactions: [
            {
              id: 'int_mom_1',
              date: daysAgoISO(5),
              type: '消耗事件',
              drain: 8,
              summary: '週日通話時被問為什麼不換穩定一點的工作，還拿表姊來比較。',
              reflection: '下次一聽到比較就直接轉移話題，不試圖證明自己的選擇有多好。'
            },
            {
              id: 'int_mom_2',
              date: daysAgoISO(2),
              type: '界線守住',
              drain: 4,
              summary: '她又提生活安排時，用溫和緩衝版回覆「我有規劃好，放心」並聊回她最近煮的菜。',
              reflection: '沒有接情緒球，通話 15 分鐘和平結束，掛完電話心情很平靜！'
            }
          ]
        },
        {
          id: pBoss,
          name: '主管 Alex',
          domain: 'work',
          relation: '直屬主管',
          drain: 7,
          pattern: '上面給壓力時容易把焦慮往團隊倒，常在傍晚臨時插單，偏好即時回應。',
          boundaries: [
            '口頭急單一律補文字確認優先順序與原任務順延',
            '下班後非系統緊急事件不秒回，隔日上班優先處理',
            '只就事論事回報進度，不吸收他的焦慮語氣'
          ],
          notes: '只要給出清楚選項與時間表，他其實接受度比想像高，怕的是沒邊界地全接。',
          interactions: [
            {
              id: 'int_boss_1',
              date: daysAgoISO(4),
              type: '衝突',
              drain: 7,
              summary: '下午五點半突然要一份原本沒排程的整理簡報，說隔天早會要用。',
              reflection: '沒有硬吞加班，改問他哪一項原任務往後移，成功爭取到隔天中午交付。'
            }
          ]
        },
        {
          id: pPeer,
          name: '同組同事 小陳',
          domain: 'work',
          relation: '平級同事',
          drain: 6,
          pattern: '常在私訊說「幫個小忙一下就好」，但後續修正與責任容易模糊掉到我頭上。',
          boundaries: [
            '幫忙前先明確界定範圍與時間上限（例如只協助檢視一次）',
            '屬於對方主責的交付物不代為寄出或背書'
          ],
          notes: '保持友善禮貌，但公事分工一定要留在公開群組或信件裡。',
          interactions: [
            {
              id: 'int_peer_1',
              date: daysAgoISO(6),
              type: '界線守住',
              drain: 5,
              summary: '對方想把客戶報表整個丟給我順手整理，我改提供範本請對方自行填寫。',
              reflection: '第一次沒有內疚地拒絕越界幫忙，感覺很清爽。'
            }
          ]
        }
      ],
      conflicts: [
        {
          id: 'cnf_demo_1',
          date: daysAgoISO(5),
          domain: 'family',
          personId: pMom,
          personName: '媽媽',
          moodBefore: 8,
          moodAfter: 4,
          fact: '週日通話 20 分鐘時，媽媽提到表姊剛升職，問我是不是該考慮換更穩定的工作，並嘆氣說怕我以後辛苦。',
          thoughts: '她是不是覺得我現在很不爭氣？我好像不管怎麼努力都沒辦法讓她滿意。',
          otherTask: '媽媽對未知的焦慮、她習慣用比較來衡量安全感，這是她自己的情緒課題。',
          myTask: '評估自己真正想要的工作節奏、穩定語氣不陷入辯解，並在感到壓力時適時結束這個話題。',
          distortions: ['把對方情緒當成我的責任', '把單一批評等同自我價值'],
          reframe: '媽媽的嘆氣反映的是她對安全感的執著，不代表我的人生失敗。我可以感謝她的擔心，同時堅定走自己的路。',
          goal: '不想再被比較，也不想讓這通電話變成爭吵',
          scripts: {
            gentle: '媽，我知道你是怕我太累才替我擔心。我現在的工作節奏跟規劃自己有把握，不用拿我跟別人比啦，我們聊你這週去公園散步的事好不好？',
            firm: '謝謝你的關心，但每個人重視的生活不一樣，我不喜歡被拿來比較。工作的事我自己評估負責，這題我們就先聊到這。',
            decisive: '媽，每次聊到比較工作我壓力都很大。今天我先去忙了，等改天我們能輕鬆聊聊生活再打給你。'
          }
        },
        {
          id: 'cnf_demo_2',
          date: daysAgoISO(4),
          domain: 'work',
          personId: pBoss,
          personName: '主管 Alex',
          moodBefore: 7,
          moodAfter: 3,
          fact: '下午 5:30 收到 Alex 訊息要求整理一份跨季數據摘要，並說「明天早會前給我比較保險」。',
          thoughts: '完蛋，如果我說做不完會不會顯得能力差？是不是今晚又要加班到十點了？',
          otherTask: '主管臨時承受上層壓力、沒有提前規劃需求的急迫感，是他的管理課題。',
          myTask: '盤點自己合理工時，冷靜回報現有排程，讓主管做優先級取捨。',
          distortions: ['應該句式（我應該討好/完美）', '災難化'],
          reframe: '主動溝通工時與優先級是專業與負責的表現；無底線透支反而會降低長期品質。',
          goal: '確認優先順序，不無故加班硬吞',
          scripts: {
            gentle: '收到 Alex，這份摘要我可以支援。目前手上還有專案報告在收尾，想確認這兩項哪一個明天早上最優先，我好安排時間？',
            firm: '這份數據摘要大約需要 3 小時整理。如果今晚先處理摘要，原訂的專案進度會順延到明天下午，請確認這樣調整是否可以？',
            decisive: '今天工時已滿，如果要確保摘要數據正確，我明天一早優先處理並在中午 12:00 前交付；若早會一定要用，建議先用上週既有數據簡報。'
          }
        }
      ],
      moods: [
        { id: 'm_1', date: daysAgoISO(6), domain: 'work', score: 6, tag: '緊繃', note: '被同事臨時丟報表，練習守住範圍', source: 'checkin' },
        { id: 'm_2', date: daysAgoISO(5), domain: 'family', score: 8, tag: '內疚焦躁', note: '通話被拿去跟親戚比較（拆解前）', source: 'conflict' },
        { id: 'm_3', date: daysAgoISO(5), domain: 'family', score: 4, tag: '慢慢回穩', note: '完成課題分離後鬆了一口氣', source: 'conflict' },
        { id: 'm_4', date: daysAgoISO(4), domain: 'work', score: 7, tag: '高壓急躁', note: '傍晚被主管臨時插單（拆解前）', source: 'conflict' },
        { id: 'm_5', date: daysAgoISO(4), domain: 'work', score: 3, tag: '冷靜篤定', note: '用排序選擇題回覆後順利協調', source: 'conflict' },
        { id: 'm_6', date: daysAgoISO(2), domain: 'family', score: 4, tag: '平穩', note: '通話 15 分鐘穩住界線和平結束', source: 'checkin' },
        { id: 'm_7', date: daysAgoISO(1), domain: 'work', score: 3, tag: '踏實', note: '下班準時關工作通知，睡得很好', source: 'checkin' }
      ],
      evidence: [
        {
          id: 'ev_1',
          date: daysAgoISO(4),
          domain: 'work',
          title: '第一次沒有焦慮加班，改請主管決定優先順序',
          detail: '面對 5:30 的臨時插單，我先做了 60 秒呼吸，再冷靜發文字請 Alex 確認排序。對方沒有生氣，反而同意順延原本任務。原來守住界線不會天塌下來。',
          pinned: true
        },
        {
          id: 'ev_2',
          date: daysAgoISO(2),
          domain: 'family',
          title: '沒被家人的嘆氣拉進內疚感裡',
          detail: '聽到媽媽又開始擔心未來時，我在心裡默念「這是她的焦慮，不是我的錯」，溫和回完就成功轉移話題，掛電話後完全沒內耗。',
          pinned: false
        },
        {
          id: 'ev_3',
          date: daysAgoISO(6),
          domain: 'self',
          title: '察覺自己在腦補，及時按下暫停鍵',
          detail: '訊息被已讀兩小時差點又要開始自責，後來打開心錨看情緒地雷提醒，提醒自己不替別人寫劇本，後來對方只是在開會。',
          pinned: false
        }
      ],
      scripts: createStarterScripts()
    };
  }

  function createEmptyRealState(keepScripts = true, currentTheme = 'auto') {
    return {
      meta: {
        version: 1,
        isDemoMode: false,
        theme: currentTheme,
        updatedAt: new Date().toISOString()
      },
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
  // State Management
  // --------------------------------------------------------------------------
  let state = loadState();

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDemoState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return createDemoState();
      // Gentle schema guard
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

  // Ephemeral UI State
  const ui = {
    activeTab: 'home',
    homeChartDomain: 'all',
    homeSelectedMoodId: null,
    homeEvidenceIndex: 0,
    labSubTab: 'new', // 'new' | 'history'
    labHistoryFilter: 'all',
    labExpandedId: null,
    labDraft: createBlankLabDraft(),
    peopleFilter: 'all',
    peopleSort: 'drain', // 'drain' | 'recent'
    vaultSubTab: 'scripts', // 'scripts' | 'evidence' | 'breathe'
    scriptFilter: 'all',
    scriptSearch: '',
    scriptActiveTier: {}, // scriptId -> 'gentle' | 'firm' | 'decisive'
    evidenceFilter: 'all',
    noteFilter: 'all',
    noteSearch: '',
    triggerFilter: 'all',
    deferredInstallPrompt: null,
    breatherMode: '4-4-6',
    breatherVibrate: true
  };

  function createBlankLabDraft(domain = 'family', personId = '') {
    return {
      domain,
      personId,
      moodBefore: 7,
      moodAfter: 4,
      fact: '',
      thoughts: '',
      otherTask: '',
      myTask: '',
      distortions: [],
      reframe: '',
      goal: '',
      scripts: { gentle: '', firm: '', decisive: '' }
    };
  }

  // --------------------------------------------------------------------------
  // Theme Engine (Light / Dark / Auto)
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
  // Top Chrome & Navigation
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
    document.querySelectorAll('.view').forEach((v) => {
      v.classList.toggle('active', v.id === `view-${tab}`);
    });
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
    if (ui.activeTab === 'home') renderHome();
    else if (ui.activeTab === 'lab') renderLab();
    else if (ui.activeTab === 'people') renderPeople();
    else if (ui.activeTab === 'vault') renderVault();
    else if (ui.activeTab === 'me') renderMe();
  }

  // --------------------------------------------------------------------------
  // VIEW 1: HOME
  // --------------------------------------------------------------------------
  function renderHome() {
    const root = document.getElementById('home-container');
    const name = state.profile.nickname || '你';
    const motto = state.profile.motto || '先穩住呼吸，再守住界線。';

    // Filter moods for chart
    const filteredMoods = state.moods
      .filter((m) => ui.homeChartDomain === 'all' || m.domain === ui.homeChartDomain)
      .slice(-10);

    const avgMood = filteredMoods.length
      ? (filteredMoods.reduce((s, m) => s + Number(m.score), 0) / filteredMoods.length).toFixed(1)
      : '—';

    const avgDrop = state.conflicts.length
      ? (
          state.conflicts.reduce((s, c) => s + (Number(c.moodBefore) - Number(c.moodAfter)), 0) /
          state.conflicts.length
        ).toFixed(1)
      : '—';

    // Select anchor strength evidence
    let evList = state.evidence;
    let featuredEv = null;
    if (evList.length) {
      const pinned = evList.find((e) => e.pinned);
      if (ui.homeEvidenceIndex === 0 && pinned) featuredEv = pinned;
      else featuredEv = evList[ui.homeEvidenceIndex % evList.length];
    }

    // High drain people quick watch
    const topPeople = [...state.people]
      .sort((a, b) => Number(b.drain) - Number(a.drain))
      .slice(0, 3);

    root.innerHTML = `
      <div class="stack">
        <!-- Anchor Hero -->
        <div class="hero-card">
          <div class="hero-greeting">${esc(name)}，歡迎回到安全區</div>
          <h2 class="hero-motto">${esc(motto)}</h2>
          <p class="hero-sub">情緒上來時不必急著回應，先定錨身體，再決定界線。</p>
          <div class="hero-actions">
            <button type="button" class="btn btn-primary" id="home-btn-breathe">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>
              60 秒穩壓呼吸
            </button>
            <button type="button" class="btn btn-tonal" id="home-btn-lab">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v18M4 9l8-4 8 4M4 15l8 4 8-4"/></svg>
              衝突拆解室
            </button>
          </div>
          <div class="quick-domain-row">
            <button type="button" class="quick-domain-btn" data-quick-lab="family">
              <span class="quick-domain-title"><span class="badge badge-family">家庭</span> 家人情緒／界線</span>
              <span class="quick-domain-desc">拆解內疚感、干涉與情緒勒索</span>
            </button>
            <button type="button" class="quick-domain-btn" data-quick-lab="work">
              <span class="quick-domain-title"><span class="badge badge-work">職場</span> 主管／同事壓力</span>
              <span class="quick-domain-desc">處理甩鍋、插單、否定與下班焦慮</span>
            </button>
          </div>
        </div>

        <!-- Emotion Intensity Trend Chart -->
        <div class="card">
          <div class="section-head">
            <div>
              <h3 class="section-title">情緒強度趨勢</h3>
              <p class="section-subtitle">1 為平穩放鬆・10 為高壓情緒海嘯</p>
            </div>
            <button type="button" class="btn btn-tonal btn-sm" id="home-btn-add-mood">+ 紀錄此刻</button>
          </div>

          <div class="chip-row" style="margin-bottom:8px;">
            ${['all', 'family', 'work', 'self']
              .map(
                (d) => `<button type="button" class="chip ${ui.homeChartDomain === d ? 'active' : ''}" data-chart-domain="${d}">${
                  d === 'all' ? '全部場域' : domainLabel(d)
                }</button>`
              )
              .join('')}
          </div>

          ${renderMoodChartHTML(filteredMoods)}

          <div class="metrics-grid">
            <div class="metric-tile">
              <div class="metric-val tabular">${avgMood}</div>
              <div class="metric-label">平均情緒強度</div>
            </div>
            <div class="metric-tile">
              <div class="metric-val tabular">${avgDrop === '—' ? '—' : (Number(avgDrop) >= 0 ? `-${avgDrop}` : `+${Math.abs(Number(avgDrop))}`)}</div>
              <div class="metric-label">拆解平均降溫</div>
            </div>
            <div class="metric-tile">
              <div class="metric-val tabular">${state.conflicts.length}</div>
              <div class="metric-label">累計拆解次數</div>
            </div>
          </div>
        </div>

        <!-- Daily Strength Evidence Anchor -->
        <div class="card evidence-anchor-card">
          <div class="section-head">
            <div>
              <h3 class="section-title">今日力量證據</h3>
              <p class="section-subtitle">自我懷疑時，回頭看看你真的做到的事</p>
            </div>
            <div class="row">
              ${evList.length > 1 ? `<button type="button" class="btn btn-ghost btn-sm" id="home-btn-next-ev">換一則</button>` : ''}
              <button type="button" class="btn btn-tonal btn-sm" id="home-btn-add-ev">+ 記一筆</button>
            </div>
          </div>
          ${
            featuredEv
              ? `
            <div class="stack-xs">
              <div class="row-between">
                <span class="badge ${domainBadgeClass(featuredEv.domain)}">${domainLabel(featuredEv.domain)}</span>
                <span class="field-hint tabular">${formatDate(featuredEv.date)}</span>
              </div>
              <div class="memory-item-title">${esc(featuredEv.title)}</div>
              <p class="memory-item-body">${esc(featuredEv.detail)}</p>
            </div>
          `
              : `
            <div class="card-subtle">
              <div class="memory-item-body">還沒有力量證據。任何一次你冷靜下來、沒有討好、或穩住界線的小瞬間，都值得記在這裡。</div>
            </div>
          `
          }
        </div>

        <!-- High-Drain People Watch -->
        <div class="card">
          <div class="section-head">
            <div>
              <h3 class="section-title">高消耗人物界線快覽</h3>
              <p class="section-subtitle">見面或回訊前先複習你的底線</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="home-btn-goto-people">全部人物 →</button>
          </div>
          ${
            topPeople.length
              ? `<div class="stack-sm">
                ${topPeople
                  .map((p) => {
                    const dm = drainMeta(p.drain);
                    return `
                      <button type="button" class="card-subtle" style="text-align:left;width:100%;" data-open-person="${p.id}">
                        <div class="row-between" style="margin-bottom:4px;">
                          <div class="row">
                            <strong>${esc(p.name)}</strong>
                            <span class="badge ${domainBadgeClass(p.domain)}">${esc(p.relation || domainLabel(p.domain))}</span>
                          </div>
                          <span class="badge ${dm.cls} tabular">消耗 ${p.drain}/10</span>
                        </div>
                        <div class="field-hint" style="color:var(--text-secondary);">
                          界線：${esc((p.boundaries && p.boundaries[0]) || '尚未設定界線原則，點擊編輯')}
                        </div>
                      </button>
                    `;
                  })
                  .join('')}
              </div>`
              : `<div class="card-subtle"><div class="memory-item-body">尚未建立人物檔案，可在「人物」分頁加入常互動的家人、主管或同事。</div></div>`
          }
        </div>

        <!-- AI Memory Briefing Shortcut Card -->
        <div class="card-tinted">
          <div class="section-head" style="margin-bottom:6px;">
            <div>
              <h3 class="section-title">帶著長期記憶延續 AI 對話</h3>
              <p class="section-subtitle">一鍵打包你的性格、情緒地雷、人物界線與近期衝突</p>
            </div>
          </div>
          <div class="row-wrap" style="margin-top:10px;">
            <button type="button" class="btn btn-primary btn-sm" id="home-btn-copy-brief">一鍵複製完整簡報</button>
            <button type="button" class="btn btn-outline btn-sm" id="home-btn-preview-brief">預覽與自訂欄位</button>
          </div>
        </div>
      </div>
    `;

    // Bind home events
    root.querySelector('#home-btn-breathe').addEventListener('click', () => openBreatherSheet());
    root.querySelector('#home-btn-lab').addEventListener('click', () => {
      ui.labSubTab = 'new';
      switchTab('lab');
    });
    root.querySelectorAll('[data-quick-lab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.labDraft = createBlankLabDraft(btn.dataset.quickLab, '');
        ui.labSubTab = 'new';
        switchTab('lab');
      });
    });
    root.querySelectorAll('[data-chart-domain]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.homeChartDomain = btn.dataset.chartDomain;
        ui.homeSelectedMoodId = null;
        renderHome();
      });
    });
    root.querySelectorAll('[data-mood-point]').forEach((pt) => {
      pt.addEventListener('click', () => {
        ui.homeSelectedMoodId = pt.dataset.moodPoint;
        renderHome();
      });
    });
    root.querySelector('#home-btn-add-mood').addEventListener('click', () => openMoodCheckinSheet());
    root.querySelector('#home-btn-add-ev').addEventListener('click', () => openEvidenceEditor());
    const nextEvBtn = root.querySelector('#home-btn-next-ev');
    if (nextEvBtn) {
      nextEvBtn.addEventListener('click', () => {
        ui.homeEvidenceIndex = (ui.homeEvidenceIndex + 1) % state.evidence.length;
        renderHome();
      });
    }
    root.querySelector('#home-btn-goto-people').addEventListener('click', () => switchTab('people'));
    root.querySelectorAll('[data-open-person]').forEach((btn) => {
      btn.addEventListener('click', () => openPersonDetailSheet(btn.dataset.openPerson));
    });
    root.querySelector('#home-btn-copy-brief').addEventListener('click', () => {
      const md = generateAIBriefing();
      copyText(md, '已複製「個人與人物記憶簡報」，可直接貼給 AI！');
    });
    root.querySelector('#home-btn-preview-brief').addEventListener('click', () => openAIBriefSheet());
  }

  function renderMoodChartHTML(points) {
    if (!points.length) {
      return `
        <div class="card-subtle" style="text-align:center;padding:22px 12px;">
          <div class="memory-item-body">目前尚無此場域的情緒紀錄，點右上角「+ 紀錄此刻」開始追蹤趨勢。</div>
        </div>
      `;
    }

    const W = 340;
    const H = 158;
    const padL = 26;
    const padR = 14;
    const padT = 14;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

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

    const selected = coords.find((c) => c.id === ui.homeSelectedMoodId) || coords[coords.length - 1];
    const tone = moodTone(selected.score);

    const pointColor = (d) =>
      d === 'family' ? 'var(--family)' : d === 'work' ? 'var(--work)' : 'var(--primary)';

    return `
      <div class="chart-box">
        <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="情緒強度趨勢折線圖">
          <defs>
            <linearGradient id="moodAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="var(--primary)" stop-opacity="0.24"/>
              <stop offset="100%" stop-color="var(--primary)" stop-opacity="0.01"/>
            </linearGradient>
          </defs>
          <!-- Reference lines: 10, 7, 4, 1 -->
          ${[10, 7, 4, 1]
            .map((v) => {
              const y = padT + plotH - ((v - 1) / 9) * plotH;
              return `
                <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="${v === 7 ? '3 3' : '0'}" stroke-width="1"/>
                <text x="${padL - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="var(--text-muted)">${v}</text>
              `;
            })
            .join('')}
          ${areaPath ? `<path d="${areaPath}" fill="url(#moodAreaGrad)"/>` : ''}
          ${
            coords.length > 1
              ? `<polyline fill="none" stroke="var(--primary)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="${polyPoints}"/>`
              : ''
          }
          ${coords
            .map((c, idx) => {
              const isSel = c.id === selected.id;
              const showXLabel = coords.length <= 6 || idx === 0 || idx === coords.length - 1 || idx % 2 === 0;
              return `
                <g class="chart-point-btn" data-mood-point="${c.id}">
                  <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="12" fill="transparent"/>
                  ${isSel ? `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="8" fill="${pointColor(c.domain)}" fill-opacity="0.22"/>` : ''}
                  <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${isSel ? 5.2 : 4}" fill="${pointColor(c.domain)}" stroke="var(--surface)" stroke-width="2"/>
                </g>
                ${
                  showXLabel
                    ? `<text x="${c.x.toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="9.5" fill="var(--text-muted)">${esc(formatShortDate(c.date))}</text>`
                    : ''
                }
              `;
            })
            .join('')}
        </svg>

        <div class="chart-tooltip">
          <div style="min-width:0;">
            <div class="row" style="gap:6px;margin-bottom:2px;">
              <span class="badge ${domainBadgeClass(selected.domain)}">${domainLabel(selected.domain)}</span>
              <span class="badge ${tone.cls} tabular">強度 ${selected.score}/10・${tone.label}</span>
              <span class="field-hint tabular">${formatShortDate(selected.date)}</span>
            </div>
            <div style="color:var(--text);font-size:12.5px;">${esc(selected.note || selected.tag || '情緒紀錄點（點擊圖表圓點可切換查看）')}</div>
          </div>
        </div>
      </div>
    `;
  }

  // --------------------------------------------------------------------------
  // VIEW 2: CONFLICT LAB
  // --------------------------------------------------------------------------
  const LAB_TEMPLATES = {
    family: [
      {
        label: '「為你好」式干涉',
        otherTask: '對方對未知的焦慮、想透過控制獲得安全感，以及他是否認同我的決定，是他的課題。',
        myTask: '評估自己真正需要的生活步調，溫和表達界線，不為對方的失望過度內疚。'
      },
      {
        label: '比較與否定感受',
        otherTask: '對方習慣用單一標準評價他人，是他自己的價值觀限制，與我的真實價值無關。',
        myTask: '停止試圖說服對方承認我夠好，當話題進入比較時果斷轉移或結束對話。'
      },
      {
        label: '語氣升溫／情緒勒索',
        otherTask: '對方無法用平靜方式表達需求而情緒爆發，是他需要自己消化負責的狀態。',
        myTask: '保護自己的心理安全，不硬碰硬對罵，先拉開物理或通話距離讓雙方降溫。'
      }
    ],
    work: [
      {
        label: '臨時插單沒調排程',
        otherTask: '主管臨時承受壓力或排程規劃不足，以及如何決定專案取捨，是主管的管理課題。',
        myTask: '清楚盤點工時、書面提出優先級選擇題，不默默硬吞過勞。'
      },
      {
        label: '模糊指責／甩鍋推責',
        otherTask: '對方想找替罪羊或逃避失誤焦慮，是他需要面對的責任，不是我的錯。',
        myTask: '保持冷靜、整理客觀時間軸與書面紀錄，只就事論事釐清下一步權責。'
      },
      {
        label: '越界幫忙／下班轟炸',
        otherTask: '對方是否能準時完成工作、或對我沒有秒回感到焦急，是對方的時間管理課題。',
        myTask: '守住職責邊界與下班休息權，用專業禮貌的方式明確告知回覆時間。'
      }
    ]
  };

  const DISTORTION_OPTIONS = [
    '把對方情緒當成我的責任',
    '讀心術／預設對方討厭我',
    '應該句式（我應該討好/完美）',
    '災難化（覺得事情會失控）',
    '非黑即白（做不好就全盤失敗）',
    '把單一批評等同自我價值'
  ];

  function generateReframeSuggestion(distortions, domain) {
    const snippets = [];
    if (distortions.includes('把對方情緒當成我的責任')) {
      snippets.push('對方的不開心、焦慮或嘆氣是他的情緒狀態，不等於我做錯了什麼，我不需要用退讓來替他止痛。');
    }
    if (distortions.includes('讀心術／預設對方討厭我')) {
      snippets.push('在沒有具體事實前，先不替對方腦補劇本；我只需要根據眼前的客觀訊息做回應。');
    }
    if (distortions.includes('應該句式（我應該討好/完美）')) {
      snippets.push('我是一個有能量上限的普通人，守住自己的步調與休息，本來就是合理且正當的。');
    }
    if (distortions.includes('災難化（覺得事情會失控）')) {
      snippets.push('就算這次溝通有點尷尬或對方不滿，事情仍在可控範圍內，我以前也處理過更難的場面。');
    }
    if (distortions.includes('非黑即白（做不好就全盤失敗）')) {
      snippets.push('這件事並不是「完全配合」或「徹底撕破臉」的二選一，我可以在尊重彼此的前提下保留中間界線。');
    }
    if (distortions.includes('把單一批評等同自我價值')) {
      snippets.push('別人的一句評論或急躁語氣，只代表當下的觀點摩擦，完全不能定義我的專業與自我價值。');
    }
    if (!snippets.length) {
      return domain === 'family'
        ? '我可以同時在意家人的感受，也堅持自己的人生界線；表達不同意見並不是不孝或冷漠。'
        : '職場上的溝通摩擦是針對任務與排程，不是針對我這個人；清楚說明界線反而更專業。';
    }
    return snippets.join('\n');
  }

  function generateThreeTierScripts(draft) {
    const person = state.people.find((p) => p.id === draft.personId);
    const who = person ? person.name : draft.domain === 'family' ? '你' : '這邊';
    const goalText = (draft.goal || '').trim();

    if (draft.domain === 'family') {
      const g = goalText || '照我自己的節奏與規劃來決定';
      return {
        gentle: `我知道你是關心我、希望我好。關於這件事，我心裡有自己的考量，我想先${g}，有需要我再主動跟你討論好嗎？`,
        firm: `謝謝你的提醒，不過這部分影響的是我自己的生活，我希望能夠${g}。我的想法很清楚，請相信我能自己處理。`,
        decisive: `我已經聽到你的意見了，但${g}是我的底線。如果這個話題讓我們越聊越緊繃，今天就先講到這裡，改天冷靜再聊。`
      };
    }

    const g = goalText || '先釐清優先順序與合理交付時間';
    return {
      gentle: `${person ? person.name + '，' : ''}收到這項需求，我也希望能把事情做好。為了確保品質，我想先${g}，方便我們快速對齊一下嗎？`,
      firm: `針對這件事，我盤點了目前的排程與分工，這邊需要${g}。請確認這個調整方向，確認後我就照此推進。`,
      decisive: `我可以配合專業分工，但必須${g}，無法在界線模糊或超載的情況下硬接。建議我們以書面確認權責與時程再執行。`
    };
  }

  function renderLab() {
    const root = document.getElementById('lab-container');
    const draft = ui.labDraft;
    const domainPeople = state.people.filter(
      (p) => p.domain === draft.domain || p.domain === 'other'
    );
    const selectedPerson = state.people.find((p) => p.id === draft.personId);
    const toneBefore = moodTone(draft.moodBefore);
    const toneAfter = moodTone(draft.moodAfter);
    const diff = Number(draft.moodBefore) - Number(draft.moodAfter);
    const domainTriggers = state.triggers.filter(
      (t) => t.domain === draft.domain || t.domain === 'self'
    );

    root.innerHTML = `
      <div class="stack">
        <div class="segmented">
          <button type="button" class="seg-btn ${ui.labSubTab === 'new' ? 'active' : ''}" data-lab-sub="new">開始新拆解</button>
          <button type="button" class="seg-btn ${ui.labSubTab === 'history' ? 'active' : ''}" data-lab-sub="history">歷史紀錄 (${state.conflicts.length})</button>
        </div>

        ${
          ui.labSubTab === 'new'
            ? `
          <!-- Step 1: Fact & Emotion -->
          <div class="step-card stack-sm">
            <div class="step-header">
              <span class="step-num">1</span>
              <div>
                <h2 class="step-title">事件與情緒定錨</h2>
                <p class="section-subtitle">先把「發生的事實」跟「腦中解讀」分開</p>
              </div>
            </div>

            <div class="segmented">
              <button type="button" class="seg-btn ${draft.domain === 'family' ? 'active' : ''}" data-lab-domain="family">家庭心理議題</button>
              <button type="button" class="seg-btn ${draft.domain === 'work' ? 'active' : ''}" data-lab-domain="work">職場心理議題</button>
            </div>

            <div class="field">
              <label class="field-label" for="lab-person">
                <span>關聯人物</span>
                <span class="field-hint">選取後自動顯示此人的界線提醒</span>
              </label>
              <select id="lab-person" class="select">
                <option value="">不指定特定人物（或尚未建檔）</option>
                ${domainPeople
                  .map(
                    (p) =>
                      `<option value="${p.id}" ${draft.personId === p.id ? 'selected' : ''}>${esc(p.name)}（${esc(p.relation || domainLabel(p.domain))}・消耗 ${p.drain}/10）</option>`
                  )
                  .join('')}
              </select>
            </div>

            ${
              selectedPerson
                ? `
              <div class="person-reminder">
                <div class="row-between">
                  <strong>人物界線提醒：${esc(selectedPerson.name)}</strong>
                  <span class="badge ${drainMeta(selectedPerson.drain).cls} tabular">消耗 ${selectedPerson.drain}/10</span>
                </div>
                ${selectedPerson.pattern ? `<div class="field-hint" style="color:var(--text-secondary);">常見模式：${esc(selectedPerson.pattern)}</div>` : ''}
                ${
                  selectedPerson.boundaries && selectedPerson.boundaries.length
                    ? `<div style="font-size:12.5px;color:var(--primary-text);">我的原則：${selectedPerson.boundaries.map((b) => `「${esc(b)}」`).join(' ')}</div>`
                    : ''
                }
              </div>
            `
                : ''
            }

            <div class="field">
              <label class="field-label" for="lab-mood-before">
                <span>此刻（拆解前）情緒強度</span>
                <span class="badge ${toneBefore.cls} tabular" id="lab-mood-before-badge">${draft.moodBefore}/10・${toneBefore.label}</span>
              </label>
              <div class="range-wrap">
                <input type="range" id="lab-mood-before" class="range-input" min="1" max="10" value="${draft.moodBefore}">
                <div class="range-scale"><span>1 平靜</span><span>5 緊繃</span><span>10 情緒海嘯</span></div>
              </div>
            </div>

            <div class="field">
              <label class="field-label" for="lab-fact">
                <span>客觀發生的事實</span>
                <span class="field-hint">像攝影機一樣記錄原話與經過</span>
              </label>
              <textarea id="lab-fact" class="textarea" placeholder="例：剛才電話裡他嘆了一口氣說……／主管下午五點突然丟訊息要……">${esc(draft.fact)}</textarea>
            </div>

            <div class="field">
              <label class="field-label" for="lab-thoughts">
                <span>浮現的念頭／被踩到的情緒地雷</span>
              </label>
              ${
                domainTriggers.length
                  ? `<div class="template-pills" style="margin-bottom:4px;">
                    ${domainTriggers
                      .map(
                        (t) => `<button type="button" class="template-pill" data-pick-trigger="${esc(t.title)}">+ 地雷：${esc(t.title)}</button>`
                      )
                      .join('')}
                  </div>`
                  : ''
              }
              <textarea id="lab-thoughts" class="textarea" style="min-height:68px;" placeholder="例：我瞬間覺得很內疚／害怕拒絕會被貼標籤……">${esc(draft.thoughts)}</textarea>
            </div>
          </div>

          <!-- Step 2: Separation of Tasks -->
          <div class="step-card stack-sm">
            <div class="step-header">
              <span class="step-num">2</span>
              <div>
                <h2 class="step-title">課題分離（阿德勒視角）</h2>
                <p class="section-subtitle">把不屬於你的情緒與責任還給對方</p>
              </div>
            </div>

            <div class="field">
              <span class="field-hint">一鍵套用${domainLabel(draft.domain)}常見情境模板（可再自行微調）：</span>
              <div class="template-pills">
                ${LAB_TEMPLATES[draft.domain]
                  .map(
                    (tpl, i) => `<button type="button" class="template-pill" data-lab-tpl="${i}">${esc(tpl.label)}</button>`
                  )
                  .join('')}
              </div>
            </div>

            <div class="field">
              <label class="field-label" for="lab-other-task">
                <span>對方的課題（我不需要背負的）</span>
              </label>
              <textarea id="lab-other-task" class="textarea" style="min-height:70px;" placeholder="對方的焦慮、控制欲、情緒管理或是否滿意……">${esc(draft.otherTask)}</textarea>
            </div>

            <div class="field">
              <label class="field-label" for="lab-my-task">
                <span>我的課題（我能決定的界線與選擇）</span>
              </label>
              <textarea id="lab-my-task" class="textarea" style="min-height:70px;" placeholder="保護自己的能量、冷靜陳述原則、決定要不要回應……">${esc(draft.myTask)}</textarea>
            </div>
          </div>

          <!-- Step 3: Cognitive Reframing -->
          <div class="step-card stack-sm">
            <div class="step-header">
              <span class="step-num">3</span>
              <div>
                <h2 class="step-title">認知重構</h2>
                <p class="section-subtitle">辨識思維陷阱，換上更客觀保護自己的視角</p>
              </div>
            </div>

            <div class="template-pills">
              ${DISTORTION_OPTIONS.map((d) => {
                const active = draft.distortions.includes(d);
                return `<button type="button" class="template-pill ${active ? 'active' : ''}" data-distortion="${esc(d)}">${active ? '✓ ' : ''}${esc(d)}</button>`;
              }).join('')}
            </div>

            <div class="row-between">
              <label class="field-label" for="lab-reframe">更客觀、對自己友善的替代觀點</label>
              <button type="button" class="btn btn-tonal btn-sm" id="btn-gen-reframe">產生重構參考</button>
            </div>
            <textarea id="lab-reframe" class="textarea" placeholder="例：對方的語氣反映他的焦慮，不代表我不夠好……">${esc(draft.reframe)}</textarea>
          </div>

          <!-- Step 4: 3-Tier Boundary Scripts -->
          <div class="step-card stack-sm">
            <div class="step-header">
              <span class="step-num">4</span>
              <div>
                <h2 class="step-title">3 種力道界線話術</h2>
                <p class="section-subtitle">依當下關係與能量，挑一種最合適的力道回應</p>
              </div>
            </div>

            <div class="field">
              <label class="field-label" for="lab-goal">
                <span>我最想守住的核心底線／訴求</span>
                <span class="field-hint">選填，會自動融進話術草稿</span>
              </label>
              <div class="row">
                <input type="text" id="lab-goal" class="input" value="${esc(draft.goal)}" placeholder="${
                  draft.domain === 'family' ? '例：不討論我的感情與薪水' : '例：確認優先級、今天不加班'
                }">
                <button type="button" class="btn btn-primary btn-sm" id="btn-gen-scripts">產生三版話術</button>
              </div>
            </div>

            ${[
              { key: 'gentle', label: '🌿 溫和緩衝版', desc: '保氣氛・爭取空間' },
              { key: 'firm', label: '⚓ 堅定清晰版', desc: '不過度解釋・守住原則' },
              { key: 'decisive', label: '🛡️ 果斷止損版', desc: '結束內耗循環・設停損' }
            ]
              .map(
                (t) => `
              <div class="script-tier-card">
                <div class="tier-head">
                  <span class="tier-label">${t.label} <span class="field-hint">${t.desc}</span></span>
                  <button type="button" class="btn btn-ghost btn-sm" data-copy-tier="${t.key}">複製</button>
                </div>
                <textarea class="tier-textarea" data-tier-input="${t.key}" placeholder="點擊上方「產生三版話術」或直接輸入你想說的話…">${esc(draft.scripts[t.key])}</textarea>
              </div>
            `
              )
              .join('')}

            <button type="button" class="btn btn-outline btn-sm" id="btn-save-draft-to-scripts">將這三版話術同步收藏到「實戰話術庫」</button>
          </div>

          <!-- Step 5: Cool Down & Save -->
          <div class="step-card stack-sm">
            <div class="step-header">
              <span class="step-num">5</span>
              <div>
                <h2 class="step-title">收斂情緒並存檔</h2>
                <p class="section-subtitle">自動寫入情緒趨勢圖與人物互動歷史</p>
              </div>
            </div>

            <div class="field">
              <label class="field-label" for="lab-mood-after">
                <span>拆解後現在的情緒強度</span>
                <span class="badge ${toneAfter.cls} tabular" id="lab-mood-after-badge">${draft.moodAfter}/10・${
                  diff > 0 ? `降溫 -${diff} 分` : diff === 0 ? '維持不變' : `上升 +${Math.abs(diff)} 分`
                }</span>
              </label>
              <div class="range-wrap">
                <input type="range" id="lab-mood-after" class="range-input" min="1" max="10" value="${draft.moodAfter}">
                <div class="range-scale"><span>1 平靜</span><span>5 緊繃</span><span>10 情緒海嘯</span></div>
              </div>
            </div>

            <div class="row">
              <button type="button" class="btn btn-outline" id="btn-reset-lab">清空重寫</button>
              <button type="button" class="btn btn-primary" style="flex:1;" id="btn-save-lab">儲存這次衝突拆解</button>
            </div>
          </div>
        `
            : renderLabHistoryHTML()
        }
      </div>
    `;

    // Bind Lab Sub-tabs
    root.querySelectorAll('[data-lab-sub]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.labSubTab = b.dataset.labSub;
        renderLab();
      });
    });

    if (ui.labSubTab === 'new') {
      root.querySelectorAll('[data-lab-domain]').forEach((b) => {
        b.addEventListener('click', () => {
          ui.labDraft.domain = b.dataset.labDomain;
          ui.labDraft.personId = '';
          renderLab();
        });
      });

      root.querySelector('#lab-person').addEventListener('change', (e) => {
        ui.labDraft.personId = e.target.value;
        renderLab();
      });

      const beforeInput = root.querySelector('#lab-mood-before');
      const afterInput = root.querySelector('#lab-mood-after');
      const syncMoodBadges = () => {
        const bVal = Number(beforeInput.value);
        const aVal = Number(afterInput.value);
        ui.labDraft.moodBefore = bVal;
        ui.labDraft.moodAfter = aVal;
        const tb = moodTone(bVal);
        const ta = moodTone(aVal);
        const d = bVal - aVal;
        const bEl = root.querySelector('#lab-mood-before-badge');
        const aEl = root.querySelector('#lab-mood-after-badge');
        bEl.className = `badge ${tb.cls} tabular`;
        bEl.textContent = `${bVal}/10・${tb.label}`;
        aEl.className = `badge ${ta.cls} tabular`;
        aEl.textContent = `${aVal}/10・${d > 0 ? `降溫 -${d} 分` : d === 0 ? '維持不變' : `上升 +${Math.abs(d)} 分`}`;
      };
      beforeInput.addEventListener('input', syncMoodBadges);
      afterInput.addEventListener('input', syncMoodBadges);

      root.querySelector('#lab-fact').addEventListener('input', (e) => (ui.labDraft.fact = e.target.value));
      root.querySelector('#lab-thoughts').addEventListener('input', (e) => (ui.labDraft.thoughts = e.target.value));
      root.querySelector('#lab-other-task').addEventListener('input', (e) => (ui.labDraft.otherTask = e.target.value));
      root.querySelector('#lab-my-task').addEventListener('input', (e) => (ui.labDraft.myTask = e.target.value));
      root.querySelector('#lab-reframe').addEventListener('input', (e) => (ui.labDraft.reframe = e.target.value));
      root.querySelector('#lab-goal').addEventListener('input', (e) => (ui.labDraft.goal = e.target.value));

      root.querySelectorAll('[data-pick-trigger]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const t = btn.dataset.pickTrigger;
          ui.labDraft.thoughts = ui.labDraft.thoughts ? `${ui.labDraft.thoughts}\n[觸發地雷] ${t}` : `[觸發地雷] ${t}`;
          root.querySelector('#lab-thoughts').value = ui.labDraft.thoughts;
        });
      });

      root.querySelectorAll('[data-lab-tpl]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tpl = LAB_TEMPLATES[ui.labDraft.domain][Number(btn.dataset.labTpl)];
          if (!tpl) return;
          ui.labDraft.otherTask = tpl.otherTask;
          ui.labDraft.myTask = tpl.myTask;
          root.querySelector('#lab-other-task').value = tpl.otherTask;
          root.querySelector('#lab-my-task').value = tpl.myTask;
          showToast(`已帶入「${tpl.label}」課題分離模板`);
        });
      });

      root.querySelectorAll('[data-distortion]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.distortion;
          const idx = ui.labDraft.distortions.indexOf(val);
          if (idx >= 0) ui.labDraft.distortions.splice(idx, 1);
          else ui.labDraft.distortions.push(val);
          renderLab();
        });
      });

      root.querySelector('#btn-gen-reframe').addEventListener('click', () => {
        const text = generateReframeSuggestion(ui.labDraft.distortions, ui.labDraft.domain);
        ui.labDraft.reframe = text;
        root.querySelector('#lab-reframe').value = text;
        showToast('已產生認知重構參考，歡迎改成自己的語氣');
      });

      root.querySelector('#btn-gen-scripts').addEventListener('click', () => {
        const generated = generateThreeTierScripts(ui.labDraft);
        ui.labDraft.scripts = generated;
        root.querySelectorAll('[data-tier-input]').forEach((ta) => {
          ta.value = generated[ta.dataset.tierInput] || '';
        });
        showToast('已產生溫和／堅定／果斷三種力道話術');
      });

      root.querySelectorAll('[data-tier-input]').forEach((ta) => {
        ta.addEventListener('input', () => {
          ui.labDraft.scripts[ta.dataset.tierInput] = ta.value;
        });
      });

      root.querySelectorAll('[data-copy-tier]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const text = (ui.labDraft.scripts[btn.dataset.copyTier] || '').trim();
          if (!text) return showToast('請先產生或輸入話術內容');
          copyText(text, '已複製界線話術！');
        });
      });

      root.querySelector('#btn-save-draft-to-scripts').addEventListener('click', () => {
        const s = ui.labDraft.scripts;
        if (!s.gentle && !s.firm && !s.decisive) {
          return showToast('請先產生或填寫至少一版話術');
        }
        const scenario =
          (ui.labDraft.goal || '').trim() ||
          (ui.labDraft.fact || '').trim().slice(0, 26) ||
          `${domainLabel(ui.labDraft.domain)}界線回應`;
        state.scripts.unshift({
          id: uid(),
          domain: ui.labDraft.domain,
          scenario,
          gentle: s.gentle || '',
          firm: s.firm || '',
          decisive: s.decisive || '',
          favorite: true,
          custom: true
        });
        saveState();
        showToast('已收藏到「工具庫 → 實戰話術庫」！');
      });

      root.querySelector('#btn-reset-lab').addEventListener('click', () => {
        ui.labDraft = createBlankLabDraft(ui.labDraft.domain, '');
        renderLab();
        showToast('已清空目前拆解草稿');
      });

      root.querySelector('#btn-save-lab').addEventListener('click', () => {
        if (!ui.labDraft.fact.trim() && !ui.labDraft.myTask.trim()) {
          return showToast('請至少填寫「發生的事實」或「我的課題」再儲存');
        }
        const nowISO = new Date().toISOString();
        const p = state.people.find((x) => x.id === ui.labDraft.personId);
        const record = {
          id: uid(),
          date: nowISO,
          domain: ui.labDraft.domain,
          personId: p ? p.id : '',
          personName: p ? p.name : '',
          moodBefore: Number(ui.labDraft.moodBefore),
          moodAfter: Number(ui.labDraft.moodAfter),
          fact: ui.labDraft.fact.trim(),
          thoughts: ui.labDraft.thoughts.trim(),
          otherTask: ui.labDraft.otherTask.trim(),
          myTask: ui.labDraft.myTask.trim(),
          distortions: [...ui.labDraft.distortions],
          reframe: ui.labDraft.reframe.trim(),
          goal: ui.labDraft.goal.trim(),
          scripts: { ...ui.labDraft.scripts }
        };

        state.conflicts.unshift(record);

        // Sync before/after moods into Emotion Trend Chart
        const shortDesc = record.fact ? record.fact.slice(0, 22) : `${domainLabel(record.domain)}衝突拆解`;
        state.moods.push({
          id: uid(),
          date: nowISO,
          domain: record.domain,
          score: record.moodBefore,
          tag: '拆解前',
          note: `${record.personName ? record.personName + '：' : ''}${shortDesc}（拆解前）`,
          source: 'conflict'
        });
        state.moods.push({
          id: uid(),
          date: new Date(Date.now() + 1000).toISOString(),
          domain: record.domain,
          score: record.moodAfter,
          tag: '拆解後',
          note: `完成課題分離（${record.moodBefore}→${record.moodAfter}）`,
          source: 'conflict'
        });

        saveState();
        ui.labDraft = createBlankLabDraft(record.domain, '');
        ui.labSubTab = 'history';
        ui.labExpandedId = record.id;
        renderLab();
        showToast('已儲存衝突拆解並同步至趨勢圖！');
      });
    } else {
      // History interactions
      root.querySelectorAll('[data-hist-filter]').forEach((b) => {
        b.addEventListener('click', () => {
          ui.labHistoryFilter = b.dataset.histFilter;
          renderLab();
        });
      });
      root.querySelectorAll('[data-toggle-conflict]').forEach((b) => {
        b.addEventListener('click', () => {
          const id = b.dataset.toggleConflict;
          ui.labExpandedId = ui.labExpandedId === id ? null : id;
          renderLab();
        });
      });
      root.querySelectorAll('[data-del-conflict]').forEach((b) => {
        b.addEventListener('click', () => {
          if (!confirm('確定要刪除這筆衝突拆解紀錄嗎？')) return;
          state.conflicts = state.conflicts.filter((c) => c.id !== b.dataset.delConflict);
          saveState();
          renderLab();
          showToast('已刪除衝突紀錄');
        });
      });
      root.querySelectorAll('[data-copy-text]').forEach((b) => {
        b.addEventListener('click', () => copyText(b.dataset.copyText, '已複製話術'));
      });
    }
  }

  function renderLabHistoryHTML() {
    const items = state.conflicts.filter(
      (c) => ui.labHistoryFilter === 'all' || c.domain === ui.labHistoryFilter
    );

    return `
      <div class="stack-sm">
        <div class="chip-row">
          ${['all', 'family', 'work']
            .map(
              (d) => `<button type="button" class="chip ${ui.labHistoryFilter === d ? 'active' : ''}" data-hist-filter="${d}">${
                d === 'all' ? '全部' : domainLabel(d)
              }</button>`
            )
            .join('')}
        </div>

        ${
          items.length
            ? items
                .map((c) => {
                  const isExp = ui.labExpandedId === c.id;
                  const drop = Number(c.moodBefore) - Number(c.moodAfter);
                  return `
                <article class="history-card">
                  <div class="row-between" style="cursor:pointer;" data-toggle-conflict="${c.id}">
                    <div class="stack-xs" style="min-width:0;flex:1;">
                      <div class="row-wrap">
                        <span class="badge ${domainBadgeClass(c.domain)}">${domainLabel(c.domain)}</span>
                        ${c.personName ? `<span class="badge badge-neutral">${esc(c.personName)}</span>` : ''}
                        <span class="badge ${drop >= 0 ? 'badge-calm' : 'badge-warn'} tabular">情緒 ${c.moodBefore} → ${c.moodAfter}</span>
                      </div>
                      <div class="memory-item-title">${esc(c.fact || '未填寫事實摘要')}</div>
                      <span class="field-hint tabular">${formatDate(c.date)}・${isExp ? '點擊收合' : '點擊展開完整拆解'}</span>
                    </div>
                  </div>
                  ${
                    isExp
                      ? `
                    <div class="history-detail">
                      ${c.thoughts ? `<div class="kv-block"><div class="kv-label">當時念頭／地雷</div><div>${esc(c.thoughts)}</div></div>` : ''}
                      ${c.otherTask ? `<div class="kv-block"><div class="kv-label">對方的課題</div><div>${esc(c.otherTask)}</div></div>` : ''}
                      ${c.myTask ? `<div class="kv-block"><div class="kv-label">我的課題</div><div>${esc(c.myTask)}</div></div>` : ''}
                      ${c.reframe ? `<div class="kv-block"><div class="kv-label">認知重構</div><div>${esc(c.reframe)}</div></div>` : ''}
                      ${
                        c.scripts && (c.scripts.gentle || c.scripts.firm || c.scripts.decisive)
                          ? `
                        <div class="stack-xs">
                          <div class="kv-label">3 種力道界線話術</div>
                          ${[
                            ['gentle', '🌿 溫和'],
                            ['firm', '⚓ 堅定'],
                            ['decisive', '🛡️ 果斷']
                          ]
                            .filter(([k]) => c.scripts[k])
                            .map(
                              ([k, lbl]) => `
                            <div class="kv-block">
                              <div class="row-between" style="margin-bottom:4px;">
                                <strong>${lbl}</strong>
                                <button type="button" class="btn btn-ghost btn-sm" data-copy-text="${esc(c.scripts[k])}">複製</button>
                              </div>
                              <div>${esc(c.scripts[k])}</div>
                            </div>
                          `
                            )
                            .join('')}
                        </div>
                      `
                          : ''
                      }
                      <div class="row-between">
                        <span class="field-hint">${c.distortions && c.distortions.length ? '辨識陷阱：' + esc(c.distortions.join('、')) : ''}</span>
                        <button type="button" class="btn btn-danger-tonal btn-sm" data-del-conflict="${c.id}">刪除此筆</button>
                      </div>
                    </div>
                  `
                      : ''
                  }
                </article>
              `;
                })
                .join('')
            : `
          <div class="empty-state">
            <div class="empty-title">還沒有衝突拆解紀錄</div>
            <div class="empty-desc">下次跟家人或職場起衝突時，先來這裡把情緒與責任分開。</div>
          </div>
        `
        }
      </div>
    `;
  }

  // --------------------------------------------------------------------------
  // VIEW 3: PEOPLE MAP
  // --------------------------------------------------------------------------
  function getPersonCombinedHistory(person) {
    const manual = (person.interactions || []).map((x) => ({
      ...x,
      fromLab: false
    }));
    const fromConflicts = state.conflicts
      .filter((c) => c.personId === person.id)
      .map((c) => ({
        id: c.id,
        date: c.date,
        type: '衝突拆解',
        drain: c.moodBefore,
        summary: c.fact,
        reflection: `情緒 ${c.moodBefore}→${c.moodAfter}｜${c.reframe || c.myTask || ''}`,
        fromLab: true
      }));
    return [...manual, ...fromConflicts].sort((a, b) => new Date(b.date) - new Date(a.date));
  }

  function renderPeople() {
    const root = document.getElementById('people-container');
    let list = state.people.filter(
      (p) => ui.peopleFilter === 'all' || p.domain === ui.peopleFilter
    );

    if (ui.peopleSort === 'drain') {
      list = [...list].sort((a, b) => Number(b.drain) - Number(a.drain));
    } else {
      list = [...list].sort((a, b) => {
        const ha = getPersonCombinedHistory(a)[0]?.date || '1970-01-01';
        const hb = getPersonCombinedHistory(b)[0]?.date || '1970-01-01';
        return new Date(hb) - new Date(ha);
      });
    }

    root.innerHTML = `
      <div class="stack">
        <div class="row-between">
          <div>
            <h2 class="section-title">重要人物圖譜</h2>
            <p class="section-subtitle">記住消耗度、互動模式、過往衝突與界線原則</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-add-person">+ 新增人物</button>
        </div>

        <div class="row-between" style="gap:8px;flex-wrap:wrap;">
          <div class="chip-row">
            ${['all', 'family', 'work', 'other']
              .map(
                (d) => `<button type="button" class="chip ${ui.peopleFilter === d ? 'active' : ''}" data-p-filter="${d}">${
                  d === 'all' ? '全部' : domainLabel(d)
                }</button>`
              )
              .join('')}
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="btn-toggle-psort">
            排序：${ui.peopleSort === 'drain' ? '消耗度高→低' : '最近互動'}
          </button>
        </div>

        ${
          list.length
            ? `<div class="stack-sm">
              ${list
                .map((p) => {
                  const dm = drainMeta(p.drain);
                  const history = getPersonCombinedHistory(p);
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
                            <div class="field-hint">已記錄 ${history.length} 筆互動／衝突・${(p.boundaries || []).length} 條界線</div>
                          </div>
                        </div>
                        <span class="badge ${dm.cls} tabular">消耗 ${p.drain}/10</span>
                      </div>

                      <div class="drain-bar-track">
                        <div class="drain-bar-fill" style="width:${Number(p.drain) * 10}%;background:${dm.color};"></div>
                      </div>

                      ${
                        p.boundaries && p.boundaries.length
                          ? `<div class="boundary-preview"><strong>界線原則：</strong>${esc(p.boundaries[0])}${
                              p.boundaries.length > 1 ? `（共 ${p.boundaries.length} 條）` : ''
                            }</div>`
                          : ''
                      }
                    </button>
                  `;
                })
                .join('')}
            </div>`
            : `
          <div class="empty-state">
            <div class="empty-title">還沒有建立人物檔案</div>
            <div class="empty-desc">把常帶來壓力或需要守住界線的家人、主管、同事記下來，就不用每次重新踩坑。</div>
            <button type="button" class="btn btn-primary btn-sm" id="btn-empty-add-person">建立第一位人物</button>
          </div>
        `
        }
      </div>
    `;

    root.querySelector('#btn-add-person').addEventListener('click', () => openPersonEditorSheet(null));
    const emptyBtn = root.querySelector('#btn-empty-add-person');
    if (emptyBtn) emptyBtn.addEventListener('click', () => openPersonEditorSheet(null));

    root.querySelectorAll('[data-p-filter]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.peopleFilter = b.dataset.pFilter;
        renderPeople();
      });
    });

    root.querySelector('#btn-toggle-psort').addEventListener('click', () => {
      ui.peopleSort = ui.peopleSort === 'drain' ? 'recent' : 'drain';
      renderPeople();
    });

    root.querySelectorAll('[data-person-id]').forEach((card) => {
      card.addEventListener('click', () => openPersonDetailSheet(card.dataset.personId));
    });
  }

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
            <span class="badge ${dm.cls} tabular">消耗度 ${person.drain}/10・${dm.label}</span>
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="pd-btn-edit">編輯檔案</button>
        </div>

        <div class="drain-bar-track">
          <div class="drain-bar-fill" style="width:${Number(person.drain) * 10}%;background:${dm.color};"></div>
        </div>

        ${
          person.pattern
            ? `<div class="kv-block"><div class="kv-label">常見互動模式／情緒地雷</div><div>${esc(person.pattern)}</div></div>`
            : ''
        }

        <div class="kv-block">
          <div class="kv-label">我的界線原則</div>
          ${
            person.boundaries && person.boundaries.length
              ? `<ul style="margin:4px 0 0 18px;padding:0;display:flex;flex-direction:column;gap:4px;">
                  ${person.boundaries.map((b) => `<li>${esc(b)}</li>`).join('')}
                </ul>`
              : `<div class="field-hint">尚未設定界線原則</div>`
          }
        </div>

        ${
          person.notes
            ? `<div class="kv-block"><div class="kv-label">心理備忘</div><div>${esc(person.notes)}</div></div>`
            : ''
        }

        <div class="row">
          <button type="button" class="btn btn-primary btn-sm" style="flex:1;" id="pd-btn-lab">為此人開啟衝突拆解</button>
          <button type="button" class="btn btn-tonal btn-sm" style="flex:1;" id="pd-btn-add-int">+ 新增互動紀錄</button>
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
                      <div class="row" style="gap:6px;">
                        <span class="badge ${h.fromLab ? 'badge-work' : h.type === '界線守住' ? 'badge-calm' : 'badge-warn'}">${esc(h.type)}</span>
                        <span class="field-hint tabular">${formatDate(h.date)}</span>
                      </div>
                      <span class="field-hint tabular">強度 ${h.drain}/10</span>
                    </div>
                    <div style="color:var(--text);">${esc(h.summary)}</div>
                    ${h.reflection ? `<div class="field-hint" style="color:var(--primary-text);">覺察／下次策略：${esc(h.reflection)}</div>` : ''}
                    ${
                      !h.fromLab
                        ? `<div style="text-align:right;"><button type="button" class="btn btn-ghost btn-sm" data-del-int="${h.id}">刪除</button></div>`
                        : ''
                    }
                  </div>
                `
                  )
                  .join('')}
              </div>`
              : `<div class="card-subtle"><div class="memory-item-body">尚無互動歷史。發生衝突或成功守住界線時記下來，會自動形成你的應對資料庫。</div></div>`
          }
        </div>

        <div style="padding-top:6px;">
          <button type="button" class="btn btn-danger-tonal btn-sm btn-block" id="pd-btn-delete">刪除此人物檔案</button>
        </div>
      </div>
    `
    );

    const body = document.getElementById('sheet-body');
    body.querySelector('#pd-btn-edit').addEventListener('click', () => openPersonEditorSheet(person));
    body.querySelector('#pd-btn-lab').addEventListener('click', () => {
      closeSheet();
      const targetDomain = person.domain === 'work' ? 'work' : 'family';
      ui.labDraft = createBlankLabDraft(targetDomain, person.id);
      ui.labSubTab = 'new';
      switchTab('lab');
    });
    body.querySelector('#pd-btn-add-int').addEventListener('click', () => openInteractionEditorSheet(person));
    body.querySelectorAll('[data-del-int]').forEach((btn) => {
      btn.addEventListener('click', () => {
        person.interactions = (person.interactions || []).filter((x) => x.id !== btn.dataset.delInt);
        saveState();
        openPersonDetailSheet(person.id);
        renderActiveTab();
        showToast('已刪除互動紀錄');
      });
    });
    body.querySelector('#pd-btn-delete').addEventListener('click', () => {
      if (!confirm(`確定刪除「${person.name}」的人物檔案與手動互動紀錄嗎？`)) return;
      state.people = state.people.filter((p) => p.id !== person.id);
      saveState();
      closeSheet();
      renderActiveTab();
      showToast('已刪除人物檔案');
    });
  }

  function openPersonEditorSheet(existing) {
    const isEdit = Boolean(existing);
    const p = existing || {
      name: '',
      domain: 'family',
      relation: '',
      drain: 6,
      pattern: '',
      boundaries: [],
      notes: ''
    };

    openSheet(
      isEdit ? `編輯人物：${p.name}` : '新增重要人物',
      `
      <form id="person-form" class="stack-sm">
        <div class="field">
          <label class="field-label" for="pf-name">稱呼／姓名 *</label>
          <input id="pf-name" class="input" required value="${esc(p.name)}" placeholder="例：媽媽、主管 Alex、同事小陳">
        </div>
        <div class="row" style="align-items:flex-start;">
          <div class="field" style="flex:1;">
            <label class="field-label" for="pf-domain">場域</label>
            <select id="pf-domain" class="select">
              <option value="family" ${p.domain === 'family' ? 'selected' : ''}>家庭</option>
              <option value="work" ${p.domain === 'work' ? 'selected' : ''}>職場</option>
              <option value="other" ${p.domain === 'other' ? 'selected' : ''}>其他</option>
            </select>
          </div>
          <div class="field" style="flex:1;">
            <label class="field-label" for="pf-relation">關係角色</label>
            <input id="pf-relation" class="input" value="${esc(p.relation)}" placeholder="例：母親、直屬主管">
          </div>
        </div>
        <div class="field">
          <label class="field-label" for="pf-drain">
            <span>心理消耗度</span>
            <span class="badge badge-warn tabular" id="pf-drain-val">${p.drain}/10</span>
          </label>
          <input type="range" id="pf-drain" class="range-input" min="1" max="10" value="${p.drain}">
          <div class="range-scale"><span>1 滋養放鬆</span><span>5 中度留意</span><span>10 極度消耗</span></div>
        </div>
        <div class="field">
          <label class="field-label" for="pf-pattern">對方常見互動模式／觸發點</label>
          <textarea id="pf-pattern" class="textarea" placeholder="例：急躁時會口氣差、常以擔心之名干涉決定…">${esc(p.pattern)}</textarea>
        </div>
        <div class="field">
          <label class="field-label" for="pf-boundaries">
            <span>我的界線原則</span>
            <span class="field-hint">一行一條</span>
          </label>
          <textarea id="pf-boundaries" class="textarea" placeholder="例：&#10;不當場爭辯是非&#10;口頭需求一律補文字確認">${esc((p.boundaries || []).join('\n'))}</textarea>
        </div>
        <div class="field">
          <label class="field-label" for="pf-notes">補充備忘</label>
          <textarea id="pf-notes" class="textarea" style="min-height:66px;" placeholder="相處節奏、有效溝通方式等…">${esc(p.notes)}</textarea>
        </div>
        <button type="submit" class="btn btn-primary btn-block">${isEdit ? '儲存修改' : '建立人物檔案'}</button>
      </form>
    `
    );

    const form = document.getElementById('person-form');
    const drainInput = form.querySelector('#pf-drain');
    const drainBadge = form.querySelector('#pf-drain-val');
    drainInput.addEventListener('input', () => {
      const dm = drainMeta(drainInput.value);
      drainBadge.className = `badge ${dm.cls} tabular`;
      drainBadge.textContent = `${drainInput.value}/10・${dm.label}`;
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = form.querySelector('#pf-name').value.trim();
      if (!name) return;
      const boundaries = form
        .querySelector('#pf-boundaries')
        .value.split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      if (isEdit) {
        existing.name = name;
        existing.domain = form.querySelector('#pf-domain').value;
        existing.relation = form.querySelector('#pf-relation').value.trim();
        existing.drain = Number(drainInput.value);
        existing.pattern = form.querySelector('#pf-pattern').value.trim();
        existing.boundaries = boundaries;
        existing.notes = form.querySelector('#pf-notes').value.trim();
        saveState();
        openPersonDetailSheet(existing.id);
      } else {
        const newPerson = {
          id: uid(),
          name,
          domain: form.querySelector('#pf-domain').value,
          relation: form.querySelector('#pf-relation').value.trim(),
          drain: Number(drainInput.value),
          pattern: form.querySelector('#pf-pattern').value.trim(),
          boundaries,
          notes: form.querySelector('#pf-notes').value.trim(),
          interactions: []
        };
        state.people.unshift(newPerson);
        saveState();
        closeSheet();
      }
      renderActiveTab();
      showToast(isEdit ? '已更新人物檔案' : `已加入「${name}」`);
    });
  }

  function openInteractionEditorSheet(person) {
    openSheet(
      `新增與「${person.name}」的互動紀錄`,
      `
      <form id="int-form" class="stack-sm">
        <div class="row">
          <div class="field" style="flex:1;">
            <label class="field-label" for="if-date">日期</label>
            <input type="date" id="if-date" class="input" value="${todayInputValue()}">
          </div>
          <div class="field" style="flex:1;">
            <label class="field-label" for="if-type">事件性質</label>
            <select id="if-type" class="select">
              <option value="衝突">衝突</option>
              <option value="消耗事件">消耗事件</option>
              <option value="界線守住">界線守住</option>
              <option value="日常互動">日常互動</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label class="field-label" for="if-drain">
            <span>當次情緒／消耗強度</span>
            <span class="badge badge-warn tabular" id="if-drain-val">6/10</span>
          </label>
          <input type="range" id="if-drain" class="range-input" min="1" max="10" value="6">
        </div>
        <div class="field">
          <label class="field-label" for="if-summary">發生了什麼事？ *</label>
          <textarea id="if-summary" class="textarea" required placeholder="簡要記錄事件與對方反應…"></textarea>
        </div>
        <div class="field">
          <label class="field-label" for="if-reflection">什麼有效？下次可以怎麼調整？</label>
          <textarea id="if-reflection" class="textarea" style="min-height:68px;" placeholder="例：直接不接情緒球、改傳文字確認…"></textarea>
        </div>
        <button type="submit" class="btn btn-primary btn-block">儲存互動紀錄</button>
      </form>
    `
    );

    const form = document.getElementById('int-form');
    const dIn = form.querySelector('#if-drain');
    const dBadge = form.querySelector('#if-drain-val');
    dIn.addEventListener('input', () => {
      dBadge.textContent = `${dIn.value}/10`;
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const summary = form.querySelector('#if-summary').value.trim();
      if (!summary) return;
      person.interactions = person.interactions || [];
      person.interactions.unshift({
        id: uid(),
        date: new Date(form.querySelector('#if-date').value + 'T12:00:00').toISOString(),
        type: form.querySelector('#if-type').value,
        drain: Number(dIn.value),
        summary,
        reflection: form.querySelector('#if-reflection').value.trim()
      });
      saveState();
      openPersonDetailSheet(person.id);
      renderActiveTab();
      showToast('已新增互動歷史');
    });
  }

  // --------------------------------------------------------------------------
  // VIEW 4: VAULT & TOOLS (Scripts / Strength Evidence / 60s Breather)
  // --------------------------------------------------------------------------
  function renderVault() {
    const root = document.getElementById('vault-container');
    root.innerHTML = `
      <div class="stack">
        <div class="segmented">
          <button type="button" class="seg-btn ${ui.vaultSubTab === 'scripts' ? 'active' : ''}" data-v-sub="scripts">實戰話術庫</button>
          <button type="button" class="seg-btn ${ui.vaultSubTab === 'evidence' ? 'active' : ''}" data-v-sub="evidence">力量證據庫</button>
          <button type="button" class="seg-btn ${ui.vaultSubTab === 'breathe' ? 'active' : ''}" data-v-sub="breathe">60秒呼吸</button>
        </div>
        <div id="vault-sub-content"></div>
      </div>
    `;

    root.querySelectorAll('[data-v-sub]').forEach((b) => {
      b.addEventListener('click', () => {
        stopBreather();
        ui.vaultSubTab = b.dataset.vSub;
        renderVault();
      });
    });

    const sub = root.querySelector('#vault-sub-content');
    if (ui.vaultSubTab === 'scripts') renderScriptsVault(sub);
    else if (ui.vaultSubTab === 'evidence') renderEvidenceVault(sub);
    else renderBreatherUI(sub);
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
            <p class="section-subtitle">每則皆含溫和／堅定／果斷 3 種力道，一鍵複製</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-add-script">+ 新增話術</button>
        </div>

        <input type="search" id="script-search" class="input" value="${esc(ui.scriptSearch)}" placeholder="搜尋情境，如：插單、比較、下班、為你好…">

        <div class="chip-row">
          ${[
            ['all', '全部'],
            ['family', '家庭'],
            ['work', '職場'],
            ['fav', '★ 已收藏']
          ]
            .map(
              ([k, lbl]) =>
                `<button type="button" class="chip ${ui.scriptFilter === k ? 'active' : ''}" data-s-filter="${k}">${lbl}</button>`
            )
            .join('')}
        </div>

        ${
          list.length
            ? list
                .map((s) => {
                  const tier = ui.scriptActiveTier[s.id] || 'firm';
                  const activeText = s[tier] || s.firm || s.gentle || s.decisive || '（此力道尚未填寫）';
                  return `
                <article class="script-card">
                  <div class="row-between">
                    <div class="row" style="min-width:0;">
                      <span class="badge ${domainBadgeClass(s.domain)}">${domainLabel(s.domain)}</span>
                      <strong style="font-size:14.5px;">${esc(s.scenario)}</strong>
                    </div>
                    <button type="button" class="icon-btn icon-btn-sm" data-fav-script="${s.id}" aria-label="收藏話術" title="收藏">
                      <span style="font-size:17px;color:${s.favorite ? 'var(--warn)' : 'var(--text-muted)'};">${s.favorite ? '★' : '☆'}</span>
                    </button>
                  </div>

                  <div class="segmented">
                    ${[
                      ['gentle', '🌿 溫和'],
                      ['firm', '⚓ 堅定'],
                      ['decisive', '🛡️ 果斷']
                    ]
                      .map(
                        ([k, lbl]) =>
                          `<button type="button" class="seg-btn ${tier === k ? 'active' : ''}" data-script-tier="${s.id}:${k}">${lbl}</button>`
                      )
                      .join('')}
                  </div>

                  <div class="script-quote">${esc(activeText)}</div>

                  <div class="row-between">
                    <div class="row">
                      <button type="button" class="btn btn-ghost btn-sm" data-edit-script="${s.id}">編輯</button>
                      <button type="button" class="btn btn-ghost btn-sm" data-del-script="${s.id}">刪除</button>
                    </div>
                    <button type="button" class="btn btn-tonal btn-sm" data-copy-script="${s.id}">一鍵複製</button>
                  </div>
                </article>
              `;
                })
                .join('')
            : `<div class="empty-state"><div class="empty-title">找不到符合的話術</div><div class="empty-desc">試試其他關鍵字，或點右上角新增專屬你的界線話術。</div></div>`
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
    container.querySelectorAll('[data-s-filter]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.scriptFilter = b.dataset.sFilter;
        renderScriptsVault(container);
      });
    });
    container.querySelectorAll('[data-script-tier]').forEach((b) => {
      b.addEventListener('click', () => {
        const [sid, t] = b.dataset.scriptTier.split(':');
        ui.scriptActiveTier[sid] = t;
        renderScriptsVault(container);
      });
    });
    container.querySelectorAll('[data-fav-script]').forEach((b) => {
      b.addEventListener('click', () => {
        const sc = state.scripts.find((x) => x.id === b.dataset.favScript);
        if (!sc) return;
        sc.favorite = !sc.favorite;
        saveState();
        renderScriptsVault(container);
      });
    });
    container.querySelectorAll('[data-copy-script]').forEach((b) => {
      b.addEventListener('click', () => {
        const sc = state.scripts.find((x) => x.id === b.dataset.copyScript);
        if (!sc) return;
        const tier = ui.scriptActiveTier[sc.id] || 'firm';
        copyText(sc[tier] || sc.firm || sc.gentle || sc.decisive, '已複製實戰話術！');
      });
    });
    container.querySelectorAll('[data-edit-script]').forEach((b) => {
      b.addEventListener('click', () => {
        const sc = state.scripts.find((x) => x.id === b.dataset.editScript);
        if (sc) openScriptEditor(sc);
      });
    });
    container.querySelectorAll('[data-del-script]').forEach((b) => {
      b.addEventListener('click', () => {
        if (!confirm('確定要刪除這則話術嗎？')) return;
        state.scripts = state.scripts.filter((x) => x.id !== b.dataset.delScript);
        saveState();
        renderScriptsVault(container);
        showToast('已刪除話術');
      });
    });
  }

  function openScriptEditor(existing) {
    const isEdit = Boolean(existing);
    const s = existing || { domain: 'family', scenario: '', gentle: '', firm: '', decisive: '' };

    openSheet(
      isEdit ? '編輯實戰話術' : '新增實戰話術',
      `
      <form id="script-form" class="stack-sm">
        <div class="field">
          <label class="field-label" for="sf-domain">場域</label>
          <select id="sf-domain" class="select">
            <option value="family" ${s.domain === 'family' ? 'selected' : ''}>家庭</option>
            <option value="work" ${s.domain === 'work' ? 'selected' : ''}>職場</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="sf-scenario">適用情境標題 *</label>
          <input id="sf-scenario" class="input" required value="${esc(s.scenario)}" placeholder="例：家人催婚、主管週末傳訊">
        </div>
        <div class="field">
          <label class="field-label" for="sf-gentle">🌿 溫和緩衝版</label>
          <textarea id="sf-gentle" class="textarea" style="min-height:66px;">${esc(s.gentle)}</textarea>
        </div>
        <div class="field">
          <label class="field-label" for="sf-firm">⚓ 堅定清晰版</label>
          <textarea id="sf-firm" class="textarea" style="min-height:66px;">${esc(s.firm)}</textarea>
        </div>
        <div class="field">
          <label class="field-label" for="sf-decisive">🛡️ 果斷止損版</label>
          <textarea id="sf-decisive" class="textarea" style="min-height:66px;">${esc(s.decisive)}</textarea>
        </div>
        <button type="submit" class="btn btn-primary btn-block">儲存話術</button>
      </form>
    `
    );

    document.getElementById('script-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      const scenario = f.querySelector('#sf-scenario').value.trim();
      if (!scenario) return;
      if (isEdit) {
        existing.domain = f.querySelector('#sf-domain').value;
        existing.scenario = scenario;
        existing.gentle = f.querySelector('#sf-gentle').value.trim();
        existing.firm = f.querySelector('#sf-firm').value.trim();
        existing.decisive = f.querySelector('#sf-decisive').value.trim();
      } else {
        state.scripts.unshift({
          id: uid(),
          domain: f.querySelector('#sf-domain').value,
          scenario,
          gentle: f.querySelector('#sf-gentle').value.trim(),
          firm: f.querySelector('#sf-firm').value.trim(),
          decisive: f.querySelector('#sf-decisive').value.trim(),
          favorite: true,
          custom: true
        });
      }
      saveState();
      closeSheet();
      renderActiveTab();
      showToast('已儲存界線話術');
    });
  }

  function renderEvidenceVault(container) {
    const list = state.evidence.filter(
      (e) => ui.evidenceFilter === 'all' || e.domain === ui.evidenceFilter
    );

    container.innerHTML = `
      <div class="stack-sm">
        <div class="row-between">
          <div>
            <h2 class="section-title">力量證據庫</h2>
            <p class="section-subtitle">蒐集你穩住自己、守住界線與被肯定的具體證據</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-add-ev">+ 新增證據</button>
        </div>

        <div class="chip-row">
          ${['all', 'family', 'work', 'self']
            .map(
              (d) => `<button type="button" class="chip ${ui.evidenceFilter === d ? 'active' : ''}" data-ev-filter="${d}">${
                d === 'all' ? '全部' : domainLabel(d)
              }</button>`
            )
            .join('')}
        </div>

        ${
          list.length
            ? list
                .map(
                  (ev) => `
                <article class="evidence-card">
                  <div class="row-between">
                    <div class="row">
                      <span class="badge ${domainBadgeClass(ev.domain)}">${domainLabel(ev.domain)}</span>
                      ${ev.pinned ? `<span class="badge badge-calm">首頁錨點</span>` : ''}
                    </div>
                    <span class="field-hint tabular">${formatDate(ev.date)}</span>
                  </div>
                  <div class="memory-item-title">${esc(ev.title)}</div>
                  <p class="memory-item-body">${esc(ev.detail)}</p>
                  <div class="row-between" style="margin-top:4px;">
                    <button type="button" class="btn btn-ghost btn-sm" data-pin-ev="${ev.id}">${ev.pinned ? '取消釘選' : '釘選到首頁'}</button>
                    <button type="button" class="btn btn-ghost btn-sm" data-del-ev="${ev.id}">刪除</button>
                  </div>
                </article>
              `
                )
                .join('')
            : `<div class="empty-state"><div class="empty-title">建立你的第一筆力量證據</div><div class="empty-desc">每次懷疑自己時，這裡會用事實接住你。</div><button type="button" class="btn btn-primary btn-sm" id="btn-empty-ev">+ 新增力量證據</button></div>`
        }
      </div>
    `;

    container.querySelector('#btn-add-ev').addEventListener('click', () => openEvidenceEditor());
    const emp = container.querySelector('#btn-empty-ev');
    if (emp) emp.addEventListener('click', () => openEvidenceEditor());

    container.querySelectorAll('[data-ev-filter]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.evidenceFilter = b.dataset.evFilter;
        renderEvidenceVault(container);
      });
    });
    container.querySelectorAll('[data-pin-ev]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.pinEv;
        state.evidence.forEach((e) => {
          e.pinned = e.id === id ? !e.pinned : false;
        });
        ui.homeEvidenceIndex = 0;
        saveState();
        renderEvidenceVault(container);
        showToast('已更新首頁力量錨點');
      });
    });
    container.querySelectorAll('[data-del-ev]').forEach((b) => {
      b.addEventListener('click', () => {
        if (!confirm('確定要刪除這則力量證據嗎？')) return;
        state.evidence = state.evidence.filter((e) => e.id !== b.dataset.delEv);
        saveState();
        renderEvidenceVault(container);
        showToast('已刪除力量證據');
      });
    });
  }

  function openEvidenceEditor() {
    openSheet(
      '新增力量證據',
      `
      <form id="ev-form" class="stack-sm">
        <div class="row">
          <div class="field" style="flex:1;">
            <label class="field-label" for="ef-domain">場域</label>
            <select id="ef-domain" class="select">
              <option value="work">職場</option>
              <option value="family">家庭</option>
              <option value="self">自我</option>
            </select>
          </div>
          <div class="field" style="flex:1;">
            <label class="field-label" for="ef-date">日期</label>
            <input type="date" id="ef-date" class="input" value="${todayInputValue()}">
          </div>
        </div>
        <div class="field">
          <label class="field-label" for="ef-title">我做到的一件事 *</label>
          <input id="ef-title" class="input" required placeholder="例：冷靜拒絕不合理要求／沒被嘆氣拉進內疚">
        </div>
        <div class="field">
          <label class="field-label" for="ef-detail">具體經過與當時的感受</label>
          <textarea id="ef-detail" class="textarea" placeholder="寫下細節，讓未來的自己看到真實的力量…"></textarea>
        </div>
        <label class="check-row">
          <input type="checkbox" id="ef-pin" checked>
          <span>設為首頁「今日力量錨點」</span>
        </label>
        <button type="submit" class="btn btn-primary btn-block">存進力量證據庫</button>
      </form>
    `
    );

    document.getElementById('ev-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      const title = f.querySelector('#ef-title').value.trim();
      if (!title) return;
      const pin = f.querySelector('#ef-pin').checked;
      if (pin) state.evidence.forEach((x) => (x.pinned = false));
      state.evidence.unshift({
        id: uid(),
        date: new Date(f.querySelector('#ef-date').value + 'T12:00:00').toISOString(),
        domain: f.querySelector('#ef-domain').value,
        title,
        detail: f.querySelector('#ef-detail').value.trim(),
        pinned: pin
      });
      ui.homeEvidenceIndex = 0;
      saveState();
      closeSheet();
      renderActiveTab();
      showToast('已記下這份力量證據！');
    });
  }

  // --------------------------------------------------------------------------
  // 60-Second Grounding Breather Engine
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
    '你可以慢半拍回應，不需要在情緒最高點做決定。',
    '做得很好，你正在親手把主導權拿回自己身上。'
  ];

  let breathTimer = null;
  let breathState = {
    running: false,
    totalLeft: 60,
    phaseIdx: 0,
    phaseLeft: 4,
    quoteIdx: 0
  };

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
    breathState = {
      running: false,
      totalLeft: 60,
      phaseIdx: 0,
      phaseLeft: pattern[0].sec,
      quoteIdx: 0
    };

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

        <button type="button" class="btn btn-ghost btn-sm" id="br-log-mood">呼吸完，紀錄此刻平靜度 →</button>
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
        totalEl.textContent = '已完成 60 秒身體定錨，感受一下肩膀與呼吸';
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
        try {
          navigator.vibrate(ms);
        } catch (_) {}
      }
    }

    function start() {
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
          if (breathState.phaseIdx === 0) {
            breathState.quoteIdx += 1;
          }
          buzz(20);
        }
        updateVisual(false);
      }, 1000);
    }

    toggleBtn.addEventListener('click', () => {
      if (breathState.running) {
        stopBreather();
        toggleBtn.textContent = '繼續呼吸';
      } else {
        start();
      }
    });

    container.querySelector('#br-reset').addEventListener('click', () => {
      renderBreatherUI(container);
    });

    container.querySelector('#br-vibrate').addEventListener('change', (e) => {
      ui.breatherVibrate = e.target.checked;
    });

    container.querySelectorAll('[data-bmode]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.breatherMode = b.dataset.bmode;
        renderBreatherUI(container);
      });
    });

    container.querySelector('#br-log-mood').addEventListener('click', () => {
      stopBreather();
      openMoodCheckinSheet(3, '呼吸後平靜');
    });
  }

  function openBreatherSheet() {
    openSheet('60 秒穩壓呼吸', '<div id="sheet-breather-mount"></div>');
    renderBreatherUI(document.getElementById('sheet-breather-mount'));
  }

  // --------------------------------------------------------------------------
  // VIEW 5: ME (Personal Memory Vault)
  // --------------------------------------------------------------------------
  function renderMe() {
    const root = document.getElementById('me-container');
    const p = state.profile;

    const filteredTriggers = state.triggers.filter(
      (t) => ui.triggerFilter === 'all' || t.domain === ui.triggerFilter
    );

    const nq = ui.noteSearch.trim().toLowerCase();
    const filteredNotes = state.notes.filter((n) => {
      if (ui.noteFilter !== 'all' && n.domain !== ui.noteFilter) return false;
      if (!nq) return true;
      return `${n.title} ${n.content}`.toLowerCase().includes(nq);
    });

    root.innerHTML = `
      <div class="stack">
        <!-- 1. Profile & Personality -->
        <div class="card stack-sm">
          <div class="section-head" style="margin-bottom:0;">
            <div>
              <h2 class="section-title">自我畫像與性格</h2>
              <p class="section-subtitle">讓心錨與 AI 永遠記得你的特質與需要</p>
            </div>
            <button type="button" class="btn btn-tonal btn-sm" id="me-edit-profile">編輯畫像</button>
          </div>

          <div class="memory-item">
            <div class="row-between">
              <span class="memory-item-title">${esc(p.nickname || '我')}</span>
              <span class="badge ${state.meta.isDemoMode ? 'badge-warn' : 'badge-calm'}">${state.meta.isDemoMode ? '範例檔案' : '真實檔案'}</span>
            </div>
            <div class="memory-anchor-line">定錨句：${esc(p.motto || '尚未設定定錨句')}</div>
          </div>

          ${
            p.personalityTraits && p.personalityTraits.length
              ? `<div class="tag-list">${p.personalityTraits.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>`
              : `<div class="field-hint">尚未新增性格特質標籤，點「編輯畫像」填寫。</div>`
          }

          ${p.coreNeeds ? `<div class="kv-block"><div class="kv-label">核心心理需求</div><div>${esc(p.coreNeeds)}</div></div>` : ''}
          ${p.familyContext ? `<div class="kv-block"><div class="kv-label">家庭課題背景</div><div>${esc(p.familyContext)}</div></div>` : ''}
          ${p.workContext ? `<div class="kv-block"><div class="kv-label">職場課題背景</div><div>${esc(p.workContext)}</div></div>` : ''}
        </div>

        <!-- 2. Core Values -->
        <div class="card stack-sm">
          <div class="section-head" style="margin-bottom:0;">
            <div>
              <h3 class="section-title">核心價值觀 (${state.values.length})</h3>
              <p class="section-subtitle">迷惘或動搖時的指南針</p>
            </div>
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
              : `<div class="field-hint">尚未記下核心價值觀。</div>`
          }
        </div>

        <!-- 3. Emotional Triggers -->
        <div class="card stack-sm">
          <div class="section-head" style="margin-bottom:0;">
            <div>
              <h3 class="section-title">情緒地雷清單 (${state.triggers.length})</h3>
              <p class="section-subtitle">預先知道自己會被什麼勾動，就比較不容易失控</p>
            </div>
            <button type="button" class="btn btn-tonal btn-sm" id="me-add-trigger">+ 新增</button>
          </div>

          <div class="chip-row">
            ${['all', 'family', 'work', 'self']
              .map(
                (d) => `<button type="button" class="chip ${ui.triggerFilter === d ? 'active' : ''}" data-trg-filter="${d}">${
                  d === 'all' ? '全部' : domainLabel(d)
                }</button>`
              )
              .join('')}
          </div>

          ${
            filteredTriggers.length
              ? filteredTriggers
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
                  ${t.reaction ? `<div class="memory-item-body">慣性反應：${esc(t.reaction)}</div>` : ''}
                  ${t.anchor ? `<div class="memory-anchor-line">踩雷錨點：${esc(t.anchor)}</div>` : ''}
                </div>
              `
                  )
                  .join('')
              : `<div class="field-hint">此分類目前沒有情緒地雷紀錄。</div>`
          }
        </div>

        <!-- 4. Rumination / Self-Drain Patterns -->
        <div class="card stack-sm">
          <div class="section-head" style="margin-bottom:0;">
            <div>
              <h3 class="section-title">內耗模式與中斷開關 (${state.patterns.length})</h3>
              <p class="section-subtitle">看穿自動導航的內耗循環</p>
            </div>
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
                  ${pt.loop ? `<div class="memory-item-body">慣性循環：${esc(pt.loop)}</div>` : ''}
                  ${pt.breaker ? `<div class="memory-anchor-line">中斷開關：${esc(pt.breaker)}</div>` : ''}
                </div>
              `
                  )
                  .join('')
              : `<div class="field-hint">尚未記下內耗模式。</div>`
          }
        </div>

        <!-- 5. Thought Notes -->
        <div class="card stack-sm">
          <div class="section-head" style="margin-bottom:0;">
            <div>
              <h3 class="section-title">想法筆記 (${state.notes.length})</h3>
              <p class="section-subtitle">隨時接住腦中雜念與重要覺察</p>
            </div>
            <button type="button" class="btn btn-tonal btn-sm" id="me-add-note">+ 寫筆記</button>
          </div>

          <input type="search" id="note-search" class="input" value="${esc(ui.noteSearch)}" placeholder="搜尋想法筆記…">

          <div class="chip-row">
            ${['all', 'family', 'work', 'self']
              .map(
                (d) => `<button type="button" class="chip ${ui.noteFilter === d ? 'active' : ''}" data-note-filter="${d}">${
                  d === 'all' ? '全部' : domainLabel(d)
                }</button>`
              )
              .join('')}
          </div>

          ${
            filteredNotes.length
              ? filteredNotes
                  .map(
                    (n) => `
                <div class="memory-item">
                  <div class="row-between">
                    <div class="row">
                      <span class="badge ${domainBadgeClass(n.domain)}">${domainLabel(n.domain)}</span>
                      <span class="memory-item-title">${esc(n.title)}</span>
                    </div>
                    <span class="field-hint tabular">${formatDate(n.createdAt)}</span>
                  </div>
                  <div class="memory-item-body">${esc(n.content)}</div>
                  <div style="text-align:right;">
                    <button type="button" class="btn btn-ghost btn-sm" data-del-note="${n.id}">刪除</button>
                  </div>
                </div>
              `
                  )
                  .join('')
              : `<div class="field-hint">目前沒有符合的想法筆記。</div>`
          }
        </div>

        <!-- 6. Quick Data, AI Brief & Theme Controls -->
        <div class="card stack-sm">
          <h3 class="section-title">AI 簡報、主題與本機資料</h3>
          <div class="segmented">
            ${[
              ['light', '淺色'],
              ['dark', '深色'],
              ['auto', '自動跟隨系統']
            ]
              .map(
                ([m, lbl]) =>
                  `<button type="button" class="seg-btn ${state.meta.theme === m ? 'active' : ''}" data-me-theme="${m}">${lbl}</button>`
              )
              .join('')}
          </div>

          <div class="row-wrap">
            <button type="button" class="btn btn-primary btn-sm" id="me-copy-brief">一鍵複製 AI 記憶簡報</button>
            <button type="button" class="btn btn-outline btn-sm" id="me-export-json">匯出 JSON 備份</button>
            <button type="button" class="btn btn-outline btn-sm" id="me-import-json">還原 JSON 備份</button>
          </div>

          <div class="divider"></div>
          ${
            state.meta.isDemoMode
              ? `<button type="button" class="btn btn-danger-tonal btn-sm btn-block" id="me-clear-demo">清空範例資料，切換成我的真實檔案</button>`
              : `<button type="button" class="btn btn-ghost btn-sm btn-block" id="me-open-settings">更多資料管理與還原選項</button>`
          }
        </div>
      </div>
    `;

    root.querySelector('#me-edit-profile').addEventListener('click', () => openProfileEditor());
    root.querySelector('#me-add-val').addEventListener('click', () => openValueEditor());
    root.querySelector('#me-add-trigger').addEventListener('click', () => openTriggerEditor());
    root.querySelector('#me-add-pattern').addEventListener('click', () => openPatternEditor());
    root.querySelector('#me-add-note').addEventListener('click', () => openNoteEditor());

    root.querySelectorAll('[data-del-val]').forEach((b) =>
      b.addEventListener('click', () => {
        state.values = state.values.filter((x) => x.id !== b.dataset.delVal);
        saveState();
        renderMe();
      })
    );
    root.querySelectorAll('[data-del-trg]').forEach((b) =>
      b.addEventListener('click', () => {
        state.triggers = state.triggers.filter((x) => x.id !== b.dataset.delTrg);
        saveState();
        renderMe();
      })
    );
    root.querySelectorAll('[data-del-pat]').forEach((b) =>
      b.addEventListener('click', () => {
        state.patterns = state.patterns.filter((x) => x.id !== b.dataset.delPat);
        saveState();
        renderMe();
      })
    );
    root.querySelectorAll('[data-del-note]').forEach((b) =>
      b.addEventListener('click', () => {
        state.notes = state.notes.filter((x) => x.id !== b.dataset.delNote);
        saveState();
        renderMe();
      })
    );

    root.querySelectorAll('[data-trg-filter]').forEach((b) =>
      b.addEventListener('click', () => {
        ui.triggerFilter = b.dataset.trgFilter;
        renderMe();
      })
    );
    root.querySelectorAll('[data-note-filter]').forEach((b) =>
      b.addEventListener('click', () => {
        ui.noteFilter = b.dataset.noteFilter;
        renderMe();
      })
    );
    root.querySelector('#note-search').addEventListener('input', (e) => {
      ui.noteSearch = e.target.value;
      renderMe();
      const inp = root.querySelector('#note-search');
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    });

    root.querySelectorAll('[data-me-theme]').forEach((b) =>
      b.addEventListener('click', () => {
        setTheme(b.dataset.meTheme);
        renderMe();
        showToast('已切換外觀主題');
      })
    );

    root.querySelector('#me-copy-brief').addEventListener('click', () => openAIBriefSheet());
    root.querySelector('#me-export-json').addEventListener('click', () => exportJSONBackup());
    root.querySelector('#me-import-json').addEventListener('click', () => triggerJSONImport());

    const clrDemo = root.querySelector('#me-clear-demo');
    if (clrDemo) clrDemo.addEventListener('click', () => openClearDemoSheet());
    const openSet = root.querySelector('#me-open-settings');
    if (openSet) openSet.addEventListener('click', () => openSettingsSheet());
  }

  // Personal Memory Editors
  function openProfileEditor() {
    const p = state.profile;
    openSheet(
      '編輯我的自我畫像',
      `
      <form id="prof-form" class="stack-sm">
        <div class="field">
          <label class="field-label" for="pr-nick">給自己的稱呼</label>
          <input id="pr-nick" class="input" value="${esc(p.nickname)}" placeholder="例：小安、我">
        </div>
        <div class="field">
          <label class="field-label" for="pr-motto">首頁穩心定錨句</label>
          <input id="pr-motto" class="input" value="${esc(p.motto)}" placeholder="例：情緒是浪，界線是錨">
        </div>
        <div class="field">
          <label class="field-label" for="pr-traits">性格特質（用逗號或頓號分隔）</label>
          <input id="pr-traits" class="input" value="${esc((p.personalityTraits || []).join('、'))}" placeholder="例：高敏感、負責任、重視界線、慢熱">
        </div>
        <div class="field">
          <label class="field-label" for="pr-needs">我的核心心理需求</label>
          <textarea id="pr-needs" class="textarea" style="min-height:68px;">${esc(p.coreNeeds)}</textarea>
        </div>
        <div class="field">
          <label class="field-label" for="pr-fam">家庭互動背景摘要</label>
          <textarea id="pr-fam" class="textarea" style="min-height:68px;">${esc(p.familyContext)}</textarea>
        </div>
        <div class="field">
          <label class="field-label" for="pr-work">職場環境背景摘要</label>
          <textarea id="pr-work" class="textarea" style="min-height:68px;">${esc(p.workContext)}</textarea>
        </div>
        <button type="submit" class="btn btn-primary btn-block">儲存自我畫像</button>
      </form>
    `
    );

    document.getElementById('prof-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      state.profile.nickname = f.querySelector('#pr-nick').value.trim() || '我';
      state.profile.motto = f.querySelector('#pr-motto').value.trim();
      state.profile.personalityTraits = f
        .querySelector('#pr-traits')
        .value.split(/[,，、\n]/)
        .map((s) => s.trim())
        .filter(Boolean);
      state.profile.coreNeeds = f.querySelector('#pr-needs').value.trim();
      state.profile.familyContext = f.querySelector('#pr-fam').value.trim();
      state.profile.workContext = f.querySelector('#pr-work').value.trim();
      saveState();
      closeSheet();
      renderActiveTab();
      showToast('已更新自我畫像');
    });
  }

  function openValueEditor() {
    openSheet(
      '新增核心價值觀',
      `
      <form id="val-form" class="stack-sm">
        <div class="field">
          <label class="field-label" for="vf-title">價值觀標題 *</label>
          <input id="vf-title" class="input" required placeholder="例：心理平靜優先於討好">
        </div>
        <div class="field">
          <label class="field-label" for="vf-why">為什麼這對我重要？</label>
          <textarea id="vf-why" class="textarea" placeholder="寫給猶豫時的自己看…"></textarea>
        </div>
        <button type="submit" class="btn btn-primary btn-block">加入價值觀</button>
      </form>
    `
    );
    document.getElementById('val-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const title = e.target.querySelector('#vf-title').value.trim();
      if (!title) return;
      state.values.unshift({ id: uid(), title, why: e.target.querySelector('#vf-why').value.trim() });
      saveState();
      closeSheet();
      renderMe();
      showToast('已新增核心價值觀');
    });
  }

  function openTriggerEditor() {
    openSheet(
      '新增情緒地雷',
      `
      <form id="trg-form" class="stack-sm">
        <div class="field">
          <label class="field-label" for="tf-domain">場域</label>
          <select id="tf-domain" class="select">
            <option value="family">家庭</option>
            <option value="work">職場</option>
            <option value="self">自我</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="tf-title">什麼話或情境會瞬間觸發我？ *</label>
          <input id="tf-title" class="input" required placeholder="例：被嘆氣說「我都是為你好」">
        </div>
        <div class="field">
          <label class="field-label" for="tf-react">我的身體或情緒慣性反應</label>
          <textarea id="tf-react" class="textarea" style="min-height:66px;" placeholder="例：胸口緊、腦袋空白、急著解釋…"></textarea>
        </div>
        <div class="field">
          <label class="field-label" for="tf-anchor">踩雷時給自己的定錨提醒</label>
          <textarea id="tf-anchor" class="textarea" style="min-height:66px;" placeholder="例：這是他的焦慮，我不需要立刻接招"></textarea>
        </div>
        <button type="submit" class="btn btn-primary btn-block">儲存情緒地雷</button>
      </form>
    `
    );
    document.getElementById('trg-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      const title = f.querySelector('#tf-title').value.trim();
      if (!title) return;
      state.triggers.unshift({
        id: uid(),
        domain: f.querySelector('#tf-domain').value,
        title,
        reaction: f.querySelector('#tf-react').value.trim(),
        anchor: f.querySelector('#tf-anchor').value.trim()
      });
      saveState();
      closeSheet();
      renderMe();
      showToast('已新增情緒地雷');
    });
  }

  function openPatternEditor() {
    openSheet(
      '新增內耗模式',
      `
      <form id="pat-form" class="stack-sm">
        <div class="field">
          <label class="field-label" for="pt-title">內耗模式名稱 *</label>
          <input id="pt-title" class="input" required placeholder="例：事後反芻、過度討好">
        </div>
        <div class="field">
          <label class="field-label" for="pt-loop">通常怎麼開始循環的？</label>
          <textarea id="pt-loop" class="textarea" style="min-height:66px;" placeholder="例：對方沉默 → 開始懷疑自己做錯 → 焦慮道歉"></textarea>
        </div>
        <div class="field">
          <label class="field-label" for="pt-breaker">我的中斷開關</label>
          <textarea id="pt-breaker" class="textarea" style="min-height:66px;" placeholder="例：先停 10 秒深呼吸，寫進拆解室再決定"></textarea>
        </div>
        <button type="submit" class="btn btn-primary btn-block">儲存內耗模式</button>
      </form>
    `
    );
    document.getElementById('pat-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      const title = f.querySelector('#pt-title').value.trim();
      if (!title) return;
      state.patterns.unshift({
        id: uid(),
        title,
        loop: f.querySelector('#pt-loop').value.trim(),
        breaker: f.querySelector('#pt-breaker').value.trim()
      });
      saveState();
      closeSheet();
      renderMe();
      showToast('已新增內耗模式');
    });
  }

  function openNoteEditor() {
    openSheet(
      '寫下想法筆記',
      `
      <form id="note-form" class="stack-sm">
        <div class="field">
          <label class="field-label" for="nf-domain">分類</label>
          <select id="nf-domain" class="select">
            <option value="self">自我覺察</option>
            <option value="family">家庭</option>
            <option value="work">職場</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="nf-title">標題 *</label>
          <input id="nf-title" class="input" required placeholder="例：今天發現這樣溝通壓力小很多">
        </div>
        <div class="field">
          <label class="field-label" for="nf-content">想法內容</label>
          <textarea id="nf-content" class="textarea" style="min-height:110px;" placeholder="自由寫下此刻的想法、覺察或想記住的提醒…"></textarea>
        </div>
        <button type="submit" class="btn btn-primary btn-block">儲存筆記</button>
      </form>
    `
    );
    document.getElementById('note-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      const title = f.querySelector('#nf-title').value.trim();
      if (!title) return;
      state.notes.unshift({
        id: uid(),
        domain: f.querySelector('#nf-domain').value,
        title,
        content: f.querySelector('#nf-content').value.trim(),
        createdAt: new Date().toISOString()
      });
      saveState();
      closeSheet();
      renderMe();
      showToast('已儲存想法筆記');
    });
  }

  // --------------------------------------------------------------------------
  // Mood Quick Check-in Sheet
  // --------------------------------------------------------------------------
  function openMoodCheckinSheet(defaultScore = 5, defaultTag = '') {
    const tone = moodTone(defaultScore);
    openSheet(
      '紀錄此刻情緒強度',
      `
      <form id="mood-form" class="stack-sm">
        <div class="field">
          <label class="field-label" for="mf-domain">主要關聯場域</label>
          <select id="mf-domain" class="select">
            <option value="family">家庭</option>
            <option value="work">職場</option>
            <option value="self">自我狀態</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="mf-score">
            <span>情緒強度 (1–10)</span>
            <span class="badge ${tone.cls} tabular" id="mf-score-badge">${defaultScore}/10・${tone.label}</span>
          </label>
          <input type="range" id="mf-score" class="range-input" min="1" max="10" value="${defaultScore}">
          <div class="range-scale"><span>1 平穩放鬆</span><span>5 緊繃消耗</span><span>10 高壓海嘯</span></div>
        </div>
        <div class="field">
          <label class="field-label" for="mf-tag">情緒關鍵詞</label>
          <div class="template-pills">
            ${['平靜踏實', '焦慮緊繃', '委屈內疚', '憤怒無力', '過度消耗', '守住界線後放鬆']
              .map((t) => `<button type="button" class="template-pill" data-pick-mtag="${t}">${t}</button>`)
              .join('')}
          </div>
          <input id="mf-tag" class="input" value="${esc(defaultTag)}" placeholder="例：緊繃、鬆一口氣">
        </div>
        <div class="field">
          <label class="field-label" for="mf-note">一句話備註（選填）</label>
          <input id="mf-note" class="input" placeholder="剛剛發生什麼事，或做了什麼讓自己穩下來？">
        </div>
        <button type="submit" class="btn btn-primary btn-block">加入情緒趨勢圖</button>
      </form>
    `
    );

    const f = document.getElementById('mood-form');
    const sc = f.querySelector('#mf-score');
    const sb = f.querySelector('#mf-score-badge');
    sc.addEventListener('input', () => {
      const t = moodTone(sc.value);
      sb.className = `badge ${t.cls} tabular`;
      sb.textContent = `${sc.value}/10・${t.label}`;
    });
    f.querySelectorAll('[data-pick-mtag]').forEach((b) =>
      b.addEventListener('click', () => {
        f.querySelector('#mf-tag').value = b.dataset.pickMtag;
      })
    );
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const item = {
        id: uid(),
        date: new Date().toISOString(),
        domain: f.querySelector('#mf-domain').value,
        score: Number(sc.value),
        tag: f.querySelector('#mf-tag').value.trim(),
        note: f.querySelector('#mf-note').value.trim() || f.querySelector('#mf-tag').value.trim(),
        source: 'checkin'
      };
      state.moods.push(item);
      ui.homeSelectedMoodId = item.id;
      saveState();
      closeSheet();
      renderActiveTab();
      showToast('已更新情緒強度趨勢圖');
    });
  }

  // --------------------------------------------------------------------------
  // AI Memory Briefing Generator & Modal
  // --------------------------------------------------------------------------
  function generateAIBriefing(opts = {}) {
    const cfg = {
      profile: true,
      triggers: true,
      notes: true,
      people: true,
      conflicts: true,
      evidence: true,
      ...opts
    };

    const lines = [];
    lines.push('# 心錨 InnerAnchor｜個人與人物長期記憶簡報');
    lines.push(`> 匯出日期：${formatDate(new Date().toISOString())}（請以此作為長期脈絡陪伴我梳理家庭與職場心理議題：優先協助課題分離、穩定情緒與保護界線，語氣同理務實、不說教。）`);
    lines.push('');

    if (cfg.profile) {
      const p = state.profile;
      lines.push('## 一、我的性格、需求與核心價值觀');
      lines.push(`- 稱呼：${p.nickname || '我'}`);
      if (p.motto) lines.push(`- 個人定錨句：${p.motto}`);
      if (p.personalityTraits?.length) lines.push(`- 性格特質：${p.personalityTraits.join('、')}`);
      if (p.coreNeeds) lines.push(`- 核心心理需求：${p.coreNeeds}`);
      if (p.familyContext) lines.push(`- 家庭背景脈絡：${p.familyContext}`);
      if (p.workContext) lines.push(`- 職場背景脈絡：${p.workContext}`);
      if (state.values.length) {
        lines.push('- 核心價值觀：');
        state.values.forEach((v) => lines.push(`  - ${v.title}${v.why ? `：${v.why}` : ''}`));
      }
      lines.push('');
    }

    if (cfg.triggers && (state.triggers.length || state.patterns.length)) {
      lines.push('## 二、我的情緒地雷與內耗模式');
      if (state.triggers.length) {
        lines.push('### 情緒地雷');
        state.triggers.forEach((t) => {
          lines.push(`- [${domainLabel(t.domain)}] ${t.title}${t.reaction ? `｜慣性反應：${t.reaction}` : ''}${t.anchor ? `｜有效提醒：${t.anchor}` : ''}`);
        });
      }
      if (state.patterns.length) {
        lines.push('### 常見內耗模式');
        state.patterns.forEach((pt) => {
          lines.push(`- ${pt.title}${pt.loop ? `｜循環：${pt.loop}` : ''}${pt.breaker ? `｜中斷開關：${pt.breaker}` : ''}`);
        });
      }
      lines.push('');
    }

    if (cfg.people && state.people.length) {
      lines.push('## 三、關鍵人物檔案與界線原則');
      state.people.forEach((p) => {
        lines.push(`### ${p.name}（${domainLabel(p.domain)}・${p.relation || '關係'}｜消耗度 ${p.drain}/10）`);
        if (p.pattern) lines.push(`- 互動模式：${p.pattern}`);
        if (p.boundaries?.length) lines.push(`- 我的界線原則：${p.boundaries.join('；')}`);
        if (p.notes) lines.push(`- 備忘：${p.notes}`);
        const recent = getPersonCombinedHistory(p).slice(0, 3);
        if (recent.length) {
          lines.push('- 近期互動／衝突紀錄：');
          recent.forEach((r) => {
            lines.push(`  - ${formatDate(r.date)} [${r.type}・強度 ${r.drain}/10] ${r.summary}${r.reflection ? `（覺察：${r.reflection}）` : ''}`);
          });
        }
      });
      lines.push('');
    }

    if (cfg.conflicts && state.conflicts.length) {
      lines.push('## 四、近期衝突拆解摘要');
      state.conflicts.slice(0, 4).forEach((c) => {
        lines.push(`- ${formatDate(c.date)} [${domainLabel(c.domain)}${c.personName ? '・' + c.personName : ''}] 情緒 ${c.moodBefore}→${c.moodAfter}`);
        if (c.fact) lines.push(`  - 事實：${c.fact}`);
        if (c.otherTask || c.myTask) lines.push(`  - 課題分離：對方=${c.otherTask || '—'} ／ 我的=${c.myTask || '—'}`);
        if (c.reframe) lines.push(`  - 重構觀點：${c.reframe}`);
      });
      lines.push('');
    }

    if (cfg.notes && state.notes.length) {
      lines.push('## 五、近期想法筆記');
      state.notes.slice(0, 5).forEach((n) => {
        lines.push(`- ${formatDate(n.createdAt)} [${domainLabel(n.domain)}] ${n.title}：${n.content}`);
      });
      lines.push('');
    }

    if (cfg.evidence && state.evidence.length) {
      lines.push('## 六、我的力量證據（請在我自我懷疑時提醒我）');
      state.evidence.slice(0, 4).forEach((e) => {
        lines.push(`- ${formatDate(e.date)} [${domainLabel(e.domain)}] ${e.title}${e.detail ? `：${e.detail}` : ''}`);
      });
      lines.push('');
    }

    lines.push('---');
    lines.push('接下來我想跟你討論目前的狀況，請先簡短確認你已讀懂我的脈絡，再陪伴我拆解：');
    return lines.join('\n');
  }

  function openAIBriefSheet() {
    const opts = { profile: true, triggers: true, people: true, conflicts: true, notes: true, evidence: true };

    openSheet(
      '複製個人與人物記憶簡報給 AI',
      `
      <div class="stack-sm">
        <p class="section-subtitle">勾選想帶給 AI（ChatGPT / Gemini / Claude）的記憶區塊，一鍵複製貼上即可延續長期對話。</p>
        <div class="row-wrap" style="gap:4px;">
          ${[
            ['profile', '性格與價值觀'],
            ['triggers', '地雷與內耗模式'],
            ['people', '人物與界線'],
            ['conflicts', '近期衝突拆解'],
            ['notes', '想法筆記'],
            ['evidence', '力量證據']
          ]
            .map(
              ([k, lbl]) => `
            <label class="check-row" style="padding:4px 8px;">
              <input type="checkbox" data-brief-opt="${k}" checked>
              <span>${lbl}</span>
            </label>
          `
            )
            .join('')}
        </div>
        <pre class="brief-preview" id="brief-preview-box"></pre>
        <button type="button" class="btn btn-primary btn-block" id="btn-do-copy-brief">一鍵複製記憶簡報</button>
      </div>
    `
    );

    const body = document.getElementById('sheet-body');
    const preview = body.querySelector('#brief-preview-box');
    const refresh = () => {
      preview.textContent = generateAIBriefing(opts);
    };
    refresh();

    body.querySelectorAll('[data-brief-opt]').forEach((cb) => {
      cb.addEventListener('change', () => {
        opts[cb.dataset.briefOpt] = cb.checked;
        refresh();
      });
    });

    body.querySelector('#btn-do-copy-brief').addEventListener('click', () => {
      copyText(preview.textContent, '已複製記憶簡報，可直接貼給 AI 延續對話！');
    });
  }

  // --------------------------------------------------------------------------
  // Settings, Backup/Restore, Demo Clear & PWA Install Info
  // --------------------------------------------------------------------------
  function exportJSONBackup() {
    const payload = JSON.stringify(state, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inner-anchor-backup-${todayInputValue()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('已下載 JSON 本機備份檔');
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
        if (!parsed || typeof parsed !== 'object' || !parsed.profile || !Array.isArray(parsed.people)) {
          return showToast('這不是有效的心錨 InnerAnchor 備份檔');
        }
        if (!confirm('還原備份將會覆蓋目前本機中的所有資料，確定繼續嗎？')) return;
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
        saveState();
        applyTheme(state.meta.theme);
        closeSheet();
        renderActiveTab();
        showToast('已成功還原 JSON 備份！');
      } catch (_) {
        showToast('檔案格式錯誤，無法讀取 JSON');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  function openClearDemoSheet() {
    openSheet(
      '清空範例資料，切換成真實檔案',
      `
      <div class="stack-sm">
        <p class="memory-item-body">這會清除所有預設的範例人物、衝突拆解、情緒趨勢點、力量證據與個人筆記，讓你可以從乾淨的真實檔案開始記錄。</p>
        <label class="check-row" style="background:var(--bg-subtle);border-radius:var(--radius-sm);padding:10px 12px;">
          <input type="checkbox" id="chk-keep-scripts" checked>
          <span><strong>保留「實戰話術庫」內建 8 組範本</strong>（推薦，家庭與職場三力道話術可直接使用）</span>
        </label>
        <div class="row">
          <button type="button" class="btn btn-outline" style="flex:1;" id="btn-cancel-clear-demo">先再逛逛</button>
          <button type="button" class="btn btn-primary" style="flex:1;" id="btn-confirm-clear-demo">確認清空並開始</button>
        </div>
      </div>
    `
    );

    document.getElementById('btn-cancel-clear-demo').addEventListener('click', closeSheet);
    document.getElementById('btn-confirm-clear-demo').addEventListener('click', () => {
      const keepScripts = document.getElementById('chk-keep-scripts').checked;
      state = createEmptyRealState(keepScripts, state.meta.theme);
      ui.labDraft = createBlankLabDraft('family', '');
      ui.homeSelectedMoodId = null;
      saveState();
      closeSheet();
      renderActiveTab();
      showToast('已清空範例資料，歡迎開始你的真實檔案！');
    });
  }

  function openSettingsSheet() {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

    openSheet(
      '設定、主題與資料管理',
      `
      <div class="stack">
        <div class="stack-xs">
          <div class="field-label">外觀主題</div>
          <div class="segmented">
            ${[
              ['light', '淺色'],
              ['dark', '深色'],
              ['auto', '自動']
            ]
              .map(
                ([m, lbl]) =>
                  `<button type="button" class="seg-btn ${state.meta.theme === m ? 'active' : ''}" data-set-theme="${m}">${lbl}</button>`
              )
              .join('')}
          </div>
        </div>

        <div class="divider"></div>

        <div class="stack-xs">
          <div class="field-label">AI 延續對話簡報</div>
          <button type="button" class="btn btn-tonal btn-block" id="set-open-brief">預覽並複製「個人與人物記憶簡報」</button>
        </div>

        <div class="divider"></div>

        <div class="stack-xs">
          <div class="field-label">本機 JSON 備份與還原（所有資料僅存在你的裝置）</div>
          <div class="row">
            <button type="button" class="btn btn-outline" style="flex:1;" id="set-export">匯出 JSON 備份</button>
            <button type="button" class="btn btn-outline" style="flex:1;" id="set-import">還原 JSON 備份</button>
          </div>
        </div>

        <div class="divider"></div>

        <div class="stack-xs">
          <div class="field-label">檔案模式</div>
          ${
            state.meta.isDemoMode
              ? `<button type="button" class="btn btn-primary btn-block" id="set-clear-demo">清空範例資料・切換真實檔案</button>`
              : `<button type="button" class="btn btn-outline btn-block" id="set-reload-demo">重新載入範例資料（會覆蓋目前資料）</button>`
          }
        </div>

        <div class="divider"></div>

        <div class="kv-block stack-xs">
          <div class="kv-label">Android PWA 安裝狀態</div>
          <div>${
            isStandalone
              ? '✅ 目前已以獨立 App 模式（Standalone）運行，支援完全離線使用。'
              : ui.deferredInstallPrompt
              ? '📲 已就緒！可直接點擊下方按鈕安裝到 Android 主畫面。'
              : '若未出現自動安裝橫幅，請點 Android Chrome 右上角「⋮」→「安裝應用程式」或「加到主畫面」。'
          }</div>
          ${
            !isStandalone && ui.deferredInstallPrompt
              ? `<button type="button" class="btn btn-primary btn-sm" id="set-install-now">立即安裝到主畫面</button>`
              : ''
          }
        </div>
      </div>
    `
    );

    const body = document.getElementById('sheet-body');
    body.querySelectorAll('[data-set-theme]').forEach((b) =>
      b.addEventListener('click', () => {
        setTheme(b.dataset.setTheme);
        openSettingsSheet();
        if (ui.activeTab === 'me') renderMe();
      })
    );
    body.querySelector('#set-open-brief').addEventListener('click', () => openAIBriefSheet());
    body.querySelector('#set-export').addEventListener('click', exportJSONBackup);
    body.querySelector('#set-import').addEventListener('click', triggerJSONImport);

    const clr = body.querySelector('#set-clear-demo');
    if (clr) clr.addEventListener('click', () => openClearDemoSheet());

    const rel = body.querySelector('#set-reload-demo');
    if (rel) {
      rel.addEventListener('click', () => {
        if (!confirm('確定要覆蓋目前資料並重新載入範例檔案嗎？建議先匯出 JSON 備份。')) return;
        const t = state.meta.theme;
        state = createDemoState();
        state.meta.theme = t;
        saveState();
        closeSheet();
        renderActiveTab();
        showToast('已重新載入範例體驗檔案');
      });
    }

    const instBtn = body.querySelector('#set-install-now');
    if (instBtn) instBtn.addEventListener('click', triggerPWAInstall);
  }

  // --------------------------------------------------------------------------
  // Reusable Bottom Sheet Modal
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

  // --------------------------------------------------------------------------
  // PWA Installation (beforeinstallprompt) & Service Worker
  // --------------------------------------------------------------------------
  async function triggerPWAInstall() {
    if (!ui.deferredInstallPrompt) return;
    ui.deferredInstallPrompt.prompt();
    const res = await ui.deferredInstallPrompt.userChoice;
    ui.deferredInstallPrompt = null;
    document.getElementById('install-banner').classList.add('hidden');
    if (res && res.outcome === 'accepted') {
      showToast('正在安裝心錨 InnerAnchor 到主畫面！');
    }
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
      const dismissed = sessionStorage.getItem(INSTALL_DISMISS_KEY) === '1';
      if (!dismissed) {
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
    } else if (h === '#lab') {
      ui.labSubTab = 'new';
      switchTab('lab');
      history.replaceState(null, '', window.location.pathname);
    } else if (h === '#brief') {
      openAIBriefSheet();
      history.replaceState(null, '', window.location.pathname);
    }
  }

  // --------------------------------------------------------------------------
  // Boot
  // --------------------------------------------------------------------------
  function init() {
    applyTheme(state.meta.theme || 'auto');
    updateChromeStatus();

    // Bottom Navigation
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        stopBreather();
        switchTab(btn.dataset.tab);
      });
    });

    // Top Bar Actions
    document.getElementById('btn-quick-breathe').addEventListener('click', openBreatherSheet);
    document.getElementById('btn-quick-brief').addEventListener('click', openAIBriefSheet);
    document.getElementById('btn-open-settings').addEventListener('click', openSettingsSheet);

    // Banners
    document.getElementById('btn-install-pwa').addEventListener('click', triggerPWAInstall);
    document.getElementById('btn-dismiss-install').addEventListener('click', () => {
      sessionStorage.setItem(INSTALL_DISMISS_KEY, '1');
      document.getElementById('install-banner').classList.add('hidden');
    });
    document.getElementById('btn-banner-clear-demo').addEventListener('click', openClearDemoSheet);

    // Sheet Close
    document.getElementById('btn-close-sheet').addEventListener('click', closeSheet);
    document.getElementById('sheet-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'sheet-backdrop') closeSheet();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !document.getElementById('sheet-backdrop').classList.contains('hidden')) {
        closeSheet();
      }
    });

    // JSON Import Listener
    document.getElementById('json-import-input').addEventListener('change', (e) => {
      handleJSONFileSelected(e.target.files?.[0]);
    });

    initPWA();
    renderActiveTab();
    handleRouteHash();
    window.addEventListener('hashchange', handleRouteHash);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
