// Horário automático de abertura e fechamento (grava em store_settings.auto_hours / hours)
const DAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const Hours = {
  async view(el) {
    el.innerHTML = `<p class="hint">Carregando…</p>`;
    let s; try { s = (await api("store_settings?select=auto_hours,hours&id=eq.1"))[0]; } catch (e) { el.innerHTML = `<p class="bad">${esc(e.message)}</p>`; return; }
    el.innerHTML = `<div class="panel"><label class="chk"><input type="checkbox" id="auto" ${s.auto_hours ? "checked" : ""} style="width:22px;height:22px;accent-color:var(--y)"> Abrir e fechar automaticamente</label>
      ${DAYS.map((d, i) => { const h = s.hours[i]; return `<div class="row"><b class="mid">${d}</b><label class="sw"><input type="checkbox" data-on="${i}" ${h ? "checked" : ""}><i></i></label>
        <input type="time" data-a="${i}" value="${h ? h[0] : "18:00"}" style="width:112px"><input type="time" data-b="${i}" value="${h ? h[1] : "23:00"}" style="width:112px"></div>`; }).join("")}
      <button class="btn hot" id="save">Salvar horários</button>
      <p class="hint">A chave ligada = dia com atendimento. Fechando pelo botão do topo, a loja não abre sozinha. Para passar da meia-noite (ex.: 18:00 às 02:00), coloque o fechamento menor que a abertura.</p></div>`;
    el.onclick = async e => {
      if (!e.target.closest("#save")) return;
      const hours = {}; DAYS.forEach((_, i) => { hours[i] = $(`[data-on="${i}"]`, el).checked ? [$(`[data-a="${i}"]`, el).value, $(`[data-b="${i}"]`, el).value] : null; });
      try { await save("store_settings?id=eq.1", "PATCH", { auto_hours: $("#auto", el).checked, hours }); toast("Horários salvos ✔"); refreshStore(); } catch (x) { toast(x.message, true); }
    };
  }
};
