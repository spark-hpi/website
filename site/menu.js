/* Phone menu: a modal dialog, so Escape, focus and the page behind it are handled by the browser. An item with data-sub opens its own list in the same menu
   (without this script it stays a plain link). */
(() => {
 const sheet = document.querySelector('.sheet'), open = document.querySelector('.site .menu');
 open.addEventListener('click', () => sheet.showModal());
 const main = sheet.querySelector('nav'), more = main.querySelector('[data-sub]'), sub = document.getElementById(more.dataset.sub), back = sub.querySelector('.back');
 const show = on => { main.hidden = on; sub.hidden = !on; more.setAttribute('aria-expanded', on); };
 // the focus goes along; a ring round an item is for the keyboard, after a tap (detail above 0) the list or the menu itself takes it
 const leave = e => { show(false); (e.detail ? sheet : more).focus(); }; sub.tabIndex = -1;
 more.setAttribute('role', 'button'); more.setAttribute('aria-controls', sub.id); show(false);
 more.addEventListener('click', e => { e.preventDefault(); show(true); (e.detail ? sub : back).focus(); }); more.addEventListener('keydown', e => e.key === ' ' && (e.preventDefault(), more.click()));
 back.addEventListener('click', leave);
 // Escape, and the back gesture of Android, go one level up first
 sheet.addEventListener('cancel', e => { if (!sub.hidden) { e.preventDefault(); leave(e); } }); sheet.addEventListener('close', () => show(false));
 // a link to another page leaves the menu open until that page is there, otherwise this one flashes up in between (Vadim, 28.12.)
 sheet.addEventListener('click', e => { const a = e.target.closest('a, button'); if (a && a !== more && a !== back && !(a.href && a.href.split('#')[0] !== location.href.split('#')[0])) sheet.close(); });
 addEventListener('pageshow', e => e.persisted && sheet.close());
 matchMedia('(min-width: 1001px)').addEventListener('change', e => e.matches && sheet.close());
})();
