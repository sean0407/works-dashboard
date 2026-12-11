/**
 * 開發歷程：網站「開發歷程」分頁的資料。
 * 每完成一次開發（合併或發佈前），在陣列最後加一筆，日期用 YYYY-MM-DD（台北時間）。
 * repo 是公開的：不要寫人名、Email、試算表或資料夾 ID、金額等私人資料。
 */
export const DEVLOG_CATEGORIES=['網站功能','資料匯入','報價簽回','登入與部署','審查與修正','備份與維運'] as const;
export type DevlogCategory=typeof DEVLOG_CATEGORIES[number];
export type DevlogEntry={date:string;category:DevlogCategory;title:string;detail:string;ref?:string};

export const DEVLOG:DevlogEntry[]=[
 {date:'2026-11-14',category:'網站功能',title:'建立私人營運工作台',detail:'第一版（ChatGPT Sites）：營運總覽、報價、案件、財務、對帳等分頁；財務與日期規則獨立成可測試的計算模組，試算表維持唯一的編輯來源。'},
 {date:'2026-11-15',category:'登入與部署',title:'GitHub Pages 版本與 Google 登入',detail:'同一套畫面改成靜態網站，訪客用自己的 Google 帳號以唯讀權限讀取試算表。',ref:'ec60e20'},
 {date:'2026-11-15',category:'登入與部署',title:'看得到的人只由試算表共用決定',detail:'取消網站內的帳號名單，試算表共用給誰誰就能看；新增隱私權政策頁，讓 Google 登入可以正式發布；登入失敗時說明原因。',ref:'2d783c3 · d740b47 · 82a5995'},
 {date:'2026-11-15',category:'登入與部署',title:'重新整理不必重新登入',detail:'登入在有效期限內保留，重新整理頁面不再跳出登入。',ref:'00f9fe8'},
 {date:'2026-11-15',category:'網站功能',title:'可讀性與導覽整理',detail:'字級下限 12px、提高對比、側欄可捲動；精簡導覽項目。',ref:'c0eee81 · 0138294'},
 {date:'2026-11-15',category:'網站功能',title:'案件進度改為五個階段',detail:'提案 → 報價 → 成交 → 開票 → 結案。',ref:'d3a0492'},
 {date:'2026-11-15',category:'資料匯入',title:'Apps Script 文件匯入',detail:'報價單與發票從各自的 Drive 資料夾匯入試算表；改接新的試算表與文件資料夾，並寫好新增資料的操作說明。',ref:'61ee897 · afe63ff · f3d1c9a'},
 {date:'2026-11-15',category:'網站功能',title:'表格可排序、篩選、下載 Excel',detail:'所有表格共用同一個元件；總覽版面簡化。',ref:'74ad7af'},
 {date:'2026-11-15',category:'網站功能',title:'新增「發包項目」分頁',detail:'廠商報價與發票，對照每案開票收入算出毛利。',ref:'9b2cf12'},
 {date:'2026-11-16',category:'網站功能',title:'可點選的 KPI 卡',detail:'每頁上方的數字卡可點，選中的卡變深色、下方表格跟著篩選；加入帳號選單、客戶占比圓餅圖與手機版篩選列。',ref:'5620dfb · 967143c · f5f2232'},
 {date:'2026-11-16',category:'網站功能',title:'應收帳款、AC 費毛利、追案提醒',detail:'依發票列出應收；報價服務費算毛利；報價送出後依天數提醒追案。',ref:'921dc7d'},
 {date:'2026-11-16',category:'網站功能',title:'預設今年並和去年同期比較',detail:'數字卡與趨勢圖加上去年同期對照。',ref:'55c5f5a'},
 {date:'2026-11-16',category:'網站功能',title:'新增「活動行事曆」',detail:'列出接下來的活動，依報價品項估算需要的人力。',ref:'aecfff5'},
 {date:'2026-11-16',category:'網站功能',title:'新增「客戶分析」',detail:'各年營收、平均案量、AC 毛利、成交率與多久沒合作。',ref:'890a3e8'},
 {date:'2026-11-16',category:'網站功能',title:'導覽分成「經營」與「資料維護」',detail:'側欄分組，財務分頁改名。',ref:'263fe10'},
 {date:'2026-11-16',category:'資料匯入',title:'自動讀取 PDF 金額與每日摘要信',detail:'新報價單與發票用 OCR 讀出金額；以檔案內容判斷重複；標籤和數字分開時改用算式找稅額與總額；每天寄摘要信，另有不寄信的檢查功能。',ref:'c0a7594 – 68cc93a'},
 {date:'2026-11-17',category:'報價簽回',title:'報價線上簽署（第一階段）',detail:'從擁有者的 Gmail 寄出報價供客戶簽回，支援報價改版。',ref:'f82e16f · 4a2e355'},
 {date:'2026-11-18',category:'報價簽回',title:'線上簽回寫回試算表',detail:'客戶簽回後自動寫入試算表，寄送流程加上安全檢查。',ref:'8eb31bf · PR #1 · PR #2'},
 {date:'2026-11-19',category:'網站功能',title:'「新增報價」按鈕',detail:'頁首加入按鈕，直接開啟報價頁。',ref:'b063876 · PR #3'},
 {date:'2026-11-19',category:'資料匯入',title:'匯入失敗會重試',detail:'讀不到的檔案下次再讀，有編號的報價不會被漏掉。',ref:'23b75dc'},
 {date:'2026-11-21',category:'審查與修正',title:'第一輪審查修正',detail:'Apps Script 寫入更安全、加上管理者檢查，更正應收與待匯入的計算。',ref:'f4b86b3 · PR #4'},
 {date:'2026-11-21',category:'審查與修正',title:'第二輪交叉審查',detail:'更正報價、開票與缺金額的數字；文件完整性計算加速。',ref:'b2894cd · PR #5'},
 {date:'2026-11-21',category:'報價簽回',title:'簽署驗證與封存',detail:'確認簽署人、封存簽回的報價、建立版本模型、重複送出不會重複寫入，對外信件只建草稿。',ref:'f5e31bd · PR #6'},
 {date:'2026-11-21',category:'網站功能',title:'期間改用年、季、月下拉選單',detail:'取代原本的月份輸入框。',ref:'1d61a6f · PR #7'},
 {date:'2026-11-22',category:'網站功能',title:'已開票案件自動列為結案',detail:'文件完整性把已開票的案件算成結案，並標示「自動結案」。',ref:'a2a27ae · PR #8'},
 {date:'2026-11-22',category:'報價簽回',title:'簽署選單需要案件列並保留版本紀錄',detail:'登記為「待寄送」的報價可以進入草稿選單；OCR 完成後重新讀取。',ref:'4587913 · f6f1fb1 · PR #9'},
 {date:'2026-11-23',category:'備份與維運',title:'每月自動備份試算表',detail:'Apps Script 每月把試算表複製一份到擁有者的 Drive；備份資料夾或複本若被共用給別人，就停止備份。',ref:'cabcb6b'},
 {date:'2026-11-30',category:'網站功能',title:'新增「開發歷程」分頁',detail:'側欄「系統」底下可以看到整個專案的開發紀錄，依類別篩選；之後每次開發都在這裡加一筆。'},
 {date:'2026-12-09',category:'報價簽回',title:'寄出才開始算期限，簽回流程更好用',detail:'草稿建好先標「草稿已建立」，偵測到寄出才算已寄送並起算期限；期限跳過「設定」裡的國定假日；簽署頁加「有問題請回信」並說明驗證碼要轉交；中斷、重新產生、改寄的提示說清楚；作廢、重新處理、標記簽回改成點選那一列。'},
 {date:'2026-12-09',category:'網站功能',title:'新增「待簽回」，成交與應收算得更準',detail:'側欄新增「待簽回」：等客戶簽、3 天內到期、已過期、草稿未寄；已簽回未開票的案件先用報價金額並標「依報價」；沒填到期日時先用客戶預設付款天數；已確認但沒分配完的收款列入待核對。'},
 {date:'2026-12-10',category:'審查與修正',title:'巡檢 G-03、G-04：新增報價按鈕與簽署順序',detail:'沒登入時不再顯示「新增報價」，避免別人點了打不開；簽署頁改成先寄驗證碼、再簽名填姓名，手機切去收信回來不會弄丟簽名。'},
];

/** 畫面用：由新到舊；同一天的後加項目排前面。 */
export const newestFirst=(rows:DevlogEntry[])=>rows.map((e,i)=>({e,i})).sort((a,b)=>b.e.date.localeCompare(a.e.date)||b.i-a.i).map(x=>x.e);
