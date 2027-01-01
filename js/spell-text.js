// What a spell says, for the DM's Find and the phones. The text (SRD 5.1, CC-BY-4.0) is only fetched
// the first time somebody asks to read one.
var _spellText = null;
function readSpell(name) {
  _spellText = _spellText || fetch('js/data/spell-text.json').then(function(r) { return r.json(); }).catch(function() { _spellText = null; return {}; });
  return _spellText.then(function(all) {
    var n = String(name || '').toLowerCase().trim(), hit = Object.keys(all).find(function(k) { return k.toLowerCase() === n; }) ||
      Object.keys(all).find(function(k) { return k.length > 4 && n.endsWith("'s " + k.toLowerCase()); }); // "Tasha's Hideous Laughter"
    return hit && all[hit].t ? all[hit] : typeof moreSpellText === 'function' ? moreSpellText(name) : null;
  });
}
function spellTextHTML(s) {
  var e = function(x) { return String(x).replace(/[&<>"]/g, function(c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var fact = function(k, v) { return '<div><b>' + k + '</b> ' + e(v) + '</div>'; }, rows = [], out = '';
  var flush = function() { if (rows.length) out += '<table>' + rows.map(function(r, i) { return '<tr>' + r.map(function(c) { return i ? '<td>' + c + '</td>' : '<th>' + c + '</th>'; }).join('') + '</tr>'; }).join('') + '</table>'; rows = []; };
  s.t.split('\n').forEach(function(l) {
    l = l.trim(); if (!l) return;
    if (l[0] === '|') { if (!/^[|\s:-]+$/.test(l)) rows.push(l.replace(/^\||\|$/g, '').split('|').map(function(c) { return e(c.trim()); })); return; }
    flush(); out += '<p>' + e(l.replace(/^[-*] /, '')) + '</p>';
  });
  flush();
  return '<div class="spell-text"><div class="spell-facts">' + (s.c ? fact('Takes', s.c.toLowerCase() + (s.q ? ', or as a ritual' : '')) : '') + fact('Reaches', s.r.toLowerCase()) + fact('Lasts', s.d.toLowerCase()) + (s.m ? fact('Needs', s.m) : '') + '</div>' + out + (s.h ? '<p><b>With a bigger slot.</b> ' + e(s.h) + '</p>' : '') + '</div>';
}
