// ============================================================
// DICE — the DM's private roller, behind "Dice" in the top bar.
// Players never use this: they roll real dice.
// ============================================================
function toggleAdvantage() { setDiceMode(diceAdvMode === 'adv' ? 'normal' : 'adv'); }
function toggleDisadvantage() { setDiceMode(diceAdvMode === 'dis' ? 'normal' : 'dis'); }
function setDiceMode(m) {
  diceAdvMode = m;
  document.getElementById('adv-btn').className = 'adv-btn' + (m === 'adv' ? ' active-adv' : '');
  document.getElementById('dis-btn').className = 'adv-btn' + (m === 'dis' ? ' active-dis' : '');
}
function rollDie(sides) {
  const mod = parseInt(document.getElementById('dice-mod').value) || 0;
  const count = Math.min(20, Math.max(1, parseInt(document.getElementById('dice-count').value) || 1));
  const one = () => 1 + Math.floor(Math.random() * sides), plus = mod ? (mod > 0 ? ' + ' : ' \u2212 ') + Math.abs(mod) : '';
  let total, detail, crit = false, fumble = false;
  if (sides === 20 && count === 1) {
    const r = diceAdvMode === 'normal' ? [one()] : [one(), one()];
    const kept = diceAdvMode === 'dis' ? Math.min(...r) : Math.max(...r);
    total = kept + mod; crit = kept === 20; fumble = kept === 1;
    detail = (r.length > 1 ? 'd20: ' + r.join(' and ') + ', kept ' + kept : 'd20: ' + kept) + plus + (crit ? '. Natural 20' : fumble ? '. Natural 1' : '');
  } else {
    const r = Array.from({ length: count }, one);
    total = r.reduce((a, b) => a + b, 0) + mod;
    detail = count + 'd' + sides + ': ' + r.join(' + ') + plus;
  }
  const big = document.getElementById('dice-result-big');
  big.className = crit ? 'crit' : fumble ? 'fumble' : ''; big.textContent = total;
  document.getElementById('dice-result-detail').textContent = detail;
  diceHistory.unshift({ total, detail });
  diceHistory = diceHistory.slice(0, 20);
  document.getElementById('dice-history').innerHTML = diceHistory.slice(1).map(h => '<div><b>' + h.total + '</b> &nbsp;' + h.detail + '</div>').join('');
}
