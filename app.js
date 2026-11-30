/* VernetO Académico — app del equipo (directores y docentes) */
(function () {
  'use strict';
  var API = self.MP_API, APP = self.APP_ALUMNO;
  var $ = function (id) { return document.getElementById(id); };
  var K = '', D = null, SEC = 'rev', EST = null;
  try {
    var q = new URLSearchParams(location.search).get('t');
    if (q) { localStorage.setItem('va_token', q); history.replaceState(null, '', location.pathname); }
    K = q || localStorage.getItem('va_token') || '';
  } catch (e) { K = new URLSearchParams(location.search).get('t') || ''; }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function enviar(body) {
    body.k = K;
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); }).then(function (d) { if (!d.ok) throw new Error(d.error || 'No se pudo completar.'); return d; });
  }
  function chip(e) {
    var c = { Aprobado: 'ok', 'En curso': 'cur', 'Por revisar': 'cur', Rehacer: 'mal' }[e] || 'pen';
    return '<span class="est est-' + c + '">' + esc(e || 'Pendiente') + '</span>';
  }
  var TONO = { Verde: '#6ADC8B', Azul: '#99E5FF', Rojo: '#F99B9B', Violeta: '#B5A6F5' };
  var GRUPOS = ['Estudiantes', 'OnlineAM', 'OnlinePM', 'Presencial', 'Asociado Activo', 'Asociado Libre', 'Docentes', 'Todos'];

  function cargar() {
    if (!K) { $('vista').innerHTML = '<div class="card"><h3>Enlace personal</h3><p>Abre el enlace personal que te envió la dirección. Después de abrirlo una vez, puedes instalar la app y entrar directamente.</p></div>'; return; }
    enviar({ a: 'acadInicio' }).then(function (d) {
      D = d; $('yo').textContent = d.yo.nombre + ' · ' + (d.yo.director ? 'Dirección' : 'Equipo docente');
      pintar();
    }).catch(function (e) {
      $('vista').innerHTML = '<div class="aviso bad">' + esc(e.message) + '</div><button class="btn sec" id="reint">Reintentar</button>';
      $('reint').onclick = function () { $('vista').innerHTML = '<div class="vacio">Cargando…</div>'; cargar(); };
    });
  }
  function pintarTabs() {
    var t = $('tabs'), n = D.porRevisar.length;
    var secs = [['rev', 'Por revisar' + (n ? '<span class="n">' + n + '</span>' : '')], ['est', 'Estudiantes'], ['avi', 'Avisos']];
    if (D.yo.director) secs.push(['como', 'Ver como']);
    t.classList.remove('oculto');
    t.innerHTML = secs.map(function (s) { return '<button data-s="' + s[0] + '" class="' + (SEC === s[0] ? 'on' : '') + '">' + s[1] + '</button>'; }).join('');
    t.querySelectorAll('button').forEach(function (b) { b.onclick = function () { SEC = b.getAttribute('data-s'); EST = null; pintar(); window.scrollTo(0, 0); }; });
  }
  function pintar() {
    pintarTabs();
    var h = '';
    if (SEC === 'rev') h = vistaRevisar();
    else if (SEC === 'est') h = EST ? vistaEstudiante() : vistaEstudiantes();
    else if (SEC === 'avi') h = vistaAvisos();
    else if (SEC === 'como') h = vistaComo();
    $('vista').innerHTML = h;
    enlazar();
  }

  // ---------------------------------------------------------------- entregas por revisar
  function tarjetaEntrega(x, conAcciones) {
    var h = '<div class="card" data-fila="' + x.fila + '"><div class="fila" style="padding-top:0"><div class="l"><h3>' + esc(x.trabajo || x.id) + '</h3>' +
      '<div class="small muted">' + esc(x.nombre) + ' · entregado el ' + esc(x.fecha) + '</div></div>' + chip(x.estado) + '</div>';
    if (x.archivos.length) h += '<div class="small" style="margin-top:6px">' + x.archivos.map(function (a) { return '📄 <a href="' + esc(a.url) + '" target="_blank" rel="noopener">' + esc(a.nombre) + '</a>'; }).join('<br>') + '</div>';
    if (x.video) h += '<div class="small" style="margin-top:6px">🎬 <a href="' + esc(x.video) + '" target="_blank" rel="noopener">Video en YouTube</a></div>';
    if (x.nota && x.estado !== 'Por revisar') h += '<div class="small muted" style="margin-top:6px">Nota: ' + esc(x.nota) + '</div>';
    if (x.equipo) h += '<div class="small equipo">' + esc(x.equipo) + '</div>';
    if (conAcciones && x.estado === 'Por revisar') {
      h += '<label class="small">Nota (opcional para aprobar; necesaria para rehacer)<textarea data-nota="' + x.fila + '" placeholder="Comentario para el estudiante o para la dirección"></textarea></label><div class="acciones">';
      if (D.yo.director) h += '<button class="btn ok" data-aprobar="' + x.fila + '">Aprobado</button><button class="btn mal" data-rehacer="' + x.fila + '">Rehacer</button>';
      h += '<button class="btn sec" data-revise="' + x.fila + '">Lo revisé</button></div><div class="small" data-msj="' + x.fila + '"></div>';
    }
    return h + '</div>';
  }
  function vistaRevisar() {
    var h = '<div class="card"><div class="small">' + (D.yo.director
      ? 'Entregas que llegaron desde la app. «Aprobado» las aprueba y avisa al estudiante; «Rehacer» las devuelve con tu nota. «Lo revisé» deja tu comentario para la dirección.'
      : 'Entregas que llegaron desde la app. Puedes abrir los archivos y dejar «Lo revisé» con tu comentario: la dirección recibe el aviso. La aprobación la hace la dirección.') + '</div></div>';
    if (!D.porRevisar.length) h += '<div class="card"><div class="vacio">No hay entregas por revisar.</div></div>';
    h += D.porRevisar.map(function (x) { return tarjetaEntrega(x, true); }).join('');
    if (D.recientes.length) h += '<div class="card"><h2>Revisadas recientemente</h2>' + D.recientes.map(function (x) {
      return '<div class="fila"><div class="l"><b>' + esc(x.nombre) + '</b><div class="small muted">' + esc(x.trabajo) + ' · ' + esc(x.revision || x.fecha) + '</div></div>' + chip(x.estado) + '</div>';
    }).join('') + '</div>';
    return h;
  }

  // ---------------------------------------------------------------- estudiantes
  function vistaEstudiantes() {
    if (!D.estudiantes.length) return '<div class="card"><div class="vacio">No hay estudiantes en el seguimiento.</div></div>';
    return '<div class="card"><input id="buscar" placeholder="Buscar por nombre o código"><div id="lista" style="margin-top:8px">' + listaEst('') + '</div></div>';
  }
  function listaEst(f) {
    f = f.toLowerCase();
    return D.estudiantes.filter(function (e) { return !f || (e.nombre + ' ' + e.codigo).toLowerCase().indexOf(f) >= 0; }).map(function (e) {
      return '<div class="estu" data-est="' + esc(e.codigo) + '"><div><b>' + esc(e.nombre) + '</b><div class="small muted">' + esc(e.codigo) + ' · ' + esc(e.grupo || '—') +
        (e.nivel ? ' · Nivel ' + esc(e.nivel) : '') + (e.semestre ? ' · ' + esc(e.semestre) : '') + '</div></div>' +
        (e.pendientes ? '<span class="est est-cur">' + e.pendientes + ' por revisar</span>' : '<span class="muted">›</span>') + '</div>';
    }).join('') || '<div class="vacio">Sin resultados.</div>';
  }
  function vistaEstudiante() {
    var e = EST.persona, a = EST.ac;
    if (!a) return '<button class="volver" id="volver">‹ Volver</button><div class="card"><div class="vacio">Cargando…</div></div>';
    var h = '<button class="volver" id="volver">‹ Volver a la lista</button><div class="card"><h3>' + esc(e.nombre) + '</h3><div class="small muted">' + esc(e.codigo) + ' · ' + esc(e.grupo || '—') +
      (e.semestre ? ' · Semestre en curso: ' + esc(e.semestre) : '') + '</div>' +
      (a.legajo ? '<div style="margin-top:8px"><a href="' + esc(a.legajo) + '" target="_blank" rel="noopener">Abrir su legajo</a></div>' : '<div class="small muted" style="margin-top:8px">Sin legajo vinculado.</div>') +
      '<div class="acciones"><button class="btn sec" data-avisar="' + esc(e.codigo) + '">Enviarle un aviso</button>' + (D.yo.director ? '<button class="btn sec" data-ver="' + esc(e.codigo) + '">Ver su app</button>' : '') + '</div></div>';
    h += '<div class="card"><h2>Semestres</h2>' + a.semestres.map(function (s) {
      return '<div class="sem" style="border-color:' + (TONO[s.color] || '#ccc') + '"><b>' + esc(s.color) + '</b> <span class="small muted">' + (s.cursado ? 'Cursado ' + esc(s.cursado) : 'Sin cursar') + '</span>' +
        s.modulos.map(function (m) { return '<div class="fila"><div class="l small">' + esc(m.cod) + '. ' + esc(m.nombre) + '</div>' + chip(m.estado) + '</div>'; }).join('') + '</div>';
    }).join('') + '</div>';
    var bloque = function (titulo, l, pre) {
      return '<div class="card"><h2>' + titulo + '</h2>' + l.map(function (x) {
        return '<div class="fila"><div class="l small">' + (pre ? pre(x) : '') + '<b>' + esc(x.nombre) + '</b>' + (x.fecha ? '<div class="muted">Fecha: ' + esc(x.fecha) + '</div>' : '') +
          (x.entrega ? '<div class="muted">Entrega: ' + esc(x.entrega.estado) + ' · ' + esc(x.entrega.fecha) + '</div>' : '') + '</div>' + chip(x.estado) + '</div>';
      }).join('') + '</div>';
    };
    h += bloque('Trabajos escritos', a.trabajos, function (x) { return esc(x.color) + ' · '; });
    h += bloque('Prácticas supervisadas', a.practicas, function (x) { return 'Nivel ' + x.nivel + ' · ' + esc(x.rol) + ' · '; });
    h += bloque('Acreditación del rol', a.acreditaciones, function (x) { return 'Nivel ' + x.nivel + ' · ' + esc(x.rol) + ' · '; });
    h += bloque('Tesis y pasantías', (a.pasantia ? [a.pasantia] : []).concat(a.tesis));
    if (a.entregas.length) h += '<div class="card"><h2>Historial de entregas</h2></div>' + a.entregas.map(function (x) { return tarjetaEntrega(x, true); }).join('');
    return h;
  }
  function abrirEstudiante(cod) {
    var p = D.estudiantes.filter(function (e) { return e.codigo === cod; })[0]; if (!p) return;
    EST = { persona: p, ac: null }; pintar(); window.scrollTo(0, 0);
    enviar({ a: 'acadEstudiante', c: cod }).then(function (d) { if (EST && EST.persona.codigo === cod) { EST.ac = d.academico; pintar(); } })
      .catch(function (e) { $('vista').innerHTML = '<button class="volver" id="volver">‹ Volver</button><div class="aviso bad">' + esc(e.message) + '</div>'; enlazar(); });
  }

  // ---------------------------------------------------------------- avisos firmados
  var PARA = '', AV_TIT = '', AV_TXT = '', PAGOS = {};
  function vistaAvisos() {
    var ops = (PARA && !D.estudiantes.some(function (e) { return e.codigo === PARA; }) && GRUPOS.indexOf(PARA) < 0 ? '<option value="' + esc(PARA) + '" selected>' + esc(((D.padron || []).filter(function (p) { return p.codigo === PARA; })[0] || { nombre: PARA }).nombre) + '</option>' : '') +
      '<optgroup label="Grupos">' + GRUPOS.map(function (g) { return '<option value="' + g + '"' + (PARA === g ? ' selected' : '') + '>' + g + '</option>'; }).join('') + '</optgroup>' +
      '<optgroup label="Un estudiante">' + D.estudiantes.map(function (e) { return '<option value="' + esc(e.codigo) + '"' + (PARA === e.codigo ? ' selected' : '') + '>' + esc(e.nombre) + '</option>'; }).join('') + '</optgroup>';
    return '<div class="card"><h2>Enviar un aviso</h2><div class="small muted">Llega a la app de los destinatarios (y a su celular, si activaron los avisos), firmado con tu nombre.</div>' +
      '<label>Para<select id="a-para">' + ops + '</select></label><label>Título<input id="a-tit" maxlength="120" placeholder="Por ejemplo: Vencimiento del trabajo escrito" value="' + esc(AV_TIT) + '"></label>' +
      '<label>Texto<textarea id="a-txt" maxlength="1500" placeholder="Escribe el aviso">' + esc(AV_TXT) + '</textarea></label>' +
      '<div class="small muted" style="margin-top:6px">Se firmará: — ' + esc(D.yo.nombre) + (D.yo.director ? ', Dirección' : ', equipo docente') + '</div>' +
      '<button class="btn" id="a-enviar" style="width:100%;margin-top:12px">Enviar aviso</button><div id="a-msj" class="small" style="margin-top:8px"></div></div>';
  }

  // ---------------------------------------------------------------- ver como (dirección)
  var COMO = '';
  function vistaComo() {
    var ops = '<option value="">Elige a una persona del Padrón…</option>' + (D.padron || []).map(function (p) {
      return '<option value="' + esc(p.codigo) + '"' + (COMO === p.codigo ? ' selected' : '') + '>' + esc(p.nombre) + ' · ' + esc(p.tipo) + '</option>';
    }).join('');
    return '<div class="card"><h2>Ver la app como…</h2><div class="small muted">Muestra su app tal como la ve esa persona, con sus contenidos y su situación de pagos. Es solo lectura: los botones no registran cambios.</div>' +
      '<label>Persona<select id="c-sel">' + ops + '</select></label>' + (COMO ? tarjetaPagos() : '') + '</div>' +
      (COMO ? '<iframe class="marco" src="' + esc(APP) + '?como=' + encodeURIComponent(K) + '&c=' + encodeURIComponent(COMO) + '&r=' + Date.now() + '" title="Vista de la app"></iframe>' : '');
  }

  function tarjetaPagos() {
    var p = PAGOS[COMO];
    if (!p) return '<div class="small muted" style="margin-top:10px">Consultando su situación de pagos…</div>';
    if (!p.aplica) return '<div class="small muted" style="margin-top:10px">' + esc(p.texto) + '</div>';
    return '<div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line)"><b>Pagos:</b> ' + (p.aldia ? '<span class="est est-ok">Al día</span>' : '<span class="small">' + esc(p.texto) + '</span>') +
      (p.aviso ? '<button class="btn" id="recordar" style="width:100%;margin-top:10px">Enviar recordatorio de pago</button>' : '') + '</div>';
  }
  function cargarPagos(cod) {
    if (!cod) return;
    PAGOS[cod] = null;
    enviar({ a: 'acadPagos', c: cod }).then(function (d) { PAGOS[cod] = d; if (SEC === 'como' && COMO === cod) pintar(); })
      .catch(function (e) { PAGOS[cod] = { aplica: false, texto: e.message }; if (SEC === 'como' && COMO === cod) pintar(); });
  }

  // ---------------------------------------------------------------- acciones
  function enlazar() {
    if ($('buscar')) $('buscar').oninput = function () { $('lista').innerHTML = listaEst(this.value); enlazar(); };
    document.querySelectorAll('[data-est]').forEach(function (b) { b.onclick = function () { abrirEstudiante(b.getAttribute('data-est')); }; });
    if ($('volver')) $('volver').onclick = function () { EST = null; pintar(); };
    document.querySelectorAll('[data-avisar]').forEach(function (b) { b.onclick = function () { PARA = b.getAttribute('data-avisar'); AV_TIT = AV_TXT = ''; SEC = 'avi'; EST = null; pintar(); }; });
    document.querySelectorAll('[data-ver]').forEach(function (b) { b.onclick = function () { COMO = b.getAttribute('data-ver'); SEC = 'como'; EST = null; pintar(); }; });
    if ($('c-sel')) $('c-sel').onchange = function () { COMO = this.value; pintar(); };
    if (SEC === 'como' && COMO && !(COMO in PAGOS)) cargarPagos(COMO);
    if ($('recordar')) $('recordar').onclick = function () { var p = PAGOS[COMO]; PARA = COMO; AV_TIT = 'Recordatorio de pago'; AV_TXT = p.aviso; SEC = 'avi'; pintar(); window.scrollTo(0, 0); };
    var revisar = function (fila, accion) {
      var nota = ((document.querySelector('[data-nota="' + fila + '"]') || {}).value || '').trim(), msj = document.querySelector('[data-msj="' + fila + '"]');
      if (accion === 'Rehacer' && !nota) { msj.textContent = 'Escribe en la nota qué debe rehacer el estudiante.'; return; }
      if (accion !== 'revise' && !confirm(accion === 'Aprobado' ? '¿Aprobar esta entrega? El estudiante recibirá el aviso.' : '¿Pedir que la rehaga? El estudiante recibirá el aviso con tu nota.')) return;
      document.querySelectorAll('[data-fila="' + fila + '"] button').forEach(function (b) { b.disabled = true; }); msj.textContent = 'Guardando…';
      (accion === 'revise' ? enviar({ a: 'acadRevise', fila: fila, nota: nota }) : enviar({ a: 'acadRevisar', fila: fila, estado: accion, nota: nota }))
        .then(function () { msj.textContent = 'Listo.'; return enviar({ a: 'acadInicio' }); })
        .then(function (d) { D = d; if (EST) abrirEstudiante(EST.persona.codigo); else pintar(); })
        .catch(function (e) { msj.textContent = e.message; document.querySelectorAll('[data-fila="' + fila + '"] button').forEach(function (b) { b.disabled = false; }); });
    };
    document.querySelectorAll('[data-aprobar]').forEach(function (b) { b.onclick = function () { revisar(+b.getAttribute('data-aprobar'), 'Aprobado'); }; });
    document.querySelectorAll('[data-rehacer]').forEach(function (b) { b.onclick = function () { revisar(+b.getAttribute('data-rehacer'), 'Rehacer'); }; });
    document.querySelectorAll('[data-revise]').forEach(function (b) { b.onclick = function () { revisar(+b.getAttribute('data-revise'), 'revise'); }; });
    if ($('a-enviar')) $('a-enviar').onclick = function () {
      var bt = this, para = $('a-para').value, tit = $('a-tit').value.trim(), txt = $('a-txt').value.trim();
      if (!tit || !txt) { $('a-msj').textContent = 'Completa el título y el texto.'; return; }
      bt.disabled = true; $('a-msj').textContent = 'Enviando…';
      enviar({ a: 'acadAviso', para: para, titulo: tit, texto: txt }).then(function () {
        $('a-msj').innerHTML = '<span style="color:#1e6b3a">Aviso enviado. Llega a la app enseguida y al celular dentro de los 15 minutos.</span>';
        $('a-tit').value = ''; $('a-txt').value = ''; AV_TIT = AV_TXT = ''; bt.disabled = false;
      }).catch(function (e) { $('a-msj').textContent = e.message; bt.disabled = false; });
    };
  }
  cargar();
})();
