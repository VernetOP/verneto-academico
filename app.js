/* VernetO Académico — app del equipo (directores, coordinadores, docentes y auxiliares) */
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
  // Indicador de "procesando": aro de colores girando en el centro y cursor de espera mientras el servidor responde.
  var ESPERA = (function () {
    var n = 0, el = null, t = null;
    function crear() {
      if (el) return;
      var st = document.createElement('style');
      st.textContent = '#espera-vp{position:fixed;top:0;left:0;right:0;bottom:0;z-index:99999;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:rgba(255,255,255,.35)}' +
        '#espera-vp.on{display:flex}' +
        '#espera-vp .aro{width:64px;height:64px;border-radius:50%;background:conic-gradient(#2e9d5b,#f28c28,#7b4bb7,#2e9d5b);' +
        '-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 10px),#000 calc(100% - 9px));mask:radial-gradient(farthest-side,transparent calc(100% - 10px),#000 calc(100% - 9px));' +
        'animation:espera-giro .9s linear infinite}' +
        '#espera-vp .txt{font:600 15px system-ui,sans-serif;color:#222;background:#fff;padding:5px 14px;border-radius:14px;box-shadow:0 1px 5px rgba(0,0,0,.18)}' +
        '@keyframes espera-giro{to{transform:rotate(360deg)}}' +
        'html.espera-vp,html.espera-vp *{cursor:wait!important}';
      document.head.appendChild(st);
      el = document.createElement('div'); el.id = 'espera-vp'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
      el.innerHTML = '<div class="aro"></div><div class="txt">Procesando…</div>';
      document.body.appendChild(el);
    }
    return {
      inicio: function () {
        try { crear(); } catch (e) { return; }
        n++; document.documentElement.classList.add('espera-vp');
        clearTimeout(t); t = setTimeout(function () { if (n > 0) el.classList.add('on'); }, 150);
      },
      fin: function () {
        n = Math.max(0, n - 1);
        if (!n) { clearTimeout(t); if (el) el.classList.remove('on'); document.documentElement.classList.remove('espera-vp'); }
      }
    };
  })();
  function conEspera(pr) { ESPERA.inicio(); return pr.then(function (d) { ESPERA.fin(); return d; }, function (e) { ESPERA.fin(); throw e; }); }
  function enviar(body) {
    body.k = K;
    return conEspera(fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })).then(function (d) { if (!d.ok) throw new Error(d.error || 'No se pudo completar.'); return d; });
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
      D = d; $('yo').textContent = d.yo.nombre + ' · ' + (d.yo.director ? 'Dirección' : d.yo.rol + (d.yo.grupos.length ? ' · ' + d.yo.grupos.join(', ') : ''));
      pintar();
    }).catch(function (e) {
      $('vista').innerHTML = '<div class="aviso bad">' + esc(e.message) + '</div><button class="btn sec" id="reint">Reintentar</button>';
      $('reint').onclick = function () { $('vista').innerHTML = '<div class="vacio">Cargando…</div>'; cargar(); };
    });
  }
  function pintarTabs() {
    var t = $('tabs'), n = D.porRevisar.length;
    var secs = [['rev', 'Por revisar' + (n ? '<span class="n">' + n + '</span>' : '')], ['est', 'Integrantes'], ['asi', 'Asistencias'], ['avi', 'Avisos']];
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
    else if (SEC === 'asi') h = vistaAsist();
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
      if (D.yo.aux) return h + '</div>';
      h += '<label class="small">Nota (opcional para aprobar; necesaria para rehacer)<textarea data-nota="' + x.fila + '" placeholder="Comentario para el estudiante o para la dirección"></textarea></label><div class="acciones">';
      if (D.yo.director) h += '<button class="btn ok" data-aprobar="' + x.fila + '">Aprobado</button><button class="btn mal" data-rehacer="' + x.fila + '">Rehacer</button>';
      h += '<button class="btn sec" data-revise="' + x.fila + '">Lo revisé</button></div><div class="small" data-msj="' + x.fila + '"></div>';
    }
    return h + '</div>';
  }
  function vistaRevisar() {
    var h = '<div class="card"><div class="small">' + (D.yo.aux ? 'Entregas de tus grupos. Como Auxiliar puedes verlas y abrir los archivos; si quieres comentar algo, envía un aviso al coordinador.' : D.yo.director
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
  var ABIERTOS = {}, FILTRO = '';
  function personas() {
    var g = [['Estudiantes', D.estudiantes.map(function (e) { e.tipo = 'est'; return e; })]];
    if (D.asociados) {
      var as = D.asociados || [];
      g.push(['Asociados Activos', as.filter(function (x) { return x.grupo === 'Activo'; })]);
      g.push(['Asociados Libres', as.filter(function (x) { return x.grupo === 'Libre'; })]);
    }
    return g;
  }
  function vistaEstudiantes() {
    return '<div class="card"><input id="buscar" placeholder="Buscar por nombre o código" value="' + esc(FILTRO) + '"></div><div id="lista">' + listaEst(FILTRO) + '</div>';
  }
  function listaEst(f) {
    f = f.toLowerCase();
    return personas().map(function (g) {
      var l = g[1].filter(function (e) { return !f || (e.nombre + ' ' + e.codigo).toLowerCase().indexOf(f) >= 0; });
      var filas = l.map(function (e) {
        var sub = e.tipo === 'est' ? esc(e.codigo) + ' · ' + esc(e.grupo || '—') + (e.nivel ? ' · Nivel ' + esc(e.nivel) : '') + (e.semestre ? ' · ' + esc(e.semestre) : '') : esc(e.codigo) + ' · Asociado ' + esc(e.grupo);
        return '<div class="estu" data-est="' + esc(e.codigo) + '" data-g="' + esc(g[0]) + '"><div><b>' + esc(e.nombre) + '</b><div class="small muted">' + sub + '</div></div>' +
          (e.pendientes ? '<span class="est est-cur">' + e.pendientes + ' por revisar</span>' : '<span class="muted">›</span>') + '</div>';
      }).join('') || '<div class="vacio">' + (f ? 'Sin resultados.' : 'Nadie en este grupo.') + '</div>';
      return '<details class="card grupo" data-grupo="' + esc(g[0]) + '"' + (ABIERTOS[g[0]] || (f && l.length) ? ' open' : '') + '><summary><b>' + esc(g[0]) + '</b> <span class="muted small">(' + l.length + ')</span></summary>' + filas + '</details>';
    }).join('');
  }
  function vistaEstudiante() {
    var e = EST.persona, a = EST.ac;
    if (e.tipo !== 'est') a = { legajo: '' };
    if (!a) return '<button class="volver" id="volver">‹ Volver</button><div class="card"><div class="vacio">Cargando…</div></div>';
    var h = '<button class="volver" id="volver">‹ Volver a la lista</button><div class="card"><h3>' + esc(e.nombre) + '</h3><div class="small muted">' + esc(e.codigo) + ' · ' + esc(e.grupo || '—') +
      (e.semestre ? ' · Semestre en curso: ' + esc(e.semestre) : '') + '</div>' +
      (e.tipo !== 'est' ? '' : a.legajo ? '<div style="margin-top:8px"><a href="' + esc(a.legajo) + '" target="_blank" rel="noopener">Abrir su legajo</a></div>' : '<div class="small muted" style="margin-top:8px">Sin legajo vinculado.</div>') +
      (D.yo.aux ? '' : '<div class="acciones"><button class="btn sec" data-avisar="' + esc(e.codigo) + '">Enviarle un aviso</button>' + '</div>') + '</div>';
    if (e.tipo !== 'est') return h + (D.yo.director ? tarjetaPagos(e.codigo) : '');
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
    if (D.yo.director) h += tarjetaPagos(e.codigo);
    return h;
  }
  function abrirEstudiante(cod, grupo) {
    var p = null;
    personas().forEach(function (g) { if (!p && (!grupo || g[0] === grupo)) p = g[1].filter(function (e) { return e.codigo === cod; })[0] || null; });
    if (!p) return;
    if (p.tipo !== 'est') p.tipo = 'aso';
    EST = { persona: p, ac: null }; if (D.yo.director && !(cod in PAGOS)) cargarPagos(cod);
    pintar(); window.scrollTo(0, 0);
    if (p.tipo !== 'est') return;
    enviar({ a: 'acadEstudiante', c: cod }).then(function (d) { if (EST && EST.persona.codigo === cod) { EST.ac = d.academico; pintar(); } })
      .catch(function (e) { $('vista').innerHTML = '<button class="volver" id="volver">‹ Volver</button><div class="aviso bad">' + esc(e.message) + '</div>'; enlazar(); });
  }

  // ---------------------------------------------------------------- avisos firmados
  var PARA = '', AV_TIT = '', AV_TXT = '', PAGOS = {};
  function vistaAvisos() {
    var sel = function (v, t) { return '<option value="' + esc(v) + '"' + (PARA === v ? ' selected' : '') + '>' + esc(t) + '</option>'; }, ops = '';
    if (D.yo.aux) {
      if (!D.yo.coordinadores.length) return '<div class="card"><h2>Enviar un aviso</h2><div class="vacio">Tu grupo todavía no tiene un coordinador cargado. Pídele a la dirección que lo asigne.</div></div>';
      ops = D.yo.coordinadores.map(function (c) { return sel(c.codigo, c.nombre + ' (coordinador · ' + c.grupos.join(', ') + ')'); }).join('');
    } else {
      var dest = D.yo.destinos;
      ops = (D.yo.director && PARA && !D.estudiantes.concat(D.asociados || []).some(function (e) { return e.codigo === PARA; }) && dest.indexOf(PARA) < 0 ? sel(PARA, ((D.padron || []).filter(function (p) { return p.codigo === PARA; })[0] || { nombre: PARA }).nombre) : '') +
        (dest.length ? '<optgroup label="Grupos">' + dest.map(function (g) { return sel(g, g); }).join('') + '</optgroup>' : '') +
        (D.estudiantes.length ? '<optgroup label="Un estudiante">' + D.estudiantes.map(function (e) { return sel(e.codigo, e.nombre); }).join('') + '</optgroup>' : '');
      if ((D.asociados || []).length) ops += '<optgroup label="Un asociado">' + D.asociados.map(function (e) { return sel(e.codigo, e.nombre); }).join('') + '</optgroup>';
    }
    return '<div class="card"><h2>Enviar un aviso</h2><div class="small muted">' + (D.yo.aux ? 'Como Auxiliar puedes enviar avisos al coordinador de tu grupo.' : 'Llega a la app de los destinatarios (y a su celular, si activaron los avisos), firmado con tu nombre.') + '</div>' +
      '<label>Para<select id="a-para">' + ops + '</select></label><label>Título<input id="a-tit" maxlength="120" placeholder="Por ejemplo: Vencimiento del trabajo escrito" value="' + esc(AV_TIT) + '"></label>' +
      '<label>Texto<textarea id="a-txt" maxlength="1500" placeholder="Escribe el aviso">' + esc(AV_TXT) + '</textarea></label>' +
      '<div class="small muted" style="margin-top:6px">Se firmará: — ' + esc(D.yo.nombre) + ', ' + esc(D.yo.firma) + '</div>' +
      '<button class="btn" id="a-enviar" style="width:100%;margin-top:12px">Enviar aviso</button><div id="a-msj" class="small" style="margin-top:8px"></div></div>';
  }

  // ---------------------------------------------------------------- asistencias
  var AS_G = '', AS = {};
  function vistaAsist() {
    var gs = D.yo.director ? ['OnlineAM', 'OnlinePM', 'Presencial', 'Avanzado', 'EscenARios'] : D.yo.grupos;
    if (!gs.length) return '<div class="card"><div class="vacio">No tienes grupos asignados. Pídele a la dirección que los marque en la pestaña «Equipo».</div></div>';
    if (gs.indexOf(AS_G) < 0) AS_G = gs[0];
    var h = '<div class="card"><h2>Asistencias</h2><div class="small muted">Al final del semestre, el coordinador marca por estudiante y por materia si aprobó la asistencia. En el Avanzado, al final del año, se cargan los encuentros asistidos y facilitados. Solo el coordinador del grupo o la dirección pueden cargar y corregir.</div>' +
      '<label>Grupo<select id="as-g">' + gs.map(function (g) { return '<option' + (g === AS_G ? ' selected' : '') + '>' + g + '</option>'; }).join('') + '</select></label></div>';
    var x = AS[AS_G];
    if (!x) { cargarAsist(AS_G); return h + '<div class="card"><div class="vacio">Cargando…</div></div>'; }
    if (x.error) return h + '<div class="aviso bad">' + esc(x.error) + '</div>';
    var ro = x.edita ? '' : ' disabled';
    h += '<div class="card"><div class="small"><b>' + (x.tipo === 'avanzado' ? 'Ciclo ' : 'Semestre ') + esc(x.periodo) + '</b>' + (x.edita ? '' : ' · solo lectura') + '</div></div>';
    if (!x.filas.length) return h + '<div class="card"><div class="vacio">No hay integrantes en este grupo.</div></div>';
    if (x.tipo === 'avanzado') {
      h += '<div class="card">' + x.filas.map(function (f, i) {
        return '<div class="fila"><div class="l small"><b>' + esc(f.nombre) + '</b><div class="muted">' + esc(f.codigo) + ' · ' + esc(f.cond) + '</div></div>' +
          '<label class="small" style="width:84px">Asistidos<input type="number" min="0" max="10" data-asis="' + i + '" value="' + esc(f.asis) + '"' + ro + '></label>' +
          '<label class="small" style="width:84px;margin-left:6px">Facilitados<input type="number" min="0" max="20" data-fac="' + i + '" value="' + esc(f.fac) + '"' + ro + '></label></div>';
      }).join('') + '</div>';
    } else {
      h += x.filas.map(function (f, i) {
        return '<div class="card"><h3>' + esc(f.nombre) + '</h3><div class="small muted">' + esc(f.codigo) + (f.semestre ? ' · ' + esc(f.semestre) : '') + '</div>' +
          (f.materias.length ? f.materias.map(function (m, j) {
            return '<div class="fila"><div class="l small">' + esc(m.materia) + (m.por ? '<div class="muted">' + esc(m.por) + '</div>' : '') + '</div><select data-mat="' + i + '-' + j + '" style="width:110px"' + ro + '>' +
              ['', 'Sí', 'No'].map(function (v) { return '<option value="' + v + '"' + (m.valor === v ? ' selected' : '') + '>' + (v || '—') + '</option>'; }).join('') + '</select></div>';
          }).join('') : '<div class="small muted" style="margin-top:6px">Falta su semestre en curso en el Seguimiento.</div>') + '</div>';
      }).join('');
    }
    if (x.edita) h += '<button class="btn" id="as-guardar" style="width:100%">Guardar asistencias</button><div id="as-msj" class="small" style="margin-top:8px"></div>';
    return h;
  }
  function cargarAsist(g) {
    enviar({ a: 'acadAsistencia', g: g }).then(function (d) { AS[g] = d; if (SEC === 'asi') pintar(); })
      .catch(function (e) { AS[g] = { error: e.message }; if (SEC === 'asi') pintar(); });
  }

  // ---------------------------------------------------------------- estado financiero (dirección)
  function tarjetaPagos(cod) {
    var p = PAGOS[cod], h = '<div class="card"><h2>Estado financiero</h2>';
    if (!p) return h + '<div class="small muted">Consultando su estado de cuenta…</div></div>';
    if (!p.aplica) return h + '<div class="small muted">' + esc(p.texto) + '</div></div>';
    h += '<div class="fila" style="padding-top:0"><div class="l small">' + (p.aldia ? 'No tiene pagos pendientes.' : esc(p.texto)) + '</div>' +
      (p.aldia ? '<span class="est est-ok">Al día</span>' : p.vencido ? '<span class="est est-mal">Debe pagos</span>' : '<span class="est est-pen">Cuota del mes pendiente</span>') + '</div>';
    if (p.historial && p.historial.length) h += '<details style="margin-top:8px"><summary class="small"><b>Estado de cuenta por mes</b></summary>' +
      (p.saldoAnterior ? '<div class="fila"><div class="l small">Saldo anterior</div><span class="small">' + esc(p.saldoAnterior) + '</span></div>' : '') +
      p.historial.map(function (m) {
        return '<div class="fila"><div class="l small"><b>' + esc(m.mes) + '</b><div class="muted">Corresponde ' + esc(m.corresponde) + ' · pagado ' + esc(m.pagado) + (m.debe ? ' · debe ' + esc(m.debe) : '') + '</div></div>' +
          '<span class="est est-' + (m.estado === 'Pagado' ? 'ok' : m.estado === 'Adeudado' ? 'mal' : 'pen') + '">' + esc(m.estado) + '</span></div>';
      }).join('') + '</details>';
    if (p.aviso) h += '<button class="btn" id="recordar" data-cod="' + esc(cod) + '" style="width:100%;margin-top:10px">Enviar recordatorio de pago</button>';
    return h + '</div>';
  }
  function cargarPagos(cod) {
    PAGOS[cod] = null;
    var listo = function () { if (EST && EST.persona.codigo === cod) pintar(); };
    enviar({ a: 'acadPagos', c: cod }).then(function (d) { PAGOS[cod] = d; listo(); })
      .catch(function (e) { PAGOS[cod] = { aplica: false, texto: e.message }; listo(); });
  }

  // ---------------------------------------------------------------- acciones
  function enlazar() {
    if ($('buscar')) $('buscar').oninput = function () { FILTRO = this.value; $('lista').innerHTML = listaEst(this.value); enlazar(); };
    document.querySelectorAll('details.grupo').forEach(function (d) { d.ontoggle = function () { if (!FILTRO) ABIERTOS[d.getAttribute('data-grupo')] = d.open; }; });
    document.querySelectorAll('[data-est]').forEach(function (b) { b.onclick = function () { abrirEstudiante(b.getAttribute('data-est'), b.getAttribute('data-g')); }; });
    if ($('volver')) $('volver').onclick = function () { EST = null; pintar(); };
    document.querySelectorAll('[data-avisar]').forEach(function (b) { b.onclick = function () { PARA = b.getAttribute('data-avisar'); AV_TIT = AV_TXT = ''; SEC = 'avi'; EST = null; pintar(); }; });
    if ($('recordar')) $('recordar').onclick = function () { var c = this.getAttribute('data-cod'), p = PAGOS[c]; PARA = c; AV_TIT = 'Recordatorio de pago'; AV_TXT = p.aviso; SEC = 'avi'; EST = null; pintar(); window.scrollTo(0, 0); };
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
    if ($('as-g')) $('as-g').onchange = function () { AS_G = this.value; pintar(); };
    if ($('as-guardar')) $('as-guardar').onclick = function () {
      var bt = this, x = AS[AS_G], filas = [];
      if (x.tipo === 'avanzado') x.filas.forEach(function (f, i) { filas.push({ c: f.codigo, asis: document.querySelector('[data-asis="' + i + '"]').value, fac: document.querySelector('[data-fac="' + i + '"]').value }); });
      else x.filas.forEach(function (f, i) { f.materias.forEach(function (m, j) { filas.push({ c: f.codigo, materia: m.materia, valor: document.querySelector('[data-mat="' + i + '-' + j + '"]').value }); }); });
      bt.disabled = true; $('as-msj').textContent = 'Guardando…';
      enviar({ a: 'acadAsistenciaGuardar', g: AS_G, filas: filas }).then(function (d) {
        delete AS[AS_G]; pintar(); setTimeout(function () { if ($('as-msj')) $('as-msj').innerHTML = '<span style="color:#1e6b3a">Guardado: ' + d.n + ' cambio(s).</span>'; }, 0);
        var g = AS_G; enviar({ a: 'acadAsistencia', g: g }).then(function (r) { AS[g] = r; if (SEC === 'asi') { pintar(); if ($('as-msj')) $('as-msj').innerHTML = '<span style="color:#1e6b3a">Guardado: ' + d.n + ' cambio(s).</span>'; } });
      }).catch(function (e) { $('as-msj').textContent = e.message; bt.disabled = false; });
    };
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
