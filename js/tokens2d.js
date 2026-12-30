// Names under the tokens, for the DM map and the phones. They stay the same size
// on screen however far the map is zoomed out, and never sit on top of each other.
// list: [{ x, y, r, name, first }] in canvas pixels, `first` gets its place before the rest
function drawTokenNames(ctx, list) {
  var shown = ctx.canvas.clientWidth, k = shown ? ctx.canvas.width / shown : 1, px = 14 * k, taken = [];
  ctx.save();
  ctx.font = '700 ' + px + 'px "Alegreya Sans", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = 4 * k; ctx.strokeStyle = 'rgba(10,8,6,0.9)'; ctx.fillStyle = '#fff';
  list.slice().sort(function(a, b) { return (b.first ? 1 : 0) - (a.first ? 1 : 0); }).forEach(function(t) {
    var w = ctx.measureText(t.name).width / 2 + 3 * k, x = Math.max(w, Math.min(ctx.canvas.width - w, t.x));
    [t.y + t.r + px * 0.75, t.y - t.r - px * 0.75].some(function(y) {
      if (y < px / 2 || y > ctx.canvas.height - px / 2 || taken.some(function(b) { return Math.abs(b.x - x) < b.w + w && Math.abs(b.y - y) < px; })) return false;
      taken.push({ x: x, y: y, w: w }); ctx.strokeText(t.name, x, y); ctx.fillText(t.name, x, y); return true;
    });
  });
  ctx.restore();
}
// A cross over someone who is down
function drawFallen(ctx, x, y, r) {
  ctx.beginPath(); ctx.moveTo(x - r * 0.4, y - r * 0.4); ctx.lineTo(x + r * 0.4, y + r * 0.4); ctx.moveTo(x + r * 0.4, y - r * 0.4); ctx.lineTo(x - r * 0.4, y + r * 0.4);
  ctx.lineWidth = Math.max(2, r * 0.16); ctx.strokeStyle = '#a8a098'; ctx.stroke();
}
