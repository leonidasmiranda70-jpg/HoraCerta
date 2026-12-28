/* Flextimix — agendamento interno pela equipe.
   Complementa a agenda existente; os registros continuam na tabela appointments. */
(function () {
  "use strict";

  var root = document.getElementById("root");
  if (!root) return;

  function byId(id) {
    return document.getElementById(id);
  }

  function digitsOnly(value) {
    return String(value || "").replace(/\D/g, "");
  }

  function makeWhatsAppUrl(phone, name, service, date, time, businessName) {
    var digits = digitsOnly(phone);
    if (digits.length === 10 || digits.length === 11) digits = "55" + digits;
    if (digits.length < 12 || digits.length > 13) return "";
    var dateLabel = new Date(date + "T12:00:00").toLocaleDateString("pt-BR");
    var message = "Olá, " + name + "! Seu atendimento de " + service +
      " em " + businessName + " está confirmado para " + dateLabel +
      " às " + time + ". Até lá!";
    return "https://wa.me/" + digits + "?text=" + encodeURIComponent(message);
  }

  function addStyles() {
    if (byId("internalBookingStyles")) return;
    var style = document.createElement("style");
    style.id = "internalBookingStyles";
    style.textContent =
      ".internal-booking-panel[hidden]{display:none!important}" +
      ".internal-booking-panel{border-color:#d8e4eb;background:linear-gradient(145deg,#fff 0%,#f8fbfd 100%)}" +
      ".internal-booking-panel .internal-booking-intro{font-size:12px;color:var(--muted);margin:4px 0 14px}" +
      ".internal-booking-panel .internal-booking-actions{display:flex;gap:9px;flex-wrap:wrap;margin-top:12px}" +
      ".internal-booking-panel .internal-booking-actions .btn{min-width:120px}" +
      ".internal-booking-panel .internal-booking-message{margin-top:12px}" +
      ".internal-booking-panel .internal-booking-message .btn{margin-top:9px}" +
      ".appointment-origin{display:inline-flex;align-items:center;width:max-content;margin-top:4px;padding:3px 7px;border-radius:6px;background:#edf5fa;color:#315f7d;font-size:10px;font-weight:700}" +
      ".agenda-overview{margin:0 0 14px;border:1px solid #e2e8e6;background:#fff}" +
      ".agenda-overview-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;margin:13px 0}" +
      ".agenda-overview-stat{padding:12px;border:1px solid #e7ecea;border-radius:9px;background:#fbfcfb}" +
      ".agenda-overview-stat strong{display:block;font:700 22px Outfit,sans-serif;color:var(--ink)}" +
      ".agenda-overview-stat span{font-size:11px;color:var(--muted)}" +
      ".agenda-next-list{display:grid;gap:8px;margin-top:12px}" +
      ".agenda-next-item{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 0;border-top:1px solid #edf0ef}" +
      ".agenda-next-item strong{display:block;font-size:12px}" +
      ".agenda-next-item small{display:block;color:var(--muted);font-size:11px}" +
      "@media(max-width:620px){.agenda-overview-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.agenda-overview-stat{padding:9px}.agenda-overview-stat strong{font-size:19px}.agenda-next-item{align-items:flex-start}}" +
      "@media(max-width:620px){.internal-booking-panel .internal-booking-actions{display:grid;grid-template-columns:1fr 1fr}.internal-booking-panel .internal-booking-actions .btn{width:100%;min-width:0}}";
    document.head.appendChild(style);
  }

  function currentAgendaTitle() {
    var title = root.querySelector(".appbar h1");
    return title ? title.textContent.trim() : "";
  }

  function renderInternalForm(panel) {
    var services = (state.services || []).filter(function (item) { return item.active; });
    var staff = (state.staff || []).filter(function (item) { return item.active; });
    var serviceOptions = services.map(function (item) {
      return '<option value="' + esc(item.id) + '">' + esc(item.name) +
        " · " + Number(item.duration_minutes || 30) + " min</option>";
    }).join("");
    var staffOptions = staff.map(function (item) {
      return '<option value="' + esc(item.id) + '">' + esc(item.name) + "</option>";
    }).join("");

    panel.innerHTML =
      '<div class="panel internal-booking-panel" id="internalBookingPanel" hidden>' +
        '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap">' +
          '<div><span class="eyebrow">CADASTRO PELA EQUIPE</span><h2 style="margin-top:8px">Novo agendamento</h2></div>' +
          '<span class="status active">Confirmação imediata</span>' +
        '</div>' +
        '<p class="internal-booking-intro">Cadastre o cliente e reserve o horário diretamente pela empresa. O atendimento já entra como confirmado na agenda.</p>' +
        '<form id="internalBookingForm">' +
          '<div class="form-grid">' +
            '<div class="field"><label for="internalCustomerName">Nome do cliente</label><input id="internalCustomerName" maxlength="100" autocomplete="name" placeholder="Nome e sobrenome" required></div>' +
            '<div class="field"><label for="internalCustomerPhone">WhatsApp do cliente</label><input id="internalCustomerPhone" maxlength="30" inputmode="tel" autocomplete="tel" placeholder="(00) 00000-0000" required></div>' +
            '<div class="field"><label for="internalService">Serviço</label><select id="internalService" required><option value="">Selecione um serviço</option>' + serviceOptions + '</select></div>' +
            (state.employee
              ? '<div class="field"><label>Profissional responsável</label><input value="' + esc(state.employee.name) + '" disabled></div>'
              : '<div class="field"><label for="internalStaff">Profissional</label><select id="internalStaff"><option value="">Distribuição automática</option>' + staffOptions + '</select></div>') +
            '<div class="field"><label for="internalDate">Data</label><input id="internalDate" type="date" required></div>' +
            '<div class="field"><label for="internalTime">Horário</label><input id="internalTime" type="time" required></div>' +
          '</div>' +
          '<p class="muted" style="font-size:11px;margin:2px 0 0">O agendamento será salvo como confirmado e respeitará a duração do serviço, a disponibilidade da equipe e o limite do plano.</p>' +
          '<div class="internal-booking-actions">' +
            '<button class="btn primary" id="internalBookingSubmit" type="submit">Salvar agendamento</button>' +
            '<button class="btn outline" id="internalBookingCancel" type="button">Cancelar</button>' +
          '</div>' +
          '<div class="internal-booking-message" id="internalBookingMessage" aria-live="polite"></div>' +
        '</form>' +
      '</div>';

    var appbar = root.querySelector(".appbar");
    if (appbar) appbar.insertAdjacentElement("afterend", panel.firstElementChild);

    var dateInput = byId("internalDate");
    dateInput.min = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

    var phoneInput = byId("internalCustomerPhone");
    var nameInput = byId("internalCustomerName");
    phoneInput.addEventListener("blur", async function () {
      var phone = phoneInput.value.trim();
      if (!phone || !state.business || !nameInput || nameInput.value.trim()) return;
      try {
        var result = await sb.from("appointments")
          .select("customer_name")
          .eq("business_id", state.business.id)
          .eq("customer_phone", phone)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (result.data && result.data.customer_name && !nameInput.value.trim()) {
          nameInput.value = result.data.customer_name;
        }
      } catch (_) {
        // A busca no histórico é apenas uma ajuda; não impede o cadastro manual.
      }
    });

    byId("internalBookingCancel").addEventListener("click", function () {
      byId("internalBookingPanel").hidden = true;
    });

    byId("internalBookingForm").addEventListener("submit", async function (event) {
      event.preventDefault();
      var submit = byId("internalBookingSubmit");
      var messageBox = byId("internalBookingMessage");
      var serviceId = byId("internalService").value;
      var service = services.find(function (item) { return item.id === serviceId; });
      var customerName = nameInput.value.trim();
      var customerPhone = phoneInput.value.trim();
      var date = dateInput.value;
      var time = byId("internalTime").value;
      var staffId = state.employee
        ? state.employee.id
        : ((byId("internalStaff") && byId("internalStaff").value) || null);

      if (!service) {
        msg("internalBookingMessage", "Selecione um serviço ativo.", true);
        return;
      }
      if (customerName.length < 2 || !customerPhone || digitsOnly(customerPhone).length < 10) {
        msg("internalBookingMessage", "Confira o nome e o WhatsApp do cliente.", true);
        return;
      }
      if (!date || !time) {
        msg("internalBookingMessage", "Informe a data e o horário do atendimento.", true);
        return;
      }
      var now = new Date().toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" });
      if (date < now.slice(0, 10) ||
          (date === now.slice(0, 10) && time <= now.slice(11, 16))) {
        msg("internalBookingMessage", "Escolha uma data e um horário futuros.", true);
        return;
      }
      if (!state.business || !state.user) {
        msg("internalBookingMessage", "Sua sessão expirou. Entre novamente para continuar.", true);
        return;
      }

      submit.disabled = true;
      submit.textContent = "Salvando...";
      try {
        var result = await sb.from("appointments").insert({
          business_id: state.business.id,
          service_id: service.id,
          customer_name: customerName,
          customer_phone: customerPhone,
          appointment_date: date,
          appointment_time: time,
          status: "confirmed",
          staff_id: staffId,
          booking_source: "internal",
          created_by: state.user.id
        });
        if (result.error) throw result.error;

        var whatsappUrl = makeWhatsAppUrl(
          customerPhone, customerName, service.name, date, time, state.business.name
        );

        await dashboard("/app/agenda");
        attach();
        var freshPanel = byId("internalBookingPanel");
        if (freshPanel) {
          freshPanel.hidden = false;
          msg("internalBookingMessage", "Agendamento salvo e confirmado na agenda.");
          if (whatsappUrl) {
            var link = document.createElement("a");
            link.className = "btn soft small";
            link.href = whatsappUrl;
            link.target = "_blank";
            link.rel = "noopener";
            link.textContent = "Enviar confirmação pelo WhatsApp";
            byId("internalBookingMessage").appendChild(link);
          }
          freshPanel.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      } catch (error) {
        var detail = String(error && error.message || "");
        var friendly = detail.indexOf("HORARIO_INDISPONIVEL") >= 0
          ? "Esse horário não está disponível para o profissional escolhido. Selecione outro horário."
          : detail.indexOf("HORARIO_NO_PASSADO") >= 0
            ? "Escolha uma data e um horário futuros."
            : detail.indexOf("LIMITE_MENSAL_ATINGIDO") >= 0
              ? "O limite mensal de agendamentos do plano foi atingido."
              : detail.indexOf("SUBSCRIPTION_INACTIVE") >= 0
                ? "A assinatura precisa estar ativa para criar novos agendamentos."
                : detail.indexOf("SERVICO_INVALIDO") >= 0
                  ? "Esse serviço não está mais disponível. Atualize a página e tente novamente."
                  : detail.indexOf("row-level security") >= 0
                    ? "Sua conta não tem permissão para criar esse agendamento."
                    : "Não foi possível salvar o agendamento. " + (detail || "Tente novamente.");
        msg("internalBookingMessage", friendly, true);
        submit.disabled = false;
        submit.textContent = "Salvar agendamento";
      }
    });
  }

  function renderAgendaOverview() {
    var panel = byId("agendaOverview");
    if (!panel) {
      panel = document.createElement("section");
      panel.id = "agendaOverview";
      panel.className = "panel agenda-overview";
      var form = byId("internalBookingPanel");
      if (form) form.insertAdjacentElement("afterend", panel);
    }
    if (!panel) return;

    var today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    var now = new Date().toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" });
    var active = (state.appointments || []).filter(function (a) {
      return a.status === "confirmed" || a.status === "pending";
    });
    var todayItems = active.filter(function (a) { return a.appointment_date === today; });
    var nextItems = active.filter(function (a) {
      return a.appointment_date > today ||
        (a.appointment_date === today && String(a.appointment_time).slice(0, 5) >= now.slice(11, 16));
    }).sort(function (a, b) {
      return (a.appointment_date + " " + a.appointment_time).localeCompare(b.appointment_date + " " + b.appointment_time);
    }).slice(0, 4);
    var confirmed = active.filter(function (a) { return a.status === "confirmed"; }).length;
    var pending = active.filter(function (a) { return a.status === "pending"; }).length;

    var overviewHtml =
      '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap">' +
        '<div><span class="eyebrow">VISÃO GERAL</span><h2 style="margin-top:6px">Resumo da agenda</h2>' +
        '<p class="internal-booking-intro">Acompanhe os horários cadastrados pela equipe e os pedidos feitos pelos clientes.</p></div>' +
        '<a class="btn soft small" href="/app/lembretes" data-route="/app/lembretes">Configurar lembretes</a>' +
      '</div>' +
      '<div class="agenda-overview-grid">' +
        '<div class="agenda-overview-stat"><strong>' + todayItems.length + '</strong><span>Atendimentos hoje</span></div>' +
        '<div class="agenda-overview-stat"><strong>' + confirmed + '</strong><span>Confirmados</span></div>' +
        '<div class="agenda-overview-stat"><strong>' + pending + '</strong><span>Aguardando resposta</span></div>' +
      '</div>' +
      '<strong style="font-size:12px">Próximos atendimentos</strong>' +
      (nextItems.length
        ? '<div class="agenda-next-list">' + nextItems.map(function (a) {
            var service = (state.services || []).find(function (s) { return s.id === a.service_id; });
            var dateLabel = a.appointment_date === today ? "Hoje" :
              new Date(a.appointment_date + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
            return '<div class="agenda-next-item"><div><strong>' + esc(a.customer_name) + '</strong><small>' +
              esc(service ? service.name : "Serviço") + ' · ' + dateLabel + ' às ' +
              esc(String(a.appointment_time).slice(0, 5)) + '</small></div><span class="status ' +
              (a.status === "confirmed" ? "active" : "") + '">' +
              (a.status === "confirmed" ? "Confirmado" : "Pendente") + '</span></div>';
          }).join("") + '</div>'
        : '<p class="muted" style="font-size:12px;margin:10px 0 0">Não há próximos atendimentos confirmados ou pendentes.</p>');

    // O observer da navegação também observa este painel. Só atualize o DOM
    // quando o conteúdo realmente mudar, evitando um ciclo infinito de mutações.
    if (panel.innerHTML !== overviewHtml) panel.innerHTML = overviewHtml;
  }

  function markInternalAppointments() {
    var cards = root.querySelectorAll(".appointment-card");
    var appointments = state.appointments || [];
    cards.forEach(function (card, index) {
      var appointment = appointments[index];
      if (!appointment || appointment.booking_source !== "internal" ||
          card.querySelector(".appointment-origin")) return;
      var person = card.querySelector(".appointment-person");
      if (!person) return;
      var label = document.createElement("small");
      label.className = "appointment-origin";
      label.textContent = "Agendado pela equipe";
      person.appendChild(label);
    });
  }

  function attach() {
    var title = currentAgendaTitle();
    if (title !== "Agenda e solicitações" && title !== "Agenda de atendimentos" && title !== "Minha agenda") return;
    addStyles();

    var actions = root.querySelector(".appbar-actions");
    if (actions && !byId("internalBookingOpen")) {
      var openButton = document.createElement("button");
      openButton.type = "button";
      openButton.id = "internalBookingOpen";
      openButton.className = "btn primary small";
      openButton.textContent = "+ Novo agendamento";
      openButton.addEventListener("click", function () {
        var panel = byId("internalBookingPanel");
        if (panel) {
          panel.hidden = !panel.hidden;
          if (!panel.hidden) panel.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
      actions.appendChild(openButton);
    } else if (!actions && !byId("internalBookingOpen")) {
      var appbar = root.querySelector(".appbar");
      if (appbar) {
        var employeeButton = document.createElement("button");
        employeeButton.type = "button";
        employeeButton.id = "internalBookingOpen";
        employeeButton.className = "btn primary small";
        employeeButton.textContent = "+ Novo agendamento";
        employeeButton.style.marginTop = "12px";
        employeeButton.addEventListener("click", function () {
          var panel = byId("internalBookingPanel");
          if (panel) {
            panel.hidden = !panel.hidden;
            if (!panel.hidden) panel.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        });
        appbar.appendChild(employeeButton);
      }
    }

    if (!byId("internalBookingPanel")) {
      var panel = document.createElement("div");
      renderInternalForm(panel);

    }
    renderAgendaOverview();
    markInternalAppointments();
  }

  var observer = new MutationObserver(function () { attach(); });
  observer.observe(root, { childList: true, subtree: true });
  attach();
})();