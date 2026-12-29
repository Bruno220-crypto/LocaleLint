// UI text is generated from a single state. All imported strings are escaped.
;(function () {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const art = {
    lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4.3 2.7C12 12.4 12 13 12 14m0 3h.01"/>',
    file: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8Zm0 0v5h5M9 12h6m-6 4h6"/>',
    up: '<path d="M12 16V3m-5 5 5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
    down: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
    error: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5M12 16h.01"/>',
    warning: '<path d="M10.4 4.5a1.85 1.85 0 0 1 3.2 0L22 18.2a1.9 1.9 0 0 1-1.6 2.8H3.6A1.9 1.9 0 0 1 2 18.2ZM12 10v4m0 3h.01"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/>',
    right: '<path d="m9 6 6 6-6 6"/>',
    left: '<path d="m15 6-6 6 6 6"/>',
    check: '<path d="m5 12 4 4 10-10"/>',
    undo: '<path d="m8 5-5 5 5 5M3 10h11a6 6 0 0 1 6 6v3"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>',
    plus: '<path d="M5 12h14M12 5v14"/>',
    globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
    code: '<path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2"/>',
  };
  const icon = name => `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${art[name]}</svg>`;
  const project = 'https://github.com/Bruno220-crypto/LocaleLint';
  const requested = new URLSearchParams(location.search).get('lang');
  let lang = ['de', 'en'].includes(requested) ? requested
    : location.protocol === 'file:' || /^de\b/i.test(navigator.language) ? 'de' : 'en';
  const t = (de, en) => lang === 'de' ? de : en;
  let report, filename, isDemo, filter, locale, query, selected, matches, page, lastDownload;
  let history = [];
  let draft = null;
  let timer;
  const perPage = 50;
  const lineName = n => t('Zeile ', 'Line ') + n;
  const plural = (n, de, en) => n + ' ' + t(de[n === 1 ? 0 : 1], en[n === 1 ? 0 : 1]);
  const total = () => report.rows.length - 1;
  const cell = item => report.rows[item.row][item.col] ?? '';
  const src = item => report.rows[item.row][report.sourceIndex] ?? '';
  const current = () => report.issues[selected];
  const mark = value => esc(value).replace(/\{\w+(?::\w+)?\}/g, token => '<code>' + token + '</code>');
  const filenameBase = () => filename.replace(/\.csv$/i, '') || 'table';

  function language(code) {
    try { return new Intl.DisplayNames([lang], { type: 'language' }).of(code.replace(/_/g, '-')) || code; }
    catch { return code; }
  }

  function flag(code) {
    const id = code.toLowerCase().split(/[-_]/)[0];
    return ['de', 'fr', 'es', 'it', 'nl', 'pl', 'ja', 'uk'].includes(id)
      ? `<span class="flag ${id}" aria-hidden="true"></span>` : icon('globe');
  }

  function description(i) {
    const mismatch = [
      i.missing?.length && t('Es fehlt ', 'Missing ') + i.missing?.join(', '),
      i.extra?.length && t('Unerwartet ist ', 'Unexpected ') + i.extra?.join(', '),
    ].filter(Boolean).join('. ') + '.';
    const details = {
      missing: [t('Übersetzung fehlt', 'Missing translation'), 'Ergänze die Übersetzung, falls die Standardsprache hier nicht ausreicht.'],
      source: [t('Ausgangstext fehlt', 'Missing source'), 'Trage den Originaltext aus dem Spiel ein.'],
      parameters: [
        !i.extra?.length ? t('Platzhalter fehlt', 'Missing placeholder') :
          !i.missing?.length ? t('Zusätzlicher Platzhalter', 'Extra placeholder') : t('Falscher Platzhalter', 'Wrong placeholder'),
        mismatch,
      ],
      'parameter-variant': [t('Format oder Anzahl prüfen', 'Check format or count'), mismatch],
      'duplicate-key': [t('Doppelter Schlüssel', 'Duplicate key'), 'Der Schlüssel steht bereits in Zeile ' + i.first + '. Wähle einen eindeutigen Schlüssel.'],
      'duplicate-source': [t('Doppelter Eintrag', 'Duplicate entry'), 'Gleicher Text und Kontext wie in Zeile ' + i.first + '. Prüfe, ob beide Einträge nötig sind.'],
      width: [t('Abweichende Spaltenzahl', 'Wrong field count'), 'Diese Zeile enthält ' + i.actual + ' statt ' + i.expected + ' Felder. Prüfe Kommas und Anführungszeichen.'],
      mixed: [t('Gemischte Platzhalter', 'Mixed placeholders'), 'Verwende pro Text entweder Namen oder Nummern.'],
      format: [t('Unbekanntes Format', 'Unknown format'), 'Prüfe das Format von ' + i.token + '.'],
      braces: [t('Klammern prüfen', 'Check braces'), 'Prüfe die geschweiften Klammern. Sind sie Teil des Textes oder eines Platzhalters?'],
      'entry-limit': [t('Zu viele Einträge', 'Too many entries'), 'Teile die Datei vor dem Upload in Tabellen mit höchstens 10.000 Einträgen auf.'],
      'file-size': [t('Dateigröße prüfen', 'Check file size'), 'Die Datei ist größer als 2 MB. Prüfe die Uploadgrenze.'],
      'empty-table': [t('Leere Tabelle', 'Empty table'), 'Füge mindestens einen Eintrag unter der Kopfzeile hinzu.'],
    };
    const [title, body] = details[i.code];
    return [title, t(body, i.message)];
  }

  function renderHeader() {
    document.documentElement.lang = lang;
    $('#options').innerHTML = `<span class="local">${icon('lock')}${t('Nur lokal', 'Local only')}</span>
      <div class="switch" aria-label="Language">
        <button data-act="de" aria-label="Deutsch" aria-pressed="${lang === 'de'}">DE</button>
        <button data-act="en" aria-label="English" aria-pressed="${lang === 'en'}">EN</button>
      </div>
      <button data-act="help" class="bare" aria-label="${t('Hilfe','Help')}" title="${t('Hilfe','Help')}">${icon('help')}</button>`;
    $('#overview').innerHTML = `<div class="summary"><h1>${t('Übersetzungen prüfen', 'Check translations')}</h1>
      <div class="file">${icon('file')}<strong dir="auto">${esc(filename)}</strong>
        ${isDemo ? '<span class="tag">Demo</span>' : ''}<span class="sep">·</span>
        ${plural(total(), ['Eintrag','Einträge'], ['entry','entries'])}<span class="sep">·</span>
        ${plural(report.locales.length, ['Sprache','Sprachen'], ['language','languages'])}
      </div></div>
      <div class="actions">
        <button class="btn" data-act="open">${icon('up')}${t('CSV öffnen','Open CSV')}</button>
        <button class="btn primary" data-act="export">${icon('down')}${t('Exportieren','Export')}</button>
      </div>`;
    $('#coverage').innerHTML = report.coverage.map(({locale: name, filled, total}, n) => {
      const percent = total ? Math.round(filled * 100 / total) : 0;
      const active = name === locale;
      return `<button class="meter" data-act="language" data-n="${n}" aria-pressed="${active}" title="${t('Nach Sprache filtern','Filter by language')}">
        <span class="meterRow">${flag(name)}<b>${esc(language(name))}</b>
          <span class="muted">${filled}/${total}</span><strong>${percent}%</strong>
        </span><span class="track"><span style="width:${percent}%"></span></span></button>`;
    }).join('') || `<div class="no-locales">${t('Keine Sprachspalten erkannt. Geprüft werden die Grundfelder.', 'No locale columns detected. Checking base fields only.')}</div>`;
    $('footer').innerHTML = `<span>LocaleLint 0.2.0</span><span>${isDemo
      ? t('Ziehe deine CSV-Datei in dieses Fenster, um sie zu prüfen.', 'Drop your CSV into this window to check it.')
      : t('Änderungen bleiben bis zum Export in diesem Fenster.', 'Changes stay in this window until you export.')}</span>
      <button class="link" data-act="demo">${t('Demo neu laden', 'Reload demo')}</button>`;
    const links = [
      ['', 'GitHub'],
      ['/blob/main/docs/CI.md', 'GitHub Action'],
      ['/releases/latest/download/LocaleLint.html', t('Offline-Version', 'Offline version')],
      ['/issues/new?template=feedback.yml', t('Feedback geben', 'Share feedback')],
    ];
    $('#resources').innerHTML = links.map(([path, label]) =>
      `<a href="${project}${path}" rel="noopener noreferrer" target="_blank">${label}</a>`
    ).join('');
    $('#drop').textContent = t('CSV hier ablegen', 'Drop your CSV here');
  }

  function renderTools() {
    const issues = report.issues.filter(i => !locale || i.locale === locale);
    const tabs = [['all', t('Alle','All')], ['error', t('Fehler','Errors')], ['warning', t('Hinweise','Warnings')]];
    $('#tools').innerHTML = `<div class="tabs">${tabs.map(([id,label]) => `<button data-act="filter" data-id="${id}" aria-pressed="${filter === id}">${label}
      <span class="${id}">${issues.filter(i => id === 'all' || id === i.severity).length}</span></button>`).join('')}</div>
      <div class="find">${icon('search')}<input type="search" id="search" value="${esc(query)}" placeholder="${t('Schlüssel oder Text suchen','Find a key or text')}" aria-label="${t('Suchen','Search')}"></div>
      ${locale ? `<button class="link clear" data-act="reset">${icon('close')}${t('Filter löschen','Clear filter')} · ${esc(locale)}</button>` : ''}`;
  }

  function renderList() {
    const search = query.trim().toLowerCase();
    matches = [];
    report.issues.forEach((i, id) => {
      if ((filter !== 'all' && i.severity !== filter) || (locale && locale !== i.locale)) return;
      if (search && ![i.key, i.locale, src(i), cell(i), i.code, description(i)[0]]
        .some(value => value.toLowerCase().includes(search))) return;
      matches.push(id);
    });
    if (!matches.includes(selected)) selected = matches[0];
    page = Math.max(0, Math.floor(matches.indexOf(selected) / perPage));
    const show = matches.slice(page * perPage, (page + 1) * perPage);
    const buttons = show.map(id => {
      const i = report.issues[id];
      return `<button class="item" data-act="select" data-n="${id}" aria-current="${selected === id}">
        <span class="severity ${i.severity}" aria-label="${i.severity}">${icon(i.severity)}</span>
        <span class="itemText"><b>${description(i)[0]}</b>
          <small><span dir="auto">${esc(i.key || (i.row ? src(i) : filename))}</span> · ${lineName(i.line)}</small></span>
        ${i.locale ? `<span class="chip">${esc(i.locale)}</span>` : ''}</button>`;
    });
    $('#items').innerHTML = (matches.length > perPage ? pager(page, Math.ceil(matches.length / perPage), 'page') : '') +
      (buttons.join('') || `<div class="nothing">${report.issues.length ? t('Keine Treffer','No matches') : t('Keine Befunde','No issues')}</div>`);
    const list = $('#items');
    const active = list.querySelector('[aria-current=true]');
    if (active) {
      if (active.offsetTop < list.scrollTop) list.scrollTop = active.offsetTop;
      else if (active.offsetTop + active.offsetHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = active.offsetTop + active.offsetHeight - list.clientHeight;
      }
    }
  }

  function pager(index, count, type) {
    return `<div class="pager"><span>${index+1} / ${count}</span>
      <button data-act="${type}-prev" aria-label="${t('Zurück','Previous')}" ${!index ? 'disabled' : ''}>${icon('left')}</button>
      <button data-act="${type}-next" aria-label="${t('Weiter','Next')}" ${index === count-1 ? 'disabled' : ''}>${icon('right')}</button></div>`;
  }

  function undoButton() {
    return `<button data-act="undo" class="link undo" ${history.length ? '' : 'disabled'}>${icon('undo')}${t('Rückgängig','Undo')}</button>`;
  }

  function renderEditor() {
    const i = current();
    if (!i) {
      const filtered = report.issues.length > 0;
      $('#editor').innerHTML = `<div class="empty"><span>${icon(filtered ? 'search' : 'check')}</span>
        <h2>${filtered ? t('Keine passenden Treffer','No matches') : t('Prüfung bestanden','Checks passed')}</h2>
        <p>${filtered ? t('Ändere deine Suche oder setze die Filter zurück.', 'Change your search or reset your filters.')
          : t('Die geprüften Felder sind unauffällig. Prüfe die Texte auch im Spiel.', 'No problems detected in the checked fields. Review the text in your game too.')}</p>
        <button data-act="${filtered ? 'reset' : 'csv'}" class="btn primary">${filtered ? t('Filter zurücksetzen','Reset filters') : t('CSV herunterladen','Download CSV')}</button>
        ${history.length ? undoButton() : ''}</div>`;
      return;
    }
    const [title, body] = description(i);
    const editable = i.col >= 0 && report.rows[i.row].length === report.rows[0].length;
    const hint = i.locale ? language(i.locale) : i.column;
    const text = draft ?? cell(i);
    const key = i.key || lineName(i.line);
    const sourceLabel = t('Ausgangstext', 'Source text');
    const context = report.rows[i.row][report.contextIndex];
    const noteIndex = report.rows[0].findIndex(x => x.trim().toLowerCase() === 'example');
    const note = report.rows[i.row][noteIndex];
    $('#editor').innerHTML = `<div class="rowHead">
      <div class="identifier">${icon('code')}<strong dir="auto">${esc(key)}</strong></div>
      ${pager(matches.indexOf(selected), matches.length, 'row')}
    </div>
    <div id="body">
      <div class="diagnosis ${i.severity}">${icon(i.severity)}<div><b>${title}</b><p>${mark(body)}</p>
        ${isDemo && i.key === 'gate.welcome' && i.code === 'parameters' && !history.length
          ? `<p>${t('Klicke unten auf + {Player_Name} und dann auf „Übernehmen“.', 'Click + {Player_Name} below, then choose “Apply change”.')}</p>` : ''}
      </div></div>
      ${i.row && i.col !== report.sourceIndex ? `<div class="label">${sourceLabel}
        <button data-act="copy" class="bare" title="${t('Text kopieren','Copy text')}" aria-label="${t('Ausgangstext kopieren','Copy source')}">${icon('copy')}</button></div>
        <div class="source" dir="auto">${mark(src(i)) || '–'}</div>` : ''}
      ${i.row && (context || note) ? `<div class="context" dir="auto">${esc([context, note].filter(Boolean).join(' · '))}</div>` : ''}
      ${editable ? `<label for="draft" class="label">${i.locale ? flag(i.locale) : ''}${esc(hint)}<span class="muted">${lineName(i.line)}</span></label>
        <textarea id="draft" dir="auto" lang="${esc(i.locale || lang)}" rows="2" placeholder="${t('Text eingeben …','Enter text …')}"></textarea>
        <div id="tokens"></div>` :
        `<p class="external">${t('Korrigiere die Struktur in der ursprünglichen CSV und öffne sie erneut.', 'Correct the original CSV structure and open the file again.')}</p>`}
    </div><div class="editFoot">${undoButton()}
      ${editable ? `<button class="btn primary" data-act="apply" title="Ctrl + Enter">${icon('check')}${t('Übernehmen', 'Apply change')}</button>` : ''}
    </div>`;
    if (editable) {
      $('#draft').value = text;
      updateInput();
    }
  }

  function updateInput() {
    const i = current();
    const value = $('#draft').value;
    $('[data-act=apply]').disabled = value === cell(i).replace(/\r\n?/g, '\n');
    const tokens = [...new Set(LocaleLint.parameters(src(i)).tokens)];
    $('#tokens').innerHTML = i.locale && tokens.length ? `<span>${t('Einfügen','Insert')}</span>` +
      tokens.map((token, n) => `<button class="insert" data-act="insert" data-n="${n}">${icon('plus')}${esc(token)}</button>`).join('') : '';
  }

  function render() {
    renderHeader();
    renderTools();
    renderList();
    renderEditor();
  }

  function reset() {
    filter = 'all';
    locale = query = '';
    selected = 0;
    draft = null;
    render();
  }

  function load(text, name, sample) {
    const result = LocaleLint.analyze(text);
    report = result;
    filename = name;
    isDemo = sample;
    history = [];
    lastDownload = null;
    reset();
  }

  function toast(message) {
    clearTimeout(timer);
    $('#notice').textContent = message;
    $('#notice').hidden = false;
    timer = setTimeout(() => { $('#notice').hidden = true; }, 3400);
  }

  function leaveDraft() {
    if (draft !== null && !$('[data-act=apply]')?.disabled &&
      !confirm(t('Die Eingabe wurde noch nicht übernommen. Verwerfen?', 'Discard your unapplied edit?'))) return false;
    draft = null;
    return true;
  }

  function unsaved() {
    return (draft !== null && !$('[data-act=apply]')?.disabled)
      || (lastDownload === null ? history.length > 0 : lastDownload !== serialize());
  }

  function replaceable() {
    return !unsaved() || confirm(t('Änderungen sind noch nicht exportiert. Datei trotzdem wechseln?',
      'You have unexported changes. Switch files anyway?'));
  }

  function serialize() { return LocaleCSV.stringify(report.rows, report); }

  function edit(row, col, value, undo = false) {
    const previous = report.rows[row][col];
    const candidates = matches.map(id => report.issues[id]);
    const following = candidates[candidates.indexOf(current()) + 1];
    const data = report.rows.slice();
    data[row] = data[row].slice();
    data[row][col] = value;
    const next = LocaleLint.analyze(LocaleCSV.stringify(data, report));
    if (undo) history.pop();
    else history.push({ row, col, value: previous });
    draft = null;
    report = next;
    selected = report.issues.findIndex(item => item.row === row && item.col === col);
    if (selected === -1 && following) {
      selected = report.issues.findIndex(item => item.row === following.row && item.col === following.col);
    }
    render();
    toast(undo ? t('Änderung rückgängig gemacht.', 'Change undone.') : t('Änderung übernommen.', 'Change applied.'));
  }

  function insert(n) {
    const input = $('#draft');
    const token = [...new Set(LocaleLint.parameters(src(current())).tokens)][n];
    let start = input.selectionStart;
    let end = input.selectionEnd;
    let value = token;
    // With no cursor set, offer a useful default for the most common typo.
    if (start === end && (start === input.value.length || start === 0)) {
      const wrong = current().extra?.[0];
      if (wrong && input.value.includes(wrong)) {
        start = input.value.indexOf(wrong);
        end = start + wrong.length;
      } else if (current().missing?.includes(token)) {
        start = end = input.value.search(/[.!?…]*\s*$/);
        if (start > 0 && !/\s/.test(input.value[start - 1])) value = ' ' + token;
      }
    }
    input.setRangeText(value, start, end, 'end');
    input.focus();
    draft = input.value;
    updateInput();
  }

  function dialog(title, html) {
    const modal = $('#modal');
    modal.innerHTML = `<div class="rowHead"><h2 id="modalHeading">${esc(title)}</h2>
      <button class="bare" data-act="close" aria-label="${t('Schließen','Close')}">${icon('close')}</button></div>${html}`;
    modal.showModal();
  }

  function help() {
    dialog(t('LocaleLint verwenden','Using LocaleLint'), t(
      `<p>Exportiere deine Übersetzungstabelle aus Roblox als UTF-8-CSV. Ziehe die Datei ins Fenster oder wähle <b>CSV öffnen</b>.</p>
      <p>Die Kopfzeile braucht <code>Source</code>. <code>Key</code>, <code>Context</code> und <code>Example</code> sind optional. Sprachspalten heißen z. B. <code>de</code> und <code>es-MX</code>.</p>
      <p>Klicke auf eine Sprache, um zu filtern. Der Balken zeigt, wie viele Felder ausgefüllt sind. Kontext und Beispiele stehen unter dem Ausgangstext.</p>
      <p>Wähle eine Fundstelle, ändere den Text und drücke <b>Strg + Enter</b>. Exportiere vor dem Schließen eine neue CSV. Prüfe die Änderungen vor dem Hochladen in Roblox. Eine leere Übersetzung kann einen früheren Text löschen.</p>
      <p>Deine Daten bleiben auf diesem Gerät. Die App speichert keine Kopie.</p>`,
      `<p>Export your Roblox localization table as a UTF-8 CSV. Drop the file here or choose <b>Open CSV</b>.</p>
      <p>The header must include <code>Source</code>. <code>Key</code>, <code>Context</code> and <code>Example</code> are optional. Use locale headers like <code>de</code> and <code>es-MX</code>.</p>
      <p>Select a language to filter. Bars show filled fields. Context and examples appear below the source.</p>
      <p>Choose an issue, edit the cell and press <b>Ctrl + Enter</b>. Export a new CSV before closing. Review changes before uploading to Roblox. Empty translations can delete earlier text.</p>
      <p>Files stay on your device. The app does not store a copy.</p>`));
  }

  function exportMenu() {
    if (draft !== null && !$('[data-act=apply]')?.disabled) {
      toast(t('Übernimm zuerst deine Eingabe.', 'Apply your edit before exporting.'));
      $('#draft').focus();
      return;
    }
    dialog(t('Exportieren','Export'), `<p>${esc(filename)} · ${report.issues.length} ${t('offene Fundstellen','remaining issues')}</p>
      <button class="exportOption" data-act="csv">${icon('file')}<span><b>${t('CSV-Kopie speichern','Save CSV copy')}</b>
      <small>${esc(filenameBase())}.checked.csv</small></span>${icon('down')}</button>
      <button class="exportOption" data-act="json">${icon('code')}<span><b>${t('Prüfbericht als JSON','JSON report')}</b>
      <small>${esc(filenameBase())}.report.json</small></span>${icon('down')}</button>
      <p>${t('Alle Sprachen und Zeilen werden exportiert. Das Original bleibt unverändert.', 'Exports include all languages and rows. The original file stays unchanged.')}</p>`);
  }

  function download(kind) {
    const csv = kind === 'csv';
    const { coverage, issues } = report;
    const errors = issues.filter(i => i.severity === 'error').length;
    const content = csv ? serialize() : JSON.stringify({
      entries: total(), errors, warnings: issues.length - errors, coverage, issues,
    }, null, 2);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: csv ? 'text/csv;charset=utf-8' : 'application/json' }));
    a.download = filenameBase() + (csv ? '.checked.csv' : '.report.json');
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    if (csv) lastDownload = content;
    $('#modal').close();
  }

  let loadId = 0;
  async function openFile(file) {
    if (!file) return;
    const id = ++loadId;
    try {
      if (file.size > 8 * 1024 * 1024) throw Error(t('Der Editor öffnet Dateien bis 8 MiB.', 'The editor accepts files up to 8 MiB.'));
      const bytes = await file.arrayBuffer();
      if (id !== loadId) return;
      const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
      if (replaceable()) load(text, file.name, false);
    } catch (e) {
      dialog(t('Datei nicht geöffnet','Unable to open file'),
        `<p>${esc(file.name)} ${e.line ? ' · ' + lineName(e.line) : ''}</p>
        <p>${esc(e.message)}</p><p>${t('Nutze UTF-8, Kommas und eine Kopfzeile mit Source.', 'Use UTF-8, commas and a header with Source.')}</p>`);
    }
  }

  document.addEventListener('click', async event => {
    const button = event.target.closest('button[data-act]');
    if (!button || button.disabled) return;
    const { act, id, n } = button.dataset;
    switch (act) {
      case 'de': case 'en': lang = act; render(); return;
      case 'open': $('#upload').click(); return;
      case 'help': help(); return;
      case 'demo': if (replaceable()) { loadId++; load(demo, 'skyport.csv', true); } return;
      case 'export': exportMenu(); return;
      case 'csv': case 'json': download(act); return;
      case 'close': $('#modal').close(); return;
      case 'insert': insert(Number(n)); return;
      case 'copy':
        try {
          await navigator.clipboard.writeText(src(current()));
          toast(t('Ausgangstext kopiert.', 'Source copied.'));
        } catch {
          const range = document.createRange();
          range.selectNodeContents($('.source'));
          window.getSelection().removeAllRanges();
          window.getSelection().addRange(range);
          toast(t('Jetzt mit Strg + C kopieren.', 'Use Ctrl + C to copy.'));
        }
        return;
      case 'apply': edit(current().row, current().col, $('#draft').value); return;
    }
    if (!leaveDraft()) return;
    const position = matches.indexOf(selected);
    switch (act) {
      case 'undo': {
        const last = history.at(-1);
        if (last) edit(last.row, last.col, last.value, true);
        return;
      }
      case 'reset': reset(); return;
      case 'filter': filter = id; selected = undefined; break;
      case 'language':
        locale = locale === report.locales[n] ? '' : report.locales[n];
        selected = undefined;
        break;
      case 'select': selected = Number(n); break;
      case 'page-prev': selected = matches[(page - 1) * perPage]; break;
      case 'page-next': selected = matches[(page + 1) * perPage]; break;
      case 'row-prev': selected = matches[position - 1]; break;
      case 'row-next': selected = matches[position + 1]; break;
    }
    render();
    if (act === 'select' && matchMedia('(max-width: 760px)').matches) {
      $('#editor').scrollIntoView({block: 'nearest'});
    }
    if (event.detail === 0) {
      const replacement = [...document.querySelectorAll('button[data-act]')].find(
        b => b.dataset.act === act && b.dataset.id === id && b.dataset.n === n);
      if (replacement && !replacement.disabled) replacement.focus({ preventScroll: true });
    }
  });

  document.addEventListener('input', event => {
    if (event.target.id === 'draft') {
      draft = event.target.value;
      updateInput();
    } else if (event.target.id === 'search') {
      if (!leaveDraft()) { event.target.value = query; return; }
      query = event.target.value;
      renderList();
      renderEditor();
    }
  });
  document.addEventListener('keydown', event => {
    if (event.target.id === 'draft' && event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      $('[data-act=apply]').click();
    }
  });
  $('#upload').addEventListener('change', event => {
    const file = event.target.files[0];
    event.target.value = '';
    openFile(file);
  });
  window.addEventListener('dragover', e => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    $('#drop').hidden = false;
  });
  window.addEventListener('dragleave', e => { if (!e.relatedTarget) $('#drop').hidden = true; });
  window.addEventListener('drop', e => {
    e.preventDefault();
    $('#drop').hidden = true;
    if (!$('#modal').open) openFile(e.dataTransfer.files[0]);
  });
  window.addEventListener('beforeunload', e => {
    if (unsaved()) { e.preventDefault(); e.returnValue = true; }
  });
  load(demo, 'skyport.csv', true);
})();
