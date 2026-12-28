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
    if (title !== "Agenda e solicitações" && title !== "Minha agenda") return;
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
      var appbar = root.querySelector(".appbar");
      if (appbar) appbar.insertAdjacentElement("afterend", panel.firstElementChild);
    }
    markInternalAppointments();
  }

  var observer = new MutationObserver(function () { attach(); });
  observer.observe(root, { childList: true, subtree: true });
  attach();
})();