/* 品牌字體慢一點載入：先用手機內建字體把內容顯示出來，不讓字體擋住畫面 */
(l => { l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;700&family=Noto+Serif+TC:wght@700&display=swap'; document.head.append(l); })(document.createElement('link'));
