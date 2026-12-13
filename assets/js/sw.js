/* 只干一件事：点工具栏上的金 logo，就开一个新标签页。
   有这个文件 + manifest 里的 action，扩展图标才会出现在工具栏上。 */
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL('index.html') });
});

/* 装好/更新后顺手把新标签页打开一次，省得用户找不到 */
chrome.runtime.onInstalled.addListener(details => {
  if (details.reason === 'install') {
    chrome.tabs.create({ url: chrome.runtime.getURL('index.html') });
  }
});