/* 棋牌页统一页脚声明：纯娱乐、无现金交易。所有麻将/棋类/纸牌页面共用，改文案只改这里。 */
(function () {
  var TEXT = '本站所有棋牌、麻将、纸牌玩法均为纯娱乐的规则演示与 AI 对弈：不涉及现金交易、充值、提现、抽奖或实物奖品兑换，不提供任何赌博功能。未成年人请在监护人指导下使用。';
  function mount() {
    if (document.querySelector('.qipai-notice')) return;
    var tip = document.createElement('div');
    tip.className = 'qipai-notice';
    tip.setAttribute('role', 'note');
    tip.style.cssText = 'max-width:900px;margin:18px auto 8px;padding:10px 14px;font-size:12px;line-height:1.7;color:#b09a72;text-align:center;border-top:1px solid rgba(212,168,75,.2)';
    tip.appendChild(document.createTextNode(TEXT));
    tip.appendChild(document.createElement('br'));
    var a1 = document.createElement('a'); a1.href = 'terms.html'; a1.textContent = '用户协议'; a1.style.color = '#d4a84b';
    var a2 = document.createElement('a'); a2.href = 'privacy.html'; a2.textContent = '隐私政策'; a2.style.color = '#d4a84b';
    tip.appendChild(a1); tip.appendChild(document.createTextNode(' · ')); tip.appendChild(a2);
    document.body.appendChild(tip);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();