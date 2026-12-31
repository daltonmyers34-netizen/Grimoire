// ============================================================
// MONSTER AUTOCOMPLETE
// ============================================================
// acSelectedIdx declared in app.js

function monsterAutocomplete(val) {
  const dd = document.getElementById('ac-dropdown');
  acSelectedIdx = -1;
  if (!val || val.length < 2) { dd.classList.remove('open'); return; }
  const q = countedName(val).name.toLowerCase();
  const matches = MONSTER_DB.filter(m => m.name.toLowerCase().includes(q)).slice(0, 10);
  if (!matches.length) { dd.classList.remove('open'); return; }
  dd.innerHTML = matches.map((m,i) => {
    return `<div class="autocomplete-item" data-idx="${i}" onmousedown="selectMonster(${JSON.stringify(m).replace(/"/g,'&quot;')})">
      <span class="autocomplete-item-name">${m.name}</span>
      <span class="autocomplete-item-meta">CR ${m.cr}, ${m.hp} HP, AC ${m.ac}</span>
    </div>`;
  }).join('');
  dd.classList.add('open');
}

function selectMonster(m) {
  const n = countedName(document.getElementById('new-name').value).n; if (n) document.getElementById('new-count').value = n; // "3 wol", then a tap
  document.getElementById('new-name').value = m.name;
  document.getElementById('new-hp').value = m.hp; setTimeout(renderOdds);
  document.getElementById('new-ac').value = m.ac;
  document.getElementById('new-init').value = Math.floor(Math.random()*20)+1+(m.init||0);
  document.getElementById('new-type').value = 'enemy';
  document.getElementById('ac-dropdown').classList.remove('open');
}

// BUG FIX: Added Enter key support to select highlighted item
function acKeyNav(e) {
  const dd = document.getElementById('ac-dropdown');
  const items = dd.classList.contains('open') ? dd.querySelectorAll('.autocomplete-item') : [];
  if (!items.length) { if (e.key === 'Enter') { e.preventDefault(); addCombatant(); } return; }
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    acSelectedIdx = Math.min(acSelectedIdx+1, items.length-1);
    items.forEach((el,i) => el.style.background = i===acSelectedIdx ? 'var(--line)':'');
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    acSelectedIdx = Math.max(acSelectedIdx-1, 0);
    items.forEach((el,i) => el.style.background = i===acSelectedIdx ? 'var(--line)':'');
  } else if (e.key === 'Enter') {
    e.preventDefault();
    items[Math.max(0, acSelectedIdx)].dispatchEvent(new Event('mousedown'));
  } else if (e.key === 'Escape') {
    dd.classList.remove('open');
  }
}

document.addEventListener('click', e => {
  const dd = document.getElementById('ac-dropdown');
  if (dd && !dd.closest('.autocomplete-wrap').contains(e.target)) dd.classList.remove('open');
});

// DOMContentLoaded init moved to app.js
